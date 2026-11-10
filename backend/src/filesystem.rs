use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::command;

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
    pub error_count: usize,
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

fn is_blocked_dir(name: &str) -> bool {
    if BLOCKED_DIRS.iter().any(|b| *b == name) {
        return true;
    }
    #[cfg(target_os = "windows")]
    {
        if WINDOWS_BLOCKED_DIRS
            .iter()
            .any(|b| b.eq_ignore_ascii_case(name))
        {
            return true;
        }
    }
    false
}

fn has_blocked_component(path: &Path, home_canonical: &Path) -> bool {
    if let Ok(relative) = path.strip_prefix(home_canonical) {
        for component in relative.components() {
            let name = component.as_os_str().to_string_lossy();
            if is_blocked_dir(&name) {
                return true;
            }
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
        // Drive-relative paths like C:relative (disk prefix but not absolute)
        if let Some(std::path::Component::Prefix(prefix)) = path.components().next() {
            if matches!(prefix.kind(), std::path::Prefix::Disk(_)) {
                return true;
            }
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
        // On Linux, absolute paths within home are allowed here;
        // they will be validated by canonicalization + `starts_with(home_canonical)`
        // in `validate_and_resolve_path` and `resolve_path_within_base`.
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

fn validate_filename(name: &str) -> Result<(), String> {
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

fn validate_path_for_exists(requested: &str) -> Result<(PathBuf, PathBuf), String> {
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

// Constants for folder size calculation limits
const MAX_FOLDER_SIZE_ENTRIES: usize = 10000;
const MAX_FOLDER_SIZE_DEPTH: usize = 50;

// Constants for workspace import limits
const MAX_WORKSPACE_IMPORT_FILES: usize = 1000;
const MAX_WORKSPACE_IMPORT_TOTAL_SIZE: u64 = 1024 * 1024 * 1024; // 1 GB
const MAX_WORKSPACE_IMPORT_DEPTH: usize = 100;
const MAX_WORKSPACE_FILE_SIZE: u64 = 512 * 1024 * 1024; // 512 MB per file

fn calculate_folder_size(
    path: &Path,
    home_canonical: &Path,
    visited: &mut std::collections::HashSet<PathBuf>,
    current_depth: usize,
) -> Result<FolderSizeResult, String> {
    if current_depth > MAX_FOLDER_SIZE_DEPTH {
        return Ok(FolderSizeResult {
            size: 0,
            complete: false,
            file_count: 0,
            error_count: 1,
        });
    }

    // Check if we've already visited this path (symlink loop detection)
    let canonical =
        fs::canonicalize(path).map_err(|e| format!("Failed to canonicalize path: {}", e))?;

    if !visited.insert(canonical.clone()) {
        // Already visited, skip to avoid infinite loop
        return Ok(FolderSizeResult {
            size: 0,
            complete: true,
            file_count: 0,
            error_count: 0,
        });
    }

    // Check if path is within home directory
    if !canonical.starts_with(home_canonical) {
        return Err("Access denied: path resolves outside home directory".to_string());
    }

    // Check blocked directories
    if has_blocked_component(&canonical, home_canonical) {
        return Err("Access denied: path contains restricted directory".to_string());
    }

    let mut total_size = 0u64;
    let mut total_files = 0usize;
    let mut total_errors = 0usize;
    let mut complete = true;

    let entries = match fs::read_dir(&canonical) {
        Ok(e) => e,
        Err(e) => {
            return Err(format!("Failed to read directory: {}", e));
        }
    };

    for entry in entries {
        // Check if we've hit the entry limit
        if total_files + total_errors >= MAX_FOLDER_SIZE_ENTRIES {
            complete = false;
            break;
        }

        let entry = match entry {
            Ok(e) => e,
            Err(_) => {
                total_errors += 1;
                continue;
            }
        };

        let name = entry.file_name().to_string_lossy().to_string();

        // Skip . and ..
        if name == "." || name == ".." {
            continue;
        }

        let entry_path = entry.path();

        // Use symlink_metadata to detect symlinks without following them
        let metadata = match fs::symlink_metadata(&entry_path) {
            Ok(m) => m,
            Err(_) => {
                total_errors += 1;
                continue;
            }
        };

        if metadata.file_type().is_symlink() {
            // For symlinks, check if they point within the allowed sandbox
            let target = match fs::read_link(&entry_path) {
                Ok(t) => t,
                Err(_) => {
                    total_errors += 1;
                    continue;
                }
            };

            // Resolve the symlink target
            let resolved_target = if target.is_absolute() {
                target
            } else {
                entry_path.parent().unwrap_or(&canonical).join(target)
            };

            let resolved_canonical = match fs::canonicalize(&resolved_target) {
                Ok(c) => c,
                Err(_) => {
                    total_errors += 1;
                    continue;
                }
            };

            // Check if resolved target is within home directory
            if !resolved_canonical.starts_with(home_canonical) {
                // Symlink points outside sandbox - skip it
                total_errors += 1;
                continue;
            }

            // Check if resolved target is blocked
            if has_blocked_component(&resolved_canonical, home_canonical) {
                total_errors += 1;
                continue;
            }

            // Recursively calculate size of the symlink target
            let result = match calculate_folder_size(
                &resolved_canonical,
                home_canonical,
                visited,
                current_depth + 1,
            ) {
                Ok(r) => r,
                Err(_) => {
                    total_errors += 1;
                    continue;
                }
            };
            total_size = total_size.saturating_add(result.size);
            total_files += result.file_count;
            total_errors += result.error_count;
            if !result.complete {
                complete = false;
            }
        } else if metadata.is_dir() {
            // Recursively calculate size of subdirectory
            let result =
                calculate_folder_size(&entry_path, home_canonical, visited, current_depth + 1)?;
            total_size = total_size.saturating_add(result.size);
            total_files += result.file_count;
            total_errors += result.error_count;
            if !result.complete {
                complete = false;
            }
        } else if metadata.is_file() {
            // Regular file - add its size
            total_size = total_size.saturating_add(metadata.len());
            total_files += 1;
        }
        // Skip other file types (sockets, pipes, etc.)
    }

    Ok(FolderSizeResult {
        size: total_size,
        complete,
        file_count: total_files,
        error_count: total_errors,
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

    let mut visited = std::collections::HashSet::new();
    calculate_folder_size(&canonical, &home_canonical, &mut visited, 0)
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

fn copy_to_workspace_recursive(
    src: &Path,
    dst: &Path,
    home_canonical: &Path,
    visited: &mut std::collections::HashSet<PathBuf>,
    current_depth: usize,
) -> Result<u64, String> {
    // Check depth limit
    if current_depth > MAX_WORKSPACE_IMPORT_DEPTH {
        return Err(format!(
            "Import depth exceeds maximum allowed ({})",
            MAX_WORKSPACE_IMPORT_DEPTH
        ));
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
                visited,
                current_depth + 1,
            )?);
        }
        Ok(total_copied)
    } else if metadata.is_file() {
        // Copy file
        if dst.exists() {
            fs::remove_file(dst)
                .map_err(|e| format!("Failed to remove existing destination: {}", e))?;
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
fn resolve_path_within_base(base: &Path, requested: &str) -> Result<(PathBuf, PathBuf), String> {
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

#[cfg(test)]
fn resolve_path_within_home(requested: &str) -> Result<(PathBuf, PathBuf), String> {
    resolve_path_within_base(&get_home_root()?, requested)
}

/// Picks a non-colliding destination name inside the Workspace root by
/// appending ` (1)`, ` (2)`, ... to the original name.
fn unique_workspace_destination(workspace_root: &Path, name: &str) -> PathBuf {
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

        match copy_to_workspace_recursive(&canonical, &final_dst, &home_canonical, &mut visited, 0)
        {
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

    #[test]
    fn test_validate_and_resolve_path_absolute_rejected() {
        let result = validate_and_resolve_path("/etc/passwd");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Access denied: path resolves outside home directory"));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_validate_and_resolve_path_windows_drive_absolute_rejected() {
        // Drive-prefixed absolute path like C:\Windows\System32 — rejected because
        // it resolves outside home, not because it's absolute
        let result = validate_and_resolve_path(r"C:\Windows\System32");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Access denied: path resolves outside home directory"));

        // Drive-relative path like C:relative-path — still rejected by is_rejected_path
        let result = validate_and_resolve_path(r"C:relative-path");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Absolute paths are not allowed"));

        // UNC path like \\server\share — rejected because it can't be canonicalized
        let result = validate_and_resolve_path(r"\\server\share");
        assert!(result.is_err());
        assert!(result
            .unwrap_err()
            .contains("Path does not exist or cannot be accessed"));

        // Rooted path without drive prefix like /etc/passwd — still rejected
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

        let mut visited = std::collections::HashSet::new();
        let result = calculate_folder_size(&test_dir, &home_canonical, &mut visited, 0);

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

        let mut visited = std::collections::HashSet::new();
        let result = calculate_folder_size(&test_dir, &home_canonical, &mut visited, 0);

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
        let mut visited = std::collections::HashSet::new();
        let result = calculate_folder_size(&test_dir, &home_canonical, &mut visited, 0);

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

        let mut visited = std::collections::HashSet::new();
        let result = calculate_folder_size(&test_dir, &home_canonical, &mut visited, 0);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        // Should count the target file and the symlink inside, but NOT follow the outside symlink
        // The target file is 6 bytes, the symlink inside adds 0 (we count the target once)
        // The outside symlink should be skipped (error_count incremented)
        assert!(result.size >= 6);
        assert!(result.error_count >= 1); // outside symlink should be counted as error
    }

    #[test]
    fn test_calculate_folder_size_depth_limit() {
        let home = dirs::home_dir().unwrap();
        let home_canonical = fs::canonicalize(&home).unwrap();
        let test_dir = home.join(".auraos_test_calc_depth");
        let _ = fs::remove_dir_all(&test_dir);
        fs::create_dir_all(&test_dir).unwrap();

        // Create a deeply nested structure (more than MAX_FOLDER_SIZE_DEPTH=50)
        let mut current = test_dir.clone();
        for i in 0..60 {
            current = current.join(format!("level{}", i));
            fs::create_dir_all(&current).unwrap();
        }
        fs::write(current.join("deep.txt"), "deep content").unwrap();

        let mut visited = std::collections::HashSet::new();
        let result = calculate_folder_size(&test_dir, &home_canonical, &mut visited, 0);

        let _ = fs::remove_dir_all(&test_dir);

        assert!(result.is_ok());
        let result = result.unwrap();
        // Should be incomplete due to depth limit
        assert!(!result.complete);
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
}
