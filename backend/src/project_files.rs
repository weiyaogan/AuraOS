//! Root-scoped project file commands for the Coding Workspace.
//!
//! Every command takes a native `projectRoot` (as returned by the OS folder
//! picker) plus a `relativePath` that is interpreted *inside* that root. The
//! boundary is enforced here, independently of the frontend: relative paths
//! are syntactically validated, existing targets are canonicalized, new
//! targets are resolved through their nearest existing parent, and symbolic
//! links are rejected.

use serde::Serialize;
use std::ffi::OsString;
use std::fs;
use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};
use tauri::command;

const MAX_READ_BYTES: u64 = 10 * 1024 * 1024;
const MAX_WRITE_BYTES: usize = 10 * 1024 * 1024;
const MAX_DIR_ENTRIES: usize = 2000;
const MAX_COMPONENT_LENGTH: usize = 255;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFileEntry {
    pub name: String,
    pub relative_path: String,
    pub is_dir: bool,
    pub is_file: bool,
    pub is_symlink: bool,
    pub size: u64,
    pub modified: Option<u64>,
    pub extension: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDirListing {
    pub relative_path: String,
    pub entries: Vec<ProjectFileEntry>,
    pub truncated: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectFileContent {
    pub relative_path: String,
    pub content: String,
    pub size: u64,
    pub modified: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectWriteResult {
    pub relative_path: String,
    pub bytes_written: u64,
    pub modified: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectCreateResult {
    pub relative_path: String,
    pub created: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectRenameResult {
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectDeleteResult {
    pub relative_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectStat {
    pub relative_path: String,
    pub is_dir: bool,
    pub is_file: bool,
    pub is_symlink: bool,
    pub size: u64,
    pub modified: Option<u64>,
}

// ---------------------------------------------------------------------------
// Path validation and resolution
// ---------------------------------------------------------------------------

fn canonicalize_root(project_root: &str) -> Result<PathBuf, String> {
    let trimmed = project_root.trim();
    if trimmed.is_empty() {
        return Err("A project folder is required".to_string());
    }
    let root = PathBuf::from(trimmed);
    if !root.exists() {
        return Err("The selected project folder no longer exists".to_string());
    }
    let canonical =
        fs::canonicalize(&root).map_err(|e| format!("Cannot access the project folder: {e}"))?;
    if !canonical.is_dir() {
        return Err("The selected project path is not a folder".to_string());
    }
    Ok(canonical)
}

fn is_windows_reserved_name(name: &str) -> bool {
    let upper = name.to_ascii_uppercase();
    let stem = upper.split('.').next().unwrap_or("").trim_end();
    if matches!(stem, "CON" | "PRN" | "AUX" | "NUL") {
        return true;
    }
    if stem.len() == 4 {
        let bytes = stem.as_bytes();
        let number = bytes[3];
        if matches!(stem.get(..3), Some("COM") | Some("LPT")) && (b'1'..=b'9').contains(&number) {
            return true;
        }
    }
    false
}

fn validate_component(name: &str) -> Result<(), String> {
    if name.is_empty() || name == "." || name == ".." {
        return Err("Invalid file or folder name".to_string());
    }
    if name.chars().count() > MAX_COMPONENT_LENGTH {
        return Err(format!(
            "File or folder name is too long (maximum {MAX_COMPONENT_LENGTH} characters)"
        ));
    }
    if name
        .chars()
        .any(|c| c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*'))
    {
        return Err("The name contains characters that are not allowed".to_string());
    }
    if is_windows_reserved_name(name) {
        return Err("That name is reserved by Windows and cannot be used".to_string());
    }
    Ok(())
}

/// Validate a frontend-supplied relative path. Backslashes are accepted as
/// separators so Windows-style relative paths behave the same as forward-slash
/// paths. The returned path is always relative and contains only normal
/// components. An empty path means the project root itself.
fn validate_relative_path(relative_path: &str) -> Result<PathBuf, String> {
    let trimmed = relative_path.trim();
    if trimmed.is_empty() || trimmed == "." {
        return Ok(PathBuf::new());
    }

    let normalized = trimmed.replace('\\', "/");
    let path = Path::new(&normalized);

    if path.is_absolute() {
        return Err("Absolute paths are not allowed inside a project".to_string());
    }

    let mut result = PathBuf::new();
    for component in path.components() {
        match component {
            Component::Prefix(_) | Component::RootDir => {
                return Err(
                    "Absolute and drive-qualified paths are not allowed inside a project"
                        .to_string(),
                );
            }
            Component::ParentDir => {
                return Err("Path traversal (..) is not allowed inside a project".to_string());
            }
            Component::CurDir => continue,
            Component::Normal(part) => {
                let part = part.to_string_lossy();
                validate_component(&part)?;
                result.push(part.as_ref());
            }
        }
    }
    Ok(result)
}

fn normalize_relative(relative: &Path) -> String {
    relative
        .components()
        .filter_map(|component| match component {
            Component::Normal(part) => Some(part.to_string_lossy().into_owned()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("/")
}

fn join_relative(base: &str, name: &str) -> String {
    if base.is_empty() {
        name.to_string()
    } else {
        format!("{base}/{name}")
    }
}

fn relative_string(root: &Path, absolute: &Path) -> Result<String, String> {
    let relative = absolute
        .strip_prefix(root)
        .map_err(|_| "Path is outside the project folder".to_string())?;
    Ok(normalize_relative(relative))
}

fn ensure_within(root: &Path, target: &Path) -> Result<(), String> {
    if target.starts_with(root) {
        Ok(())
    } else {
        Err("Access denied: path resolves outside the project folder".to_string())
    }
}

/// Reject symlinks (and Windows junctions, which Rust treats as symlinks) at
/// any point along a project-relative path, including the final component.
fn ensure_no_symlink_components(root: &Path, target: &Path) -> Result<(), String> {
    let relative = target
        .strip_prefix(root)
        .map_err(|_| "Access denied: path is outside the project folder".to_string())?;
    let mut current = root.to_path_buf();
    for component in relative.components() {
        current.push(component.as_os_str());
        match fs::symlink_metadata(&current) {
            Ok(metadata) if metadata.file_type().is_symlink() => {
                return Err(
                    "Access denied: symbolic links are not allowed in project paths".to_string(),
                );
            }
            Ok(_) => {}
            Err(error) if error.kind() == ErrorKind::NotFound => break,
            Err(error) => return Err(format!("Cannot inspect project path: {error}")),
        }
    }
    Ok(())
}

/// Resolve a path that must already exist. The canonical result is checked
/// against the canonical project root.
fn resolve_existing(root: &Path, relative: &Path) -> Result<PathBuf, String> {
    let candidate = root.join(relative);
    ensure_no_symlink_components(root, &candidate)?;
    let canonical = fs::canonicalize(&candidate)
        .map_err(|e| format!("Path does not exist or cannot be accessed: {e}"))?;
    ensure_within(root, &canonical)?;
    Ok(canonical)
}

/// Resolve a path that does not have to exist yet. The nearest existing
/// ancestor is canonicalized, then the missing components are appended. This
/// prevents a new file from being created through a symlinked parent.
fn resolve_for_create(root: &Path, relative: &Path) -> Result<PathBuf, String> {
    if relative.as_os_str().is_empty() {
        return Err("A file or folder name is required".to_string());
    }

    let candidate = root.join(relative);
    ensure_no_symlink_components(root, &candidate)?;

    let mut current = candidate.as_path();
    let mut missing: Vec<OsString> = Vec::new();
    let base;
    loop {
        match fs::symlink_metadata(current) {
            Ok(metadata) => {
                if metadata.file_type().is_symlink() {
                    return Err(
                        "Access denied: symbolic links are not allowed in project paths"
                            .to_string(),
                    );
                }
                base = if current == root {
                    root.to_path_buf()
                } else {
                    fs::canonicalize(current)
                        .map_err(|e| format!("Cannot resolve parent folder: {e}"))?
                };
                break;
            }
            Err(error) if error.kind() == ErrorKind::NotFound => {
                if let Some(name) = current.file_name() {
                    missing.push(name.to_os_string());
                }
                current = current
                    .parent()
                    .ok_or_else(|| "Invalid project path".to_string())?;
                if current == root {
                    base = root.to_path_buf();
                    break;
                }
            }
            Err(error) => return Err(format!("Cannot inspect project path: {error}")),
        }
    }

    ensure_within(root, &base)?;
    let mut resolved = base;
    for name in missing.into_iter().rev() {
        resolved.push(name);
    }
    ensure_within(root, &resolved)?;
    Ok(resolved)
}

fn modified_millis(metadata: &fs::Metadata) -> Option<u64> {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|duration| duration.as_millis() as u64)
}

fn is_probably_binary(bytes: &[u8]) -> bool {
    if bytes.is_empty() {
        return false;
    }
    if bytes.contains(&0) {
        return true;
    }
    let control_count = bytes
        .iter()
        .filter(|&&byte| byte < 0x20 && !matches!(byte, b'\t' | b'\n' | b'\r' | 0x0c | 0x08 | 0x1b))
        .count();
    control_count * 20 > bytes.len()
}

// ---------------------------------------------------------------------------
// Tauri commands
// ---------------------------------------------------------------------------

#[command]
pub fn project_read_dir(
    project_root: String,
    relative_path: String,
) -> Result<ProjectDirListing, String> {
    let root = canonicalize_root(&project_root)?;
    let relative = validate_relative_path(&relative_path)?;
    let directory = resolve_existing(&root, &relative)?;
    if !directory.is_dir() {
        return Err("The requested path is not a folder".to_string());
    }

    let mut entries = Vec::new();
    let mut truncated = false;
    let listing_relative = normalize_relative(&relative);
    for item in fs::read_dir(&directory).map_err(|e| format!("Cannot read folder: {e}"))? {
        if entries.len() >= MAX_DIR_ENTRIES {
            truncated = true;
            break;
        }
        let item = item.map_err(|e| format!("Cannot read folder entry: {e}"))?;
        let name = item.file_name().to_string_lossy().into_owned();
        let metadata = fs::symlink_metadata(item.path())
            .map_err(|e| format!("Cannot inspect '{name}': {e}"))?;
        let is_symlink = metadata.file_type().is_symlink();
        let is_dir = metadata.is_dir();
        let is_file = metadata.is_file();
        let extension = if is_file {
            Path::new(&name)
                .extension()
                .and_then(|extension| extension.to_str())
                .map(|extension| extension.to_lowercase())
        } else {
            None
        };
        entries.push(ProjectFileEntry {
            relative_path: join_relative(&listing_relative, &name),
            name,
            is_dir,
            is_file,
            is_symlink,
            size: if is_file { metadata.len() } else { 0 },
            modified: modified_millis(&metadata),
            extension,
        });
    }

    entries.sort_by(|left, right| match (left.is_dir, right.is_dir) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => left.name.to_lowercase().cmp(&right.name.to_lowercase()),
    });

    Ok(ProjectDirListing {
        relative_path: relative_string(&root, &directory)?,
        entries,
        truncated,
    })
}

#[command]
pub fn project_read_file(
    project_root: String,
    relative_path: String,
) -> Result<ProjectFileContent, String> {
    let root = canonicalize_root(&project_root)?;
    let relative = validate_relative_path(&relative_path)?;
    if relative.as_os_str().is_empty() {
        return Err("Select a file to open".to_string());
    }
    let target = resolve_existing(&root, &relative)?;
    if !target.is_file() {
        return Err("The requested path is not a file".to_string());
    }

    let metadata = fs::metadata(&target).map_err(|e| format!("Cannot read file metadata: {e}"))?;
    if metadata.len() > MAX_READ_BYTES {
        return Err(format!(
            "This file is too large to open in the editor (limit {} MB)",
            MAX_READ_BYTES / (1024 * 1024)
        ));
    }
    let bytes = fs::read(&target).map_err(|e| format!("Cannot read file: {e}"))?;
    if is_probably_binary(&bytes) {
        return Err(
            "This file appears to be binary and cannot be opened in the text editor".to_string(),
        );
    }
    let content = String::from_utf8(bytes).map_err(|_| {
        "This file is not valid UTF-8 text and cannot be opened in the text editor".to_string()
    })?;

    Ok(ProjectFileContent {
        relative_path: relative_string(&root, &target)?,
        content,
        size: metadata.len(),
        modified: modified_millis(&metadata),
    })
}

#[command]
pub fn project_write_file(
    project_root: String,
    relative_path: String,
    content: String,
) -> Result<ProjectWriteResult, String> {
    if content.len() > MAX_WRITE_BYTES {
        return Err(format!(
            "The editor content is too large to save (limit {} MB)",
            MAX_WRITE_BYTES / (1024 * 1024)
        ));
    }

    let root = canonicalize_root(&project_root)?;
    let relative = validate_relative_path(&relative_path)?;
    if relative.as_os_str().is_empty() {
        return Err("A file name is required".to_string());
    }
    let target = resolve_existing(&root, &relative)?;
    if !target.is_file() {
        return Err("The requested path is not a file".to_string());
    }

    fs::write(&target, content.as_bytes()).map_err(|e| format!("Cannot save file: {e}"))?;
    let metadata = fs::metadata(&target).map_err(|e| format!("Cannot read file metadata: {e}"))?;

    Ok(ProjectWriteResult {
        relative_path: relative_string(&root, &target)?,
        bytes_written: metadata.len(),
        modified: modified_millis(&metadata),
    })
}

#[command]
pub fn project_create_file(
    project_root: String,
    relative_path: String,
) -> Result<ProjectCreateResult, String> {
    let root = canonicalize_root(&project_root)?;
    let relative = validate_relative_path(&relative_path)?;
    let target = resolve_for_create(&root, &relative)?;
    if fs::symlink_metadata(&target).is_ok() {
        return Err("A file or folder with that name already exists".to_string());
    }

    match fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
    {
        Ok(_) => Ok(ProjectCreateResult {
            relative_path: normalize_relative(&relative),
            created: true,
        }),
        Err(error) if error.kind() == ErrorKind::AlreadyExists => {
            Err("A file or folder with that name already exists".to_string())
        }
        Err(error) => Err(format!("Cannot create file: {error}")),
    }
}

#[command]
pub fn project_create_dir(
    project_root: String,
    relative_path: String,
) -> Result<ProjectCreateResult, String> {
    let root = canonicalize_root(&project_root)?;
    let relative = validate_relative_path(&relative_path)?;
    let target = resolve_for_create(&root, &relative)?;
    if fs::symlink_metadata(&target).is_ok() {
        return Err("A file or folder with that name already exists".to_string());
    }

    fs::create_dir(&target).map_err(|e| format!("Cannot create folder: {e}"))?;
    Ok(ProjectCreateResult {
        relative_path: normalize_relative(&relative),
        created: true,
    })
}

#[command]
pub fn project_rename(
    project_root: String,
    relative_path: String,
    new_relative_path: String,
) -> Result<ProjectRenameResult, String> {
    let root = canonicalize_root(&project_root)?;
    let from_relative = validate_relative_path(&relative_path)?;
    if from_relative.as_os_str().is_empty() {
        return Err("Cannot rename the project folder itself".to_string());
    }
    let new_relative = validate_relative_path(&new_relative_path)?;
    if new_relative.as_os_str().is_empty() {
        return Err("A new name is required".to_string());
    }

    let from = resolve_existing(&root, &from_relative)?;
    let to = resolve_for_create(&root, &new_relative)?;
    if from == to {
        return Err("The source and destination are the same".to_string());
    }
    if fs::symlink_metadata(&to).is_ok() {
        return Err("A file or folder with that name already exists".to_string());
    }
    if from.is_dir() && to.starts_with(&from) {
        return Err("Cannot move a folder into itself".to_string());
    }

    fs::rename(&from, &to).map_err(|e| format!("Cannot rename: {e}"))?;
    Ok(ProjectRenameResult {
        from: normalize_relative(&from_relative),
        to: normalize_relative(&new_relative),
    })
}

#[command]
pub fn project_delete(
    project_root: String,
    relative_path: String,
) -> Result<ProjectDeleteResult, String> {
    let root = canonicalize_root(&project_root)?;
    let relative = validate_relative_path(&relative_path)?;
    if relative.as_os_str().is_empty() {
        return Err("The project folder itself cannot be deleted".to_string());
    }
    let target = resolve_existing(&root, &relative)?;
    ensure_within(&root, &target)?;

    let result = if target.is_dir() {
        fs::remove_dir_all(&target)
    } else {
        fs::remove_file(&target)
    };
    result.map_err(|e| format!("Cannot delete: {e}"))?;

    Ok(ProjectDeleteResult {
        relative_path: normalize_relative(&relative),
    })
}

#[command]
pub fn project_stat(project_root: String, relative_path: String) -> Result<ProjectStat, String> {
    let root = canonicalize_root(&project_root)?;
    let relative = validate_relative_path(&relative_path)?;
    let target = resolve_existing(&root, &relative)?;
    let metadata =
        fs::symlink_metadata(&target).map_err(|e| format!("Cannot read file metadata: {e}"))?;

    Ok(ProjectStat {
        relative_path: relative_string(&root, &target)?,
        is_dir: metadata.is_dir(),
        is_file: metadata.is_file(),
        is_symlink: metadata.file_type().is_symlink(),
        size: if metadata.is_file() {
            metadata.len()
        } else {
            0
        },
        modified: modified_millis(&metadata),
    })
}

// ---------------------------------------------------------------------------
// Unit tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root() -> tempfile::TempDir {
        tempfile::tempdir().expect("failed to create temp directory")
    }

    fn make_project(base: &Path) -> PathBuf {
        let root = base.join("project");
        fs::create_dir(&root).expect("failed to create project directory");
        root
    }

    fn root_arg(root: &Path) -> String {
        root.to_string_lossy().into_owned()
    }

    #[test]
    fn relative_paths_accept_normal_paths_and_reject_unsafe_paths() {
        assert_eq!(
            validate_relative_path("src/main.rs").unwrap(),
            PathBuf::from("src/main.rs")
        );
        assert_eq!(
            validate_relative_path("src\\main.rs").unwrap(),
            PathBuf::from("src/main.rs")
        );
        assert_eq!(validate_relative_path("").unwrap(), PathBuf::new());

        for unsafe_path in [
            "/etc/passwd",
            "C:\\Windows\\System32",
            "\\\\server\\share\\file.txt",
            "../secret.txt",
            "src/../../secret.txt",
            "src/<invalid>.txt",
            "name:with:colon",
            "CON",
            "con.txt",
            "COM1",
            "LPT9",
        ] {
            assert!(
                validate_relative_path(unsafe_path).is_err(),
                "expected '{unsafe_path}' to be rejected"
            );
        }
    }

    #[test]
    fn resolution_enforces_the_project_boundary() {
        let temp = temp_root();
        let root = make_project(temp.path());
        let outside = temp.path().join("outside.txt");
        fs::write(&outside, b"secret").expect("failed to write outside file");
        let canonical_root = fs::canonicalize(&root).unwrap();

        assert!(resolve_existing(&canonical_root, Path::new("missing.txt")).is_err());
        assert!(resolve_existing(&canonical_root, Path::new("../outside.txt")).is_err());

        let inside = root.join("src");
        fs::create_dir(&inside).unwrap();
        let file = inside.join("main.rs");
        fs::write(&file, b"fn main() {}").unwrap();
        assert_eq!(
            resolve_existing(&canonical_root, Path::new("src/main.rs")).unwrap(),
            fs::canonicalize(&file).unwrap()
        );

        let arg = root_arg(&root);
        assert!(project_read_file(arg, "../outside.txt".to_string()).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn symlink_escape_is_rejected() {
        use std::os::unix::fs::symlink;

        let temp = temp_root();
        let root = make_project(temp.path());
        let outside = temp.path().join("outside.txt");
        let outside_dir = temp.path().join("outside-dir");
        fs::write(&outside, b"secret").unwrap();
        fs::create_dir(&outside_dir).unwrap();

        symlink(&outside, root.join("link.txt")).unwrap();
        symlink(&outside_dir, root.join("link-dir")).unwrap();

        let arg = root_arg(&root);
        let file_error = project_read_file(arg.clone(), "link.txt".to_string()).unwrap_err();
        let dir_error = project_read_dir(arg, "link-dir".to_string()).unwrap_err();
        assert!(file_error.contains("symbolic link"), "{file_error}");
        assert!(dir_error.contains("symbolic link"), "{dir_error}");
    }

    #[test]
    fn create_does_not_overwrite_but_save_does() {
        let temp = temp_root();
        let root = make_project(temp.path());
        let arg = root_arg(&root);

        project_create_file(arg.clone(), "notes.txt".to_string()).unwrap();
        assert_eq!(fs::read(root.join("notes.txt")).unwrap(), b"");

        let error = project_create_file(arg.clone(), "notes.txt".to_string()).unwrap_err();
        assert!(error.contains("already exists"), "{error}");
        assert_eq!(fs::read(root.join("notes.txt")).unwrap(), b"");

        project_write_file(arg, "notes.txt".to_string(), "hello world".to_string()).unwrap();
        assert_eq!(
            fs::read_to_string(root.join("notes.txt")).unwrap(),
            "hello world"
        );
    }

    #[test]
    fn binary_files_are_rejected_and_unicode_text_is_supported() {
        let temp = temp_root();
        let root = make_project(temp.path());
        let arg = root_arg(&root);

        fs::write(root.join("image.bin"), [0x00, 0x01, 0x02, b'A']).unwrap();
        let error = project_read_file(arg.clone(), "image.bin".to_string()).unwrap_err();
        assert!(error.to_lowercase().contains("binary"), "{error}");

        let unicode = "héllo — 世界\nlet x = 1;\n";
        fs::write(root.join("unicode.txt"), unicode.as_bytes()).unwrap();
        let result = project_read_file(arg, "unicode.txt".to_string()).unwrap();
        assert_eq!(result.content, unicode);
        assert_eq!(result.size, unicode.len() as u64);
    }

    #[test]
    fn rename_and_delete_operate_only_inside_the_project() {
        let temp = temp_root();
        let root = make_project(temp.path());
        let src = root.join("src");
        fs::create_dir(&src).unwrap();
        fs::write(src.join("a.txt"), b"one").unwrap();
        let arg = root_arg(&root);

        project_rename(
            arg.clone(),
            "src/a.txt".to_string(),
            "src/b.txt".to_string(),
        )
        .unwrap();
        assert!(!src.join("a.txt").exists());
        assert_eq!(fs::read_to_string(src.join("b.txt")).unwrap(), "one");

        assert!(project_rename(
            arg.clone(),
            "src/b.txt".to_string(),
            "../outside.txt".to_string(),
        )
        .is_err());
        assert!(project_rename(arg.clone(), "src".to_string(), "src/nested".to_string(),).is_err());

        project_delete(arg.clone(), "src/b.txt".to_string()).unwrap();
        assert!(!src.join("b.txt").exists());
        assert!(project_delete(arg.clone(), String::new()).is_err());

        project_delete(arg, "src".to_string()).unwrap();
        assert!(!src.exists());
    }
}
