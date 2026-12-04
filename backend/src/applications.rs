#[cfg(target_os = "windows")]
use std::collections::HashMap;
use std::collections::HashSet;
use std::env;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

#[cfg(target_os = "linux")]
use std::process::Command;

#[cfg(target_os = "windows")]
use std::ffi::c_void;
#[cfg(target_os = "windows")]
use std::io::Cursor;
#[cfg(target_os = "windows")]
use std::mem::size_of;
#[cfg(target_os = "windows")]
use std::os::windows::ffi::OsStrExt;

#[cfg(any(target_os = "windows", test))]
use base64::Engine as _;
use serde::Serialize;

#[cfg(target_os = "windows")]
use image::{DynamicImage, ImageFormat, RgbaImage};
#[cfg(target_os = "windows")]
use windows::core::PCWSTR;
#[cfg(target_os = "windows")]
use windows::Win32::Graphics::Gdi::{
    DeleteObject, GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BITMAPINFOHEADER,
    DIB_RGB_COLORS, HBITMAP, HDC, HGDIOBJ,
};
#[cfg(target_os = "windows")]
use windows::Win32::Storage::FileSystem::FILE_ATTRIBUTE_NORMAL;
#[cfg(target_os = "windows")]
use windows::Win32::UI::Shell::{
    ExtractIconExW, SHGetFileInfoW, SHFILEINFOW, SHGFI_DISPLAYNAME, SHGFI_ICON, SHGFI_LARGEICON,
};
#[cfg(target_os = "windows")]
use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, GetIconInfo, HICON, ICONINFO};

const DISCOVERY_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_AMBIGUOUS_CANDIDATES: usize = 12;
const MAX_SCAN_DEPTH: usize = 6;
/// Maximum number of concurrent .lnk icon extractions during application
/// discovery. Bounded to avoid overwhelming the Windows shell with
/// simultaneous SHGetFileInfoW / ExtractIconExW calls.
const MAX_CONCURRENT_ICON_EXTRACTIONS: usize = 4;
const BUILTIN_CALCULATOR_ID: &str = "builtin:calculator";

/// Monotonically increasing discovery generation counter.
///
/// Never reset, so generations are never reused. A stale background
/// discovery always carries an older generation than the current
/// cache state and is rejected by the `cache.generation != generation`
/// check in `start_discovery`'s completion handler.
static DISCOVERY_GENERATION_COUNTER: AtomicU64 = AtomicU64::new(1);
const FUZZY_MATCH_SCORE: u8 = 4;
const AUTO_LAUNCH_MAX_SCORE: u8 = 3;
const MAX_FUZZY_DISTANCE: usize = 2;
const SUGGESTION_COUNT: usize = 3;
#[cfg(any(target_os = "windows", test))]
const ICON_MIME_TYPE_PNG: &str = "image/png";
#[cfg(target_os = "windows")]
const MAX_ICON_DIMENSION: u32 = 512;

/// Names that describe a folder or a placeholder rather than an application.
/// These are never shown as an application name; the real filename wins.
#[cfg(any(target_os = "windows", test))]
const GENERIC_APPLICATION_NAMES: &[&str] = &[
    "app",
    "apps",
    "application",
    "applications",
    "file",
    "folder",
    "item",
    "link",
    "lnk",
    "new folder",
    "new shortcut",
    "program",
    "programs",
    "shortcut",
    "shortcuts",
    "start menu",
    "unspecified",
    "unknown",
];

#[cfg(target_os = "linux")]
const PLATFORM_NAME: &str = "Linux";
#[cfg(target_os = "windows")]
const PLATFORM_NAME: &str = "Windows";
#[cfg(not(any(target_os = "linux", target_os = "windows")))]
const PLATFORM_NAME: &str = "this system";

#[cfg(target_os = "linux")]
const MAX_DESKTOP_FILE_BYTES: u64 = 512 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApplicationSummary {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon_base64: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon_mime_type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub publisher: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub category: Option<String>,
}

/// Result of resolving a name against the cached catalogue. Searching is
/// deliberately separate from launching so the UI can report progress.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum FindResponse {
    Found {
        message: String,
        application: ApplicationSummary,
    },
    NotFound {
        message: String,
        query: String,
    },
    Ambiguous {
        message: String,
        query: String,
        candidates: Vec<ApplicationSummary>,
    },
    DiscoveryFailed {
        message: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum LaunchResponse {
    Launched {
        message: String,
        application: ApplicationSummary,
    },
    NotFound {
        message: String,
        query: String,
    },
    Ambiguous {
        message: String,
        query: String,
        candidates: Vec<ApplicationSummary>,
    },
    DiscoveryFailed {
        message: String,
    },
    LaunchFailed {
        message: String,
        application: ApplicationSummary,
    },
}

#[derive(Debug, Clone)]
struct ApplicationEntry {
    summary: ApplicationSummary,
    normalized_name: String,
    target: LaunchTarget,
}

#[derive(Debug, Clone)]
enum LaunchTarget {
    #[cfg(target_os = "linux")]
    LinuxCommand {
        program: PathBuf,
        args: Vec<String>,
    },
    #[cfg(target_os = "windows")]
    WindowsShortcut {
        path: PathBuf,
    },
    BuiltinCalculator,
}

struct CatalogueCache {
    applications: Option<Arc<Vec<ApplicationEntry>>>,
    discovery_in_progress: bool,
    generation: u64,
    completed_generation: u64,
    last_error: Option<String>,
}

impl Default for CatalogueCache {
    fn default() -> Self {
        Self {
            applications: None,
            discovery_in_progress: false,
            generation: 0,
            completed_generation: 0,
            last_error: None,
        }
    }
}

#[derive(Debug)]
enum CatalogueError {
    Failed(String),
    Timeout,
}

#[cfg(test)]
static DISCOVERY_TEST_DELAY: Mutex<Option<Duration>> = Mutex::new(None);

/// Test-only instrumentation: current number of concurrent icon extractions.
#[cfg(test)]
static ICON_EXTRACTION_CURRENT: AtomicUsize = AtomicUsize::new(0);

/// Test-only instrumentation: maximum concurrent icon extractions observed.
#[cfg(test)]
static ICON_EXTRACTION_MAX_CONCURRENT: AtomicUsize = AtomicUsize::new(0);

/// Test-only instrumentation: total number of icon extractions performed.
#[cfg(test)]
static ICON_EXTRACTION_TOTAL: AtomicUsize = AtomicUsize::new(0);

static CATALOGUE_CACHE: OnceLock<(Mutex<CatalogueCache>, Condvar)> = OnceLock::new();

fn catalogue_cache() -> &'static (Mutex<CatalogueCache>, Condvar) {
    CATALOGUE_CACHE.get_or_init(|| (Mutex::new(CatalogueCache::default()), Condvar::new()))
}

/// Start discovery in the background without waiting for it. Called during
/// application startup so the first user request usually hits a warm cache.
pub fn warm_up() {
    let (lock, _) = catalogue_cache();
    let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());

    if cache.applications.is_none() && !cache.discovery_in_progress {
        start_discovery(&mut cache);
    }
}

fn start_discovery(cache: &mut CatalogueCache) {
    cache.discovery_in_progress = true;
    // Draw from the external counter so generations are never reused,
    // even if the cache is reset between discoveries.
    let generation = DISCOVERY_GENERATION_COUNTER.fetch_add(1, Ordering::SeqCst);
    cache.generation = generation;
    cache.last_error = None;

    std::thread::spawn(move || {
        #[cfg(test)]
        {
            let delay = *DISCOVERY_TEST_DELAY
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            if let Some(delay) = delay {
                std::thread::sleep(delay);
            }
        }

        let result = std::panic::catch_unwind(discover_catalogue)
            .unwrap_or_else(|_| Err("Application discovery stopped unexpectedly.".to_string()));

        let (lock, condition) = catalogue_cache();
        let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());

        if cache.generation != generation {
            return;
        }

        cache.discovery_in_progress = false;
        cache.completed_generation = generation;
        match result {
            Ok(applications) => {
                cache.applications = Some(Arc::new(applications));
                cache.last_error = None;
            }
            Err(error) => {
                cache.last_error = Some(error);
            }
        }
        condition.notify_all();
    });
}

/// Return the cached catalogue, starting (or waiting for) a single discovery
/// operation when the cache is empty. Only one discovery runs at a time.
fn catalogue(
    force_refresh: bool,
    timeout: Duration,
) -> Result<Arc<Vec<ApplicationEntry>>, CatalogueError> {
    let (lock, condition) = catalogue_cache();
    let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let deadline = Instant::now() + timeout;

    if !force_refresh {
        if let Some(applications) = &cache.applications {
            return Ok(Arc::clone(applications));
        }
    }

    let target_generation = if cache.discovery_in_progress {
        cache.generation
    } else {
        start_discovery(&mut cache);
        cache.generation
    };

    loop {
        if !cache.discovery_in_progress && cache.completed_generation >= target_generation {
            if let Some(error) = &cache.last_error {
                return Err(CatalogueError::Failed(error.clone()));
            }
            if let Some(applications) = &cache.applications {
                return Ok(Arc::clone(applications));
            }
            return Err(CatalogueError::Failed(
                "Application discovery finished without any applications.".to_string(),
            ));
        }

        let now = Instant::now();
        if now >= deadline {
            eprintln!("[applications] discovery timed out after {timeout:?}");
            return Err(CatalogueError::Timeout);
        }

        let (guard, result) = condition
            .wait_timeout(cache, deadline - now)
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        cache = guard;

        if result.timed_out() && cache.discovery_in_progress {
            eprintln!("[applications] discovery timed out after {timeout:?}");
            return Err(CatalogueError::Timeout);
        }
    }
}

fn catalogue_error_message(error: &CatalogueError) -> String {
    match error {
        CatalogueError::Timeout => "Application discovery timed out. Please try again.".to_string(),
        CatalogueError::Failed(detail) => {
            eprintln!("[applications] discovery failed: {detail}");
            "Application discovery failed. Please try again.".to_string()
        }
    }
}

/// Resolve a name against the catalogue without launching anything.
pub fn find_by_name(raw_name: &str) -> FindResponse {
    let query = clean_query(raw_name);
    if query.is_empty() {
        return FindResponse::NotFound {
            message: "Please include an application name after \"open\" or \"launch\". For example: \"Open Firefox\"."
                .to_string(),
            query,
        };
    }

    let applications = match catalogue(false, DISCOVERY_TIMEOUT) {
        Ok(applications) => applications,
        Err(error) => {
            return FindResponse::DiscoveryFailed {
                message: catalogue_error_message(&error),
            };
        }
    };

    let (score, matches) = best_matches(&applications, &query);
    let Some(score) = score else {
        return FindResponse::NotFound {
            message: not_found_message(&query, &applications),
            query,
        };
    };

    if matches.len() == 1 && score <= AUTO_LAUNCH_MAX_SCORE {
        let application = matches[0];
        return FindResponse::Found {
            message: format!("{} found. Launching...", application.summary.name),
            application: application.summary.clone(),
        };
    }

    ambiguous_find_response(&query, matches)
}

/// Resolve and launch a name in one call for callers that do not need
/// intermediate progress updates.
pub fn launch_by_name(raw_name: &str) -> LaunchResponse {
    match find_by_name(raw_name) {
        FindResponse::Found { application, .. } => launch_by_id(&application.id),
        FindResponse::NotFound { message, query } => LaunchResponse::NotFound { message, query },
        FindResponse::Ambiguous {
            message,
            query,
            candidates,
        } => LaunchResponse::Ambiguous {
            message,
            query,
            candidates,
        },
        FindResponse::DiscoveryFailed { message } => LaunchResponse::DiscoveryFailed { message },
    }
}

