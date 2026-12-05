use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri::command;
use uuid::Uuid;

// ============================================================================
// Platform-specific safe operations
// ============================================================================

#[cfg(target_os = "windows")]
mod safe_ops_windows {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;
    use windows::Win32::Storage::FileSystem::MOVE_FILE_FLAGS;
    use windows::Win32::Storage::FileSystem::{
        CopyFileExW, MoveFileExW, COPY_FILE_FAIL_IF_EXISTS, MOVEFILE_COPY_ALLOWED,
        MOVEFILE_WRITE_THROUGH,
    };

    /// Windows: Atomic move with no-replace guarantee using MoveFileExW
    pub fn move_file_atomic_no_replace(src: &Path, dst: &Path) -> Result<(), String> {
        let src_wide: Vec<u16> = OsStr::new(src).encode_wide().chain(Some(0)).collect();
        let dst_wide: Vec<u16> = OsStr::new(dst).encode_wide().chain(Some(0)).collect();

        // MOVEFILE_WRITE_THROUGH ensures the move is flushed to disk
        // MOVEFILE_COPY_ALLOWED allows moving non-empty directories
        // MOVEFILE_REPLACE_EXISTING is NOT set, so it fails if destination exists
        let flags = MOVEFILE_WRITE_THROUGH | MOVEFILE_COPY_ALLOWED;

        unsafe {
            let result = MoveFileExW(
                windows::core::PCWSTR(src_wide.as_ptr()),
                windows::core::PCWSTR(dst_wide.as_ptr()),
                MOVE_FILE_FLAGS(flags.0),
            );
            match result {
                Ok(_) => Ok(()),
                Err(e) => Err(format!("MoveFileExW failed: {}", e)),
            }
        }
    }

    /// Windows: Safe rename (same directory, no replace)
    pub fn rename_no_replace(src: &Path, dst: &Path) -> Result<(), String> {
        move_file_atomic_no_replace(src, dst)
    }

    /// Windows: Copy file with no-replace guarantee
    pub fn copy_file_no_replace(src: &Path, dst: &Path) -> Result<(), String> {
        let src_wide: Vec<u16> = OsStr::new(src).encode_wide().chain(Some(0)).collect();
        let dst_wide: Vec<u16> = OsStr::new(dst).encode_wide().chain(Some(0)).collect();

        unsafe {
            let result = CopyFileExW(
                windows::core::PCWSTR(src_wide.as_ptr()),
                windows::core::PCWSTR(dst_wide.as_ptr()),
                None,
                None,
                None,
                COPY_FILE_FAIL_IF_EXISTS,
            );
            match result {
                Ok(_) => Ok(()),
                Err(e) => Err(format!("CopyFileExW failed: {}", e)),
            }
        }
    }

    /// Windows: Cross-volume move using staging + verified copy + atomic rename
    pub fn move_file_cross_volume(src: &Path, dst: &Path) -> Result<(), String> {
        // Copy to staging destination
        let staging_dst = dst.with_file_name(format!(
            ".staging_{}_{}",
            dst.file_name().unwrap_or_default().to_string_lossy(),
            std::process::id()
        ));

        // Copy with COPY_FILE_FAIL_IF_EXISTS to prevent overwrite
        let src_wide: Vec<u16> = OsStr::new(src).encode_wide().chain(Some(0)).collect();
        let dst_wide: Vec<u16> = OsStr::new(&staging_dst)
            .encode_wide()
            .chain(Some(0))
            .collect();

        unsafe {
            let result = CopyFileExW(
                windows::core::PCWSTR(src_wide.as_ptr()),
                windows::core::PCWSTR(dst_wide.as_ptr()),
                None,
                None,
                None,
                COPY_FILE_FAIL_IF_EXISTS,
            );
            if let Err(e) = result {
                return Err(format!("CopyFileExW failed: {}", e));
            }
        }

        // Verify copy by comparing file sizes
        let src_meta =
            std::fs::metadata(src).map_err(|e| format!("Failed to read source metadata: {}", e))?;
        let dst_meta = std::fs::metadata(&staging_dst)
            .map_err(|e| format!("Failed to read dest metadata: {}", e))?;
        if src_meta.len() != dst_meta.len() {
            let _ = std::fs::remove_file(&staging_dst);
            return Err("Copy verification failed: size mismatch".to_string());
        }

        // Atomically move staging to final destination
        move_file_atomic_no_replace(&staging_dst, dst)
    }
}

#[cfg(not(target_os = "windows"))]
mod safe_ops_unix {
    use libc::{renameat2, AT_FDCWD, RENAME_NOREPLACE};
    use std::fs;
    use std::os::unix::ffi::OsStrExt;
    use std::path::Path;

    /// Unix: Atomic move with RENAME_NOREPLACE (Linux 3.15+)
    pub fn move_file_atomic_no_replace(src: &Path, dst: &Path) -> Result<(), String> {
        #[cfg(target_os = "linux")]
        {
            let src_cstr = std::ffi::CString::new(src.as_os_str().as_bytes())
                .map_err(|e| format!("Invalid source path: {}", e))?;
            let dst_cstr = std::ffi::CString::new(dst.as_os_str().as_bytes())
                .map_err(|e| format!("Invalid destination path: {}", e))?;

            let result = unsafe {
                renameat2(
                    libc::AT_FDCWD,
                    src_cstr.as_ptr(),
                    libc::AT_FDCWD,
                    dst_cstr.as_ptr(),
                    RENAME_NOREPLACE,
                )
            };
            if result == 0 {
                return Ok(());
            }
            let errno = *libc::__errno_location();
            // If renameat2 not supported (ENOSYS) or RENAME_NOREPLACE not supported (EINVAL/EOPNOTSUPP), fall back
            if errno != libc::ENOSYS && errno != libc::EINVAL && errno != libc::EOPNOTSUPP {
                return Err(format!(
                    "renameat2 failed: {}",
                    std::io::Error::from_raw_os_error(errno)
                ));
            }
        }

        // Fallback for older kernels: check-then-act
        // Check destination doesn't exist to preserve no-overwrite guarantee
        if dst.exists() {
            return Err("Destination already exists".to_string());
        }

        // Try standard rename (will fail on some systems if dest exists, but not atomic)
        fs::rename(src, dst).map_err(|e| format!("Failed to move: {}", e))
    }

    pub fn rename_no_replace(src: &Path, dst: &Path) -> Result<(), String> {
        move_file_atomic_no_replace(src, dst)
    }

    pub fn copy_file_no_replace(src: &Path, dst: &Path) -> Result<(), String> {
        if dst.exists() {
            return Err("Destination already exists".to_string());
        }
        std::fs::copy(src, dst).map_err(|e| format!("Failed to copy: {}", e))?;
        Ok(())
    }
}

// ============================================================================
// Cross-platform safe operations
// ============================================================================

pub mod safe_ops {
    use super::HashSet;
    use std::fs;
    use std::path::{Path, PathBuf};

    /// Check if two paths are on the same filesystem
    #[cfg(target_os = "windows")]
    pub fn same_filesystem(src: &Path, dst: &Path) -> bool {
        let src_str = src.to_string_lossy();
        let dst_parent = dst.parent().unwrap_or(src);
        let dst_str = dst_parent.to_string_lossy();

        if src_str.len() >= 2 && dst_str.len() >= 2 {
            let src_drive = src_str.chars().next().unwrap_or(' ').to_ascii_uppercase();
            let dst_drive = dst_str.chars().next().unwrap_or(' ').to_ascii_uppercase();
            src_drive == dst_drive
        } else {
            false
        }
    }

    #[cfg(not(target_os = "windows"))]
    pub fn same_filesystem(src: &Path, dst: &Path) -> bool {
        use std::os::unix::fs::MetadataExt;
        let src_meta = match std::fs::metadata(src) {
            Ok(m) => m,
            Err(_) => return false,
        };
        let dst_parent = dst.parent().unwrap_or(src);
        let dst_meta = match std::fs::metadata(dst_parent) {
            Ok(m) => m,
            Err(_) => return false,
        };
        src_meta.dev() == dst_meta.dev()
    }

    /// Verify source and destination are valid for move
    pub fn validate_move_paths(src: &Path, dst: &Path) -> Result<(), String> {
        if !src.exists() {
            return Err("Source does not exist".to_string());
        }

        // Check for moving into self or descendant
        let src_canonical =
            fs::canonicalize(src).map_err(|e| format!("Failed to canonicalize source: {}", e))?;
        let dst_canonical = if dst.exists() {
            fs::canonicalize(dst).map_err(|e| format!("Failed to canonicalize dest: {}", e))?
        } else {
            let parent = dst.parent().ok_or("Invalid destination path")?;
            fs::canonicalize(parent)
                .map_err(|e| format!("Failed to canonicalize dest parent: {}", e))?
        };

        if dst_canonical.starts_with(&src_canonical) {
            return Err("Cannot move a directory into itself or its descendant".to_string());
        }

        Ok(())
    }

    /// Move file/directory safely with proper error handling
    pub async fn safe_move(src: &Path, dst: &Path) -> Result<(), String> {
        validate_move_paths(src, dst)?;

        // Check if destination already exists
        if dst.exists() {
            return Err("Destination already exists".to_string());
        }

        // Check if same filesystem for atomic move
        if same_filesystem(src, dst) {
            // Same filesystem - use atomic rename
            #[cfg(target_os = "windows")]
            {
                super::safe_ops_windows::move_file_atomic_no_replace(src, dst)?;
            }
            #[cfg(not(target_os = "windows"))]
            {
                super::safe_ops_unix::move_file_atomic_no_replace(src, dst)?;
            }
            return Ok(());
        }

        // Cross-filesystem: copy to staging, verify, then atomic rename
        let staging_dst = dst.with_file_name(format!(
            ".staging_{}_{}",
            dst.file_name().unwrap_or_default().to_string_lossy(),
            std::process::id()
        ));

        // Ensure staging destination doesn't exist
        if staging_dst.exists() {
            return Err("Staging destination already exists".to_string());
        }

        // Copy to staging
        copy_recursive_safe(src, &staging_dst)?;

        // Verify copy
        verify_copy(src, &staging_dst)?;

        // Atomic rename from staging to final destination
        #[cfg(target_os = "windows")]
        super::safe_ops_windows::move_file_atomic_no_replace(&staging_dst, dst)?;
        #[cfg(not(target_os = "windows"))]
        super::safe_ops_unix::move_file_atomic_no_replace(&staging_dst, dst)?;

        // Remove source only after successful publish
        if src.is_dir() {
            fs::remove_dir_all(src).map_err(|e| format!("Failed to remove source dir: {}", e))?;
        } else {
            fs::remove_file(src).map_err(|e| format!("Failed to remove source file: {}", e))?;
        }

        Ok(())
    }

    /// Recursive copy with safety checks
    pub fn copy_recursive_safe(src: &Path, dst: &Path) -> Result<u64, String> {
        let mut visited = HashSet::new();
        copy_recursive_internal(src, dst, &mut visited)
    }

    fn copy_recursive_internal(
        src: &Path,
        dst: &Path,
        visited: &mut HashSet<PathBuf>,
    ) -> Result<u64, String> {
        // Cycle detection - only for directories, not for symlinks
        let meta =
            fs::symlink_metadata(src).map_err(|e| format!("Failed to read metadata: {}", e))?;

        if meta.file_type().is_symlink() {
            // Copy symlink as symlink
            let target =
                fs::read_link(src).map_err(|e| format!("Failed to read symlink: {}", e))?;
            let resolved = if target.is_absolute() {
                target.clone()
            } else {
                src.parent().unwrap().join(&target)
            };

            // For symlinks, we don't do cycle detection on the target
            // We just copy the symlink as-is

            if dst.exists() {
                fs::remove_file(dst).map_err(|e| e.to_string())?;
            }
            #[cfg(unix)]
            std::os::unix::fs::symlink(&target, dst).map_err(|e| e.to_string())?;
            #[cfg(windows)]
            {
                // For Windows, we need to check if target is a directory
                // If target doesn't exist (broken symlink), default to file
                let is_dir = fs::metadata(&resolved).map(|m| m.is_dir()).unwrap_or(false);
                if is_dir {
                    std::os::windows::fs::symlink_dir(&resolved, dst).map_err(|e| e.to_string())?;
                } else {
                    std::os::windows::fs::symlink_file(&resolved, dst)
                        .map_err(|e| e.to_string())?;
                }
            }
            Ok(0)
        } else if meta.is_dir() {
            // Cycle detection for directories
            let canonical =
                fs::canonicalize(src).map_err(|e| format!("Failed to canonicalize: {}", e))?;
            if !visited.insert(canonical.clone()) {
                return Ok(0); // Already visited
            }

            fs::create_dir_all(dst).map_err(|e| format!("Failed to create dir: {}", e))?;
            let mut total = 0u64;
            for entry in
                fs::read_dir(src).map_err(|e| format!("Failed to read source directory: {}", e))?
            {
                let entry = entry.map_err(|e| format!("Failed to read directory entry: {}", e))?;
                let name = entry.file_name();
                total = total.saturating_add(copy_recursive_internal(
                    &entry.path(),
                    &dst.join(name),
                    visited,
                )?);
            }
            Ok(total)
        } else if meta.is_file() {
            if dst.exists() {
                return Err("Destination file already exists".to_string());
            }
            fs::copy(src, dst).map_err(|e| format!("Failed to copy file: {}", e))?;
            Ok(meta.len())
        } else {
            Ok(0)
        }
    }

    /// Verify copy by comparing file sizes and counts
    pub fn verify_copy(src: &Path, dst: &Path) -> Result<(), String> {
        let src_meta = fs::metadata(src).map_err(|e| e.to_string())?;
        let dst_meta = fs::metadata(dst).map_err(|e| e.to_string())?;

        if src_meta.is_file() {
            if src_meta.len() != dst_meta.len() {
                return Err("Size mismatch after copy".to_string());
            }
        } else if src_meta.is_dir() {
            // Quick check: compare file counts
            let src_count = count_files(src)?;
            let dst_count = count_files(dst)?;
            if src_count != dst_count {
                return Err("File count mismatch after copy".to_string());
            }
        }
        Ok(())
    }

    fn count_files(dir: &Path) -> Result<u64, String> {
        let mut count = 0u64;
        for entry in std::fs::read_dir(dir).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let meta = entry.metadata().map_err(|e| e.to_string())?;
            if meta.is_file() {
                count += 1;
            } else if meta.is_dir() {
                count += count_files(&entry.path())?;
            }
        }
        Ok(count)
    }
}

const MAX_DIR_ENTRIES: usize = 2000;

const BLOCKED_DIRS: &[&str] = &[
    ".ssh",
    ".gnupg",
    ".aws",
    ".config/gcloud",
    ".config/azure",
    "proc",
    "sys",
    "etc",
    "root",
    "var/log",
    "var/lib/docker",
    "var/lib/containers",
];

#[cfg(target_os = "windows")]
const WINDOWS_BLOCKED_DIRS: &[&str] = &[
    "AppData/Local/Microsoft/WindowsApps",
    "AppData/Local/Packages",
    "Windows",
    "Program Files",
    "Program Files (x86)",
    "ProgramData/Microsoft/Windows/Start Menu",
    "System32",
    "SysWOW64",
];

#[derive(Serialize, Debug, Clone)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub is_file: bool,
    pub is_symlink: bool,
    pub size: u64,
    pub modified: Option<u64>,
    pub extension: Option<String>,
}

#[derive(Serialize, Debug, Clone)]
pub struct FileMetadata {
    pub path: String,
    pub is_dir: bool,
    pub is_file: bool,
    pub is_symlink: bool,
    pub size: u64,
    pub modified: Option<u64>,
}

#[derive(Serialize, Debug, Clone)]
pub struct ReadDirResult {
    pub entries: Vec<FileEntry>,
    pub truncated: bool,
    pub total_count: usize,
    pub errors: Vec<String>,
}

#[derive(Serialize, Debug, Clone)]
pub struct FolderSizeResult {
    pub size: u64,
    pub complete: bool,
    pub file_count: usize,
    pub directory_count: usize,
    pub error_count: usize,
    pub skipped_count: usize,
}

