use std::collections::HashSet;
use std::env;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

#[cfg(target_os = "linux")]
use std::process::Command;

use serde::Serialize;

const DISCOVERY_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_AMBIGUOUS_CANDIDATES: usize = 12;
const MAX_SCAN_DEPTH: usize = 6;
const BUILTIN_CALCULATOR_ID: &str = "builtin:calculator";
const FUZZY_MATCH_SCORE: u8 = 4;
const AUTO_LAUNCH_MAX_SCORE: u8 = 3;
const MAX_FUZZY_DISTANCE: usize = 2;
const SUGGESTION_COUNT: usize = 3;

#[cfg(target_os = "linux")]
const PLATFORM_NAME: &str = "Linux";
#[cfg(target_os = "windows")]
const PLATFORM_NAME: &str = "Windows";
#[cfg(not(any(target_os = "linux", target_os = "windows")))]
const PLATFORM_NAME: &str = "this system";

#[cfg(target_os = "linux")]
const MAX_DESKTOP_FILE_BYTES: u64 = 512 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ApplicationSummary {
    pub id: String,
    pub name: String,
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
    cache.generation = cache.generation.wrapping_add(1);
    cache.last_error = None;
    let generation = cache.generation;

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
        summary: ApplicationSummary { id, name },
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

    for directory in directories {
        match scan_shortcut_directory(directory, 0, &mut seen_ids, &mut applications, &mut errors) {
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
                scan_shortcut_directory(&path, depth + 1, seen_ids, applications, errors)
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
            .map(|extension| extension.eq_ignore_ascii_case("lnk"))
            .unwrap_or(false)
            || !path.is_file()
        {
            continue;
        }

        let Some(name) = path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .map(str::trim)
            .filter(|name| !name.is_empty())
        else {
            continue;
        };

        let Ok(canonical_path) = fs::canonicalize(&path) else {
            continue;
        };

        let base_id = format!(
            "lnk-{:016x}",
            fnv1a(&canonical_path.to_string_lossy().to_lowercase())
        );
        let mut id = base_id.clone();
        let mut suffix = 2;
        while !seen_ids.insert(id.clone()) {
            id = format!("{base_id}-{suffix}");
            suffix += 1;
        }

        applications.push(ApplicationEntry {
            summary: ApplicationSummary {
                id,
                name: name.to_string(),
            },
            normalized_name: normalize_name(name),
            target: LaunchTarget::WindowsShortcut { path },
        });
    }

    Ok(())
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
    let inside_start_menu = start_menu_dirs.iter().any(|directory| {
        let dir_components: Vec<_> = directory.components().collect();
        let path_components: Vec<_> = canonical_path.components().collect();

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
    });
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
    use std::sync::atomic::{AtomicU64, Ordering};

    static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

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
        *DISCOVERY_TEST_DELAY
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = Some(Duration::from_millis(250));
        {
            let (lock, _) = catalogue_cache();
            let mut cache = lock.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
            *cache = CatalogueCache::default();
        }

        let started = Instant::now();
        warm_up();
        assert!(
            started.elapsed() < Duration::from_millis(100),
            "warm_up must not wait for discovery"
        );

        match catalogue(false, Duration::from_millis(25)) {
            Err(CatalogueError::Timeout) => {}
            other => panic!("expected discovery timeout, got {other:?}"),
        }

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

    // Helper function for testing path containment (mirrors logic in launch_windows_shortcut)
    #[cfg(target_os = "windows")]
    fn is_candidate_inside_start_menu(
        candidate: &std::path::Path,
        start_menu_dirs: &[std::path::PathBuf],
    ) -> bool {
        let path_components: Vec<_> = candidate.components().collect();

        start_menu_dirs.iter().any(|directory| {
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
}