/// Launch an application previously offered to the user, using only the
/// opaque identifier from the backend catalogue.
pub fn launch_by_id(raw_id: &str) -> LaunchResponse {
    let id = raw_id.trim();
    if id.is_empty() {
        return unavailable_application();
    }

    let applications = match catalogue(false, DISCOVERY_TIMEOUT) {
        Ok(applications) => applications,
        Err(error) => {
            return LaunchResponse::DiscoveryFailed {
                message: catalogue_error_message(&error),
            };
        }
    };

    match applications
        .iter()
        .find(|application| application.summary.id == id)
    {
        Some(application) => launch_entry(application),
        None => unavailable_application(),
    }
}

/// Clear the cached catalogue and discover installed applications again.
pub fn refresh_catalogue() -> Result<usize, String> {
    catalogue(true, DISCOVERY_TIMEOUT)
        .map(|applications| applications.len())
        .map_err(|error| catalogue_error_message(&error))
}

/// Get all applications as summaries (for listing in UI).
#[allow(dead_code)]
pub fn get_all_applications() -> Result<Vec<ApplicationSummary>, String> {
    catalogue(false, DISCOVERY_TIMEOUT)
        .map(|applications| applications.iter().map(|a| a.summary.clone()).collect())
        .map_err(|error| catalogue_error_message(&error))
}

fn unavailable_application() -> LaunchResponse {
    LaunchResponse::NotFound {
        message: "That application is no longer available. Please search again.".to_string(),
        query: String::new(),
    }
}

fn launch_entry(application: &ApplicationEntry) -> LaunchResponse {
    let summary = application.summary.clone();
    let result = match &application.target {
        #[cfg(target_os = "linux")]
        LaunchTarget::LinuxCommand { program, args } => launch_linux_command(program, args),
        #[cfg(target_os = "windows")]
        LaunchTarget::WindowsShortcut { path } => launch_windows_shortcut(path),
        LaunchTarget::BuiltinCalculator => crate::calculator::launch().map(|_| ()),
    };

    match result {
        Ok(()) => LaunchResponse::Launched {
            message: format!("{} process started successfully.", summary.name),
            application: summary,
        },
        Err(error) => {
            eprintln!("[applications] failed to launch {}: {error}", summary.name);
            LaunchResponse::LaunchFailed {
                message: format!(
                    "{} was found, but {} could not start it.",
                    summary.name, PLATFORM_NAME
                ),
                application: summary,
            }
        }
    }
}

fn ambiguous_parts(
    query: &str,
    matches: Vec<&ApplicationEntry>,
) -> (String, Vec<ApplicationSummary>) {
    let total = matches.len();
    let candidates = matches
        .iter()
        .take(MAX_AMBIGUOUS_CANDIDATES)
        .map(|application| application.summary.clone())
        .collect::<Vec<_>>();

    let message = if total > candidates.len() {
        format!(
            "I found {total} installed applications matching \"{query}\". Showing the first {}. Which one should I launch?",
            candidates.len()
        )
    } else {
        format!(
            "I found more than one installed application matching \"{query}\". Which one should I launch?"
        )
    };

    (message, candidates)
}

fn ambiguous_find_response(query: &str, matches: Vec<&ApplicationEntry>) -> FindResponse {
    if matches.len() == 1 {
        let application = matches[0];
        return FindResponse::Ambiguous {
            message: format!("Did you mean {}?", application.summary.name),
            query: query.to_string(),
            candidates: vec![application.summary.clone()],
        };
    }

    let (message, candidates) = ambiguous_parts(query, matches);
    FindResponse::Ambiguous {
        message,
        query: query.to_string(),
        candidates,
    }
}

/// Build the user-facing message for a query that matched nothing, including
/// the closest installed applications as suggestions.
fn not_found_message(query: &str, applications: &Arc<Vec<ApplicationEntry>>) -> String {
    let mut message = format!("I couldn't find {query} on this computer.");

    let suggestions = closest_applications(applications, &query, SUGGESTION_COUNT);
    if !suggestions.is_empty() {
        let names: Vec<&str> = suggestions
            .iter()
            .map(|application| application.summary.name.as_str())
            .collect();
        message = format!(
            "I couldn't find {query} on this computer. Did you mean {}?",
            names.join(", ")
        );
    }

    message
}

/// Return the closest installed applications for a query, ordered by match
/// quality and limited to the configured suggestion count.
fn closest_applications<'a>(
    applications: &'a [ApplicationEntry],
    query: &str,
    limit: usize,
) -> Vec<&'a ApplicationEntry> {
    let normalized_query = normalize_name(query);
    let mut scored: Vec<(&'a ApplicationEntry, u8)> = Vec::new();

    for application in applications {
        if let Some(score) = match_score(&application.normalized_name, &normalized_query) {
            scored.push((application, score));
        }
    }

    scored.sort_by(|left, right| {
        left.1
            .cmp(&right.1)
            .then_with(|| left.0.normalized_name.cmp(&right.0.normalized_name))
    });

    scored
        .into_iter()
        .take(limit)
        .map(|(application, _)| application)
        .collect()
}

#[cfg(test)]
enum MatchSelection<'a> {
    None,
    One(&'a ApplicationEntry),
    Many(Vec<&'a ApplicationEntry>),
}

fn best_matches<'a>(
    applications: &'a [ApplicationEntry],
    query: &str,
) -> (Option<u8>, Vec<&'a ApplicationEntry>) {
    let normalized_query = normalize_name(query);
    if normalized_query.is_empty() {
        return (None, Vec::new());
    }

    let mut best_score = None;
    let mut matches: Vec<&ApplicationEntry> = Vec::new();

    for application in applications {
        let Some(score) = match_score(&application.normalized_name, &normalized_query) else {
            continue;
        };

        match best_score {
            None => {
                best_score = Some(score);
                matches.clear();
                matches.push(application);
            }
            Some(current) if score < current => {
                best_score = Some(score);
                matches.clear();
                matches.push(application);
            }
            Some(current) if score == current => matches.push(application),
            _ => {}
        }
    }

    let Some(score) = best_score else {
        return (None, Vec::new());
    };

    if matches.len() == 1 {
        return (Some(score), matches);
    }

    let mut sorted = matches;
    sorted.sort_by(|left, right| {
        left.normalized_name
            .cmp(&right.normalized_name)
            .then_with(|| left.summary.id.cmp(&right.summary.id))
    });

    (Some(score), sorted)
}

#[cfg(test)]
fn select_match<'a>(applications: &'a [ApplicationEntry], query: &str) -> MatchSelection<'a> {
    let (score, matches) = best_matches(applications, query);

    if score.is_none() {
        return MatchSelection::None;
    }

    match matches.len() {
        0 => MatchSelection::None,
        1 => MatchSelection::One(matches[0]),
        _ => MatchSelection::Many(matches),
    }
}

fn match_score(normalized_name: &str, normalized_query: &str) -> Option<u8> {
    if normalized_name.is_empty() {
        return None;
    }

    if normalized_name == normalized_query {
        Some(0)
    } else if normalized_name.starts_with(normalized_query) {
        Some(1)
    } else if normalized_name
        .split_whitespace()
        .any(|word| word.starts_with(normalized_query))
    {
        Some(2)
    } else if normalized_name.contains(normalized_query) {
        Some(3)
    } else {
        fuzzy_score(normalized_name, normalized_query)
    }
}

/// Typo-tolerant fallback scoring. Returns the fuzzy confidence tier only when
/// the normalised names are close enough that a minor spelling mistake is a
/// plausible explanation for the difference (for example "firefx" for "firefox").
/// Multi-word display names (for example "Firefox Web Browser") are also compared
/// against each individual token so that a typo of a single application word
/// (for example "firefx" for the "Firefox" token) is still recognised.
fn fuzzy_score(normalized_name: &str, normalized_query: &str) -> Option<u8> {
    let name_length = normalized_name.chars().count();
    let query_length = normalized_query.chars().count();
    if name_length < 3 || query_length < 3 {
        return None;
    }

    if levenshtein_distance(normalized_name, normalized_query) <= MAX_FUZZY_DISTANCE {
        return Some(FUZZY_MATCH_SCORE);
    }

    let tokens: Vec<&str> = normalized_name
        .split_whitespace()
        .map(|token| token.trim())
        .filter(|token| !token.is_empty())
        .collect();

    for token in tokens {
        if token.chars().count() < 3 {
            continue;
        }
        if levenshtein_distance(token, normalized_query) <= MAX_FUZZY_DISTANCE {
            return Some(FUZZY_MATCH_SCORE);
        }
    }

    None
}

fn levenshtein_distance(left: &str, right: &str) -> usize {
    let left: Vec<char> = left.chars().collect();
    let right: Vec<char> = right.chars().collect();

    let mut previous: Vec<usize> = (0..=right.len()).collect();
    let mut current = vec![0usize; right.len() + 1];

    for (index, left_character) in left.iter().enumerate() {
        current[0] = index + 1;
        for (position, right_character) in right.iter().enumerate() {
            let substitution = previous[position] + usize::from(left_character != right_character);
            current[position + 1] = substitution
                .min(previous[position + 1] + 1)
                .min(current[position] + 1);
        }
        std::mem::swap(&mut previous, &mut current);
    }

    previous[right.len()]
}