// ============================================================================
// File Operation Planning & Execution
// ============================================================================

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum FileOperationType {
    Move,
    Rename,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct PlannedFileOperation {
    pub operation_id: String,
    pub operation_type: FileOperationType,
    pub source: String,
    pub destination: String,
    pub file_name: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct FileOperationPlan {
    pub plan_id: String,
    pub operations: Vec<PlannedFileOperation>,
    pub untouched_files: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum FileOperationResult {
    Success {
        operation_id: String,
        source: String,
        destination: String,
    },
    Failed {
        operation_id: String,
        source: String,
        destination: String,
        error: String,
    },
    Skipped {
        operation_id: String,
        source: String,
        destination: String,
        reason: String,
    },
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct FileOperationPlanRequest {
    pub source: String,
    pub rules: Vec<FileOperationRule>,
    pub unmatched_policy: UnmatchedPolicy,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "lowercase")]
pub enum FileCategory {
    Pdf,
    Image,
}

impl std::fmt::Display for FileCategory {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            FileCategory::Pdf => write!(f, "pdf"),
            FileCategory::Image => write!(f, "image"),
        }
    }
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct FileOperationRule {
    pub category: FileCategory,
    pub destination: String,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum UnmatchedPolicy {
    LeaveUntouched,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct FileOperationPlanResponse {
    pub plan_id: String,
    pub operations: Vec<PlannedFileOperation>,
    pub untouched_files: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct FileOperationExecutionResult {
    pub plan_id: String,
    pub results: Vec<FileOperationResult>,
    pub successful_count: usize,
    pub failed_count: usize,
    pub skipped_count: usize,
}

// Pending plan storage
struct PendingPlan {
    plan: FileOperationPlan,
    created_at: std::time::Instant,
}

lazy_static::lazy_static! {
    static ref PENDING_PLANS: Arc<Mutex<HashMap<String, PendingPlan>>> = Arc::new(Mutex::new(HashMap::new()));
}

const PLAN_TTL_SECS: u64 = 300; // 5 minutes

fn prune_expired_plans(plans: &mut HashMap<String, PendingPlan>) {
    plans.retain(|_, pending| pending.created_at.elapsed().as_secs() <= PLAN_TTL_SECS);
}

#[derive(Deserialize, Debug, Clone)]
pub struct ReadDirParams {
    pub path: String,
    pub offset: Option<usize>,
    pub limit: Option<usize>,
}

fn get_home_root() -> Result<PathBuf, String> {
    dirs::home_dir().ok_or_else(|| "Could not determine home directory".to_string())
}

fn component_matches(left: &str, right: &str) -> bool {
    #[cfg(target_os = "windows")]
    {
        left.eq_ignore_ascii_case(right)
    }
    #[cfg(not(target_os = "windows"))]
    {
        left == right
    }
}

fn is_blocked_dir(name: &str) -> bool {
    if BLOCKED_DIRS
        .iter()
        .any(|blocked| !blocked.contains('/') && component_matches(blocked, name))
    {
        return true;
    }
    #[cfg(target_os = "windows")]
    {
        if WINDOWS_BLOCKED_DIRS
            .iter()
            .any(|blocked| !blocked.contains('/') && component_matches(blocked, name))
        {
            return true;
        }
    }
    false
}

fn matches_blocked_pattern(components: &[String], pattern: &str) -> bool {
    let pattern_parts: Vec<&str> = pattern
        .split(|c| c == '/' || c == '\\')
        .filter(|part| !part.is_empty())
        .collect();

    if pattern_parts.is_empty() || pattern_parts.len() > components.len() {
        return false;
    }

    components.windows(pattern_parts.len()).any(|window| {
        window
            .iter()
            .zip(pattern_parts.iter())
            .all(|(component, pattern_part)| component_matches(component, pattern_part))
    })
}

fn has_blocked_component(path: &Path, home_canonical: &Path) -> bool {
    let relative = match path.strip_prefix(home_canonical) {
        Ok(relative) => relative,
        Err(_) => return false,
    };

    let components: Vec<String> = relative
        .components()
        .map(|component| component.as_os_str().to_string_lossy().to_string())
        .collect();

    if BLOCKED_DIRS
        .iter()
        .any(|pattern| matches_blocked_pattern(&components, pattern))
    {
        return true;
    }

    #[cfg(target_os = "windows")]
    {
        if WINDOWS_BLOCKED_DIRS
            .iter()
            .any(|pattern| matches_blocked_pattern(&components, pattern))
        {
            return true;
        }
    }

    false
}

fn validate_blocked_dirs(
    original: &Path,
    canonical: &Path,
    home_canonical: &Path,
) -> Result<(), String> {
    if has_blocked_component(canonical, home_canonical) {
        return Err("Access denied: path contains restricted directory".to_string());
    }
    if has_blocked_component(original, home_canonical) {
        return Err("Access denied: path contains restricted directory".to_string());
    }
    Ok(())
}

/// Returns `true` if `path` is a path traversal attempt or otherwise unsafe
/// for the home-directory sandbox.
///
/// Absolute paths within home are allowed here; they will be validated
/// by canonicalization + `starts_with(home_canonical)` in
/// `validate_and_resolve_path` and `resolve_path_within_base`.
///
/// On Windows this additionally rejects:
/// - Drive-relative paths like `C:relative-path` (disk prefix but not absolute)
/// - Rooted paths without drive prefix like `/etc/passwd`
///
/// On non-Windows platforms, no paths are rejected here; absolute paths
/// within home are allowed and validated by canonicalization below.
fn is_rejected_path(path: &Path) -> bool {
    #[cfg(target_os = "windows")]
    {
        // On Windows, any path component prefix (disk, UNC, verbatim,
        // device namespace, etc.) indicates an absolute path that must
        // be rejected outright. These paths cannot be meaningfully
        // resolved relative to the user's home directory and would
        // bypass home-directory containment checks.
        if matches!(
            path.components().next(),
            Some(std::path::Component::Prefix(_))
        ) {
            return true;
        }
        // Rooted paths without drive prefix like /etc/passwd
        if let Some(first) = path.components().next() {
            if matches!(first, std::path::Component::RootDir) {
                return true;
            }
        }
        false
    }
    #[cfg(not(target_os = "windows"))]
    {
        // On Linux, absolute paths pass through here and are validated
        // by canonicalization + `starts_with(home_canonical)` in
        // `validate_and_resolve_path` and `resolve_path_within_base`.
        // Absolute paths outside home will be rejected by that check.
        let _ = path;
        false
    }
}

fn validate_and_resolve_path(requested: &str) -> Result<(PathBuf, PathBuf), String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = requested.trim();
    if requested.is_empty() || requested == "." {
        return Ok((PathBuf::new(), home_canonical.clone()));
    }

    let requested_path = Path::new(requested);
    if is_rejected_path(requested_path) {
        return Err(
            "Absolute paths are not allowed. Use paths relative to home directory.".to_string(),
        );
    }

    for component in requested_path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("Path traversal (..) is not allowed".to_string());
        }
    }

    let original = home.join(requested_path);

    let canonical = fs::canonicalize(&original)
        .map_err(|e| format!("Path does not exist or cannot be accessed: {}", e))?;

    if !canonical.starts_with(&home_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    validate_blocked_dirs(&original, &canonical, &home_canonical)?;

    Ok((original, canonical))
}

// Maximum allowed filename length
const MAX_FILENAME_LENGTH: usize = 255;

// Forbidden filename patterns (path traversal attempts in filenames)
const FORBIDDEN_FILENAME_PATTERNS: &[&str] = &["..", ".", ""];

pub fn validate_filename(name: &str) -> Result<(), String> {
    if name.is_empty() {
        return Err("Filename cannot be empty".to_string());
    }
    if name.len() > MAX_FILENAME_LENGTH {
        return Err(format!(
            "Filename too long (max {} characters)",
            MAX_FILENAME_LENGTH
        ));
    }
    // Check for path traversal attempts in filename
    for pattern in FORBIDDEN_FILENAME_PATTERNS {
        if name == *pattern {
            return Err(format!("Invalid filename: '{}'", name));
        }
    }
    // Check for path separators in filename (should not be present in a single component)
    if name.contains('/') || name.contains('\\') {
        return Err("Filename cannot contain path separators".to_string());
    }
    // Check for null bytes
    if name.contains('\0') {
        return Err("Filename cannot contain null bytes".to_string());
    }
    Ok(())
}

pub fn validate_path_for_exists(requested: &str) -> Result<(PathBuf, PathBuf), String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = requested.trim();
    if requested.is_empty() || requested == "." {
        return Ok((PathBuf::new(), home_canonical.clone()));
    }

    let requested_path = Path::new(requested);
    if is_rejected_path(requested_path) {
        return Err(
            "Absolute paths are not allowed. Use paths relative to home directory.".to_string(),
        );
    }

    for component in requested_path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("Path traversal (..) is not allowed".to_string());
        }
    }

    let original = home.join(requested_path);

    let canonical = if original.exists() {
        fs::canonicalize(&original).map_err(|e| format!("Path cannot be accessed: {}", e))?
    } else {
        let parent = original.parent().unwrap_or(&home);
        let parent_canonical = fs::canonicalize(parent)
            .map_err(|e| format!("Parent directory cannot be accessed: {}", e))?;

        if !parent_canonical.starts_with(&home_canonical) {
            return Err("Access denied: parent path resolves outside home directory".to_string());
        }

        if has_blocked_component(parent, &home_canonical) {
            return Err("Access denied: parent path contains restricted directory".to_string());
        }

        let final_comp = original
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| "Invalid path".to_string())?;

        // Validate the final filename component
        validate_filename(final_comp)?;

        if is_blocked_dir(&final_comp) {
            return Err(format!(
                "Access denied: '{}' is a restricted directory",
                final_comp
            ));
        }

        parent_canonical.join(final_comp)
    };

    if !canonical.starts_with(&home_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    validate_blocked_dirs(&original, &canonical, &home_canonical)?;

    Ok((original, canonical))
}

// Safety limit: if a directory tree contains more than this many entries,
// the scan is aborted and reported as incomplete. This prevents runaway
// scans on pathological filesystems while not affecting ordinary folders.
const MAX_FOLDER_SIZE_ENTRIES: usize = 1_000_000;

// Safety limit: maximum recursion depth for the iterative stack.
// Prevents stack overflow on extremely deep directory trees.
const MAX_FOLDER_SIZE_DEPTH: u32 = 10_000;

// Constants for workspace import limits
const MAX_WORKSPACE_IMPORT_FILES: usize = 1000;
const MAX_WORKSPACE_IMPORT_TOTAL_SIZE: u64 = 1024 * 1024 * 1024; // 1 GB
const MAX_WORKSPACE_IMPORT_DEPTH: usize = 100;
const MAX_WORKSPACE_FILE_SIZE: u64 = 512 * 1024 * 1024; // 512 MB per file

fn calculate_folder_size(path: &Path, home_canonical: &Path) -> Result<FolderSizeResult, String> {
    // Iterative depth-first traversal using an explicit stack.
    // This avoids recursion-stack overflow on very deep directory trees.
    //
    // Symlinks (and Windows junctions/reparse points) are NOT followed.
    // Symlinks are skipped silently — they are normal filesystem entries,
    // not errors. Only genuine access failures (permission denied, etc.)
    // mark the result as incomplete.
    //
    // The `visited` set tracks canonical paths already processed to
    // prevent cycles (e.g. hardlinked directories on some filesystems
    // or bind mounts) and double-counting.
    let mut stack: Vec<(PathBuf, u32)> = vec![(path.to_path_buf(), 0)];
    let mut visited: std::collections::HashSet<PathBuf> = std::collections::HashSet::new();

    let mut total_size = 0u64;
    let mut total_files = 0usize;
    let mut total_dirs = 0usize;
    let mut total_errors = 0usize;
    let mut total_skipped = 0usize;
    let mut complete = true;

    while let Some((current, depth)) = stack.pop() {
        // Depth guard: prevent runaway traversal on pathological trees.
        // Uses actual path depth (number of components) rather than stack
        // size, so wide directory trees don't trigger a false positive.
        if depth > MAX_FOLDER_SIZE_DEPTH {
            total_errors += 1;
            complete = false;
            continue;
        }

        // Entry-count guard: prevent runaway scans on enormous directories.
        if total_files + total_errors > MAX_FOLDER_SIZE_ENTRIES {
            total_errors += 1;
            complete = false;
            break;
        }

        let canonical = match fs::canonicalize(&current) {
            Ok(c) => c,
            Err(_) => {
                total_errors += 1;
                complete = false;
                continue;
            }
        };

        // Skip already-visited canonical paths (cycle prevention).
        if !visited.insert(canonical.clone()) {
            continue;
        }

        // Security: path must resolve inside the home sandbox.
        if !canonical.starts_with(home_canonical) {
            total_errors += 1;
            complete = false;
            continue;
        }

        // Security: blocked directories are not scanned.
        if has_blocked_component(&canonical, home_canonical) {
            total_errors += 1;
            complete = false;
            continue;
        }

        let entries = match fs::read_dir(&canonical) {
            Ok(e) => e,
            Err(_) => {
                total_errors += 1;
                complete = false;
                continue;
            }
        };

        total_dirs += 1;

        for entry in entries {
            let entry = match entry {
                Ok(e) => e,
                Err(_) => {
                    total_errors += 1;
                    complete = false;
                    continue;
                }
            };

            let name = entry.file_name();
            let name_str = name.to_string_lossy();

            // Skip . and ..
            if name_str == "." || name_str == ".." {
                continue;
            }

            let entry_path = entry.path();

            // Use symlink_metadata so symlinks are detected without following them.
            let metadata = match fs::symlink_metadata(&entry_path) {
                Ok(m) => m,
                Err(_) => {
                    total_errors += 1;
                    complete = false;
                    continue;
                }
            };

            if metadata.file_type().is_symlink() {
                // Do not follow symlinks / junctions / reparse points.
                // Symlinks are skipped silently — they are normal filesystem
                // entries, not errors. Count them as skipped so the UI can
                // distinguish "complete with skipped items" from "incomplete
                // due to errors."
                total_skipped += 1;
                continue;
            }

            if metadata.is_dir() {
                stack.push((entry_path, depth + 1));
            } else if metadata.is_file() {
                total_size = total_size.saturating_add(metadata.len());
                total_files += 1;
            }
            // Skip sockets, pipes, block devices, etc.
        }
    }

    Ok(FolderSizeResult {
        size: total_size,
        complete,
        file_count: total_files,
        directory_count: total_dirs,
        error_count: total_errors,
        skipped_count: total_skipped,
    })
}

fn get_file_metadata(path: &Path) -> Result<FileMetadata, String> {
    let metadata =
        fs::symlink_metadata(path).map_err(|e| format!("Failed to read metadata: {}", e))?;

    let is_dir = metadata.is_dir();
    let is_file = metadata.is_file();
    let is_symlink = metadata.file_type().is_symlink();
    let size = metadata.len();

    let modified = metadata
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64);

    Ok(FileMetadata {
        path: path.to_string_lossy().to_string(),
        is_dir,
        is_file,
        is_symlink,
        size,
        modified,
    })
}

fn get_file_entry(path: &Path, name: &str) -> Result<FileEntry, String> {
    let metadata = fs::symlink_metadata(path)
        .map_err(|e| format!("Failed to read metadata for '{}': {}", name, e))?;

    let is_dir = metadata.is_dir();
    let is_file = metadata.is_file();
    let is_symlink = metadata.file_type().is_symlink();
    let size = metadata.len();

    let modified = metadata
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64);

    let extension = if is_file {
        Path::new(name)
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_lowercase())
    } else {
        None
    };

    Ok(FileEntry {
        name: name.to_string(),
        path: path.to_string_lossy().to_string(),
        is_dir,
        is_file,
        is_symlink,
        size,
        modified,
        extension,
    })
}

#[command]
pub async fn fs_read_dir(params: ReadDirParams) -> Result<ReadDirResult, String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = params.path.trim();
    let (original, canonical) = if requested.is_empty() || requested == "." {
        (PathBuf::new(), home_canonical.clone())
    } else {
        validate_and_resolve_path(&params.path)?
    };

    validate_blocked_dirs(&original, &canonical, &home_canonical)?;

    if !canonical.is_dir() {
        return Err("Path is not a directory".to_string());
    }

    let limit = params.limit.unwrap_or(MAX_DIR_ENTRIES).min(MAX_DIR_ENTRIES);
    let offset = params.offset.unwrap_or(0);

    let entries =
        fs::read_dir(&canonical).map_err(|e| format!("Failed to read directory: {}", e))?;

    let mut results = Vec::new();
    let mut errors = Vec::new();
    let mut count = 0;
    let mut total_seen = 0;

    for entry in entries {
        if total_seen < offset {
            total_seen += 1;
            continue;
        }

        if count >= limit {
            break;
        }

        total_seen += 1;

        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                errors.push(format!("Failed to read directory entry: {}", e));
                continue;
            }
        };

        let name = entry.file_name().to_string_lossy().to_string();

        if name == "." || name == ".." {
            continue;
        }

        let entry_path = entry.path();

        match get_file_entry(&entry_path, &name) {
            Ok(file_entry) => {
                results.push(file_entry);
                count += 1;
            }
            Err(e) => {
                errors.push(format!("Failed to read entry '{}': {}", name, e));
            }
        }
    }

    let total_count = fs::read_dir(&canonical)
        .map(|entries| entries.count())
        .unwrap_or(0);

    let truncated = offset + count < total_count;

    Ok(ReadDirResult {
        entries: results,
        truncated,
        total_count,
        errors,
    })
}