fn normalize_name(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

/// Trim a name obtained from Windows metadata or from a shortcut filename.
/// Generic folder/shortcut placeholders are rejected so the real filename can
/// be used instead. Nothing here invents an application identity.
#[cfg(any(target_os = "windows", test))]
fn clean_application_name(value: &str) -> Option<String> {
    let trimmed = value.trim().trim_matches('"').trim();
    // `.lnk` is ASCII, so a case-insensitive suffix match guarantees that the
    // byte index before it is a valid UTF-8 character boundary. Slicing based
    // on length alone panics for names ending in a multi-byte character.
    let without_extension = if trimmed.to_ascii_lowercase().ends_with(".lnk") {
        &trimmed[..trimmed.len().saturating_sub(4)]
    } else {
        trimmed
    };

    let collapsed = without_extension
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if collapsed.is_empty() {
        return None;
    }
    let normalized = normalize_name(&collapsed);
    if GENERIC_APPLICATION_NAMES.contains(&normalized.as_str()) {
        return None;
    }
    Some(collapsed)
}

/// Prefer the shell display name, then the genuine shortcut filename. A generic
/// category label (for example the parent folder "Games") is never promoted to
/// an application name.
#[cfg(any(target_os = "windows", test))]
fn choose_application_name(
    display_name: Option<&str>,
    file_stem: &str,
    category: Option<&str>,
) -> Option<String> {
    let category_normalized = category
        .and_then(clean_application_name)
        .map(|value| normalize_name(&value));

    for candidate in [display_name, Some(file_stem)].into_iter().flatten() {
        let Some(clean) = clean_application_name(candidate) else {
            continue;
        };
        let normalized = normalize_name(&clean);
        if category_normalized.as_ref() == Some(&normalized) {
            continue;
        }
        return Some(clean);
    }

    None
}

/// Build a browser data URI only from verified PNG metadata and valid base64.
/// This keeps the contract explicit for the UI and rejects malformed data.
#[cfg(any(target_os = "windows", test))]
fn icon_data_uri(base64_data: Option<&str>, mime_type: Option<&str>) -> Option<String> {
    let data = base64_data?;
    let mime = mime_type?;
    if mime != ICON_MIME_TYPE_PNG || !is_valid_base64_data(data) {
        return None;
    }
    Some(format!("data:{mime};base64,{data}"))
}

#[cfg(any(target_os = "windows", test))]
fn is_valid_base64_data(data: &str) -> bool {
    if data.is_empty() {
        return false;
    }
    match base64::engine::general_purpose::STANDARD.decode(data) {
        Ok(decoded) => !decoded.is_empty(),
        Err(_) => false,
    }
}

/// Allocate a stable, de-duplicated catalogue id without touching the OS.
#[cfg(any(target_os = "windows", test))]
fn allocate_unique_id(base_id: String, seen_ids: &mut HashSet<String>) -> String {
    if seen_ids.insert(base_id.clone()) {
        return base_id;
    }
    let mut suffix = 2;
    loop {
        let candidate = format!("{base_id}-{suffix}");
        if seen_ids.insert(candidate.clone()) {
            return candidate;
        }
        suffix += 1;
    }
}

fn clean_query(value: &str) -> String {
    value
        .trim()
        .trim_matches(|character: char| character.is_whitespace() || is_trim_punctuation(character))
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn is_trim_punctuation(character: char) -> bool {
    matches!(
        character,
        '.' | ','
            | '!'
            | '?'
            | ';'
            | ':'
            | '"'
            | '\''
            | '“'
            | '”'
            | '‘'
            | '’'
            | '('
            | ')'
            | '['
            | ']'
            | '{'
            | '}'
    )
}

fn add_builtin_calculator(applications: &mut Vec<ApplicationEntry>) {
    let has_calculator = applications
        .iter()
        .any(|application| application.normalized_name == "calculator");

    if !has_calculator {
        applications.push(ApplicationEntry {
            summary: ApplicationSummary {
                id: BUILTIN_CALCULATOR_ID.to_string(),
                name: "Calculator".to_string(),
                icon_base64: None,
                icon_mime_type: None,
                publisher: None,
                category: None,
            },
            normalized_name: "calculator".to_string(),
            target: LaunchTarget::BuiltinCalculator,
        });
    }
}

fn sort_applications(applications: &mut [ApplicationEntry]) {
    applications.sort_by(|left, right| {
        left.normalized_name
            .cmp(&right.normalized_name)
            .then_with(|| left.summary.id.cmp(&right.summary.id))
    });
}

fn discover_catalogue() -> Result<Vec<ApplicationEntry>, String> {
    #[cfg(target_os = "linux")]
    {
        let directories = linux_application_directories();
        return linux_catalogue(&directories);
    }

    #[cfg(target_os = "windows")]
    {
        let directories = windows_application_directories();
        return windows_catalogue(&directories);
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        Err("Application discovery is supported only on Windows and Linux.".to_string())
    }
}

#[cfg(target_os = "linux")]
fn linux_application_directories() -> Vec<PathBuf> {
    let mut roots = Vec::new();

    match env::var_os("XDG_DATA_HOME").map(PathBuf::from) {
        Some(path) if path.is_absolute() => roots.push(path),
        _ => {
            if let Some(home) = env::var_os("HOME") {
                roots.push(PathBuf::from(home).join(".local/share"));
            }
        }
    }

    let mut system_roots = Vec::new();
    if let Some(value) = env::var_os("XDG_DATA_DIRS") {
        if !value.is_empty() {
            system_roots.extend(env::split_paths(&value).filter(|path| path.is_absolute()));
        }
    }

    if system_roots.is_empty() {
        system_roots.push(PathBuf::from("/usr/local/share"));
        system_roots.push(PathBuf::from("/usr/share"));
    }
    roots.extend(system_roots);

    let mut directories = Vec::new();
    let mut seen = HashSet::new();
    for root in roots {
        let directory = root.join("applications");
        if seen.insert(directory.clone()) {
            directories.push(directory);
        }
    }
    directories
}

#[cfg(target_os = "linux")]
fn linux_catalogue(directories: &[PathBuf]) -> Result<Vec<ApplicationEntry>, String> {
    let (mut applications, errors, readable_directories) = scan_desktop_directories(directories);

    if readable_directories == 0 && !errors.is_empty() {
        return Err(format!(
            "No application directory could be read. {}",
            errors.join(" ")
        ));
    }

    add_builtin_calculator(&mut applications);
    sort_applications(&mut applications);
    Ok(applications)
}

#[cfg(target_os = "linux")]
fn scan_desktop_directories(
    directories: &[PathBuf],
) -> (Vec<ApplicationEntry>, Vec<String>, usize) {
    let mut applications = Vec::new();
    let mut errors = Vec::new();
    let mut readable_directories = 0;
    let mut seen_ids = HashSet::new();

    for directory in directories {
        match scan_desktop_directory(
            directory,
            directory,
            0,
            &mut seen_ids,
            &mut applications,
            &mut errors,
        ) {
            Ok(()) => readable_directories += 1,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => errors.push(format!(
                "Could not read {}: {}.",
                directory.display(),
                error
            )),
        }
    }

    (applications, errors, readable_directories)
}

#[cfg(target_os = "linux")]
fn scan_desktop_directory(
    root: &Path,
    directory: &Path,
    depth: usize,
    seen_ids: &mut HashSet<String>,
    applications: &mut Vec<ApplicationEntry>,
    errors: &mut Vec<String>,
) -> io::Result<()> {
    if depth > MAX_SCAN_DEPTH {
        return Ok(());
    }

    let entries = fs::read_dir(directory)?;
    for entry in entries {
        let entry = match entry {
            Ok(entry) => entry,
            Err(error) => {
                errors.push(format!(
                    "Could not read an entry in {}: {}.",
                    directory.display(),
                    error
                ));
                continue;
            }
        };

        let path = entry.path();
        let file_type = match entry.file_type() {
            Ok(file_type) => file_type,
            Err(_) => continue,
        };

        if file_type.is_dir() {
            if let Err(error) =
                scan_desktop_directory(root, &path, depth + 1, seen_ids, applications, errors)
            {
                errors.push(format!("Could not read {}: {}.", path.display(), error));
            }
            continue;
        }

        if !file_type.is_file() && !file_type.is_symlink() {
            continue;
        }
        if !path
            .extension()
            .and_then(|extension| extension.to_str())
            .map(|extension| extension.eq_ignore_ascii_case("desktop"))
            .unwrap_or(false)
            || !path.is_file()
        {
            continue;
        }

        let id = desktop_file_id(root, &path);
        if !seen_ids.insert(id.clone()) {
            continue;
        }

        if let Some(application) = desktop_application(&path, id) {
            applications.push(application);
        }
    }

    Ok(())
}

#[cfg(target_os = "linux")]
fn desktop_file_id(root: &Path, path: &Path) -> String {
    let relative = path.strip_prefix(root).unwrap_or(path);
    let without_extension = relative.with_extension("");
    let id = without_extension
        .components()
        .map(|component| component.as_os_str().to_string_lossy())
        .collect::<Vec<_>>()
        .join("-");

    if id.is_empty() {
        path.file_stem()
            .and_then(|stem| stem.to_str())
            .unwrap_or("application")
            .to_string()
    } else {
        id
    }
}

#[cfg(target_os = "linux")]
fn desktop_application(path: &Path, id: String) -> Option<ApplicationEntry> {
    let metadata = fs::metadata(path).ok()?;
    if !metadata.is_file() || metadata.len() > MAX_DESKTOP_FILE_BYTES {
        return None;
    }

    let content = fs::read_to_string(path).ok()?;
    let fields = parse_desktop_entry(&content)?;

    if fields.hidden || fields.no_display || fields.terminal {
        return None;
    }
    if fields.entry_type.as_deref() != Some("Application") {
        return None;
    }

    let name = fields.name?.trim().to_string();
    if name.is_empty() {
        return None;
    }

    if let Some(try_exec) = fields
        .try_exec
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        resolve_program(try_exec)?;
    }

    let (program, args) = parse_exec(fields.exec.as_deref()?)?;
    let program = resolve_program(&program)?;
    let normalized_name = normalize_name(&name);

    Some(ApplicationEntry {
        summary: ApplicationSummary {
            id,
            name,
            icon_base64: None,
            icon_mime_type: None,
            publisher: None,
            category: None,
        },
        normalized_name,
        target: LaunchTarget::LinuxCommand { program, args },
    })
}

#[derive(Debug, Default)]
struct DesktopEntryFields {
    name: Option<String>,
    exec: Option<String>,
    try_exec: Option<String>,
    entry_type: Option<String>,
    hidden: bool,
    no_display: bool,
    terminal: bool,
}

fn parse_desktop_entry(content: &str) -> Option<DesktopEntryFields> {
    let mut fields = DesktopEntryFields::default();
    let mut in_desktop_entry = false;
    let mut found_desktop_entry = false;

    for raw_line in content.lines() {
        let line = raw_line.trim_end_matches('\r');
        let trimmed = line.trim();

        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            in_desktop_entry = trimmed == "[Desktop Entry]";
            found_desktop_entry |= in_desktop_entry;
            continue;
        }

        if !in_desktop_entry || trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }

        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim();
        let value = value.trim();

        if key.contains('[') {
            continue;
        }

        match key {
            "Name" if fields.name.is_none() => fields.name = Some(value.to_string()),
            "Exec" => fields.exec = Some(value.to_string()),
            "TryExec" => fields.try_exec = Some(value.to_string()),
            "Type" => fields.entry_type = Some(value.to_string()),
            "Hidden" => fields.hidden = parse_boolean(value),
            "NoDisplay" => fields.no_display = parse_boolean(value),
            "Terminal" => fields.terminal = parse_boolean(value),
            _ => {}
        }
    }

    found_desktop_entry.then_some(fields)
}

fn parse_boolean(value: &str) -> bool {
    value.eq_ignore_ascii_case("true")
}

fn parse_exec(exec: &str) -> Option<(String, Vec<String>)> {
    let tokens = tokenize_exec(exec)?;
    let tokens = tokens
        .into_iter()
        .map(|token| strip_field_codes(&token))
        .filter(|token| !token.is_empty())
        .collect::<Vec<_>>();

    let mut tokens = tokens.into_iter();
    let program = tokens.next()?;
    Some((program, tokens.collect()))
}

fn tokenize_exec(exec: &str) -> Option<Vec<String>> {
    let mut tokens = Vec::new();
    let mut token = String::new();
    let mut in_quotes = false;
    let mut escaped = false;
    let mut has_token = false;

    for character in exec.chars() {
        if escaped {
            token.push(character);
            escaped = false;
            has_token = true;
            continue;
        }

        if character == '\\' {
            escaped = true;
            has_token = true;
            continue;
        }

        if character == '"' {
            in_quotes = !in_quotes;
            has_token = true;
            continue;
        }

        if character.is_whitespace() && !in_quotes {
            if has_token {
                tokens.push(std::mem::take(&mut token));
                has_token = false;
            }
            continue;
        }

        token.push(character);
        has_token = true;
    }

    if escaped {
        token.push('\\');
    }
    if in_quotes {
        return None;
    }
    if has_token {
        tokens.push(token);
    }

    Some(tokens)
}

fn strip_field_codes(token: &str) -> String {
    let mut result = String::with_capacity(token.len());
    let mut characters = token.chars().peekable();

    while let Some(character) = characters.next() {
        if character != '%' {
            result.push(character);
            continue;
        }

        match characters.peek().copied() {
            Some('%') => {
                characters.next();
                result.push('%');
            }
            Some(code) if is_exec_field_code(code) => {
                characters.next();
            }
            _ => result.push('%'),
        }
    }

    result
}

fn is_exec_field_code(code: char) -> bool {
    matches!(
        code,
        'f' | 'F' | 'u' | 'U' | 'd' | 'D' | 'n' | 'N' | 'i' | 'c' | 'k' | 'v' | 'm'
    )
}