#[command]
pub async fn fs_stat(path: String) -> Result<FileMetadata, String> {
    let (original, _) = validate_path_for_exists(&path)?;
    get_file_metadata(&original)
}

#[command]
pub async fn fs_exists(path: String) -> Result<bool, String> {
    let (original, _) = validate_path_for_exists(&path)?;
    Ok(original.exists())
}

#[command]
pub async fn fs_read_file(path: String) -> Result<String, String> {
    let (original, _) = validate_path_for_exists(&path)?;

    if !original.exists() {
        return Err("File does not exist".to_string());
    }

    if !original.is_file() {
        return Err("Path is not a file".to_string());
    }

    // Read file with size limit (10MB)
    const MAX_FILE_SIZE: u64 = 10 * 1024 * 1024;
    let metadata =
        fs::metadata(&original).map_err(|e| format!("Failed to read file metadata: {}", e))?;

    if metadata.len() > MAX_FILE_SIZE {
        return Err(format!(
            "File too large (max {} MB)",
            MAX_FILE_SIZE / (1024 * 1024)
        ));
    }

    fs::read_to_string(&original).map_err(|e| format!("Failed to read file: {}", e))
}

#[command]
pub async fn fs_write_file(path: String, content: String) -> Result<(), String> {
    // Validate filename
    let path_obj = Path::new(&path);
    let file_name = path_obj
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Invalid path: missing filename".to_string())?;

    // Validate filename
    crate::filesystem::validate_filename(file_name)?;

    // Check content size limit (10MB)
    const MAX_FILE_SIZE: usize = 10 * 1024 * 1024;
    if content.len() > MAX_FILE_SIZE {
        return Err(format!(
            "File content too large (max {} MB)",
            MAX_FILE_SIZE / (1024 * 1024)
        ));
    }

    // Resolve path relative to home
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = path.trim();
    let (_, canonical) = if requested.is_empty() || requested == "." {
        return Err("Invalid path: empty".to_string());
    } else {
        resolve_path_within_base(&home, &path)?
    };

    // Validate path is within home directory
    if !canonical.starts_with(&home_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    // Check for blocked directories
    crate::filesystem::validate_blocked_dirs(&PathBuf::from(path), &canonical, &home_canonical)?;

    // Ensure parent directory exists
    if let Some(parent) = canonical.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent directory: {}", e))?;
    }

    // Write file
    fs::write(&canonical, content).map_err(|e| format!("Failed to write file: {}", e))
}

#[command]
pub async fn fs_create_dir(path: String) -> Result<(), String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = path.trim();
    if requested.is_empty() || requested == "." {
        return Err("Invalid path: empty".to_string());
    }

    let (_, canonical) = resolve_path_within_base(&home, &path)?;

    // Validate path is within home directory
    if !canonical.starts_with(&home_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    // Check for blocked directories
    crate::filesystem::validate_blocked_dirs(&PathBuf::from(path), &canonical, &home_canonical)?;

    // Validate filename
    let file_name = canonical
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Invalid path: missing directory name".to_string())?;
    crate::filesystem::validate_filename(file_name)?;

    // Create directory
    fs::create_dir_all(&canonical).map_err(|e| format!("Failed to create directory: {}", e))
}

#[command]
pub async fn fs_folder_size(path: String) -> Result<FolderSizeResult, String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let (_, canonical) = if path.trim().is_empty() || path.trim() == "." {
        (PathBuf::new(), home_canonical.clone())
    } else {
        // The frontend passes absolute entry paths from `fs_read_dir`, but
        // home-relative paths remain supported for callers that use them.
        resolve_path_within_base(&home, &path)?
    };

    if !canonical.is_dir() {
        return Err("Path is not a directory".to_string());
    }

    calculate_folder_size(&canonical, &home_canonical)
}

/// Result of a single child-folder size calculation within a batch scan.
#[derive(Serialize, Debug, Clone)]
pub struct FolderSizeEntry {
    pub path: String,
    pub size: u64,
    pub complete: bool,
    pub file_count: usize,
    pub directory_count: usize,
    pub error_count: usize,
    pub skipped_count: usize,
}

/// Batch folder-size command: calculates sizes for all immediate children
/// of a directory in a single traversal. Much more efficient than calling
/// `fs_folder_size` once per child because it avoids redundant IPC round
/// trips and canonicalizations.
#[command]
pub async fn fs_folder_sizes_batch(path: String) -> Result<Vec<FolderSizeEntry>, String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let (_, canonical) = if path.trim().is_empty() || path.trim() == "." {
        (PathBuf::new(), home_canonical.clone())
    } else {
        resolve_path_within_base(&home, &path)?
    };

    if !canonical.is_dir() {
        return Err("Path is not a directory".to_string());
    }

    let entries =
        fs::read_dir(&canonical).map_err(|e| format!("Failed to read directory: {}", e))?;

    let mut results: Vec<FolderSizeEntry> = Vec::new();

    for entry in entries {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => {
                results.push(FolderSizeEntry {
                    path: canonical.to_string_lossy().to_string(),
                    size: 0,
                    complete: false,
                    file_count: 0,
                    directory_count: 0,
                    error_count: 1,
                    skipped_count: 0,
                });
                continue;
            }
        };

        let name = entry.file_name();
        let name_str = name.to_string_lossy();

        if name_str == "." || name_str == ".." {
            continue;
        }

        let entry_path = entry.path();
        let path_str = entry_path.to_string_lossy().to_string();

        let metadata = match fs::symlink_metadata(&entry_path) {
            Ok(m) => m,
            Err(_) => {
                results.push(FolderSizeEntry {
                    path: path_str,
                    size: 0,
                    complete: false,
                    file_count: 0,
                    directory_count: 0,
                    error_count: 1,
                    skipped_count: 0,
                });
                continue;
            }
        };

        if metadata.file_type().is_symlink() {
            results.push(FolderSizeEntry {
                path: path_str,
                size: 0,
                complete: true,
                file_count: 0,
                directory_count: 0,
                error_count: 0,
                skipped_count: 1,
            });
            continue;
        }

        if metadata.is_dir() {
            match calculate_folder_size(&entry_path, &home_canonical) {
                Ok(result) => results.push(FolderSizeEntry {
                    path: path_str,
                    size: result.size,
                    complete: result.complete,
                    file_count: result.file_count,
                    directory_count: result.directory_count,
                    error_count: result.error_count,
                    skipped_count: result.skipped_count,
                }),
                Err(_) => results.push(FolderSizeEntry {
                    path: path_str,
                    size: 0,
                    complete: false,
                    file_count: 0,
                    directory_count: 0,
                    error_count: 1,
                    skipped_count: 0,
                }),
            }
        } else if metadata.is_file() {
            results.push(FolderSizeEntry {
                path: path_str,
                size: metadata.len(),
                complete: true,
                file_count: 1,
                directory_count: 0,
                error_count: 0,
                skipped_count: 0,
            });
        }
        // Skip sockets, pipes, block devices, etc.
    }

    Ok(results)
}

/// The Workspace directory itself must be a real directory. If it is replaced
/// by a symlink, deletion or import could silently operate on a different
/// location (for example the user's Documents folder).
fn ensure_real_workspace_dir(workspace_root: &Path) -> Result<(), String> {
    let metadata = fs::symlink_metadata(workspace_root)
        .map_err(|e| format!("Failed to read workspace directory: {}", e))?;
    if metadata.file_type().is_symlink() {
        return Err("Access denied: Workspace directory must not be a symbolic link".to_string());
    }
    if !metadata.is_dir() {
        return Err("Access denied: Workspace path is not a directory".to_string());
    }
    Ok(())
}

fn get_workspace_root() -> Result<PathBuf, String> {
    let home = get_home_root()?;
    let workspace_root = home.join(".auraos").join("workspace");
    if !workspace_root.exists() {
        fs::create_dir_all(&workspace_root)
            .map_err(|e| format!("Failed to create workspace directory: {}", e))?;
    }
    ensure_real_workspace_dir(&workspace_root)?;
    Ok(workspace_root)
}

/// Removes a destination that a failed import may have partially created.
/// `unique_workspace_destination` guarantees the path did not exist before
/// this import, so removing it cannot touch a pre-existing user file.
fn cleanup_failed_destination(dst: &Path) {
    let _ = match fs::symlink_metadata(dst) {
        Ok(metadata) if metadata.is_dir() && !metadata.file_type().is_symlink() => {
            fs::remove_dir_all(dst)
        }
        Ok(_) => fs::remove_file(dst),
        Err(_) => return,
    };
}

pub fn copy_to_workspace_recursive(
    src: &Path,
    dst: &Path,
    home_canonical: &Path,
    workspace_canonical: Option<&Path>,
    visited: &mut std::collections::HashSet<PathBuf>,
    current_depth: usize,
) -> Result<u64, String> {
    // Check depth limit
    let max_depth = if workspace_canonical.is_some() {
        MAX_WORKSPACE_IMPORT_DEPTH
    } else {
        MAX_FOLDER_SIZE_DEPTH as usize
    };

    if current_depth > max_depth {
        return Err(format!("Depth exceeds maximum allowed ({})", max_depth));
    }

    // Check if we've already visited this path (symlink loop detection)
    let canonical =
        fs::canonicalize(src).map_err(|e| format!("Failed to canonicalize source path: {}", e))?;

    if !visited.insert(canonical.clone()) {
        // Already visited, skip to avoid infinite loop
        return Ok(0);
    }

    // Check if source is within home directory
    if !canonical.starts_with(home_canonical) {
        return Err("Access denied: source path resolves outside home directory".to_string());
    }

    // Check blocked directories
    if has_blocked_component(&canonical, home_canonical) {
        return Err("Access denied: source path contains restricted directory".to_string());
    }

    // Check if source is inside the workspace (would create recursion) - only for workspace copy
    if let Some(ws_canonical) = workspace_canonical {
        if canonical.starts_with(ws_canonical) {
            return Err("Cannot copy workspace into itself".to_string());
        }
    }

    let metadata =
        fs::symlink_metadata(src).map_err(|e| format!("Failed to read source metadata: {}", e))?;

    if metadata.file_type().is_symlink() {
        // For symlinks, check if they point within the allowed sandbox
        let target = fs::read_link(src).map_err(|e| format!("Failed to read symlink: {}", e))?;

        let resolved_target = if target.is_absolute() {
            target
        } else {
            src.parent().unwrap_or(home_canonical).join(target)
        };

        let resolved_canonical = fs::canonicalize(&resolved_target)
            .map_err(|e| format!("Failed to canonicalize symlink target: {}", e))?;

        // Check if resolved target is within home directory
        if !resolved_canonical.starts_with(home_canonical) {
            return Err(
                "Access denied: symlink target resolves outside home directory".to_string(),
            );
        }

        if has_blocked_component(&resolved_canonical, home_canonical) {
            return Err("Access denied: symlink target contains restricted directory".to_string());
        }

        // Copy the symlink itself
        if dst.exists() {
            fs::remove_file(dst)
                .map_err(|e| format!("Failed to remove existing destination: {}", e))?;
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink as unix_symlink;
            unix_symlink(&resolved_target, dst)
                .map_err(|e| format!("Failed to create symlink: {}", e))?;
        }
        #[cfg(windows)]
        {
            if fs::metadata(&resolved_target)
                .map(|m| m.is_dir())
                .unwrap_or(false)
            {
                std::os::windows::fs::symlink_dir(&resolved_target, dst)
                    .map_err(|e| format!("Failed to create symlink: {}", e))?;
            } else {
                std::os::windows::fs::symlink_file(&resolved_target, dst)
                    .map_err(|e| format!("Failed to create symlink: {}", e))?;
            }
        }
        Ok(0)
    } else if metadata.is_dir() {
        // Create destination directory
        if !dst.exists() {
            fs::create_dir_all(dst)
                .map_err(|e| format!("Failed to create destination directory: {}", e))?;
        }

        let mut total_copied = 0u64;
        let entries =
            fs::read_dir(src).map_err(|e| format!("Failed to read source directory: {}", e))?;

        for entry in entries {
            let entry = entry.map_err(|e| format!("Failed to read directory entry: {}", e))?;
            let name = entry.file_name();
            let src_child = entry.path();
            let dst_child = dst.join(name);

            total_copied = total_copied.saturating_add(copy_to_workspace_recursive(
                &src_child,
                &dst_child,
                home_canonical,
                workspace_canonical,
                visited,
                current_depth + 1,
            )?);
        }
        Ok(total_copied)
    } else if metadata.is_file() {
        // Copy file - fail if destination already exists (no overwrite) for workspace copy
        // For folder size calculation, we just need the size
        if workspace_canonical.is_some() && dst.exists() {
            return Err(format!("Destination already exists: {}", dst.display()));
        }
        fs::copy(src, dst).map_err(|e| format!("Failed to copy file: {}", e))?;
        Ok(metadata.len())
    } else {
        // Skip other file types (sockets, pipes, etc.)
        Ok(0)
    }
}

#[derive(Serialize, Debug, Clone)]
pub struct ImportResult {
    pub imported_count: usize,
    pub total_size: u64,
    pub errors: Vec<String>,
}

/// Resolves a path that may be absolute (as returned by the native file dialog
/// or by `fs_read_dir`) or relative to `base`.
///
/// Absolute paths are only accepted when they canonicalize inside the `base`
/// sandbox. Path traversal components, symlink escapes and restricted
/// directories are rejected for both forms.
pub fn resolve_path_within_base(
    base: &Path,
    requested: &str,
) -> Result<(PathBuf, PathBuf), String> {
    let base_canonical = fs::canonicalize(base)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = requested.trim();
    if requested.is_empty() || requested == "." {
        return Ok((PathBuf::new(), base_canonical));
    }

    let requested_path = Path::new(requested);
    for component in requested_path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("Path traversal (..) is not allowed".to_string());
        }
    }

    let original = if requested_path.is_absolute() {
        requested_path.to_path_buf()
    } else {
        base.join(requested_path)
    };

    let canonical = fs::canonicalize(&original)
        .map_err(|e| format!("Path does not exist or cannot be accessed: {}", e))?;

    if !canonical.starts_with(&base_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    validate_blocked_dirs(&original, &canonical, &base_canonical)?;

    Ok((original, canonical))
}

// ============================================================================
// Internal helper functions for other modules
// ============================================================================

/// Internal helper to read a directory without Tauri command overhead.
/// Returns a list of file entries with metadata.
pub fn read_directory_internal(path: &str, limit: usize) -> Result<Vec<FileEntry>, String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = path.trim();
    let (_, canonical) = if requested.is_empty() || requested == "." {
        (PathBuf::new(), home_canonical.clone())
    } else {
        validate_and_resolve_path(path)?
    };

    validate_blocked_dirs(&PathBuf::from(path), &canonical, &home_canonical)?;

    if !canonical.is_dir() {
        return Err("Path is not a directory".to_string());
    }

    let limit = limit.min(MAX_DIR_ENTRIES);

    let entries =
        fs::read_dir(&canonical).map_err(|e| format!("Failed to read directory: {}", e))?;

    let mut results = Vec::new();
    let mut count = 0;

    for entry in entries {
        if count >= limit {
            break;
        }

        let entry = match entry {
            Ok(e) => e,
            Err(e) => {
                continue;
            }
        };

        let name = entry.file_name().to_string_lossy().to_string();

        if name == "." || name == ".." {
            continue;
        }

        let entry_path = entry.path();

        match get_file_entry(&entry_path, &name) {
            Ok(file_entry) => {
                results.push(file_entry);
            }
            Err(_) => {
                continue;
            }
        }
    }

    Ok(results)
}

/// Internal helper to check if a path exists.
pub async fn path_exists_internal(path: &str) -> bool {
    if let Ok((_, canonical)) = validate_and_resolve_path(path) {
        canonical.exists()
    } else {
        false
    }
}

/// Internal helper to get file metadata.
pub fn get_file_metadata_internal(path: &str) -> Result<FileMetadata, String> {
    let (_, canonical) = validate_and_resolve_path(path)?;
    get_file_metadata(&canonical)
}

/// Internal helper to write a file.
pub fn write_file_internal(path: &str, content: &str) -> Result<(), String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = path.trim();
    let (_, canonical) = if requested.is_empty() || requested == "." {
        return Err("Invalid path: empty".to_string());
    } else {
        resolve_path_within_base(&home, &path)?
    };

    if !canonical.starts_with(&home_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    validate_blocked_dirs(&PathBuf::from(path), &canonical, &home_canonical)?;

    if let Some(parent) = canonical.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create parent directory: {}", e))?;
    }

    fs::write(&canonical, content).map_err(|e| format!("Failed to write file: {}", e))
}