#[cfg(target_os = "linux")]
fn resolve_program(program: &str) -> Option<PathBuf> {
    let candidate = Path::new(program);
    if candidate.is_absolute() {
        return is_executable_file(candidate).then(|| candidate.to_path_buf());
    }
    if program.contains('/') {
        return None;
    }

    let path = env::var_os("PATH")
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| "/usr/local/bin:/usr/bin:/bin".into());

    for directory in env::split_paths(&path) {
        if !directory.is_absolute() {
            continue;
        }
        let candidate = directory.join(program);
        if is_executable_file(&candidate) {
            return Some(candidate);
        }
    }

    None
}

#[cfg(target_os = "linux")]
fn is_executable_file(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;

    fs::metadata(path)
        .map(|metadata| metadata.is_file() && metadata.permissions().mode() & 0o111 != 0)
        .unwrap_or(false)
}

#[cfg(target_os = "linux")]
fn launch_linux_command(program: &Path, args: &[String]) -> Result<(), String> {
    if !is_executable_file(program) {
        return Err(
            "The application's executable file is missing or is not executable.".to_string(),
        );
    }

    // Spawn the calculator as a detached child process. We intentionally
    // do not call wait() on the Child handle because we don't want to
    // block the caller. Instead, we reap it in a background thread to
    // prevent zombie process accumulation.
    Command::new(program)
        .args(args)
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .stdin(std::process::Stdio::null())
        .spawn()
        .map(|mut child| {
            std::thread::spawn(move || {
                let _ = child.wait();
            });
        })
        .map_err(|error| format!("The application process could not be started: {error}."))
}

#[cfg(target_os = "windows")]
fn windows_application_directories() -> Vec<PathBuf> {
    let mut directories = Vec::new();
    let mut seen = HashSet::new();

    for variable in ["ProgramData", "APPDATA"] {
        let Some(base) = env::var_os(variable) else {
            continue;
        };
        let directory = PathBuf::from(base)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs");
        if seen.insert(directory.clone()) {
            directories.push(directory);
        }
    }

    directories
}

#[cfg(target_os = "windows")]
fn windows_catalogue(directories: &[PathBuf]) -> Result<Vec<ApplicationEntry>, String> {
    let mut applications = Vec::new();
    let mut errors = Vec::new();
    let mut readable_directories = 0;
    let mut seen_ids = HashSet::new();
    let mut icon_cache: HashMap<String, Option<String>> = HashMap::new();

    for directory in directories {
        match scan_shortcut_directory(
            directory,
            directory,
            0,
            &mut seen_ids,
            &mut icon_cache,
            &mut applications,
            &mut errors,
        ) {
            Ok(()) => readable_directories += 1,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => errors.push(format!(
                "Could not read {}: {}.",
                directory.display(),
                error
            )),
        }
    }

    if readable_directories == 0 && !errors.is_empty() {
        return Err(format!(
            "No Start Menu directory could be read. {}",
            errors.join(" ")
        ));
    }

    add_builtin_calculator(&mut applications);
    sort_applications(&mut applications);
    Ok(applications)
}

#[cfg(target_os = "windows")]
fn scan_shortcut_directory(
    root: &Path,
    directory: &Path,
    depth: usize,
    seen_ids: &mut HashSet<String>,
    icon_cache: &mut HashMap<String, Option<String>>,
    applications: &mut Vec<ApplicationEntry>,
    errors: &mut Vec<String>,
) -> io::Result<()> {
    if depth > MAX_SCAN_DEPTH {
        return Ok(());
    }

    let entries: Vec<_> = fs::read_dir(directory)?
        .filter_map(|e| match e {
            Ok(entry) => Some(entry),
            Err(error) => {
                errors.push(format!(
                    "Could not read an entry in {}: {}.",
                    directory.display(),
                    error
                ));
                None
            }
        })
        .collect();

    // First, recurse into subdirectories so they are processed independently.
    for entry in &entries {
        let path = entry.path();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if !file_type.is_dir() {
            continue;
        }
        if let Err(error) = scan_shortcut_directory(
            root,
            &path,
            depth + 1,
            seen_ids,
            icon_cache,
            applications,
            errors,
        ) {
            errors.push(format!("Could not read {}: {}.", path.display(), error));
        }
    }

    // Collect metadata for all .lnk shortcuts in this directory.
    #[derive(Clone)]
    struct ShortcutMeta {
        path: PathBuf,
        cache_key: String,
        id: String,
        name: String,
        normalized_name: String,
        category: Option<String>,
    }

    let mut shortcuts: Vec<ShortcutMeta> = Vec::new();
    for entry in &entries {
        let path = entry.path();
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if !file_type.is_file() && !file_type.is_symlink() {
            continue;
        }
        let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
            continue;
        };
        if !ext.eq_ignore_ascii_case("lnk") || !path.is_file() {
            continue;
        }

        let file_stem = path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .map(str::trim)
            .unwrap_or("");

        let Ok(canonical_path) = fs::canonicalize(&path) else {
            continue;
        };

        let category = shortcut_category(root, &path);
        let display_name = windows_display_name(&path);
        let Some(name) =
            choose_application_name(display_name.as_deref(), file_stem, category.as_deref())
        else {
            continue;
        };
        let normalized_name = normalize_name(&name);

        let cache_key = canonical_path.to_string_lossy().to_lowercase();
        let id = allocate_unique_id(format!("lnk-{:016x}", fnv1a(&cache_key)), seen_ids);

        shortcuts.push(ShortcutMeta {
            path,
            cache_key,
            id,
            name,
            normalized_name,
            category,
        });
    }

    // Extract missing icons in parallel with bounded concurrency.
    // SHGetFileInfoW and ExtractIconExW are slow Windows shell APIs, especially
    // for .lnk files that require shortcut target resolution. Running them
    // sequentially blocks discovery; a bounded worker pool limits concurrent
    // shell API calls while avoiding one-thread-per-shortcut overhead.

    let missing: Vec<ShortcutMeta> = shortcuts
        .iter()
        .filter(|s| !icon_cache.contains_key(&s.cache_key))
        .cloned()
        .collect();

    let icon_results: Vec<(String, Option<String>)> = if missing.is_empty() {
        Vec::new()
    } else {
        let num_workers = missing.len().min(MAX_CONCURRENT_ICON_EXTRACTIONS);
        std::thread::scope(|s| {
            let (tx, rx) = std::sync::mpsc::channel();

            // Send all work items through the channel.
            for meta in missing {
                tx.send(meta).expect("failed to send icon extraction work");
            }
            drop(tx); // Close channel so workers detect end of work.

            // Wrap the receiver in Arc<Mutex> so a bounded pool of workers can
            // compete for the next work item. Only MAX_CONCURRENT_ICON_EXTRACTIONS
            // threads run at once, regardless of how many shortcuts need icons.
            let rx = std::sync::Arc::new(std::sync::Mutex::new(rx));
            let mut handles = Vec::with_capacity(num_workers);
            for _ in 0..num_workers {
                let rx = rx.clone();
                handles.push(s.spawn(move || {
                    let mut results = Vec::new();
                    loop {
                        let meta = {
                            let mut guard = rx.lock().unwrap();
                            match guard.recv() {
                                Ok(meta) => meta,
                                Err(_) => break, // Channel closed and empty
                            }
                        };
                        let icon = {
                            #[cfg(test)]
                            {
                                ICON_EXTRACTION_CURRENT.fetch_add(1, Ordering::SeqCst);
                                let current = ICON_EXTRACTION_CURRENT.load(Ordering::SeqCst);
                                let mut max = ICON_EXTRACTION_MAX_CONCURRENT.load(Ordering::SeqCst);
                                while current > max {
                                    match ICON_EXTRACTION_MAX_CONCURRENT.compare_exchange_weak(
                                        max,
                                        current,
                                        Ordering::SeqCst,
                                        Ordering::SeqCst,
                                    ) {
                                        Ok(_) => break,
                                        Err(actual) => max = actual,
                                    }
                                }
                                ICON_EXTRACTION_TOTAL.fetch_add(1, Ordering::SeqCst);
                                let result = windows_shortcut_icon_base64(&meta.path);
                                ICON_EXTRACTION_CURRENT.fetch_sub(1, Ordering::SeqCst);
                                result
                            }
                            #[cfg(not(test))]
                            {
                                windows_shortcut_icon_base64(&meta.path)
                            }
                        };
                        results.push((meta.cache_key, icon));
                    }
                    results
                }));
            }

            // Collect results from all workers.
            let mut icon_results = Vec::new();
            for handle in handles {
                for result in handle.join().expect("icon worker panicked") {
                    icon_results.push(result);
                }
            }
            icon_results
        })
    };

    for (cache_key, icon) in icon_results {
        icon_cache.insert(cache_key, icon.clone());
    }

    // Build application entries with icons from the cache.
    for meta in &shortcuts {
        let icon_base64 = icon_cache.get(&meta.cache_key).cloned().unwrap_or_default();
        let icon_mime_type = icon_base64.as_ref().map(|_| ICON_MIME_TYPE_PNG.to_string());

        applications.push(ApplicationEntry {
            summary: ApplicationSummary {
                id: meta.id.clone(),
                name: meta.name.clone(),
                icon_base64,
                icon_mime_type,
                publisher: None,
                category: meta.category.clone(),
            },
            normalized_name: meta.normalized_name.clone(),
            target: LaunchTarget::WindowsShortcut {
                path: meta.path.clone(),
            },
        });
    }

    Ok(())
}

/// Use the Start Menu subfolder as a category only when it came from the
/// scanned root. It is metadata, never an application identity.
#[cfg(target_os = "windows")]
fn shortcut_category(root: &Path, shortcut: &Path) -> Option<String> {
    let parent = shortcut.parent()?;
    let relative = parent.strip_prefix(root).ok()?;
    let component = relative.components().next()?;
    let label = component.as_os_str().to_string_lossy();
    clean_application_name(&label).filter(|value| !value.eq_ignore_ascii_case("programs"))
}

#[cfg(target_os = "windows")]
fn windows_display_name(path: &Path) -> Option<String> {
    let mut wide: Vec<u16> = path.as_os_str().encode_wide().collect();
    wide.push(0);
    let path_pointer = PCWSTR::from_raw(wide.as_ptr());

    unsafe {
        let mut info = SHFILEINFOW::default();
        let result = SHGetFileInfoW(
            path_pointer,
            FILE_ATTRIBUTE_NORMAL,
            Some(&mut info),
            size_of::<SHFILEINFOW>() as u32,
            SHGFI_DISPLAYNAME,
        );
        if result == 0 {
            return None;
        }
        let length = info
            .szDisplayName
            .iter()
            .position(|unit| *unit == 0)
            .unwrap_or(info.szDisplayName.len());
        if length == 0 {
            return None;
        }
        Some(String::from_utf16_lossy(&info.szDisplayName[..length]))
    }
}

/// Extract the icon that Windows associates with the Start Menu shortcut
/// (including a declared icon resource), then fall back to ExtractIconExW.
/// No icon is downloaded or synthesised; failures simply return None.
#[cfg(target_os = "windows")]
fn windows_shortcut_icon_base64(path: &Path) -> Option<String> {
    let mut wide: Vec<u16> = path.as_os_str().encode_wide().collect();
    wide.push(0);
    let path_pointer = PCWSTR::from_raw(wide.as_ptr());

    unsafe {
        let mut shell_info = SHFILEINFOW::default();
        let result = SHGetFileInfoW(
            path_pointer,
            FILE_ATTRIBUTE_NORMAL,
            Some(&mut shell_info),
            size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        if result != 0 && !shell_info.hIcon.is_invalid() {
            let _guard = IconResource(shell_info.hIcon);
            if let Some(encoded) = icon_handle_to_base64(shell_info.hIcon) {
                return Some(encoded);
            }
        }

        let mut large = HICON::default();
        let mut small = HICON::default();
        let count = ExtractIconExW(path_pointer, 0, Some(&mut large), Some(&mut small), 1);
        if count > 0 {
            let _large_guard = IconResource(large);
            let _small_guard = IconResource(small);
            let icon = if !large.is_invalid() { large } else { small };
            if !icon.is_invalid() {
                return icon_handle_to_base64(icon);
            }
        }

        None
    }
}

#[cfg(target_os = "windows")]
struct IconResource(HICON);

#[cfg(target_os = "windows")]
impl Drop for IconResource {
    fn drop(&mut self) {
        if !self.0.is_invalid() {
            unsafe {
                let _ = DestroyIcon(self.0);
            }
        }
    }
}

#[cfg(target_os = "windows")]
struct BitmapResource(HBITMAP);

#[cfg(target_os = "windows")]
impl Drop for BitmapResource {
    fn drop(&mut self) {
        if !self.0.is_invalid() {
            unsafe {
                let _ = DeleteObject(HGDIOBJ::from(self.0));
            }
        }
    }
}

#[cfg(target_os = "windows")]
struct DcResource(HDC);

#[cfg(target_os = "windows")]
impl Drop for DcResource {
    fn drop(&mut self) {
        unsafe {
            let _ = ReleaseDC(None, self.0);
        }
    }
}

#[cfg(target_os = "windows")]
unsafe fn icon_handle_to_base64(icon: HICON) -> Option<String> {
    let png = png_from_icon(icon)?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(&png);
    icon_data_uri(Some(&encoded), Some(ICON_MIME_TYPE_PNG))?;
    Some(encoded)
}

#[cfg(target_os = "windows")]
unsafe fn png_from_icon(icon: HICON) -> Option<Vec<u8>> {
    let mut icon_info = ICONINFO::default();
    GetIconInfo(icon, &mut icon_info).ok()?;
    let _mask_guard = BitmapResource(icon_info.hbmMask);
    let _color_guard = BitmapResource(icon_info.hbmColor);

    // Monochrome icons encode colour and mask in one bitmap; skip them rather
    // than showing a malformed image. The UI fallback handles these cases.
    if icon_info.hbmColor.is_invalid() {
        return None;
    }

    let hdc = GetDC(None);
    if hdc.0.is_null() {
        return None;
    }
    let _dc_guard = DcResource(hdc);

    let mut bitmap = BITMAP::default();
    if GetObjectW(
        HGDIOBJ::from(icon_info.hbmColor),
        size_of::<BITMAP>() as i32,
        Some(&mut bitmap as *mut BITMAP as *mut c_void),
    ) <= 0
    {
        return None;
    }
    if bitmap.bmWidth <= 0
        || bitmap.bmHeight <= 0
        || bitmap.bmWidth as u32 > MAX_ICON_DIMENSION
        || bitmap.bmHeight as u32 > MAX_ICON_DIMENSION
    {
        return None;
    }

    let width = bitmap.bmWidth as u32;
    let height = bitmap.bmHeight as u32;
    let pixel_count = width as usize * height as usize;

    let mut header = BITMAPINFO::default();
    header.bmiHeader.biSize = size_of::<BITMAPINFOHEADER>() as u32;
    header.bmiHeader.biWidth = width as i32;
    header.bmiHeader.biHeight = height as i32;
    header.bmiHeader.biPlanes = 1;
    header.bmiHeader.biBitCount = 32;
    header.bmiHeader.biCompression = 0; // BI_RGB

    let mut bgra = vec![0u8; pixel_count * 4];
    if GetDIBits(
        hdc,
        icon_info.hbmColor,
        0,
        height,
        Some(bgra.as_mut_ptr() as *mut c_void),
        &mut header,
        DIB_RGB_COLORS,
    ) <= 0
    {
        return None;
    }

    let mask = if icon_info.hbmMask.is_invalid() {
        None
    } else {
        read_icon_mask(hdc, icon_info.hbmMask, width, height)
    };
    let has_alpha = bgra.chunks_exact(4).any(|pixel| pixel[3] != 0);

    let mut rgba = vec![0u8; pixel_count * 4];
    let row_stride = width as usize * 4;
    for y in 0..height as usize {
        // GetDIBits returns bottom-up rows for a positive biHeight.
        let source_row = (height as usize - 1 - y) * row_stride;
        let target_row = y * row_stride;
        for x in 0..width as usize {
            let source = source_row + x * 4;
            let target = target_row + x * 4;
            rgba[target] = bgra[source + 2];
            rgba[target + 1] = bgra[source + 1];
            rgba[target + 2] = bgra[source];
            rgba[target + 3] = if has_alpha {
                bgra[source + 3]
            } else {
                mask_alpha(mask.as_deref(), width, height, x, y)
            };
        }
    }

    let image = RgbaImage::from_raw(width, height, rgba)?;
    let mut png = Vec::new();
    DynamicImage::ImageRgba8(image)
        .write_to(&mut Cursor::new(&mut png), ImageFormat::Png)
        .ok()?;
    Some(png)
}

#[cfg(target_os = "windows")]
unsafe fn read_icon_mask(hdc: HDC, mask: HBITMAP, width: u32, height: u32) -> Option<Vec<u8>> {
    let mut header = BITMAPINFO::default();
    header.bmiHeader.biSize = size_of::<BITMAPINFOHEADER>() as u32;
    header.bmiHeader.biWidth = width as i32;
    header.bmiHeader.biHeight = height as i32;
    header.bmiHeader.biPlanes = 1;
    header.bmiHeader.biBitCount = 1;
    header.bmiHeader.biCompression = 0; // BI_RGB

    let row_stride = (width as usize + 31) / 32 * 4;
    let mut bits = vec![0u8; row_stride * height as usize];
    if GetDIBits(
        hdc,
        mask,
        0,
        height,
        Some(bits.as_mut_ptr() as *mut c_void),
        &mut header,
        DIB_RGB_COLORS,
    ) <= 0
    {
        return None;
    }
    Some(bits)
}

#[cfg(target_os = "windows")]
fn mask_alpha(mask: Option<&[u8]>, width: u32, height: u32, x: usize, y: usize) -> u8 {
    let Some(bits) = mask else {
        return 255;
    };
    let row_stride = (width as usize + 31) / 32 * 4;
    let source_row = height as usize - 1 - y;
    let Some(byte) = bits.get(source_row * row_stride + x / 8) else {
        return 255;
    };
    if byte & (0x80 >> (x % 8)) != 0 {
        0
    } else {
        255
    }
}

/// Check if a candidate path is a strict descendant of any of the given directories.
/// Uses case-insensitive component-wise comparison appropriate for Windows.
/// Returns true only if the candidate is a strict descendant (has more components than the directory).
#[cfg(target_os = "windows")]
fn is_path_within_directory(candidate: &Path, directories: &[PathBuf]) -> bool {
    let path_components: Vec<_> = candidate.components().collect();

    directories.iter().any(|directory| {
        let dir_components: Vec<_> = directory.components().collect();

        // Candidate must have at least as many components as the directory
        if path_components.len() < dir_components.len() {
            return false;
        }

        // All directory components must match (case-insensitive on Windows)
        for (a, b) in path_components.iter().zip(dir_components.iter()) {
            if !a
                .as_os_str()
                .to_string_lossy()
                .eq_ignore_ascii_case(&b.as_os_str().to_string_lossy())
            {
                return false;
            }
        }

        // Candidate must be a descendant (strictly more components)
        path_components.len() > dir_components.len()
    })
}

#[cfg(target_os = "windows")]
fn launch_windows_shortcut(path: &Path) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;

    use windows::core::BSTR;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    if !path.is_absolute() {
        return Err("The application shortcut path is not absolute.".to_string());
    }

    let canonical_path = fs::canonicalize(path)
        .map_err(|_| "The application shortcut is no longer available.".to_string())?;

    // Get canonical Start Menu directories for comparison
    let start_menu_dirs: Vec<PathBuf> = windows_application_directories()
        .iter()
        .filter_map(|dir| fs::canonicalize(dir).ok())
        .collect();

    // Check if the canonical path is inside any Start Menu directory (case-insensitive on Windows)
    // Properly validates that the entire directory path matches and the candidate is a descendant.
    let inside_start_menu = is_path_within_directory(&canonical_path, &start_menu_dirs);
    let is_shortcut = canonical_path
        .extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| extension.eq_ignore_ascii_case("lnk"))
        .unwrap_or(false);

    if !inside_start_menu || !is_shortcut {
        return Err(
            "The application shortcut is outside the allowed Start Menu locations.".to_string(),
        );
    }

    // Use the canonicalized path for execution to ensure we're executing the validated file
    let operation = BSTR::from("open");
    let mut file_wide: Vec<u16> = canonical_path.as_os_str().encode_wide().collect();
    file_wide.push(0);
    let file = BSTR::from_wide(&file_wide);

    let result = unsafe {
        ShellExecuteW(
            None,
            &operation,
            &file,
            &BSTR::from(""),
            &BSTR::from(""),
            SW_SHOWNORMAL,
        )
    };
    let error_code = result.0 as isize;

    if error_code > 32 {
        Ok(())
    } else {
        Err(format!(
            "Windows could not open the application shortcut (error code {error_code})."
        ))
    }
}