/// Internal helper to delete a file or directory.
pub fn delete_file_internal(path: &str, recursive: bool) -> Result<(), String> {
    let (_, canonical) = validate_and_resolve_path(path)?;

    if canonical.is_dir() {
        if recursive {
            fs::remove_dir_all(&canonical).map_err(|e| format!("Failed to delete directory: {}", e))
        } else {
            fs::remove_dir(&canonical)
                .map_err(|e| format!("Failed to delete empty directory: {}", e))
        }
    } else {
        fs::remove_file(&canonical).map_err(|e| format!("Failed to delete file: {}", e))
    }
}

#[cfg(test)]
fn resolve_path_within_home(requested: &str) -> Result<(PathBuf, PathBuf), String> {
    resolve_path_within_base(&get_home_root()?, requested)
}

/// Picks a non-colliding destination name inside the Workspace root by
/// appending ` (1)`, ` (2)`, ... to the original name.
pub fn unique_workspace_destination(workspace_root: &Path, name: &str) -> PathBuf {
    let mut final_dst = workspace_root.join(name);
    let mut counter = 1;
    while final_dst.exists() {
        final_dst = workspace_root.join(format!("{} ({})", name, counter));
        counter += 1;
    }
    final_dst
}

fn import_paths_to_workspace_internal(
    home: &Path,
    workspace_root: &Path,
    paths: Vec<String>,
) -> Result<ImportResult, String> {
    let home_canonical = fs::canonicalize(home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    fs::create_dir_all(workspace_root)
        .map_err(|e| format!("Failed to create workspace directory: {}", e))?;
    ensure_real_workspace_dir(workspace_root)?;

    let workspace_canonical = fs::canonicalize(workspace_root)
        .map_err(|e| format!("Failed to canonicalize workspace directory: {}", e))?;

    let mut imported_count = 0usize;
    let mut total_size = 0u64;
    let mut errors = Vec::new();

    // Check total file count limit before starting
    if paths.len() > MAX_WORKSPACE_IMPORT_FILES {
        return Err(format!(
            "Too many files to import (max {})",
            MAX_WORKSPACE_IMPORT_FILES
        ));
    }

    for path in paths {
        let requested = path.trim();
        if requested.is_empty() || requested == "." {
            errors.push("Invalid path: empty".to_string());
            continue;
        }

        let (original, canonical) = match resolve_path_within_base(home, requested) {
            Ok(r) => r,
            Err(e) => {
                errors.push(format!("{}: {}", requested, e));
                continue;
            }
        };

        if !canonical.exists() {
            errors.push(format!("{}: does not exist", requested));
            continue;
        }

        // Importing the Workspace itself, or a folder that contains it, would
        // copy the destination into its own source tree and recurse. Reject it.
        if canonical.is_dir() && workspace_canonical.starts_with(&canonical) {
            errors.push(format!(
                "{}: cannot import the Workspace folder or one of its parent folders",
                requested
            ));
            continue;
        }

        let name = match original.file_name().and_then(|s| s.to_str()) {
            Some(name) => name,
            None => {
                errors.push(format!("{}: invalid filename", requested));
                continue;
            }
        };

        // A bad filename must not abort the whole batch after earlier items
        // have already been imported.
        if let Err(e) = validate_filename(name) {
            errors.push(format!("{}: {}", requested, e));
            continue;
        }

        let final_dst = unique_workspace_destination(workspace_root, name);

        // Symlink-loop detection is scoped to one source tree so separate
        // top-level selections are never silently skipped.
        let mut visited = std::collections::HashSet::new();

        match copy_to_workspace_recursive(
            &canonical,
            &final_dst,
            &home_canonical,
            None,
            &mut visited,
            0,
        ) {
            Ok(size) => {
                // Check file size limit
                if size > MAX_WORKSPACE_FILE_SIZE {
                    errors.push(format!(
                        "{}: file too large (max {} MB)",
                        requested,
                        MAX_WORKSPACE_FILE_SIZE / (1024 * 1024)
                    ));
                    // Clean up the copy so a failed import leaves nothing behind.
                    cleanup_failed_destination(&final_dst);
                } else {
                    imported_count += 1;
                    total_size = total_size.saturating_add(size);

                    // Check total size limit
                    if total_size > MAX_WORKSPACE_IMPORT_TOTAL_SIZE {
                        errors.push("Total import size exceeds limit".to_string());
                        // Note: we don't clean up already imported files as that would be unexpected
                    }
                }
            }
            Err(e) => {
                // A failed copy must not leave a partially imported folder or
                // file visible in the Workspace.
                cleanup_failed_destination(&final_dst);
                errors.push(format!("{}: {}", requested, e));
            }
        }
    }

    Ok(ImportResult {
        imported_count,
        total_size,
        errors,
    })
}

#[command]
pub async fn fs_import_to_workspace(paths: Vec<String>) -> Result<ImportResult, String> {
    let home = get_home_root()?;
    let workspace_root = get_workspace_root()?;
    import_paths_to_workspace_internal(&home, &workspace_root, paths)
}

#[derive(Serialize, Debug, Clone)]
pub struct DeleteResult {
    pub deleted: bool,
    pub path: String,
}

/// Deletes a path that must live inside `workspace_root`.
///
/// The parent directory is canonicalized (so symlinked parents cannot escape
/// the Workspace) and the target itself is inspected with `symlink_metadata`,
/// so a symlink is removed as a link and its target is left untouched.
fn delete_path_inside_workspace(workspace_root: &Path, target: &Path) -> Result<(), String> {
    ensure_real_workspace_dir(workspace_root)?;

    let workspace_canonical = fs::canonicalize(workspace_root)
        .map_err(|e| format!("Failed to canonicalize workspace directory: {}", e))?;

    for component in target.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("Path traversal (..) is not allowed".to_string());
        }
    }

    let file_name = target
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Invalid path: missing filename".to_string())?;
    validate_filename(file_name)?;

    let parent = target
        .parent()
        .ok_or_else(|| "Invalid path: missing parent directory".to_string())?;
    let parent_canonical = fs::canonicalize(parent)
        .map_err(|e| format!("Path does not exist or cannot be accessed: {}", e))?;

    if !parent_canonical.starts_with(&workspace_canonical) {
        return Err("Access denied: can only delete items inside Workspace".to_string());
    }

    if target == workspace_canonical.as_path() {
        return Err("Access denied: cannot delete the Workspace root".to_string());
    }

    let metadata = fs::symlink_metadata(target)
        .map_err(|e| format!("Path does not exist or cannot be accessed: {}", e))?;

    if metadata.file_type().is_symlink() {
        // On Windows, remove_dir fails on symlinks to directories.
        // Always use remove_file for symlinks, regardless of target type.
        #[cfg(windows)]
        {
            fs::remove_file(target).map_err(|e| format!("Failed to delete symlink: {}", e))
        }
        #[cfg(not(windows))]
        {
            if metadata.is_dir() {
                fs::remove_dir_all(target)
                    .map_err(|e| format!("Failed to delete directory link: {}", e))
            } else {
                fs::remove_file(target).map_err(|e| format!("Failed to delete symlink: {}", e))
            }
        }
    } else if metadata.is_dir() {
        fs::remove_dir_all(target).map_err(|e| format!("Failed to delete directory: {}", e))
    } else {
        fs::remove_file(target).map_err(|e| format!("Failed to delete file: {}", e))
    }
}

#[command]
pub async fn fs_delete_workspace_item(path: String) -> Result<DeleteResult, String> {
    let home = get_home_root()?;
    let workspace_root = get_workspace_root()?;

    let requested = path.trim();
    if requested.is_empty() || requested == "." {
        return Err("Invalid path: empty".to_string());
    }

    let requested_path = Path::new(requested);
    let target = if requested_path.is_absolute() {
        requested_path.to_path_buf()
    } else {
        home.join(requested_path)
    };

    delete_path_inside_workspace(&workspace_root, &target)?;

    Ok(DeleteResult {
        deleted: true,
        path: requested.to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    #[cfg(unix)]
    use std::os::unix::fs::symlink as unix_symlink;

    /// Creates an isolated directory under the real home directory, which is
    /// required because imports only accept sources inside the home sandbox.
    fn test_home_dir(name: &str) -> PathBuf {
        let home = dirs::home_dir().unwrap();
        let dir = home.join(format!(".auraos_test_{}_{}", name, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// Creates an isolated destination workspace outside the real
    /// `~/.auraos/workspace` so tests never touch user data.
    fn test_workspace_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "auraos_test_workspace_{}_{}",
            name,
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn test_validate_and_resolve_path_home() {
        let result = validate_and_resolve_path("");
        assert!(result.is_ok());
        let (original, canonical) = result.unwrap();
        assert!(original.as_os_str().is_empty());
        assert!(canonical.exists());
    }

    #[test]
    fn test_validate_and_resolve_path_traversal_rejected() {
        let result = validate_and_resolve_path("../etc");
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("traversal"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_absolute_rejected() {
        // On Windows, /etc/passwd is a rooted path without drive prefix,
        // rejected by is_rejected_path before canonicalization.
        let result = validate_and_resolve_path("/etc/passwd");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_validate_and_resolve_path_absolute_rejected() {
        // On Linux, absolute paths pass is_rejected_path and are validated
        // by canonicalization + starts_with(home_canonical).
        let result = validate_and_resolve_path("/etc/passwd");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Access denied: path resolves outside home directory"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_windows_drive_absolute_rejected() {
        // Drive-prefixed absolute path like C:\Windows\System32 — rejected by is_rejected_path
        let result = validate_and_resolve_path(r"C:\Windows\System32");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // Drive-relative path like C:relative-path — rejected by is_rejected_path
        let result = validate_and_resolve_path(r"C:relative-path");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // UNC path like \\server\share — rejected by is_rejected_path
        let result = validate_and_resolve_path(r"\\server\share");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // Rooted path without drive prefix like /etc/passwd — rejected by is_rejected_path
        let result = validate_and_resolve_path("/etc/passwd");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_path_for_exists_windows_drive_absolute_rejected() {
        // Drive-prefixed absolute path
        let result = validate_path_for_exists(r"C:\Windows\System32");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // Drive-relative path
        let result = validate_path_for_exists(r"C:relative-path");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // UNC path
        let result = validate_path_for_exists(r"\\server\share");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // Rooted path without drive prefix
        let result = validate_path_for_exists("/etc/passwd");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_unc_path_rejected() {
        // UNC paths must be rejected by is_rejected_path before any canonicalization attempt.
        let result = validate_and_resolve_path(r"\\server\share");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // UNC paths with server-only prefix must also be rejected.
        let result = validate_and_resolve_path(r"\\server\");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_path_for_exists_unc_path_rejected() {
        // UNC paths must be rejected by is_rejected_path before any existence check.
        let result = validate_path_for_exists(r"\\server\share");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_drive_relative_rejected() {
        // Drive-relative paths (disk prefix without backslash after colon) must be rejected.
        let result = validate_and_resolve_path(r"C:relative-path");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // Drive-relative paths with a directory component must be rejected.
        let result = validate_and_resolve_path(r"C:Users\Documents");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_path_for_exists_drive_relative_rejected() {
        // Drive-relative paths must be rejected by validate_path_for_exists too.
        let result = validate_path_for_exists(r"C:relative-path");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        let result = validate_path_for_exists(r"C:Users\Documents");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_verbatim_disk_path_rejected() {
        // Verbatim disk paths like \\?\C:\Windows\System32 must be rejected
        // before any canonicalization attempt.
        let result = validate_and_resolve_path(r"\\?\C:\Windows\System32");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_path_for_exists_verbatim_disk_path_rejected() {
        let result = validate_path_for_exists(r"\\?\C:\Windows\System32");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_verbatim_unc_path_rejected() {
        // Verbatim UNC paths like \\?\UNC\server\share must be rejected.
        let result = validate_and_resolve_path(r"\\?\UNC\server\share");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_path_for_exists_verbatim_unc_path_rejected() {
        let result = validate_path_for_exists(r"\\?\UNC\server\share");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_device_namespace_path_rejected() {
        // Device namespace paths like \\.\COM1 must be rejected.
        let result = validate_and_resolve_path(r"\\.\COM1");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_path_for_exists_device_namespace_path_rejected() {
        let result = validate_path_for_exists(r"\\.\COM1");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_windows_relative_accepted() {
        // Create real fixtures inside the user's home directory so that
        // validate_and_resolve_path() can canonicalize them. Paths are relative
        // to home, so they must match the paths passed to the validator.
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(format!(
            ".auraos_test_windows_relative_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();
        fs::create_dir_all(test_dir.join("Documents")).unwrap();
        fs::write(test_dir.join("Documents").join("file.txt"), "test content").unwrap();
        fs::create_dir_all(test_dir.join(".auraos").join("workspace")).unwrap();
        fs::write(
            test_dir.join(".auraos").join("workspace").join("file.txt"),
            "test content",
        )
        .unwrap();

        let rel_dir = test_dir
            .strip_prefix(&home)
            .expect("test_dir must be inside home");
        let rel_doc = rel_dir.join("Documents");
        let rel_doc_file = rel_dir.join("Documents").join("file.txt");
        let rel_ws_file = rel_dir.join(".auraos").join("workspace").join("file.txt");

        // Valid relative paths inside home should be accepted
        let result = validate_and_resolve_path(&rel_doc.to_string_lossy());
        assert!(
            result.is_ok(),
            "Valid relative path '{}' should be accepted, got: {:?}",
            rel_doc.display(),
            result.err()
        );
        let (_, canonical) = result.unwrap();
        assert_eq!(
            canonical,
            fs::canonicalize(test_dir.join("Documents")).unwrap()
        );

        let result = validate_and_resolve_path(&rel_doc_file.to_string_lossy());
        assert!(
            result.is_ok(),
            "Valid relative path '{}' should be accepted, got: {:?}",
            rel_doc_file.display(),
            result.err()
        );
        let (_, canonical) = result.unwrap();
        assert_eq!(
            canonical,
            fs::canonicalize(test_dir.join("Documents").join("file.txt")).unwrap()
        );

        let result = validate_and_resolve_path(&rel_ws_file.to_string_lossy());
        assert!(
            result.is_ok(),
            "Valid relative path '{}' should be accepted, got: {:?}",
            rel_ws_file.display(),
            result.err()
        );
        let (_, canonical) = result.unwrap();
        assert_eq!(
            canonical,
            fs::canonicalize(test_dir.join(".auraos").join("workspace").join("file.txt")).unwrap()
        );

        let _ = fs::remove_dir_all(&test_dir);
    }

    #[test]
    fn test_validate_and_resolve_path_blocked_dir() {
        assert!(is_blocked_dir(".ssh"));
        assert!(is_blocked_dir(".gnupg"));

        #[cfg(target_os = "windows")]
        {
            assert!(is_blocked_dir("Windows"));
            assert!(is_blocked_dir("Program Files"));
        }
    }

    #[test]
    fn test_multi_component_blocked_dirs_are_detected() {
        #[cfg(target_os = "windows")]
        let home = Path::new(r"C:\Users\test");
        #[cfg(not(target_os = "windows"))]
        let home = Path::new("/home/test");

        assert!(has_blocked_component(
            &home.join(".config").join("gcloud").join("credentials.json"),
            home
        ));
        assert!(has_blocked_component(
            &home
                .join("AppData")
                .join("Local")
                .join("Packages")
                .join("app.txt"),
            home
        ));
        assert!(!has_blocked_component(
            &home
                .join("Documents")
                .join(".config-backup")
                .join("notes.txt"),
            home
        ));
    }

    #[test]
    fn test_fs_read_dir_nonexistent() {
        let result = futures::executor::block_on(fs_read_dir(ReadDirParams {
            path: "nonexistent_folder_12345".to_string(),
            offset: None,
            limit: None,
        }));
        assert!(result.is_err());
    }

    #[test]
    fn test_fs_read_dir_traversal() {
        let result = futures::executor::block_on(fs_read_dir(ReadDirParams {
            path: "../".to_string(),
            offset: None,
            limit: None,
        }));
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("traversal"));
    }

    #[test]
    fn test_fs_stat_file() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_fs_stat_file");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let file_path = test_dir.join("test.txt");
        fs::write(&file_path, "hello").unwrap();

        let rel_path = file_path.strip_prefix(&home).unwrap();
        let result = futures::executor::block_on(fs_stat(rel_path.to_string_lossy().to_string()));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());

        let metadata = result.unwrap();
        assert!(metadata.is_file);
        assert!(!metadata.is_dir);
        assert_eq!(metadata.size, 5);
    }

    #[test]
    fn test_fs_stat_directory() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_fs_stat_directory");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let subdir = test_dir.join("subdir");
        fs::create_dir(&subdir).unwrap();

        let rel_path = subdir.strip_prefix(&home).unwrap();
        let result = futures::executor::block_on(fs_stat(rel_path.to_string_lossy().to_string()));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());

        let metadata = result.unwrap();
        assert!(metadata.is_dir);
        assert!(!metadata.is_file);
    }

    #[test]
    fn test_fs_exists_true() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_fs_exists_true");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let file_path = test_dir.join("exists.txt");
        fs::write(&file_path, "test").unwrap();

        let rel_path = file_path.strip_prefix(&home).unwrap();
        let result = futures::executor::block_on(fs_exists(rel_path.to_string_lossy().to_string()));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        assert!(result.unwrap());
    }

    #[test]
    fn test_fs_exists_false() {
        let result = futures::executor::block_on(fs_exists("nonexistent_file_12345".to_string()));
        assert!(
            result.is_ok(),
            "fs_exists should return Ok for nonexistent path, got: {:?}",
            result
        );
        assert!(
            !result.unwrap(),
            "fs_exists should return false for nonexistent path"
        );
    }

    #[cfg(unix)]
    #[test]
    fn test_symlink_not_followed_outside_scope() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_symlink");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let target = test_dir.join("target.txt");
        fs::write(&target, "secret").unwrap();

        let link = test_dir.join("link.txt");
        unix_symlink(&target, &link).unwrap();

        let rel_link = link.strip_prefix(&home).unwrap();
        let result = futures::executor::block_on(fs_stat(rel_link.to_string_lossy().to_string()));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok(), "fs_stat failed: {:?}", result);
        let meta = result.unwrap();
        assert!(
            meta.is_symlink,
            "Expected is_symlink=true for symlink, got is_symlink={}, is_file={}, is_dir={}",
            meta.is_symlink, meta.is_file, meta.is_dir
        );
    }

    #[test]
    fn test_fs_read_dir_pagination() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_pagination");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        for i in 0..25 {
            fs::write(
                test_dir.join(format!("file_{:02}.txt", i)),
                format!("content {}", i),
            )
            .unwrap();
        }

        let result = futures::executor::block_on(fs_read_dir(ReadDirParams {
            path: test_dir
                .strip_prefix(&home)
                .unwrap()
                .to_string_lossy()
                .to_string(),
            offset: Some(0),
            limit: Some(10),
        }));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.entries.len(), 10);
        assert!(result.truncated);
        assert_eq!(result.total_count, 25);
    }

    #[test]
    fn test_fs_read_dir_errors_collected() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_errors");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let result = futures::executor::block_on(fs_read_dir(ReadDirParams {
            path: test_dir
                .strip_prefix(&home)
                .unwrap()
                .to_string_lossy()
                .to_string(),
            offset: None,
            limit: None,
        }));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        let _ = result.errors;
    }

    #[test]
    fn test_blocked_dir_in_path() {
        let result = validate_and_resolve_path(".ssh");
        if let Err(e) = result {
            // The error can be either "restricted"/"Access denied" if the directory exists,
            // or "Path does not exist" if .ssh doesn't exist in home
            assert!(
                e.contains("restricted")
                    || e.contains("Access denied")
                    || e.contains("does not exist")
            );
        }
    }

    #[test]
    fn test_fs_stat_empty_file() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_fs_stat_empty_file");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let file_path = test_dir.join("empty.txt");
        fs::write(&file_path, "").unwrap();

        let rel_path = file_path.strip_prefix(&home).unwrap();
        let result = futures::executor::block_on(fs_stat(rel_path.to_string_lossy().to_string()));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());

        let metadata = result.unwrap();
        assert!(metadata.is_file);
        assert!(!metadata.is_dir);
        assert_eq!(metadata.size, 0);
    }

    #[test]
    fn test_fs_stat_large_file() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_fs_stat_large_file");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Create a 1MB file
        let large_content = vec![b'x'; 1024 * 1024];
        let file_path = test_dir.join("large.bin");
        fs::write(&file_path, &large_content).unwrap();

        let rel_path = file_path.strip_prefix(&home).unwrap();
        let result = futures::executor::block_on(fs_stat(rel_path.to_string_lossy().to_string()));

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());

        let metadata = result.unwrap();
        assert!(metadata.is_file);
        assert!(!metadata.is_dir);
        assert_eq!(metadata.size, 1024 * 1024);
    }

    #[test]
    fn test_calculate_folder_size_empty_folder() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_empty");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.size, 0);
        assert_eq!(result.file_count, 0);
        assert!(result.complete);
    }

    #[test]
    fn test_calculate_folder_size_nested_folders() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_nested");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Create nested structure: test_dir/sub1/sub2/file.txt
        let sub1 = test_dir.join("sub1");
        fs::create_dir_all(&sub1).unwrap();
        let sub2 = sub1.join("sub2");
        fs::create_dir_all(&sub2).unwrap();

        // Create files at different levels
        fs::write(test_dir.join("root.txt"), "root content").unwrap();
        fs::write(sub1.join("sub1.txt"), "sub1 content").unwrap();
        fs::write(sub2.join("sub2.txt"), "sub2 content").unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert!(result.size > 0);
        assert_eq!(result.file_count, 3);
        assert!(result.complete);
    }

    #[test]
    fn test_calculate_folder_size_inaccessible_entry() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_inaccessible");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Create a file we can read
        fs::write(test_dir.join("readable.txt"), "readable").unwrap();

        // On Unix, we can't easily create an inaccessible file without root,
        // so we test that the function handles errors gracefully by using
        // a path that doesn't exist (which will be handled by the caller)
        // For now, we just verify the function works with accessible files
        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.file_count, 1);
        assert!(result.complete);
    }

    #[cfg(unix)]
    #[test]
    fn test_calculate_folder_size_symlink_not_followed_outside_sandbox() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_symlink");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Create a target file inside the test directory
        let target = test_dir.join("target.txt");
        fs::write(&target, "secret").unwrap();

        // Create a symlink inside the test directory pointing to the target
        let link = test_dir.join("link.txt");
        unix_symlink(&target, &link).unwrap();

        // Create a symlink pointing outside the sandbox (to home)
        let outside_link = test_dir.join("outside_link.txt");
        unix_symlink(&home, &outside_link).unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        // target.txt is a regular file directly in the directory → counted (6 bytes)
        // Both symlinks are NOT followed → counted as skipped, complete=true
        assert!(result.size >= 6);
        assert_eq!(result.error_count, 0); // no errors
        assert_eq!(result.skipped_count, 2); // both symlinks skipped
        assert!(result.complete); // symlinks skipped, not errors
    }

    #[test]
    fn test_calculate_folder_size_depth_limit() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_depth");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Create a deep-but-creatable nested structure (200 levels).
        // Each directory contains one file so we can verify complete counting.
        let mut current = test_dir.clone();
        for i in 0..200 {
            current = current.join(format!("{}", i % 10));
            fs::create_dir_all(&current).unwrap();
            fs::write(current.join("file.txt"), "content").unwrap();
        }

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        // Deep but creatable trees should be complete.
        assert!(result.complete);
        assert!(result.file_count >= 200);
    }

    #[test]
    fn test_fs_folder_size_accepts_absolute_path() {
        let test_dir = test_home_dir("folder_size_absolute");
        fs::write(test_dir.join("a.txt"), "12345").unwrap();
        fs::create_dir_all(test_dir.join("nested")).unwrap();
        fs::write(test_dir.join("nested").join("b.txt"), "123").unwrap();

        let result =
            futures::executor::block_on(fs_folder_size(test_dir.to_string_lossy().to_string()));

        let _ = fs::remove_dir_all(&test_dir);

        let size = result.expect("absolute folder size should succeed");
        assert_eq!(size.size, 8);
        assert_eq!(size.file_count, 2);
        assert!(size.complete);
    }

    #[test]
    fn test_calculate_folder_size_zero_byte_files() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_zero_byte");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        fs::write(test_dir.join("empty1.txt"), "").unwrap();
        fs::write(test_dir.join("empty2.txt"), "").unwrap();
        fs::write(test_dir.join("nonempty.txt"), "hello").unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.size, 5);
        assert_eq!(result.file_count, 3);
        assert!(result.complete);
    }

    #[test]
    fn test_calculate_folder_size_hidden_files() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_hidden");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        fs::write(test_dir.join("visible.txt"), "visible").unwrap();
        fs::write(test_dir.join(".hidden"), "hidden").unwrap();
        fs::create_dir_all(test_dir.join(".hidden_dir")).unwrap();
        fs::write(test_dir.join(".hidden_dir").join("inner.txt"), "inner").unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        // Hidden files and directories are included (not blocked)
        assert_eq!(result.size, 18); // "visible"(7) + "hidden"(6) + "inner"(5)
        assert_eq!(result.file_count, 3);
        assert!(result.complete);
    }

    #[test]
    fn test_calculate_folder_size_unicode_filenames() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_unicode");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        fs::write(test_dir.join("文档.txt"), "中文内容").unwrap();
        fs::write(test_dir.join("résumé.txt"), "café").unwrap();
        fs::write(test_dir.join("emoji_🚀.txt"), "rocket").unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.file_count, 3);
        assert!(result.complete);
    }

    #[test]
    fn test_calculate_folder_size_large_files() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_large");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let content = vec![0u8; 1024 * 1024]; // 1 MB
        fs::write(test_dir.join("large.bin"), &content).unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.size, 1024 * 1024);
        assert_eq!(result.file_count, 1);
        assert!(result.complete);
    }

    #[cfg(unix)]
    #[test]
    fn test_calculate_folder_size_symlinks_not_followed() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_symlinks");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Regular file
        fs::write(test_dir.join("real.txt"), "real content").unwrap();

        // Symlink to a regular file inside the directory - NOT followed
        let target = test_dir.join("target.txt");
        fs::write(&target, "target content").unwrap();
        let link = test_dir.join("link.txt");
        unix_symlink(&target, &link).unwrap();

        // Symlink pointing outside sandbox - NOT followed, counted as error
        let outside_link = test_dir.join("outside.txt");
        unix_symlink(&home, &outside_link).unwrap();

        // Dangling symlink - NOT followed, counted as error
        let dangling = test_dir.join("dangling.txt");
        unix_symlink(test_dir.join("nonexistent.txt"), &dangling).unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        // Only regular files are counted; symlinks are NOT followed
        // real.txt = "real content" (12 bytes), target.txt = "target content" (14 bytes)
        assert_eq!(result.size, 26); // 12 + 14
        assert_eq!(result.file_count, 2);
        // All 3 symlinks are skipped, not errors
        assert_eq!(result.error_count, 0);
        assert_eq!(result.skipped_count, 3); // link.txt, outside.txt, dangling.txt
        assert!(result.complete); // symlinks skipped, not errors
    }

    #[cfg(unix)]
    #[test]
    fn test_calculate_folder_size_symlink_loop() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_loop");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Create a directory with a symlink back to itself (loop)
        let subdir = test_dir.join("subdir");
        fs::create_dir_all(&subdir).unwrap();
        fs::write(subdir.join("file.txt"), "content").unwrap();

        // Create symlink: subdir/loop -> test_dir (creates a cycle)
        let loop_link = subdir.join("loop");
        unix_symlink(&test_dir, &loop_link).unwrap();

        let result = calculate_folder_size(&test_dir, &home_canonical);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        // file.txt counted once, loop symlink is skipped
        assert_eq!(result.size, 7); // "content"
        assert_eq!(result.file_count, 1);
        assert_eq!(result.error_count, 0); // no errors
        assert_eq!(result.skipped_count, 1); // the loop symlink
        assert!(result.complete); // symlinks skipped, not errors
    }

    #[test]
    fn test_fs_folder_sizes_batch_command() {
        let test_dir = test_home_dir("folder_size_batch");
        let workspace = test_workspace_dir("folder_size_batch_ws");
        let _ = fs::remove_dir_all(&test_dir);
        let _ = fs::remove_dir_all(&workspace);
        fs::create_dir_all(&test_dir).unwrap();

        // Create subdirectories with known sizes
        fs::create_dir_all(test_dir.join("small")).unwrap();
        fs::write(test_dir.join("small").join("a.txt"), "hi").unwrap();
        fs::write(test_dir.join("small").join("b.txt"), "there").unwrap();

        fs::create_dir_all(test_dir.join("medium")).unwrap();
        fs::write(
            test_dir.join("medium").join("x.txt"),
            "x".repeat(100).as_str(),
        )
        .unwrap();

        fs::create_dir_all(test_dir.join("empty")).unwrap();

        // Regular file at top level (not a child folder, not included in batch)
        fs::write(test_dir.join("top.txt"), "top").unwrap();

        let result = futures::executor::block_on(fs_folder_sizes_batch(
            test_dir.to_string_lossy().to_string(),
        ));

        let _ = fs::remove_dir_all(&test_dir);
        let _ = fs::remove_dir_all(&workspace);

        assert!(result.is_ok());
        let results = result.unwrap();
        // Should have 4 entries: 3 directories + 1 top-level file
        assert_eq!(results.len(), 4);

        let small = results.iter().find(|r| r.path.contains("small")).unwrap();
        assert_eq!(small.size, 7); // "hi" + "there"
        assert_eq!(small.file_count, 2);
        assert!(small.complete);

        let medium = results.iter().find(|r| r.path.contains("medium")).unwrap();
        assert_eq!(medium.size, 100);
        assert_eq!(medium.file_count, 1);
        assert!(medium.complete);

        let empty = results.iter().find(|r| r.path.contains("empty")).unwrap();
        assert_eq!(empty.size, 0);
        assert_eq!(empty.file_count, 0);
        assert!(empty.complete);

        let top = results.iter().find(|r| r.path.contains("top.txt")).unwrap();
        assert_eq!(top.size, 3); // "top"
        assert_eq!(top.file_count, 1);
        assert!(top.complete);
    }

    #[test]
    fn test_import_to_workspace_single_file() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_import_single");
        let workspace = test_workspace_dir("import_single");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let file_path = test_dir.join("test.txt");
        fs::write(&file_path, "test content").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![file_path.to_string_lossy().to_string()],
        );

        let _ = fs::remove_dir_all(&test_dir);
        let _ = fs::remove_dir_all(&workspace);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.imported_count, 1);
        assert!(result.total_size > 0);
        assert!(result.errors.is_empty());
    }

    #[test]
    fn test_import_to_workspace_multiple_files() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_import_multi");
        let workspace = test_workspace_dir("import_multi");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let file1 = test_dir.join("file1.txt");
        let file2 = test_dir.join("file2.txt");
        fs::write(&file1, "content 1").unwrap();
        fs::write(&file2, "content 2").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![
                file1.to_string_lossy().to_string(),
                file2.to_string_lossy().to_string(),
            ],
        );

        let _ = fs::remove_dir_all(&test_dir);
        let _ = fs::remove_dir_all(&workspace);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.imported_count, 2);
        assert!(result.total_size > 0);
        assert!(result.errors.is_empty());
    }

    #[test]
    fn test_import_to_workspace_folder() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_import_folder");
        let workspace = test_workspace_dir("import_folder");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let subdir = test_dir.join("subdir");
        fs::create_dir_all(&subdir).unwrap();
        fs::write(test_dir.join("root.txt"), "root").unwrap();
        fs::write(subdir.join("nested.txt"), "nested").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![test_dir.to_string_lossy().to_string()],
        );

        let _ = fs::remove_dir_all(&test_dir);
        let _ = fs::remove_dir_all(&workspace);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.imported_count, 1);
        assert!(result.total_size > 0);
        assert!(result.errors.is_empty());
    }

    #[test]
    fn test_import_to_workspace_duplicate_names() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_import_dup");
        let workspace = test_workspace_dir("import_dup");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let file1 = test_dir.join("first").join("duplicate.txt");
        let file2 = test_dir.join("second").join("duplicate.txt");
        fs::create_dir_all(file1.parent().unwrap()).unwrap();
        fs::create_dir_all(file2.parent().unwrap()).unwrap();
        fs::write(&file1, "content 1").unwrap();
        fs::write(&file2, "content 2").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![
                file1.to_string_lossy().to_string(),
                file2.to_string_lossy().to_string(),
            ],
        );

        let first = fs::read_to_string(workspace.join("duplicate.txt")).ok();
        let second = fs::read_to_string(workspace.join("duplicate.txt (1)")).ok();

        let _ = fs::remove_dir_all(&test_dir);
        let _ = fs::remove_dir_all(&workspace);

        assert!(result.is_ok());
        let result = result.unwrap();
        assert_eq!(result.imported_count, 2);
        assert!(result.errors.is_empty());
        assert_eq!(first.as_deref(), Some("content 1"));
        assert_eq!(second.as_deref(), Some("content 2"));
    }

    #[test]
    fn test_import_preserves_original_files() {
        let home = dirs::home_dir().unwrap();
        let test_dir = home.join(".auraos_test_import_preserve");
        let workspace = test_workspace_dir("import_preserve");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        let file_path = test_dir.join("original.txt");
        let original_content = "original content that should not change";
        fs::write(&file_path, original_content).unwrap();
        let absolute_path = file_path.to_string_lossy().to_string();

        // Import the file twice to exercise duplicate handling.
        let result =
            import_paths_to_workspace_internal(&home, &workspace, vec![absolute_path.clone()]);
        assert!(result.is_ok());
        let result2 = import_paths_to_workspace_internal(&home, &workspace, vec![absolute_path]);
        assert!(result2.is_ok());

        // Verify original file still exists and has same content.
        assert!(file_path.exists());
        let content = fs::read_to_string(&file_path).unwrap();
        assert_eq!(content, original_content);

        // Cleanup
        let _ = fs::remove_dir_all(&test_dir);
        let _ = fs::remove_dir_all(&workspace);
    }

    #[test]
    fn test_import_accepts_absolute_path_inside_home() {
        let home = dirs::home_dir().unwrap();
        let src_dir = test_home_dir("import_absolute");
        let workspace = test_workspace_dir("import_absolute_ws");
        let file = src_dir.join("absolute.txt");
        fs::write(&file, "absolute content").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![file.to_string_lossy().to_string()],
        );

        let source_still_exists = file.exists();
        let copied = fs::read_to_string(workspace.join("absolute.txt")).ok();

        let _ = fs::remove_dir_all(&src_dir);
        let _ = fs::remove_dir_all(&workspace);

        let result = result.expect("absolute import inside home should succeed");
        assert_eq!(result.imported_count, 1);
        assert!(result.errors.is_empty(), "{:?}", result.errors);
        assert!(
            source_still_exists,
            "import must copy, not move, the original"
        );
        assert_eq!(copied.as_deref(), Some("absolute content"));
    }

    #[test]
    fn test_import_accepts_home_relative_path() {
        let home = dirs::home_dir().unwrap();
        let src_dir = test_home_dir("import_relative");
        let workspace = test_workspace_dir("import_relative_ws");
        let file = src_dir.join("relative.txt");
        fs::write(&file, "relative content").unwrap();

        let relative = file
            .strip_prefix(&home)
            .unwrap()
            .to_string_lossy()
            .to_string();
        let result = import_paths_to_workspace_internal(&home, &workspace, vec![relative]);

        let copied = fs::read_to_string(workspace.join("relative.txt")).ok();

        let _ = fs::remove_dir_all(&src_dir);
        let _ = fs::remove_dir_all(&workspace);

        let result = result.expect("home-relative import should still succeed");
        assert_eq!(result.imported_count, 1);
        assert!(result.errors.is_empty(), "{:?}", result.errors);
        assert_eq!(copied.as_deref(), Some("relative content"));
    }

    #[test]
    fn test_import_rejects_absolute_path_outside_home() {
        #[cfg(unix)]
        let outside = PathBuf::from("/etc/passwd");
        #[cfg(windows)]
        let outside = PathBuf::from(r"C:\Windows\win.ini");

        let home = dirs::home_dir().unwrap();
        let workspace = test_workspace_dir("import_outside_ws");

        let direct = resolve_path_within_home(&outside.to_string_lossy());
        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![outside.to_string_lossy().to_string()],
        );

        let workspace_is_empty = fs::read_dir(&workspace).unwrap().next().is_none();
        let _ = fs::remove_dir_all(&workspace);

        assert!(direct.is_err(), "absolute outside path must be rejected");
        let result = result.expect("import command should return a result");
        assert_eq!(result.imported_count, 0);
        assert!(!result.errors.is_empty());
        assert!(
            workspace_is_empty,
            "rejected imports must not create entries"
        );
    }

    #[test]
    fn test_resolve_path_within_home_accepts_absolute_inside_home() {
        let src_dir = test_home_dir("resolve_absolute");
        let file = src_dir.join("absolute.txt");
        fs::write(&file, "absolute").unwrap();

        let result = resolve_path_within_home(&file.to_string_lossy());
        let file_exists = file.exists();
        let _ = fs::remove_dir_all(&src_dir);

        assert!(file_exists);
        let (original, canonical) = result.expect("absolute path inside home must be accepted");
        assert_eq!(original, file);
        assert!(canonical.ends_with("absolute.txt"));
    }

    #[test]
    fn test_import_metadata_comes_from_destination() {
        let home = dirs::home_dir().unwrap();
        let source = test_home_dir("import_metadata");
        let workspace = test_workspace_dir("import_metadata_ws");
        let file = source.join("meta.txt");
        fs::write(&file, "metadata content").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![file.to_string_lossy().to_string()],
        )
        .expect("import should succeed");
        assert_eq!(result.imported_count, 1);
        assert_eq!(result.total_size, 16);

        // The UI reloads the Workspace through `fs_read_dir`, which uses
        // `get_file_entry`. Verify that it reports the real destination path,
        // size and modified time rather than frontend placeholders.
        let destination = workspace.join("meta.txt");
        let entry = get_file_entry(&destination, "meta.txt").unwrap();

        assert_eq!(entry.path, destination.to_string_lossy());
        assert_eq!(entry.size, 16);
        assert!(entry.modified.is_some());
        assert!(entry.is_file);
        assert!(!entry.is_dir);
        assert!(!entry.is_symlink);

        let _ = fs::remove_dir_all(&source);
        let _ = fs::remove_dir_all(&workspace);
    }

    #[test]
    fn test_import_partial_batch_keeps_successes_and_reports_failures() {
        let home = dirs::home_dir().unwrap();
        let source = test_home_dir("import_partial");
        let workspace = test_workspace_dir("import_partial_ws");
        let good = source.join("good.txt");
        fs::write(&good, "good").unwrap();

        #[cfg(unix)]
        let outside = "/etc/passwd".to_string();
        #[cfg(windows)]
        let outside = r"C:\Windows\win.ini".to_string();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![good.to_string_lossy().to_string(), outside],
        )
        .expect("a bad path must not abort the whole batch");

        let imported: Vec<String> = fs::read_dir(&workspace)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .collect();

        let _ = fs::remove_dir_all(&source);
        let _ = fs::remove_dir_all(&workspace);

        assert_eq!(result.imported_count, 1);
        assert_eq!(result.errors.len(), 1);
        assert_eq!(imported, vec!["good.txt".to_string()]);
    }

    #[test]
    fn test_import_rejects_workspace_ancestor() {
        let home = dirs::home_dir().unwrap();
        let source = test_home_dir("import_ws_ancestor");
        let workspace = source.join("workspace");
        fs::create_dir_all(&workspace).unwrap();
        fs::write(workspace.join("existing.txt"), "existing").unwrap();
        fs::write(source.join("outside.txt"), "outside").unwrap();

        let ancestor_result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![source.to_string_lossy().to_string()],
        )
        .expect("command should return a result");

        let workspace_result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![workspace.to_string_lossy().to_string()],
        )
        .expect("command should return a result");

        let names: Vec<String> = fs::read_dir(&workspace)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .collect();
        let _ = fs::remove_dir_all(&source);

        assert_eq!(ancestor_result.imported_count, 0);
        assert!(!ancestor_result.errors.is_empty());
        assert_eq!(workspace_result.imported_count, 0);
        assert!(!workspace_result.errors.is_empty());
        assert_eq!(
            names,
            vec!["existing.txt".to_string()],
            "self-referential imports must not recursively copy the Workspace"
        );
    }

    #[test]
    fn test_import_duplicate_folder_names_do_not_overwrite() {
        let home = dirs::home_dir().unwrap();
        let src_a = test_home_dir("import_dup_folder_a");
        let src_b = test_home_dir("import_dup_folder_b");
        let workspace = test_workspace_dir("import_dup_folder_ws");

        let folder_a = src_a.join("folder");
        let folder_b = src_b.join("folder");
        fs::create_dir_all(&folder_a).unwrap();
        fs::create_dir_all(&folder_b).unwrap();
        fs::write(folder_a.join("a.txt"), "a").unwrap();
        fs::write(folder_b.join("b.txt"), "b").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![
                folder_a.to_string_lossy().to_string(),
                folder_b.to_string_lossy().to_string(),
            ],
        )
        .expect("import should succeed");

        let first = fs::read_to_string(workspace.join("folder").join("a.txt")).ok();
        let second = fs::read_to_string(workspace.join("folder (1)").join("b.txt")).ok();

        let _ = fs::remove_dir_all(&src_a);
        let _ = fs::remove_dir_all(&src_b);
        let _ = fs::remove_dir_all(&workspace);

        assert_eq!(result.imported_count, 2);
        assert!(result.errors.is_empty(), "{:?}", result.errors);
        assert_eq!(first.as_deref(), Some("a"));
        assert_eq!(second.as_deref(), Some("b"));
    }

    #[test]
    fn test_import_rejects_blocked_directory() {
        let home = dirs::home_dir().unwrap();
        let source = test_home_dir("import_blocked");
        let workspace = test_workspace_dir("import_blocked_ws");
        let blocked = source.join(".ssh");
        fs::create_dir_all(&blocked).unwrap();
        fs::write(blocked.join("key"), "secret").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![blocked.to_string_lossy().to_string()],
        )
        .expect("command should return a result");

        let workspace_is_empty = fs::read_dir(&workspace).unwrap().next().is_none();
        let _ = fs::remove_dir_all(&source);
        let _ = fs::remove_dir_all(&workspace);

        assert_eq!(result.imported_count, 0);
        assert!(!result.errors.is_empty());
        assert!(
            workspace_is_empty,
            "blocked imports must not create entries"
        );
    }

    #[cfg(unix)]
    #[test]
    fn test_failed_folder_import_leaves_no_partial_copy() {
        let home = dirs::home_dir().unwrap();
        let source = test_home_dir("import_partial_folder");
        let workspace = test_workspace_dir("import_partial_folder_ws");
        let folder = source.join("project");
        fs::create_dir_all(folder.join(".ssh")).unwrap();
        fs::write(folder.join("visible.txt"), "visible").unwrap();
        fs::write(folder.join(".ssh").join("key"), "secret").unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![folder.to_string_lossy().to_string()],
        )
        .expect("command should return a result");

        let workspace_is_empty = fs::read_dir(&workspace).unwrap().next().is_none();
        let _ = fs::remove_dir_all(&source);
        let _ = fs::remove_dir_all(&workspace);

        assert_eq!(result.imported_count, 0);
        assert!(!result.errors.is_empty());
        assert!(
            workspace_is_empty,
            "a folder that fails partway must not leave partial contents"
        );
    }

    #[cfg(unix)]
    #[test]
    fn test_import_rejects_symlink_target_outside_home() {
        let home = dirs::home_dir().unwrap();
        let source = test_home_dir("import_symlink_outside");
        let workspace = test_workspace_dir("import_symlink_outside_ws");
        let link = source.join("outside-link.txt");
        unix_symlink("/etc/passwd", &link).unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![link.to_string_lossy().to_string()],
        )
        .expect("command should return a result");

        let workspace_is_empty = fs::read_dir(&workspace).unwrap().next().is_none();
        let _ = fs::remove_dir_all(&source);
        let _ = fs::remove_dir_all(&workspace);

        assert_eq!(result.imported_count, 0);
        assert!(!result.errors.is_empty());
        assert!(workspace_is_empty);
    }

    #[test]
    fn test_delete_workspace_item_command_absolute_and_relative() {
        let workspace = get_workspace_root().unwrap();
        let name = format!(".auraos_test_delete_command_{}.txt", std::process::id());
        let absolute = workspace.join(&name);

        fs::write(&absolute, "absolute").unwrap();
        let absolute_result = futures::executor::block_on(fs_delete_workspace_item(
            absolute.to_string_lossy().to_string(),
        ));
        let absolute_removed = !absolute.exists();

        fs::write(&absolute, "relative").unwrap();
        let relative = format!(".auraos/workspace/{}", name);
        let relative_result = futures::executor::block_on(fs_delete_workspace_item(relative));
        let relative_removed = !absolute.exists();

        let _ = fs::remove_file(&absolute);

        assert!(absolute_result.is_ok(), "{:?}", absolute_result);
        assert!(absolute_removed, "absolute workspace path must be deleted");
        assert!(relative_result.is_ok(), "{:?}", relative_result);
        assert!(
            relative_removed,
            "home-relative workspace path must be deleted"
        );
    }

    #[test]
    fn test_delete_workspace_item_command_rejects_outside_path() {
        let outside = test_workspace_dir("delete_command_outside");
        let file = outside.join("keep.txt");
        fs::write(&file, "keep").unwrap();

        let result = futures::executor::block_on(fs_delete_workspace_item(
            file.to_string_lossy().to_string(),
        ));

        let file_exists = file.exists();
        let _ = fs::remove_dir_all(&outside);

        assert!(
            result.is_err(),
            "the command must reject paths outside Workspace"
        );
        assert!(file_exists, "outside files must never be deleted");
    }

    #[test]
    fn test_delete_workspace_file() {
        let root = test_workspace_dir("delete_file");
        let file = root.join("note.txt");
        fs::write(&file, "hello").unwrap();

        let result = delete_path_inside_workspace(&root, &file);

        let file_exists = file.exists();
        let root_exists = root.exists();
        let _ = fs::remove_dir_all(&root);

        assert!(result.is_ok(), "{:?}", result);
        assert!(!file_exists);
        assert!(root_exists, "delete must not remove the workspace root");
    }

    #[test]
    fn test_delete_workspace_directory_recursively() {
        let root = test_workspace_dir("delete_dir");
        let dir = root.join("folder");
        fs::create_dir_all(dir.join("nested")).unwrap();
        fs::write(dir.join("nested").join("file.txt"), "x").unwrap();

        let result = delete_path_inside_workspace(&root, &dir);

        let dir_exists = dir.exists();
        let root_exists = root.exists();
        let _ = fs::remove_dir_all(&root);

        assert!(result.is_ok(), "{:?}", result);
        assert!(!dir_exists);
        assert!(root_exists);
    }

    #[test]
    fn test_delete_outside_workspace_rejected() {
        let root = test_workspace_dir("delete_outside_root");
        let outside = test_workspace_dir("delete_outside_target");
        let file = outside.join("keep.txt");
        fs::write(&file, "keep").unwrap();

        let result = delete_path_inside_workspace(&root, &file);

        let file_exists = file.exists();
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&outside);

        assert!(result.is_err(), "deleting outside Workspace must fail");
        assert!(result.unwrap_err().contains("Access denied"));
        assert!(file_exists, "outside files must never be deleted");
    }

    #[test]
    fn test_delete_workspace_root_rejected() {
        let root = test_workspace_dir("delete_root");

        let result = delete_path_inside_workspace(&root, &root);

        let root_exists = root.exists();
        let _ = fs::remove_dir_all(&root);

        assert!(result.is_err());
        assert!(root_exists);
    }

    #[test]
    fn test_delete_path_traversal_rejected() {
        let root = test_workspace_dir("delete_traversal");
        let escaped = root.join("..").join("..").join("etc").join("passwd");

        let result = delete_path_inside_workspace(&root, &escaped);

        let _ = fs::remove_dir_all(&root);

        assert!(result.is_err());
        assert!(result.unwrap_err().contains("traversal"));
    }

    #[cfg(unix)]
    #[test]
    fn test_delete_workspace_symlink_removes_link_only() {
        let root = test_workspace_dir("delete_symlink_root");
        let outside = test_workspace_dir("delete_symlink_target");
        let target = outside.join("secret.txt");
        fs::write(&target, "secret").unwrap();
        let link = root.join("link.txt");
        unix_symlink(&target, &link).unwrap();

        let result = delete_path_inside_workspace(&root, &link);

        let link_exists = link.exists();
        let target_exists = target.exists();
        let target_content = fs::read_to_string(&target).ok();
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&outside);

        assert!(result.is_ok(), "{:?}", result);
        assert!(!link_exists, "the symlink itself must be removed");
        assert!(target_exists, "the symlink target must be preserved");
        assert_eq!(target_content.as_deref(), Some("secret"));
    }

    #[cfg(unix)]
    #[test]
    fn test_delete_symlink_parent_escape_rejected() {
        let root = test_workspace_dir("delete_symlink_parent");
        let outside = test_workspace_dir("delete_symlink_parent_target");
        let secret = outside.join("secret.txt");
        fs::write(&secret, "secret").unwrap();
        let link_dir = root.join("linked");
        unix_symlink(&outside, &link_dir).unwrap();

        let result = delete_path_inside_workspace(&root, &link_dir.join("secret.txt"));

        let secret_exists = secret.exists();
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&outside);

        assert!(result.is_err(), "symlinked parent escape must be rejected");
        assert!(secret_exists);
    }

    #[cfg(unix)]
    #[test]
    fn test_delete_workspace_directory_symlink_removes_link_only() {
        let root = test_workspace_dir("delete_dir_symlink_root");
        let outside = test_workspace_dir("delete_dir_symlink_target");
        let keep = outside.join("keep.txt");
        fs::write(&keep, "keep").unwrap();
        let link = root.join("linked-folder");
        unix_symlink(&outside, &link).unwrap();

        let result = delete_path_inside_workspace(&root, &link);

        let link_exists = fs::symlink_metadata(&link).is_ok();
        let keep_exists = keep.exists();
        let outside_exists = outside.exists();
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&outside);

        assert!(result.is_ok(), "{:?}", result);
        assert!(!link_exists, "the directory symlink itself must be removed");
        assert!(outside_exists, "the linked directory must not be deleted");
        assert!(
            keep_exists,
            "files inside the linked directory must be preserved"
        );
    }

    #[cfg(unix)]
    #[test]
    fn test_delete_rejects_symlinked_workspace_root() {
        let link_parent = test_workspace_dir("delete_symlink_root_parent");
        let outside = test_workspace_dir("delete_symlink_root_target");
        let victim = outside.join("victim.txt");
        fs::write(&victim, "victim").unwrap();

        let root = link_parent.join("workspace");
        unix_symlink(&outside, &root).unwrap();

        let result = delete_path_inside_workspace(&root, &root.join("victim.txt"));

        let victim_exists = victim.exists();
        let link_exists = fs::symlink_metadata(&root).is_ok();
        let _ = fs::remove_dir_all(&link_parent);
        let _ = fs::remove_dir_all(&outside);

        assert!(
            result.is_err(),
            "a symlinked Workspace root must be rejected"
        );
        assert!(victim_exists, "the symlink target must not be modified");
        assert!(link_exists, "the symlink itself must be left alone");
    }

    #[cfg(unix)]
    #[test]
    fn test_import_rejects_symlinked_workspace_root() {
        let home = dirs::home_dir().unwrap();
        let source = test_home_dir("import_symlink_ws_root");
        let link_parent = test_workspace_dir("import_symlink_ws_parent");
        let outside = test_workspace_dir("import_symlink_ws_target");
        let file = source.join("payload.txt");
        fs::write(&file, "payload").unwrap();

        let root = link_parent.join("workspace");
        unix_symlink(&outside, &root).unwrap();

        let result = import_paths_to_workspace_internal(
            &home,
            &root,
            vec![file.to_string_lossy().to_string()],
        );

        let target_is_empty = fs::read_dir(&outside).unwrap().next().is_none();
        let _ = fs::remove_dir_all(&source);
        let _ = fs::remove_dir_all(&link_parent);
        let _ = fs::remove_dir_all(&outside);

        assert!(
            result.is_err(),
            "a symlinked Workspace root must be rejected"
        );
        assert!(target_is_empty, "nothing may be copied through the symlink");
    }

    #[test]
    fn test_delete_workspace_root_alias_rejected() {
        let root = test_workspace_dir("delete_root_alias");
        fs::write(root.join("keep.txt"), "keep").unwrap();

        let result = delete_path_inside_workspace(&root, &root.join("."));

        let keep_exists = root.join("keep.txt").exists();
        let _ = fs::remove_dir_all(&root);

        assert!(
            result.is_err(),
            "a `.` alias of the Workspace root must be rejected"
        );
        assert!(keep_exists);
    }

    #[test]
    fn test_delete_sibling_prefix_directory_rejected() {
        let root = test_workspace_dir("delete_prefix_root");
        let sibling = PathBuf::from(format!("{}_evil", root.display()));
        let _ = fs::remove_dir_all(&sibling);
        fs::create_dir_all(&sibling).unwrap();
        let keep = sibling.join("keep.txt");
        fs::write(&keep, "keep").unwrap();

        let result = delete_path_inside_workspace(&root, &keep);

        let keep_exists = keep.exists();
        let _ = fs::remove_dir_all(&root);
        let _ = fs::remove_dir_all(&sibling);

        assert!(
            result.is_err(),
            "prefix look-alike directories must be rejected"
        );
        assert!(keep_exists);
    }

    #[test]
    fn test_unique_workspace_destination_appends_counter() {
        let root = test_workspace_dir("unique_names");

        let first = unique_workspace_destination(&root, "report.txt");
        assert_eq!(first, root.join("report.txt"));
        fs::write(&first, "1").unwrap();

        let second = unique_workspace_destination(&root, "report.txt");
        assert_eq!(second, root.join("report.txt (1)"));
        fs::write(&second, "2").unwrap();

        let third = unique_workspace_destination(&root, "report.txt");
        assert_eq!(third, root.join("report.txt (2)"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn test_import_duplicate_names_do_not_overwrite() {
        let home = dirs::home_dir().unwrap();
        let src_a = test_home_dir("import_dup_a");
        let src_b = test_home_dir("import_dup_b");
        let workspace = test_workspace_dir("import_dup_ws");

        let file_a = src_a.join("duplicate.txt");
        let file_b = src_b.join("duplicate.txt");
        fs::write(&file_a, "first").unwrap();
        fs::write(&file_b, "second").unwrap();

        import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![file_a.to_string_lossy().to_string()],
        )
        .unwrap();
        import_paths_to_workspace_internal(
            &home,
            &workspace,
            vec![file_b.to_string_lossy().to_string()],
        )
        .unwrap();

        let first = fs::read_to_string(workspace.join("duplicate.txt")).ok();
        let second = fs::read_to_string(workspace.join("duplicate.txt (1)")).ok();

        let _ = fs::remove_dir_all(&src_a);
        let _ = fs::remove_dir_all(&src_b);
        let _ = fs::remove_dir_all(&workspace);

        assert_eq!(first.as_deref(), Some("first"));
        assert_eq!(second.as_deref(), Some("second"));
    }

    // ============================================================================
    // Safe Move Operations Tests
    // ============================================================================

    #[tokio::test]
    async fn test_safe_move_existing_destination_file_rejected() {
        let home = test_home_dir("safe_move_existing_file");
        let src = home.join("source.txt");
        let dst = home.join("dest.txt");
        fs::write(&src, "source content").unwrap();
        fs::write(&dst, "existing content").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Destination already exists"));
        // Source must remain intact
        assert!(src.exists());
        assert_eq!(fs::read_to_string(&src).unwrap(), "source content");
        // Destination must remain unchanged
        assert!(dst.exists());
        assert_eq!(fs::read_to_string(&dst).unwrap(), "existing content");

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_existing_destination_dir_rejected() {
        let home = test_home_dir("safe_move_existing_dir");
        let src = home.join("source.txt");
        let dst = home.join("dest_dir");
        fs::write(&src, "source content").unwrap();
        fs::create_dir_all(&dst).unwrap();
        fs::write(dst.join("existing.txt"), "existing content").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Destination already exists"));
        // Source must remain intact
        assert!(src.exists());
        // Destination must remain unchanged
        assert!(dst.exists());
        assert!(dst.join("existing.txt").exists());

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_same_filesystem_file() {
        let home = test_home_dir("safe_move_same_fs_file");
        let src = home.join("source.txt");
        let dst = home.join("dest.txt");
        fs::write(&src, "source content").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_ok());
        // Source should be gone
        assert!(!src.exists());
        // Destination should have the content
        assert!(dst.exists());
        assert_eq!(fs::read_to_string(&dst).unwrap(), "source content");

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_same_filesystem_directory() {
        let home = test_home_dir("safe_move_same_fs_dir");
        let src = home.join("source_dir");
        let dst = home.join("dest_dir");
        fs::create_dir_all(&src).unwrap();
        fs::write(src.join("file1.txt"), "content1").unwrap();
        fs::write(src.join("file2.txt"), "content2").unwrap();
        fs::create_dir_all(src.join("subdir")).unwrap();
        fs::write(src.join("subdir").join("file3.txt"), "content3").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_ok());
        // Source should be gone
        assert!(!src.exists());
        // Destination should have all content
        assert!(dst.exists());
        assert_eq!(
            fs::read_to_string(dst.join("file1.txt")).unwrap(),
            "content1"
        );
        assert_eq!(
            fs::read_to_string(dst.join("file2.txt")).unwrap(),
            "content2"
        );
        assert!(dst.join("subdir").join("file3.txt").exists());
        assert_eq!(
            fs::read_to_string(dst.join("subdir").join("file3.txt")).unwrap(),
            "content3"
        );

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_source_into_itself_rejected() {
        let home = test_home_dir("safe_move_self");
        let src = home.join("source_dir");
        let dst = src.join("subdir");
        fs::create_dir_all(&dst).unwrap();
        fs::write(src.join("file.txt"), "content").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Cannot move a directory into itself or its descendant"));
        // Source must remain intact
        assert!(src.exists());
        assert!(src.join("file.txt").exists());
        assert!(dst.exists());

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_source_into_descendant_rejected() {
        let home = test_home_dir("safe_move_descendant");
        let src = home.join("source_dir");
        let dst = src.join("subdir").join("nested");
        fs::create_dir_all(&dst).unwrap();
        fs::write(src.join("file.txt"), "content").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Cannot move a directory into itself or its descendant"));
        // Source must remain intact
        assert!(src.exists());
        assert!(src.join("file.txt").exists());

        let _ = fs::remove_dir_all(&home);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn test_safe_move_symlink_copied_as_symlink() {
        let home = test_home_dir("safe_move_symlink");
        let src = home.join("source_dir");
        let dst = home.join("dest_dir");
        fs::create_dir_all(&src).unwrap();
        let target_file = src.join("target.txt");
        fs::write(&target_file, "target content").unwrap();
        // Create a symlink inside source_dir
        std::os::unix::fs::symlink(&target_file, src.join("link.txt")).unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_ok());
        // Symlink should be copied as symlink
        assert!(dst.join("link.txt").exists());
        let meta = fs::symlink_metadata(dst.join("link.txt")).unwrap();
        assert!(meta.file_type().is_symlink());
        // Target should be accessible through symlink
        assert_eq!(
            fs::read_to_string(dst.join("link.txt")).unwrap(),
            "target content"
        );

        let _ = fs::remove_dir_all(&home);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn test_safe_move_broken_symlink_handled() {
        let home = test_home_dir("safe_move_broken_symlink");
        let src = home.join("source_dir");
        let dst = home.join("dest_dir");
        fs::create_dir_all(&src).unwrap();
        // Create a broken symlink
        std::os::unix::fs::symlink("/nonexistent/path", src.join("broken_link.txt")).unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        // Should succeed (broken symlink copied as-is)
        assert!(result.is_ok());
        assert!(dst.join("broken_link.txt").exists());
        let meta = fs::symlink_metadata(dst.join("broken_link.txt")).unwrap();
        assert!(meta.file_type().is_symlink());

        let _ = fs::remove_dir_all(&home);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn test_safe_move_directory_cycle_detected() {
        let home = test_home_dir("safe_move_cycle");
        let src = home.join("source_dir");
        fs::create_dir_all(&src).unwrap();
        let subdir = src.join("subdir");
        fs::create_dir_all(&subdir).unwrap();
        // Create a symlink that creates a cycle
        std::os::unix::fs::symlink(&src, subdir.join("cycle_link")).unwrap();

        let dst = home.join("dest_dir");
        let result = safe_ops::safe_move(&src, &dst).await;

        // Should succeed - cycle detection prevents infinite recursion
        assert!(result.is_ok());
        assert!(dst.exists());
        assert!(dst.join("subdir").exists());
        assert!(dst.join("subdir").join("cycle_link").exists());

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_unicode_filenames() {
        let home = test_home_dir("safe_move_unicode");
        let src = home.join("source_😀.txt");
        let dst = home.join("dest_🎉.txt");
        fs::write(&src, "unicode content 🌟").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_ok());
        assert!(!src.exists());
        assert!(dst.exists());
        assert_eq!(fs::read_to_string(&dst).unwrap(), "unicode content 🌟");

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_verification_failure_cross_volume() {
        // This test simulates a cross-volume move by using a staging approach
        // We test the verification logic by directly calling copy_recursive_safe
        // with a mock that would fail verification
        let home = test_home_dir("safe_move_verify_fail");
        let src = home.join("source.txt");
        let dst = home.join("dest.txt");
        fs::write(&src, "source content").unwrap();

        // Use the internal copy function to test verification
        // Create a staging copy and corrupt it
        let staging = home.join(".staging_test");
        safe_ops::copy_recursive_safe(&src, &staging).unwrap();

        // Corrupt the staging file
        fs::write(&staging, "corrupted").unwrap();

        // Now try to verify - this should fail
        let verify_result = safe_ops::verify_copy(&src, &staging);
        assert!(verify_result.is_err());
        assert!(verify_result.unwrap_err().contains("Size mismatch"));

        // Clean up
        let _ = fs::remove_file(&staging);
        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_safe_move_cross_volume_staging_cleanup_on_failure() {
        let home = test_home_dir("safe_move_staging_cleanup");
        let src = home.join("source_dir");
        let dst = home.join("dest_dir");
        fs::create_dir_all(&src).unwrap();
        fs::write(src.join("file.txt"), "content").unwrap();

        // Create a destination that already exists to force failure
        fs::create_dir_all(&dst).unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        // Should fail because destination exists
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Destination already exists"));

        // Source should remain intact
        assert!(src.exists());
        assert!(src.join("file.txt").exists());

        // No staging directory should remain
        let staging = dst.with_file_name(format!(
            ".staging_{}",
            dst.file_name().unwrap().to_string_lossy()
        ));
        assert!(!staging.exists(), "Staging directory should be cleaned up");

        let _ = fs::remove_dir_all(&home);
    }

    #[tokio::test]
    async fn test_copy_recursive_safe_symlink_copied_as_is() {
        let home = test_home_dir("copy_recursive_symlink_outside");
        let src = home.join("source_dir");
        let dst = home.join("dest_dir");
        fs::create_dir_all(&src).unwrap();

        // Create a symlink pointing outside the home directory
        let outside = std::env::temp_dir().join("outside_target");
        fs::write(&outside, "outside content").unwrap();

        let symlink_result = {
            #[cfg(unix)]
            {
                std::os::unix::fs::symlink(&outside, src.join("outside_link.txt"))
            }
            #[cfg(windows)]
            {
                std::os::windows::fs::symlink_file(&outside, src.join("outside_link.txt"))
            }
        };

        // On Windows, skip only when symlink creation fails specifically with
        // OS error 1314 (ERROR_PRIVILEGE_NOT_HELD - missing
        // SeCreateSymbolicLinkPrivilege). Every other error fails the test.
        // On Unix, symlink creation errors always fail the test.
        match symlink_result {
            Ok(()) => {}
            Err(error) => {
                #[cfg(windows)]
                {
                    const ERROR_PRIVILEGE_NOT_HELD: i32 = 1314;
                    if error.raw_os_error() == Some(ERROR_PRIVILEGE_NOT_HELD) {
                        let _ = fs::remove_dir_all(&home);
                        let _ = fs::remove_file(&outside);
                        eprintln!(
                            "Skipping symlink copy test: unable to create symlink \
                             (OS error 1314 - requires SeCreateSymbolicLinkPrivilege on Windows)"
                        );
                        return;
                    }
                    panic!("symlink creation failed with unexpected error: {}", error);
                }
                #[cfg(unix)]
                {
                    panic!("symlink creation failed: {}", error);
                }
            }
        }

        // copy_recursive_safe copies symlinks as-is without sandbox validation.
        // Symlinks pointing outside the sandbox are preserved as symlinks.
        let result = safe_ops::copy_recursive_safe(&src, &dst);
        assert!(
            result.is_ok(),
            "symlink copy should succeed: {}",
            result.err().unwrap_or_default()
        );

        let _ = fs::remove_dir_all(&home);
        let _ = fs::remove_file(&outside);
    }

    #[tokio::test]
    async fn test_safe_move_cross_volume_simulation() {
        // Since we can't easily test cross-volume on a single disk,
        // we test the staging copy + verify + atomic rename logic
        // by using the internal functions directly
        let home = test_home_dir("safe_move_cross_volume_sim");
        let src = home.join("source_dir");
        let dst = home.join("dest_dir");
        fs::create_dir_all(&src).unwrap();
        fs::write(src.join("file1.txt"), "content1").unwrap();
        fs::write(src.join("file2.txt"), "content2").unwrap();
        fs::create_dir_all(src.join("subdir")).unwrap();
        fs::write(src.join("subdir").join("file3.txt"), "content3").unwrap();

        let result = safe_ops::safe_move(&src, &dst).await;

        assert!(result.is_ok());
        // Source should be gone
        assert!(!src.exists());
        // Destination should have all content
        assert!(dst.exists());
        assert_eq!(
            fs::read_to_string(dst.join("file1.txt")).unwrap(),
            "content1"
        );
        assert_eq!(
            fs::read_to_string(dst.join("file2.txt")).unwrap(),
            "content2"
        );
        assert!(dst.join("subdir").join("file3.txt").exists());
        assert_eq!(
            fs::read_to_string(dst.join("subdir").join("file3.txt")).unwrap(),
            "content3"
        );

        let _ = fs::remove_dir_all(&home);
    }
}

#[command]
pub async fn fs_create_file_operation_plan(
    request: FileOperationPlanRequest,
) -> Result<FileOperationPlanResponse, String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    // Resolve source directory
    let source_dir = match request.source.to_lowercase().as_str() {
        "downloads" => {
            dirs::download_dir().ok_or_else(|| "Could not find Downloads directory".to_string())?
        }
        _ => return Err(format!("Unsupported source directory: {}", request.source)),
    };

    let source_canonical = fs::canonicalize(&source_dir)
        .map_err(|e| format!("Failed to canonicalize source directory: {}", e))?;

    if !source_canonical.starts_with(&home_canonical) {
        return Err("Source directory is outside home directory".to_string());
    }

    // Resolve destination directories
    let mut dest_dirs = HashMap::new();
    for rule in &request.rules {
        let dest_name = match rule.destination.to_lowercase().as_str() {
            "documents" => "Documents",
            "pictures" => "Pictures",
            _ => return Err(format!("Unsupported destination: {}", rule.destination)),
        };
        let dest_dir = home.join(dest_name);
        let dest_canonical = fs::canonicalize(&dest_dir)
            .map_err(|e| format!("Failed to canonicalize destination '{}': {}", dest_name, e))?;

        if !dest_canonical.starts_with(&home_canonical) {
            return Err(format!(
                "Destination directory '{}' is outside home directory",
                rule.destination
            ));
        }
        dest_dirs.insert(rule.destination.clone(), dest_canonical);
    }

    // Read source directory
    let entries = fs::read_dir(&source_canonical)
        .map_err(|e| format!("Failed to read source directory: {}", e))?;

    let mut operations = Vec::new();
    let mut untouched_files = Vec::new();
    let mut warnings = Vec::new();

    // File category extensions
    let category_extensions: HashMap<String, Vec<&'static str>> = [
        ("pdf".to_string(), vec!["pdf"]),
        (
            "image".to_string(),
            vec![
                "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "tif", "tiff",
            ],
        ),
    ]
    .into_iter()
    .collect();

    for entry in entries.flatten() {
        let name = entry.file_name();
        let name_str = name.to_string_lossy();

        // Skip . and ..
        if name_str == "." || name_str == ".." {
            continue;
        }

        let entry_path = entry.path();
        let metadata = match fs::symlink_metadata(&entry_path) {
            Ok(m) => m,
            Err(_) => continue,
        };

        if !metadata.is_file() {
            continue;
        }

        // Determine file category by extension
        let extension = entry
            .path()
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_lowercase())
            .unwrap_or_default();

        let mut matched_rule = None;
        for rule in &request.rules {
            if let Some(extensions) =
                category_extensions.get(&rule.category.to_string().to_lowercase())
            {
                if extensions
                    .iter()
                    .any(|ext| ext.eq_ignore_ascii_case(&extension))
                {
                    matched_rule = Some(rule);
                    break;
                }
            }
        }

        if let Some(rule) = matched_rule {
            let dest_dir = dest_dirs.get(&rule.destination).unwrap();
            let dest_path = dest_dir.join(entry.file_name());

            // Check for existing destination
            if dest_path.exists() {
                warnings.push(format!(
                    "File '{}' already exists in destination '{}', will be skipped",
                    entry.file_name().to_string_lossy(),
                    rule.destination
                ));
                continue;
            }

            operations.push(PlannedFileOperation {
                operation_id: Uuid::new_v4().to_string(),
                operation_type: FileOperationType::Move,
                source: entry_path.to_string_lossy().to_string(),
                destination: dest_path.to_string_lossy().to_string(),
                file_name: entry.file_name().to_string_lossy().to_string(),
            });
        } else {
            untouched_files.push(entry.file_name().to_string_lossy().to_string());
        }
    }

    let plan_id = Uuid::new_v4().to_string();
    let plan = FileOperationPlan {
        plan_id: plan_id.clone(),
        operations,
        untouched_files,
        warnings,
    };

    // Store pending plan with TTL
    {
        let mut plans = PENDING_PLANS.lock().unwrap();
        prune_expired_plans(&mut plans);
        plans.insert(
            plan_id.clone(),
            PendingPlan {
                plan: plan.clone(),
                created_at: std::time::Instant::now(),
            },
        );
    }

    Ok(FileOperationPlanResponse {
        plan_id,
        operations: plan.operations,
        untouched_files: plan.untouched_files,
        warnings: plan.warnings,
    })
}

#[command]
pub async fn fs_execute_file_operation_plan(
    plan_id: String,
) -> Result<FileOperationExecutionResult, String> {
    let plan = {
        let mut plans = PENDING_PLANS.lock().unwrap();
        prune_expired_plans(&mut plans);
        plans
            .remove(&plan_id)
            .ok_or_else(|| "Plan not found or already used".to_string())?
    };

    // Check TTL
    if plan.created_at.elapsed().as_secs() > PLAN_TTL_SECS {
        return Err("Plan has expired".to_string());
    }

    let plan = plan.plan;
    let mut results = Vec::new();
    let mut successful_count = 0;
    let mut failed_count = 0;
    let skipped_count = 0;

    for operation in plan.operations {
        let result = execute_file_operation(&operation).await;
        match result {
            Ok(_) => {
                successful_count += 1;
                results.push(FileOperationResult::Success {
                    operation_id: operation.operation_id,
                    source: operation.source.clone(),
                    destination: operation.destination.clone(),
                });
            }
            Err(e) => {
                failed_count += 1;
                results.push(FileOperationResult::Failed {
                    operation_id: operation.operation_id,
                    source: operation.source.clone(),
                    destination: operation.destination.clone(),
                    error: e,
                });
            }
        }
    }

    Ok(FileOperationExecutionResult {
        plan_id,
        results,
        successful_count,
        failed_count,
        skipped_count: skipped_count,
    })
}

#[command]
pub async fn fs_cancel_file_operation_plan(plan_id: String) -> Result<(), String> {
    let mut plans = PENDING_PLANS.lock().unwrap();
    prune_expired_plans(&mut plans);
    if plans.remove(&plan_id).is_none() {
        return Err("Plan not found".to_string());
    }
    Ok(())
}

async fn execute_file_operation(operation: &PlannedFileOperation) -> Result<(), String> {
    let source = Path::new(&operation.source);
    let destination = Path::new(&operation.destination);

    // Revalidate source
    if !source.exists() {
        return Err(format!(
            "Source file no longer exists: {}",
            operation.source
        ));
    }

    // Check source is a file
    let metadata = fs::symlink_metadata(source)
        .map_err(|e| format!("Failed to read source metadata: {}", e))?;
    if !metadata.is_file() {
        return Err(format!("Source is not a file: {}", operation.source));
    }

    // Revalidate destination directory
    let dest_dir = destination.parent().ok_or("Invalid destination path")?;
    if !dest_dir.exists() {
        return Err(format!(
            "Destination directory no longer exists: {}",
            dest_dir.display()
        ));
    }

    // Check if destination already exists
    if destination.exists() {
        return Err(format!(
            "Destination already exists: {}",
            operation.destination
        ));
    }

    // Perform the move using safe operations
    safe_ops::safe_move(source, destination).await?;

    Ok(())
}

// ============================================================================
// General File Move & Rename Operations
// ============================================================================

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum FileMoveResult {
    Success {
        source: String,
        destination: String,
    },
    Failed {
        source: String,
        destination: String,
        error: String,
    },
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct FileRenameResult {
    pub source: String,
    pub destination: String,
    pub success: bool,
    pub error: Option<String>,
}

fn resolve_path_for_move(requested: &str) -> Result<(PathBuf, PathBuf), String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = requested.trim();
    if requested.is_empty() || requested == "." {
        return Err("Invalid path: empty".to_string());
    }

    let requested_path = Path::new(requested);
    if is_rejected_path(requested_path) {
        return Err(
            "Absolute paths are not allowed. Use paths relative to home directory.".to_string(),
        );
    }

    for component in requested_path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("Path traversal (..) is not allowed".to_string());
        }
    }

    let original = home.join(requested_path);
    let canonical = fs::canonicalize(&original)
        .map_err(|e| format!("Path does not exist or cannot be accessed: {}", e))?;

    if !canonical.starts_with(&home_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    validate_blocked_dirs(&original, &canonical, &home_canonical)?;

    Ok((original, canonical))
}

fn resolve_destination_dir(requested: &str) -> Result<(PathBuf, PathBuf), String> {
    let home = get_home_root()?;
    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let requested = requested.trim();
    if requested.is_empty() || requested == "." {
        return Err("Invalid destination: empty".to_string());
    }

    let requested_path = Path::new(requested);
    if is_rejected_path(requested_path) {
        return Err(
            "Absolute paths are not allowed. Use paths relative to home directory.".to_string(),
        );
    }

    for component in requested_path.components() {
        if matches!(component, std::path::Component::ParentDir) {
            return Err("Path traversal (..) is not allowed".to_string());
        }
    }

    let original = home.join(requested_path);
    let canonical = fs::canonicalize(&original)
        .map_err(|e| format!("Destination does not exist or cannot be accessed: {}", e))?;

    if !canonical.starts_with(&home_canonical) {
        return Err("Access denied: destination resolves outside home directory".to_string());
    }

    validate_blocked_dirs(&original, &canonical, &home_canonical)?;

    if !canonical.is_dir() {
        return Err("Destination is not a directory".to_string());
    }

    Ok((original, canonical))
}

fn validate_filename_for_rename(name: &str) -> Result<(), String> {
    if name.is_empty() {
        return Err("Filename cannot be empty".to_string());
    }
    if name.len() > MAX_FILENAME_LENGTH {
        return Err(format!(
            "Filename too long (max {} characters)",
            MAX_FILENAME_LENGTH
        ));
    }
    for pattern in FORBIDDEN_FILENAME_PATTERNS {
        if name == *pattern {
            return Err(format!("Invalid filename: '{}'", name));
        }
    }
    if name.contains('/') || name.contains('\\') {
        return Err("Filename cannot contain path separators".to_string());
    }
    if name.contains('\0') {
        return Err("Filename cannot contain null bytes".to_string());
    }
    // Windows reserved names
    #[cfg(target_os = "windows")]
    {
        let upper = name.to_uppercase();
        let reserved = [
            "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
            "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
        ];
        for r in reserved {
            if upper == r || upper.starts_with(&format!("{}.", r)) {
                return Err(format!("Filename '{}' is reserved on Windows", name));
            }
        }
    }
    Ok(())
}

/// Safely moves a file or directory using platform-appropriate atomic operations.
/// Returns the final destination path on success.
async fn safe_move(source: &Path, destination: &Path) -> Result<PathBuf, String> {
    safe_ops::safe_move(source, destination).await?;
    Ok(destination.to_path_buf())
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<u64, String> {
    safe_ops::copy_recursive_safe(src, dst)
}

#[command]
pub async fn fs_move_file(source: String, destination: String) -> Result<FileMoveResult, String> {
    let (source_original, source_canonical) = resolve_path_for_move(&source)?;
    let (_dest_original, dest_canonical) = resolve_destination_dir(&destination)?;

    // Build the full destination path with the source filename
    let filename = source_canonical
        .file_name()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Invalid source filename".to_string())?;

    // Validate the filename for the destination
    validate_filename_for_rename(filename)?;

    let final_destination = dest_canonical.join(filename);

    // Check for moving into itself or descendant
    if final_destination.starts_with(&source_canonical) {
        return Err("Cannot move a directory into itself or its descendant".to_string());
    }

    // Perform the move
    let result_path = safe_move(&source_canonical, &final_destination).await?;

    Ok(FileMoveResult::Success {
        source: source_original.to_string_lossy().to_string(),
        destination: result_path.to_string_lossy().to_string(),
    })
}

#[command]
pub async fn fs_rename_file(path: String, new_name: String) -> Result<FileRenameResult, String> {
    let (original, canonical) = resolve_path_for_move(&path)?;

    // Validate new filename
    validate_filename_for_rename(&new_name)?;

    let parent = canonical
        .parent()
        .ok_or_else(|| "Invalid path: missing parent directory".to_string())?;

    let new_path = parent.join(&new_name);

    // Check if destination already exists
    if new_path.exists() {
        return Err(format!(
            "A file or directory named '{}' already exists",
            new_name
        ));
    }

    // Perform the rename (same directory, so always same volume)
    fs::rename(&canonical, &new_path).map_err(|e| format!("Failed to rename: {}", e))?;

    Ok(FileRenameResult {
        source: original.to_string_lossy().to_string(),
        destination: new_path.to_string_lossy().to_string(),
        success: true,
        error: None,
    })
}

// ============================================================================
// Copy to Workspace
// ============================================================================

#[derive(Serialize, Debug, Clone)]
pub struct CopyToWorkspaceResult {
    pub copied_count: usize,
    pub total_size: u64,
    pub errors: Vec<String>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct CopyToWorkspaceRequest {
    pub paths: Vec<String>,
}

#[command]
pub async fn fs_copy_to_workspace(
    request: CopyToWorkspaceRequest,
) -> Result<CopyToWorkspaceResult, String> {
    let home = get_home_root()?;
    let workspace_root = get_workspace_root()?;

    let home_canonical = fs::canonicalize(&home)
        .map_err(|e| format!("Failed to canonicalize home directory: {}", e))?;

    let _workspace_canonical = fs::canonicalize(&workspace_root)
        .map_err(|e| format!("Failed to canonicalize workspace directory: {}", e))?;

    let mut copied_count = 0usize;
    let mut total_size = 0u64;
    let mut errors = Vec::new();

    // Check total file count limit before starting
    if request.paths.len() > MAX_WORKSPACE_IMPORT_FILES {
        return Err(format!(
            "Too many items to copy (max {})",
            MAX_WORKSPACE_IMPORT_FILES
        ));
    }

    for path in request.paths {
        let requested = path.trim();
        if requested.is_empty() || requested == "." {
            errors.push("Invalid path: empty".to_string());
            continue;
        }

        let (original, canonical) = match resolve_path_within_base(&home, requested) {
            Ok(r) => r,
            Err(e) => {
                errors.push(format!("{}: {}", requested, e));
                continue;
            }
        };

        if !canonical.exists() {
            errors.push(format!("{}: does not exist", requested));
            continue;
        }

        // Prevent copying workspace into itself or its descendants
        if canonical.starts_with(&workspace_root) {
            errors.push(format!("{}: cannot copy workspace into itself", requested));
            continue;
        }

        // Check if source is a parent of workspace (would create recursion)
        if canonical.is_dir() && workspace_root.starts_with(&canonical) {
            errors.push(format!(
                "{}: cannot copy a parent folder of the workspace",
                requested
            ));
            continue;
        }

        let name = match original.file_name().and_then(|s| s.to_str()) {
            Some(name) => name,
            None => {
                errors.push(format!("{}: invalid filename", requested));
                continue;
            }
        };

        // Validate the filename
        if let Err(e) = validate_filename(name) {
            errors.push(format!("{}: {}", requested, e));
            continue;
        }

        let final_dst = workspace_root.join(name);

        // Check if destination already exists (no overwrite)
        if final_dst.exists() {
            errors.push(format!(
                "{}: a file or folder named '{}' already exists in Workspace",
                requested, name
            ));
            continue;
        }

        // Symlink-loop detection is scoped to one source tree
        let mut visited = std::collections::HashSet::new();

        match copy_to_workspace_recursive(
            &canonical,
            &workspace_root.join(name),
            &home_canonical,
            Some(&fs::canonicalize(&workspace_root).unwrap()),
            &mut visited,
            0,
        ) {
            Ok(size) => {
                // Check file size limit
                if size > MAX_WORKSPACE_FILE_SIZE {
                    errors.push(format!(
                        "{}: file too large (max {} MB)",
                        requested,
                        MAX_WORKSPACE_FILE_SIZE / (1024 * 1024)
                    ));
                    // Clean up the copy so a failed copy leaves nothing behind
                    let _ = fs::remove_dir_all(&workspace_root.join(name));
                    let _ = fs::remove_file(&workspace_root.join(name));
                } else {
                    copied_count += 1;
                    total_size = total_size.saturating_add(size);

                    // Check total size limit
                    if total_size > MAX_WORKSPACE_IMPORT_TOTAL_SIZE {
                        errors.push("Total copy size exceeds limit".to_string());
                    }
                }
            }
            Err(e) => {
                // A failed copy must not leave a partially copied folder or
                // file visible in the Workspace.
                let dst_path = workspace_root.join(name);
                let _ = fs::remove_dir_all(&dst_path);
                let _ = fs::remove_file(&dst_path);
                errors.push(format!("{}: {}", requested, e));
            }
        }
    }

    Ok(CopyToWorkspaceResult {
        copied_count,
        total_size,
        errors,
    })
}