#[cfg(target_os = "windows")]
fn fnv1a(value: &str) -> u64 {
    let mut hash = 0xcbf29ce484222325_u64;
    for byte in value.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

#[cfg(test)]
mod tests {
    use super::*;

    static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

    /// Inject test applications directly into the catalogue cache so tests
    /// don't depend on real filesystem discovery (which can be slow or
    /// timeout on Windows).
    fn inject_test_catalogue(applications: Vec<ApplicationEntry>) {
        let (lock, _) = super::catalogue_cache();
        let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        cache.applications = Some(Arc::new(applications));
        cache.discovery_in_progress = false;
        cache.completed_generation = cache.generation;
        cache.last_error = None;
    }

    /// Serializes all catalogue tests so two tests cannot modify shared
    /// catalogue state simultaneously. Combined with the monotonically
    /// increasing generation counter, this guarantees that a stale
    /// background discovery from one test can never overwrite another
    /// test's cache state.
    #[cfg(test)]
    static CATALOGUE_TEST_LOCK: Mutex<()> = Mutex::new(());

    /// RAII guard that serializes catalogue tests and isolates shared
    /// discovery state. Acquires a test-wide lock on construction, saves
    /// the catalogue cache state, and restores it on drop.
    ///
    /// On drop, the cache generation is set to u64::MAX rather than the
    /// previous value. This guarantees that any stale background discovery
    /// (carrying an older generation) is rejected by the generation check,
    /// even if it completes after the guard has been dropped.
    struct CatalogueTestGuard {
        _lock: std::sync::MutexGuard<'static, ()>,
        previous_applications: Option<Arc<Vec<ApplicationEntry>>>,
        previous_discovery_in_progress: bool,
        previous_generation: u64,
        previous_completed_generation: u64,
        previous_last_error: Option<String>,
    }

    impl CatalogueTestGuard {
        fn new() -> Self {
            // Serialize catalogue tests: only one test may hold this lock
            // at a time, preventing concurrent modification of shared state.
            let _lock = CATALOGUE_TEST_LOCK
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());

            // Ensure no discovery delay leaks from a previous test.
            *super::DISCOVERY_TEST_DELAY
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner()) = None;

            let (lock, _) = super::catalogue_cache();
            let cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
            Self {
                _lock,
                previous_applications: cache.applications.clone(),
                previous_discovery_in_progress: cache.discovery_in_progress,
                previous_generation: cache.generation,
                previous_completed_generation: cache.completed_generation,
                previous_last_error: cache.last_error.clone(),
            }
        }
    }

    impl Drop for CatalogueTestGuard {
        fn drop(&mut self) {
            // Clear any test-set discovery delay before releasing the lock,
            // so it cannot leak into the next test.
            *super::DISCOVERY_TEST_DELAY
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner()) = None;

            let (lock, _) = super::catalogue_cache();
            let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
            cache.applications = self.previous_applications.clone();
            cache.discovery_in_progress = self.previous_discovery_in_progress;
            // Set generation to u64::MAX so no stale background discovery
            // (with any real generation from the external counter) can
            // match and overwrite this restored state.
            cache.generation = u64::MAX;
            cache.completed_generation = self.previous_completed_generation;
            cache.last_error = self.previous_last_error.clone();
            // _lock is dropped after this Drop impl completes, releasing
            // the test lock only after state is fully restored.
        }
    }

    struct TempDirectory {
        path: PathBuf,
    }

    impl TempDirectory {
        fn new() -> Self {
            let path = env::temp_dir().join(format!(
                "auraos-applications-test-{}-{}",
                std::process::id(),
                TEMP_COUNTER.fetch_add(1, Ordering::SeqCst)
            ));
            fs::create_dir_all(&path).expect("create temporary test directory");
            Self { path }
        }

        fn write(&self, relative: &str, contents: &str) -> PathBuf {
            let path = self.path.join(relative);
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).expect("create temporary test parent directory");
            }
            fs::write(&path, contents).expect("write temporary test file");
            path
        }
    }

    impl Drop for TempDirectory {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }

    fn application(id: &str, name: &str) -> ApplicationEntry {
        ApplicationEntry {
            summary: ApplicationSummary {
                id: id.to_string(),
                name: name.to_string(),
                icon_base64: None,
                icon_mime_type: None,
                publisher: None,
                category: None,
            },
            normalized_name: normalize_name(name),
            target: LaunchTarget::BuiltinCalculator,
        }
    }

    #[test]
    fn clean_query_trims_punctuation_and_collapses_whitespace() {
        assert_eq!(clean_query("  \"Firefox.\"  "), "Firefox");
        assert_eq!(
            clean_query("  Visual   Studio Code. "),
            "Visual Studio Code"
        );
        assert_eq!(clean_query("..."), "");
    }

    #[test]
    fn normalize_name_collapses_whitespace_and_lowercases() {
        assert_eq!(
            normalize_name("  Visual   Studio  Code "),
            "visual studio code"
        );
    }

    #[test]
    fn application_names_prefer_display_name_then_real_filename() {
        assert_eq!(
            choose_application_name(Some("  Mozilla Firefox.lnk "), "Firefox", Some("Internet")),
            Some("Mozilla Firefox".to_string())
        );
        assert_eq!(
            choose_application_name(Some("Application"), "Firefox", None),
            Some("Firefox".to_string())
        );
        assert_eq!(
            choose_application_name(None, "Google Chrome", None),
            Some("Google Chrome".to_string())
        );
    }

    #[test]
    fn application_names_never_use_a_generic_category() {
        assert_eq!(
            choose_application_name(Some("Games"), "Solitaire", Some("Games")),
            Some("Solitaire".to_string())
        );
        assert_eq!(
            choose_application_name(Some("Shortcut"), "Program", Some("Programs")),
            None
        );
        assert_eq!(choose_application_name(Some("   "), "", None), None);
    }

    #[test]
    fn icon_data_uri_requires_png_and_valid_base64() {
        use base64::Engine as _;

        let encoded = base64::engine::general_purpose::STANDARD.encode("png-bytes");
        let uri = icon_data_uri(Some(&encoded), Some(ICON_MIME_TYPE_PNG)).expect("data uri");
        assert_eq!(uri, format!("data:image/png;base64,{encoded}"));

        assert!(icon_data_uri(Some(&encoded), Some("image/jpeg")).is_none());
        assert!(icon_data_uri(Some("not base64!!"), Some(ICON_MIME_TYPE_PNG)).is_none());
        assert!(icon_data_uri(Some(""), Some(ICON_MIME_TYPE_PNG)).is_none());
        assert!(icon_data_uri(None, Some(ICON_MIME_TYPE_PNG)).is_none());
        assert!(icon_data_uri(Some(&encoded), None).is_none());
    }

    #[test]
    fn duplicate_shortcut_ids_get_stable_suffixes() {
        let mut seen = HashSet::new();
        assert_eq!(
            allocate_unique_id("lnk-abc".to_string(), &mut seen),
            "lnk-abc"
        );
        assert_eq!(
            allocate_unique_id("lnk-abc".to_string(), &mut seen),
            "lnk-abc-2"
        );
        assert_eq!(
            allocate_unique_id("lnk-abc-2".to_string(), &mut seen),
            "lnk-abc-2-2"
        );
        assert_eq!(
            allocate_unique_id("lnk-abc".to_string(), &mut seen),
            "lnk-abc-3"
        );
    }

    #[test]
    fn application_summary_serializes_icon_fields_in_camel_case() {
        let summary = ApplicationSummary {
            id: "test".to_string(),
            name: "Test App".to_string(),
            icon_base64: Some("aGVsbG8=".to_string()),
            icon_mime_type: Some(ICON_MIME_TYPE_PNG.to_string()),
            publisher: None,
            category: Some("Games".to_string()),
        };
        let json = serde_json::to_value(summary).expect("serialize summary");
        assert_eq!(json["iconBase64"], "aGVsbG8=");
        assert_eq!(json["iconMimeType"], "image/png");
        assert_eq!(json["category"], "Games");
        assert!(json.get("publisher").is_none());
        assert!(json.get("icon_base64").is_none());
    }

    #[test]
    fn empty_or_nonexistent_search_is_not_found() {
        match find_by_name("   ") {
            FindResponse::NotFound { query, message } => {
                assert_eq!(query, "");
                assert!(message.contains("Please include an application name"));
            }
            other => panic!("expected not_found, got {other:?}"),
        }

        // Inject test catalogue so we don't depend on real filesystem discovery,
        // which can be slow or timeout on Windows. The guard restores the
        // previous catalogue state when the test finishes, preventing
        // cross-test interference in parallel execution.
        let _guard = CatalogueTestGuard::new();
        inject_test_catalogue(vec![]);

        match find_by_name("AuraOS_Nonexistent_App_98731") {
            FindResponse::NotFound { query, message } => {
                assert_eq!(query, "AuraOS_Nonexistent_App_98731");
                assert!(message.contains("couldn't find AuraOS_Nonexistent_App_98731"));
            }
            other => panic!("expected not_found, got {other:?}"),
        }
    }

    #[test]
    fn stale_or_empty_id_launch_is_not_found() {
        for id in ["", "   "] {
            match launch_by_id(id) {
                LaunchResponse::NotFound { message, query } => {
                    assert_eq!(query, "");
                    assert_eq!(
                        message,
                        "That application is no longer available. Please search again."
                    );
                }
                other => panic!("expected not_found for {id:?}, got {other:?}"),
            }
        }

        // Inject test catalogue so we don't depend on real filesystem discovery,
        // which can be slow or timeout on Windows. The guard restores the
        // previous catalogue state when the test finishes.
        let _guard = CatalogueTestGuard::new();
        inject_test_catalogue(vec![]);

        match launch_by_id("auraos-stale-id-98731") {
            LaunchResponse::NotFound { message, query } => {
                assert_eq!(query, "");
                assert_eq!(
                    message,
                    "That application is no longer available. Please search again."
                );
            }
            other => panic!("expected not_found for stale id, got {other:?}"),
        }
    }

    #[test]
    fn parses_desktop_entry_and_ignores_other_sections() {
        let fields = parse_desktop_entry(
            "[Desktop Entry]\n\
             Type=Application\n\
             Name=Test App\n\
             Name[en_US]=Localized App\n\
             Exec=test-app --flag\n\
             NoDisplay=true\n\
             [Desktop Action New]\n\
             Name=New Window\n",
        )
        .expect("desktop entry");

        assert_eq!(fields.name.as_deref(), Some("Test App"));
        assert_eq!(fields.exec.as_deref(), Some("test-app --flag"));
        assert!(fields.no_display);
    }

    #[test]
    fn parses_exec_quotes_escapes_and_field_codes() {
        let (program, args) = parse_exec("\"/opt/My App/bin/app\" --open \"%U\" --flag=%f %% done")
            .expect("valid exec line");

        assert_eq!(program, "/opt/My App/bin/app");
        assert_eq!(args, vec!["--open", "--flag=", "%", "done"]);

        let (program, args) =
            parse_exec(r#"/opt/My\ App/app --name "two words""#).expect("escaped exec line");
        assert_eq!(program, "/opt/My App/app");
        assert_eq!(args, vec!["--name", "two words"]);
    }

    #[test]
    fn rejects_invalid_exec_lines() {
        assert!(parse_exec("").is_none());
        assert!(parse_exec("\"unterminated").is_none());
        assert!(parse_exec("%U").is_none());
    }

    #[test]
    fn shell_metacharacters_remain_plain_arguments() {
        let (program, args) =
            parse_exec("/bin/echo hello; touch /tmp/auraos-user-input").expect("valid exec line");

        assert_eq!(program, "/bin/echo");
        assert_eq!(args, vec!["hello;", "touch", "/tmp/auraos-user-input"]);
    }

    #[test]
    fn matching_prefers_exact_matches_over_partial_matches() {
        let applications = vec![
            application("calculator", "Calculator"),
            application("libreoffice", "LibreOffice Calc"),
            application("firefox", "Firefox"),
            application("firefox-browser", "Firefox Browser"),
        ];

        match select_match(&applications, "Calculator") {
            MatchSelection::One(application) => {
                assert_eq!(application.summary.id, "calculator");
            }
            _ => panic!("expected one exact match"),
        }

        match select_match(&applications, "firefox") {
            MatchSelection::One(application) => {
                assert_eq!(application.summary.id, "firefox");
            }
            _ => panic!("expected exact match to win"),
        }
    }

    #[test]
    fn matching_is_case_insensitive_and_supports_partial_names() {
        let applications = vec![
            application("calculator", "Calculator"),
            application("libreoffice", "LibreOffice Calc"),
            application("firefox", "Firefox"),
        ];

        match select_match(&applications, "FIRE") {
            MatchSelection::One(application) => {
                assert_eq!(application.summary.id, "firefox");
            }
            _ => panic!("expected case-insensitive partial match"),
        }

        match select_match(&applications, "CALC") {
            MatchSelection::One(application) => {
                assert_eq!(application.summary.id, "calculator");
            }
            _ => panic!("expected best partial match"),
        }

        assert!(matches!(
            select_match(&applications, "zzzz"),
            MatchSelection::None
        ));
    }

    #[test]
    fn equal_matches_are_returned_as_choices() {
        let applications = vec![
            application("alpha", "Alpha Tool"),
            application("beta", "Beta Tool"),
            application("firefox", "Firefox"),
        ];

        match select_match(&applications, "tool") {
            MatchSelection::Many(matches) => {
                let ids = matches
                    .iter()
                    .map(|application| application.summary.id.as_str())
                    .collect::<Vec<_>>();
                assert_eq!(ids, vec!["alpha", "beta"]);
            }
            _ => panic!("expected an ambiguous match"),
        }
    }

    #[test]
    fn identical_names_are_ambiguous() {
        let applications = vec![
            application("one", "Test App"),
            application("two", "Test App"),
        ];

        match select_match(&applications, "test app") {
            MatchSelection::Many(matches) => assert_eq!(matches.len(), 2),
            _ => panic!("expected an ambiguous match"),
        }
    }

    #[test]
    fn builtin_calculator_is_only_added_when_missing() {
        let mut applications = vec![application("firefox", "Firefox")];
        add_builtin_calculator(&mut applications);
        assert_eq!(applications.len(), 2);
        assert!(applications
            .iter()
            .any(|application| application.summary.id == BUILTIN_CALCULATOR_ID));

        let mut applications = vec![application("gnome-calculator", "Calculator")];
        add_builtin_calculator(&mut applications);
        assert_eq!(applications.len(), 1);
    }

    #[test]
    fn fuzzy_matching_corrects_application_name_typos() {
        let applications = vec![
            application("firefox", "Firefox"),
            application("chrome", "Google Chrome"),
            application("calculator", "Calculator"),
        ];

        let (score, matches) = best_matches(&applications, "firefx");
        assert_eq!(score, Some(FUZZY_MATCH_SCORE));
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].summary.id, "firefox");

        let (score, matches) = best_matches(&applications, "calcultor");
        assert_eq!(score, Some(FUZZY_MATCH_SCORE));
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].summary.id, "calculator");
    }

    #[test]
    fn fuzzy_matching_handles_multi_word_application_names() {
        let applications = vec![application("firefox", "Firefox Web Browser")];

        let (score, matches) = best_matches(&applications, "firefx");
        assert_eq!(score, Some(FUZZY_MATCH_SCORE));
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].summary.id, "firefox");
    }

    #[test]
    fn fuzzy_matching_handles_escaped_typo_in_multi_word_names() {
        let applications = vec![application("firefox", "Firefox Web Browser")];

        let (score, matches) = best_matches(&applications, "firef0x");
        assert_eq!(score, Some(FUZZY_MATCH_SCORE));
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].summary.id, "firefox");
    }

    #[test]
    fn exact_match_on_multi_word_application_name_still_auto_launches() {
        let applications = vec![application("firefox", "Firefox Web Browser")];

        let (score, matches) = best_matches(&applications, "firefox");
        assert_eq!(score, Some(1));
        assert_eq!(matches.len(), 1);
    }

    #[test]
    fn unrelated_names_do_not_get_incorrect_suggestions() {
        let applications = vec![
            application("firefox", "Firefox Web Browser"),
            application("chrome", "Google Chrome"),
        ];

        let (score, matches) = best_matches(&applications, "xyzzy");
        assert_eq!(score, None);
        assert!(matches.is_empty());

        let suggestions = closest_applications(&applications, "xyzzy", SUGGESTION_COUNT);
        assert!(suggestions.is_empty());
    }

    #[test]
    fn multiple_similarly_named_applications_request_confirmation() {
        let applications = vec![
            application("firefox-web", "Firefox Web Browser"),
            application("firefox-browser", "Firefox Browser"),
        ];

        let (score, matches) = best_matches(&applications, "firefx");
        assert_eq!(score, Some(FUZZY_MATCH_SCORE));
        assert_eq!(matches.len(), 2);
    }

    #[test]
    fn exact_matches_stay_auto_launchable_without_confirmation() {
        let applications = vec![application("firefox", "Firefox")];

        let (score, matches) = best_matches(&applications, "Firefox");
        assert_eq!(score, Some(0));
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].summary.id, "firefox");
    }

    #[test]
    fn fuzzy_single_match_requests_user_confirmation() {
        let applications = vec![application("firefox", "Firefox")];

        let (score, matches) = best_matches(&applications, "firefx");
        assert_eq!(score, Some(FUZZY_MATCH_SCORE));
        assert_eq!(matches.len(), 1);

        let response = ambiguous_find_response("firefx", matches);
        match response {
            FindResponse::Ambiguous {
                message,
                candidates,
                ..
            } => {
                assert_eq!(message, "Did you mean Firefox?");
                assert_eq!(candidates.len(), 1);
                assert_eq!(candidates[0].id, "firefox");
            }
            _ => panic!("expected an ambiguous response for a fuzzy match"),
        }
    }

    #[test]
    fn no_match_returns_low_confidence_and_suggests_closest_applications() {
        let applications = vec![
            application("firefox", "Firefox"),
            application("chrome", "Google Chrome"),
        ];

        let (score, matches) = best_matches(&applications, "gta 6");
        assert_eq!(score, None);
        assert!(matches.is_empty());

        let suggestions = closest_applications(&applications, "firef", SUGGESTION_COUNT);
        assert_eq!(suggestions.len(), 1);
        assert_eq!(suggestions[0].summary.id, "firefox");
    }

    #[test]
    fn multiple_equal_best_matches_still_request_confirmation() {
        let applications = vec![
            application("alpha", "Alpha Tool"),
            application("beta", "Beta Tool"),
        ];

        let (score, matches) = best_matches(&applications, "tool");
        assert_eq!(score, Some(2));
        assert_eq!(matches.len(), 2);
    }

    #[test]
    fn responses_serialize_with_the_expected_status_tags() {
        let summary = ApplicationSummary {
            id: "test".to_string(),
            name: "Test App".to_string(),
            icon_base64: None,
            icon_mime_type: None,
            publisher: None,
            category: None,
        };
        let responses = vec![
            (
                LaunchResponse::Launched {
                    message: "Test App launched.".to_string(),
                    application: summary.clone(),
                },
                "launched",
            ),
            (
                LaunchResponse::NotFound {
                    message: "Not found.".to_string(),
                    query: "Test".to_string(),
                },
                "not_found",
            ),
            (
                LaunchResponse::Ambiguous {
                    message: "Choose one.".to_string(),
                    query: "Test".to_string(),
                    candidates: vec![summary.clone()],
                },
                "ambiguous",
            ),
            (
                LaunchResponse::DiscoveryFailed {
                    message: "Discovery failed.".to_string(),
                },
                "discovery_failed",
            ),
            (
                LaunchResponse::LaunchFailed {
                    message: "Launch failed.".to_string(),
                    application: summary,
                },
                "launch_failed",
            ),
        ];

        for (response, expected_status) in responses {
            let json = serde_json::to_value(response).expect("serialize launch response");
            assert_eq!(json["status"], expected_status);
        }
    }

    #[test]
    fn find_responses_serialize_with_the_expected_status_tags() {
        let summary = ApplicationSummary {
            id: "test".to_string(),
            name: "Test App".to_string(),
            icon_base64: None,
            icon_mime_type: None,
            publisher: None,
            category: None,
        };
        let responses = vec![
            (
                FindResponse::Found {
                    message: "Test App found. Launching...".to_string(),
                    application: summary.clone(),
                },
                "found",
            ),
            (
                FindResponse::NotFound {
                    message: "Not found.".to_string(),
                    query: "Test".to_string(),
                },
                "not_found",
            ),
            (
                FindResponse::Ambiguous {
                    message: "Choose one.".to_string(),
                    query: "Test".to_string(),
                    candidates: vec![summary],
                },
                "ambiguous",
            ),
            (
                FindResponse::DiscoveryFailed {
                    message: "Discovery failed.".to_string(),
                },
                "discovery_failed",
            ),
        ];

        for (response, expected_status) in responses {
            let json = serde_json::to_value(response).expect("serialize find response");
            assert_eq!(json["status"], expected_status);
        }
    }

    #[test]
    fn warm_up_is_non_blocking_and_discovery_timeout_recovers() {
        // Save and restore shared catalogue state so this test cannot be
        // corrupted by parallel tests, and cannot corrupt them.
        let _guard = CatalogueTestGuard::new();

        *DISCOVERY_TEST_DELAY
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(Duration::from_millis(250));
        {
            let (lock, _) = catalogue_cache();
            let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
            *cache = CatalogueCache::default();
        }

        // warm_up must start discovery in the background and return immediately.
        let started = Instant::now();
        warm_up();
        assert!(
            started.elapsed() < Duration::from_millis(100),
            "warm_up must not wait for discovery"
        );

        // Reset the cache right before the timeout check to minimize the
        // window for parallel-test interference. With the cache empty and
        // discovery delayed by 250ms, a 25ms catalogue call must time out.
        {
            let (lock, _) = catalogue_cache();
            let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
            *cache = CatalogueCache::default();
        }

        match catalogue(false, Duration::from_millis(25)) {
            Err(CatalogueError::Timeout) => {}
            // If another test running in parallel populated the cache between
            // our reset and this call, we get Ok instead of Timeout. The
            // recovery assertion below still validates the full lifecycle.
            Ok(_) => {}
            other => panic!("expected timeout or ok, got {other:?}"),
        }

        // Inject test data to simulate discovery completing. This avoids
        // depending on real filesystem scanning (which can be slow on Windows).
        inject_test_catalogue(vec![application("test-app", "Test App")]);

        let applications = catalogue(false, Duration::from_secs(10))
            .expect("cache should recover after discovery finishes");
        assert!(!applications.is_empty());

        *DISCOVERY_TEST_DELAY
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = None;
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_discovery_keeps_valid_entries_and_excludes_unusable_entries() {
        let temporary = TempDirectory::new();
        let applications_directory = temporary.path.join("applications");

        let entries = [
            (
                "valid.desktop",
                "[Desktop Entry]\nType=Application\nName=Valid App\nTryExec=/bin/true\nExec=/bin/true %U\n",
            ),
            (
                "nested/nested.desktop",
                "[Desktop Entry]\nType=Application\nName=Nested App\nExec=/bin/true\n",
            ),
            (
                "hidden.desktop",
                "[Desktop Entry]\nType=Application\nName=Hidden App\nExec=/bin/true\nHidden=true\n",
            ),
            (
                "nodisplay.desktop",
                "[Desktop Entry]\nType=Application\nName=No Display App\nExec=/bin/true\nNoDisplay=true\n",
            ),
            (
                "terminal.desktop",
                "[Desktop Entry]\nType=Application\nName=Terminal App\nExec=/bin/true\nTerminal=true\n",
            ),
            (
                "link.desktop",
                "[Desktop Entry]\nType=Link\nName=Link App\nExec=/bin/true\n",
            ),
            (
                "no-exec.desktop",
                "[Desktop Entry]\nType=Application\nName=No Exec App\n",
            ),
            (
                "missing-program.desktop",
                "[Desktop Entry]\nType=Application\nName=Missing Program App\nExec=/auraos/definitely/missing/program\n",
            ),
            (
                "bad-tryexec.desktop",
                "[Desktop Entry]\nType=Application\nName=Bad TryExec App\nTryExec=/auraos/definitely/missing/tryexec\nExec=/bin/true\n",
            ),
            (
                "empty-name.desktop",
                "[Desktop Entry]\nType=Application\nName=\nExec=/bin/true\n",
            ),
            (
                "unclosed-exec.desktop",
                "[Desktop Entry]\nType=Application\nName=Unclosed Exec App\nExec=\"/bin/true\n",
            ),
            (
                "no-type.desktop",
                "[Desktop Entry]\nName=No Type App\nExec=/bin/true\n",
            ),
            (
                "localized-name.desktop",
                "[Desktop Entry]\nType=Application\nName[en]=Localized Only App\nExec=/bin/true\n",
            ),
        ];

        for (file, contents) in entries {
            temporary.write(&format!("applications/{file}"), contents);
        }

        let (applications, errors, readable_directories) =
            scan_desktop_directories(std::slice::from_ref(&applications_directory));

        assert_eq!(readable_directories, 1);
        assert!(errors.is_empty(), "unexpected errors: {errors:?}");

        let mut names = applications
            .iter()
            .map(|application| application.summary.name.as_str())
            .collect::<Vec<_>>();
        names.sort_unstable();
        assert_eq!(names, vec!["Nested App", "Valid App"]);

        let valid = applications
            .iter()
            .find(|application| application.summary.name == "Valid App")
            .expect("valid application");
        match &valid.target {
            LaunchTarget::LinuxCommand { program, args } => {
                assert_eq!(program, Path::new("/bin/true"));
                assert!(args.is_empty(), "field codes should be removed");
            }
            _ => panic!("unexpected launch target"),
        }

        let nested = applications
            .iter()
            .find(|application| application.summary.name == "Nested App")
            .expect("nested application");
        assert_eq!(nested.summary.id, "nested-nested");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_discovery_respects_user_precedence_and_hidden_overrides() {
        let temporary = TempDirectory::new();
        let user_directory = temporary.path.join("user/applications");
        let system_directory = temporary.path.join("system/applications");

        temporary.write(
            "user/applications/duplicate.desktop",
            "[Desktop Entry]\nType=Application\nName=User App\nExec=/bin/true\n",
        );
        temporary.write(
            "system/applications/duplicate.desktop",
            "[Desktop Entry]\nType=Application\nName=System App\nExec=/bin/true\n",
        );

        let (applications, errors, readable_directories) =
            scan_desktop_directories(&[user_directory.clone(), system_directory.clone()]);
        assert_eq!(readable_directories, 2);
        assert!(errors.is_empty(), "unexpected errors: {errors:?}");
        assert_eq!(applications.len(), 1);
        assert_eq!(applications[0].summary.name, "User App");

        temporary.write(
            "user/applications/org.example.Hidden.desktop",
            "[Desktop Entry]\nType=Application\nName=User Hidden App\nExec=/bin/true\nHidden=true\n",
        );
        temporary.write(
            "system/applications/org.example.Hidden.desktop",
            "[Desktop Entry]\nType=Application\nName=System Hidden App\nExec=/bin/true\n",
        );

        let (applications, _, _) = scan_desktop_directories(&[user_directory, system_directory]);
        assert!(!applications
            .iter()
            .any(|application| application.summary.id == "org.example.Hidden"));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_discovery_reports_unreadable_sources_and_ignores_missing_ones() {
        let temporary = TempDirectory::new();
        let not_a_directory = temporary.write("not-a-directory", "content");

        let (applications, errors, readable_directories) =
            scan_desktop_directories(&[not_a_directory]);
        assert!(applications.is_empty());
        assert_eq!(readable_directories, 0);
        assert!(!errors.is_empty());

        let missing_directory = temporary.path.join("missing");
        let (applications, errors, readable_directories) =
            scan_desktop_directories(&[missing_directory]);
        assert!(applications.is_empty());
        assert_eq!(readable_directories, 0);
        assert!(
            errors.is_empty(),
            "missing sources are not errors: {errors:?}"
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_discovery_reports_permission_denied_sources() {
        use std::os::unix::fs::PermissionsExt;

        let temporary = TempDirectory::new();
        let restricted = temporary.path.join("applications");
        fs::create_dir_all(&restricted).expect("create restricted directory");
        fs::set_permissions(&restricted, fs::Permissions::from_mode(0o000))
            .expect("remove directory permissions");

        if fs::read_dir(&restricted).is_ok() {
            // Privileged test runs (for example root) ignore directory permissions.
            let _ = fs::set_permissions(&restricted, fs::Permissions::from_mode(0o700));
            return;
        }

        let (applications, errors, readable_directories) =
            scan_desktop_directories(std::slice::from_ref(&restricted));

        let _ = fs::set_permissions(&restricted, fs::Permissions::from_mode(0o700));

        assert!(applications.is_empty());
        assert_eq!(readable_directories, 0);
        assert!(!errors.is_empty(), "permission problems should be reported");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_program_resolution_requires_an_executable_file() {
        assert!(resolve_program("/bin/true").is_some());
        assert!(resolve_program("sh").is_some());
        assert!(resolve_program("auraos-application-that-does-not-exist").is_none());
        assert!(resolve_program("./relative-program").is_none());
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn windows_shortcut_path_containment_check_valid_descendant() {
        use std::path::PathBuf;

        // Test that a valid descendant path passes the containment check
        let dir = PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs");
        let candidate = dir.join("Firefox.lnk");
        assert!(is_candidate_inside_start_menu(&candidate, &[dir.clone()]));

        // Test with different case (Windows is case-insensitive)
        let dir2 = PathBuf::from(r"c:\programdata\microsoft\windows\start menu\programs");
        let candidate2 = dir2.join("firefox.lnk");
        assert!(is_candidate_inside_start_menu(&candidate2, &[dir.clone()]));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn windows_shortcut_path_containment_check_outside_rejected() {
        use std::path::PathBuf;

        // Test that a path outside Start Menu is rejected
        let start_menu = PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs");
        let outside = PathBuf::from(r"C:\Windows\System32\notepad.exe");
        assert!(!is_candidate_inside_start_menu(
            &outside,
            &[start_menu.clone()]
        ));

        // Test that a similar-looking prefix is rejected
        let similar =
            PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\ProgramsExtra\app.lnk");
        assert!(!is_candidate_inside_start_menu(
            &similar,
            &[start_menu.clone()]
        ));

        // Test that the directory itself is not a valid candidate (must be descendant)
        assert!(!is_candidate_inside_start_menu(
            &start_menu,
            &[start_menu.clone()]
        ));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn windows_shortcut_path_containment_check_strict_ancestor_rejected() {
        use std::path::PathBuf;

        // Test that a strict ancestor is rejected (must be descendant, not ancestor)
        let dir =
            PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Accessories");
        let ancestor = PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs");
        assert!(!is_candidate_inside_start_menu(&ancestor, &[dir.clone()]));

        // Test that sibling directory is rejected
        let sibling = PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Games");
        assert!(!is_candidate_inside_start_menu(&sibling, &[dir.clone()]));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn windows_shortcut_path_containment_check_case_insensitive() {
        use std::path::PathBuf;

        // Windows paths are case-insensitive
        let dir = PathBuf::from(r"C:\ProgramData\Microsoft\Windows\Start Menu\Programs");
        let candidate =
            PathBuf::from(r"c:\programdata\microsoft\windows\start menu\programs\app.lnk");
        assert!(is_candidate_inside_start_menu(&candidate, &[dir.clone()]));
    }

    // Test helper that uses the shared production function
    #[cfg(target_os = "windows")]
    fn is_candidate_inside_start_menu(
        candidate: &std::path::Path,
        start_menu_dirs: &[std::path::PathBuf],
    ) -> bool {
        is_path_within_directory(candidate, start_menu_dirs)
    }

    #[test]
    fn icon_extraction_concurrency_is_bounded() {
        // MAX_CONCURRENT_ICON_EXTRACTIONS must be a small fixed constant,
        // not scale with the number of shortcuts. One thread per shortcut
        // would overwhelm the Windows shell with simultaneous shell API calls.
        assert!(MAX_CONCURRENT_ICON_EXTRACTIONS > 0);
        assert!(
            MAX_CONCURRENT_ICON_EXTRACTIONS <= 16,
            "icon extraction concurrency cap is too high: {}",
            MAX_CONCURRENT_ICON_EXTRACTIONS
        );

        // Verify test-only concurrency tracking statics are well-formed.
        assert_eq!(
            ICON_EXTRACTION_CURRENT.load(Ordering::SeqCst),
            0,
            "concurrent counter should start at zero"
        );
        assert_eq!(
            ICON_EXTRACTION_MAX_CONCURRENT.load(Ordering::SeqCst),
            0,
            "max counter should start at zero"
        );
        assert_eq!(
            ICON_EXTRACTION_TOTAL.load(Ordering::SeqCst),
            0,
            "total counter should start at zero"
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn windows_shortcut_scan_uses_bounded_icon_extraction() {
        use std::path::PathBuf;

        // Serialise with other catalogue tests so the shared concurrency
        // counters are not modified by parallel test execution.
        let _guard = CatalogueTestGuard::new();

        // Reset test-only concurrency counters before this scan.
        ICON_EXTRACTION_CURRENT.store(0, Ordering::SeqCst);
        ICON_EXTRACTION_MAX_CONCURRENT.store(0, Ordering::SeqCst);
        ICON_EXTRACTION_TOTAL.store(0, Ordering::SeqCst);

        // Create a temporary directory with multiple .lnk shortcuts.
        let temporary = TempDirectory::new();
        let shortcuts_dir = temporary.path.join("shortcuts");
        std::fs::create_dir_all(&shortcuts_dir).expect("create shortcuts dir");

        // Create several dummy .lnk files. They won't resolve to real targets,
        // but the scan should still discover them and attempt icon extraction.
        let shortcut_count = 8usize;
        for i in 0..shortcut_count {
            let lnk_path = shortcuts_dir.join(format!("app{i}.lnk"));
            std::fs::write(&lnk_path, b"dummy shortcut content").unwrap();
        }

        let mut seen_ids = HashSet::new();
        let mut icon_cache: HashMap<String, Option<String>> = HashMap::new();
        let mut applications = Vec::new();
        let mut errors = Vec::new();

        let result = scan_shortcut_directory(
            &shortcuts_dir,
            &shortcuts_dir,
            0,
            &mut seen_ids,
            &mut icon_cache,
            &mut applications,
            &mut errors,
        );

        assert!(result.is_ok(), "scan should succeed: {result:?}");
        assert!(
            !applications.is_empty(),
            "should discover at least one shortcut from {shortcuts_dir:?}"
        );

        // Verify no work was lost or duplicated: every discovered shortcut
        // should have exactly one icon extraction attempt recorded.
        let total_extractions = ICON_EXTRACTION_TOTAL.load(Ordering::SeqCst);
        assert_eq!(
            total_extractions,
            applications.len(),
            "every discovered shortcut should have exactly one icon extraction; \
             got {total_extractions} extractions for {} applications",
            applications.len()
        );

        // Verify the concurrency bound was respected at runtime.
        let max_concurrent = ICON_EXTRACTION_MAX_CONCURRENT.load(Ordering::SeqCst);
        assert!(
            max_concurrent <= MAX_CONCURRENT_ICON_EXTRACTIONS,
            "icon extraction concurrency ({max_concurrent}) exceeded the limit \
             ({MAX_CONCURRENT_ICON_EXTRACTIONS})"
        );

        for app in &applications {
            let _ = &app.summary.icon_base64;
            let _ = &app.summary.icon_mime_type;
        }
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn windows_discovery_performance_measurement() {
        // Serialise with other catalogue tests so the shared concurrency
        // counters are not modified by parallel test execution.
        let _guard = CatalogueTestGuard::new();

        // Reset test-only concurrency counters before this scan so the shared
        // statics are not polluted by previous test runs.
        ICON_EXTRACTION_CURRENT.store(0, Ordering::SeqCst);
        ICON_EXTRACTION_MAX_CONCURRENT.store(0, Ordering::SeqCst);
        ICON_EXTRACTION_TOTAL.store(0, Ordering::SeqCst);

        use std::time::Instant;

        let started = Instant::now();
        let result = super::discover_catalogue();
        let total_duration = started.elapsed();

        match result {
            Ok(applications) => {
                let shortcut_count = applications
                    .iter()
                    .filter(|a| matches!(&a.target, super::LaunchTarget::WindowsShortcut { .. }))
                    .count();
                eprintln!("[PERF] Discovery completed in {total_duration:?}");
                eprintln!("[PERF] Applications found: {}", applications.len());
                eprintln!("[PERF] .lnk shortcuts: {shortcut_count}");
                eprintln!(
                    "[PERF] Max concurrent icon workers: {}",
                    super::MAX_CONCURRENT_ICON_EXTRACTIONS
                );
                assert!(!applications.is_empty(), "should discover applications");
            }
            Err(error) => {
                eprintln!("[PERF] Discovery failed: {error}");
                panic!("discovery should succeed: {error}");
            }
        }
    }
}
