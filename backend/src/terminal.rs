//! Real terminal sessions backed by ConPTY on Windows.
//!
//! This module owns native shell processes. Nothing in here simulates command
//! output: bytes typed by the user are written to the PTY master and bytes
//! produced by the shell are streamed back to the frontend as Base64 events.
//!
//! Commands never elevate privileges and never log command contents.

use base64::Engine as _;
use portable_pty::{native_pty_system, Child, ChildKiller, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::env;
use std::fs;
use std::io::{self, Read, Write};
#[cfg(windows)]
use std::path::Prefix;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;
use tauri::{command, AppHandle, Emitter, State};
use uuid::Uuid;

/// Event name carrying raw PTY output. Payload: `{ sessionId, data }` where
/// `data` is Base64-encoded bytes (UTF-8 decoded incrementally in the UI).
pub const TERMINAL_OUTPUT_EVENT: &str = "terminal://output";
/// Event name emitted when the shell exits or the session is closed.
/// Payload: `{ sessionId, exitCode }`.
pub const TERMINAL_CLOSED_EVENT: &str = "terminal://closed";

const MIN_COLS: u16 = 20;
const MAX_COLS: u16 = 400;
const MIN_ROWS: u16 = 5;
const MAX_ROWS: u16 = 200;
const READ_CHUNK_SIZE: usize = 8 * 1024;
const REAP_POLLS: usize = 30;
const REAP_INTERVAL_MS: u64 = 100;

// ============================================================================
// Public IPC types (serde emits camelCase field names)
// ============================================================================

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalShellInfo {
    pub id: String,
    pub name: String,
    pub executable: String,
    pub available: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalSessionInfo {
    pub session_id: String,
    pub shell_id: String,
    pub shell_name: String,
    pub cwd: String,
    pub cols: u16,
    pub rows: u16,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerminalOutputPayload {
    session_id: String,
    data: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TerminalClosedPayload {
    session_id: String,
    exit_code: Option<u32>,
}

// ============================================================================
// Pure helpers
// ============================================================================

struct ShellDefinition {
    id: &'static str,
    name: &'static str,
    executable: &'static str,
}

const SHELL_DEFINITIONS: [ShellDefinition; 3] = [
    ShellDefinition {
        id: "powershell",
        name: "Windows PowerShell",
        executable: "powershell.exe",
    },
    ShellDefinition {
        id: "pwsh",
        name: "PowerShell 7",
        executable: "pwsh.exe",
    },
    ShellDefinition {
        id: "cmd",
        name: "Command Prompt",
        executable: "cmd.exe",
    },
];

/// Build the reported shell list from an executable lookup. Kept pure so the
/// list shape and availability reporting can be unit tested without touching
/// the OS. `executable` is the resolved absolute path only when the shell was
/// actually found; otherwise it remains the bare command name.
fn shell_infos_from_lookup<F>(lookup: &F) -> Vec<TerminalShellInfo>
where
    F: Fn(&str) -> Option<PathBuf>,
{
    SHELL_DEFINITIONS
        .iter()
        .map(|definition| match lookup(definition.executable) {
            Some(path) => TerminalShellInfo {
                id: definition.id.to_string(),
                name: definition.name.to_string(),
                executable: path.to_string_lossy().into_owned(),
                available: true,
            },
            None => TerminalShellInfo {
                id: definition.id.to_string(),
                name: definition.name.to_string(),
                executable: definition.executable.to_string(),
                available: false,
            },
        })
        .collect()
}

/// Look up a shell by checking well-known Windows locations first and then
/// each entry on PATH. Never reports an unavailable shell as available.
fn lookup_executable(name: &str) -> Option<PathBuf> {
    if !cfg!(target_os = "windows") {
        return None;
    }

    let mut candidates: Vec<PathBuf> = Vec::new();

    let windows_roots = ["SystemRoot", "WINDIR", "windir"];
    let program_file_roots = ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"];

    match name.to_ascii_lowercase().as_str() {
        "cmd.exe" => {
            for key in windows_roots {
                if let Some(root) = env::var_os(key) {
                    candidates.push(PathBuf::from(root).join("System32").join("cmd.exe"));
                }
            }
        }
        "powershell.exe" => {
            for key in windows_roots {
                if let Some(root) = env::var_os(key) {
                    candidates.push(
                        PathBuf::from(root)
                            .join("System32")
                            .join("WindowsPowerShell")
                            .join("v1.0")
                            .join("powershell.exe"),
                    );
                }
            }
        }
        "pwsh.exe" => {
            for key in program_file_roots {
                if let Some(root) = env::var_os(key) {
                    let base = PathBuf::from(root);
                    candidates.push(base.join("PowerShell").join("7").join("pwsh.exe"));
                    if key == "LOCALAPPDATA" {
                        candidates.push(
                            base.join("Microsoft")
                                .join("Programs")
                                .join("PowerShell")
                                .join("7")
                                .join("pwsh.exe"),
                        );
                    }
                }
            }
        }
        _ => {}
    }

    if let Some(path_var) = env::var_os("PATH") {
        for directory in env::split_paths(&path_var) {
            candidates.push(directory.join(name));
        }
    }

    candidates.into_iter().find(|candidate| candidate.is_file())
}

/// Resolve the working directory to a real directory. Relative/user input is
/// canonicalized for validation; terminal sessions normalize the result
/// separately before handing it to the child process.
fn resolve_cwd(cwd: Option<&str>) -> Result<PathBuf, String> {
    match cwd {
        None => default_cwd(),
        Some(raw) if raw.trim().is_empty() => default_cwd(),
        Some(raw) => {
            let candidate = PathBuf::from(raw);
            let canonical = fs::canonicalize(&candidate).map_err(|_| {
                format!(
                    "Working directory does not exist or cannot be accessed: {}",
                    raw
                )
            })?;
            if !canonical.is_dir() {
                return Err(format!("Working directory is not a directory: {}", raw));
            }
            Ok(canonical)
        }
    }
}

/// Convert a canonical Windows path into a form accepted as a child-process
/// working directory. `fs::canonicalize()` returns `\\?\C:\...` paths, which
/// CMD interprets as UNC paths and silently replaces with `C:\Windows`. This
/// normalization is deliberately limited to the terminal process boundary;
/// filesystem security checks continue to use the canonical path.
fn normalize_terminal_cwd(path: &Path) -> Result<PathBuf, String> {
    #[cfg(windows)]
    {
        use std::path::Component;

        let display = path.to_string_lossy();
        let mut components = path.components();
        let prefix = match components.next() {
            Some(Component::Prefix(prefix)) => prefix,
            _ => {
                return Err(format!(
                    "Working directory must be an absolute Windows path: {}",
                    display
                ))
            }
        };

        let drive = match prefix.kind() {
            Prefix::Disk(drive) | Prefix::VerbatimDisk(drive) => drive,
            Prefix::UNC(..) | Prefix::VerbatimUNC(..) => {
                return Err(format!(
                    "UNC working directories are not supported by terminal sessions: {}",
                    display
                ))
            }
            _ => return Err(format!("Unsupported working directory prefix: {}", display)),
        };

        if !matches!(components.next(), Some(Component::RootDir)) {
            return Err(format!(
                "Working directory must be an absolute drive path: {}",
                display
            ));
        }

        let mut normalized = PathBuf::from(format!("{}:\\", drive as char));
        for component in components {
            match component {
                Component::Normal(part) => normalized.push(part),
                Component::RootDir => {}
                other => {
                    return Err(format!(
                        "Working directory contains an unsupported path component: {}",
                        other.as_os_str().to_string_lossy()
                    ))
                }
            }
        }
        Ok(normalized)
    }

    #[cfg(not(windows))]
    {
        let _ = path;
        Ok(path.to_path_buf())
    }
}

fn default_cwd() -> Result<PathBuf, String> {
    let home = dirs::home_dir()
        .ok_or_else(|| "Could not determine the user profile directory".to_string())?;
    if !home.is_dir() {
        return Err(format!(
            "User profile directory is not available: {}",
            home.to_string_lossy()
        ));
    }
    Ok(home)
}

fn clamp_size(cols: u16, rows: u16) -> (u16, u16) {
    (
        cols.clamp(MIN_COLS, MAX_COLS),
        rows.clamp(MIN_ROWS, MAX_ROWS),
    )
}

fn to_pty_size(cols: u16, rows: u16) -> PtySize {
    let (cols, rows) = clamp_size(cols, rows);
    PtySize {
        rows,
        cols,
        pixel_width: 0,
        pixel_height: 0,
    }
}

fn encode_output_payload(session_id: &str, bytes: &[u8]) -> TerminalOutputPayload {
    TerminalOutputPayload {
        session_id: session_id.to_string(),
        data: base64::engine::general_purpose::STANDARD.encode(bytes),
    }
}

// ============================================================================
// Session state
// ============================================================================

struct SessionHandles {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    reader: Box<dyn Read + Send>,
    child: Box<dyn Child + Send + Sync>,
    killer: Box<dyn ChildKiller + Send + Sync>,
    pid: Option<u32>,
}

struct TerminalSession {
    info: Mutex<TerminalSessionInfo>,
    master: Mutex<Box<dyn MasterPty + Send>>,
    writer: Mutex<Option<Box<dyn Write + Send>>>,
    killer: Mutex<Box<dyn ChildKiller + Send + Sync>>,
    pid: Option<u32>,
    reader_handle: Mutex<Option<JoinHandle<()>>>,
    closed: AtomicBool,
}

impl TerminalSession {
    fn snapshot(&self) -> TerminalSessionInfo {
        self.info
            .lock()
            .expect("terminal session info lock poisoned")
            .clone()
    }

    /// Idempotent teardown: stop the process tree, close the PTY writer so the
    /// reader sees EOF, then join the reader thread so no child is orphaned.
    fn shutdown(&self) {
        if self.closed.swap(true, Ordering::AcqRel) {
            return;
        }

        {
            let mut killer = self
                .killer
                .lock()
                .expect("terminal session killer lock poisoned");
            kill_process_tree(self.pid, killer.as_mut());
        }
        {
            let mut writer = self
                .writer
                .lock()
                .expect("terminal session writer lock poisoned");
            // Dropping the writer sends EOF to the slave side.
            let _ = writer.take();
        }
        {
            let mut reader_handle = self
                .reader_handle
                .lock()
                .expect("terminal session reader lock poisoned");
            if let Some(handle) = reader_handle.take() {
                let _ = handle.join();
            }
        }
    }
}

impl Drop for TerminalSession {
    fn drop(&mut self) {
        self.shutdown();
    }
}

/// Tauri-managed registry of live terminal sessions. Its Drop implementation
/// tears down every child when the application shuts down.
#[derive(Default)]
pub struct TerminalState {
    sessions: Mutex<HashMap<String, Arc<TerminalSession>>>,
}

impl Drop for TerminalState {
    fn drop(&mut self) {
        if let Ok(mut sessions) = self.sessions.lock() {
            for (_, session) in sessions.drain() {
                session.shutdown();
            }
        }
    }
}

fn get_session(state: &TerminalState, session_id: &str) -> Result<Arc<TerminalSession>, String> {
    state
        .sessions
        .lock()
        .map_err(|_| "Terminal session registry lock poisoned".to_string())?
        .get(session_id)
        .cloned()
        .ok_or_else(|| format!("Terminal session is not running: {}", session_id))
}

/// Kill descendants where practical. portable-pty terminates only the root
/// process on Windows; `taskkill /T` also reaps child processes started by
/// shell commands. No command contents are included in this call.
fn kill_process_tree(pid: Option<u32>, killer: &mut dyn ChildKiller) {
    let _ = pid;
    #[cfg(target_os = "windows")]
    {
        if let Some(pid) = pid {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            let _ = std::process::Command::new("taskkill")
                .args(["/PID", &pid.to_string(), "/T", "/F"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
        }
    }
    let _ = killer.kill();
}

/// Wait briefly for a natural exit; if the process is still alive, terminate
/// it so a reader error cannot leave an orphan behind.
fn reap_child(child: &mut dyn Child) -> Option<u32> {
    for _ in 0..REAP_POLLS {
        match child.try_wait() {
            Ok(Some(status)) => return Some(status.exit_code()),
            Ok(None) => thread::sleep(Duration::from_millis(REAP_INTERVAL_MS)),
            Err(e) => {
                eprintln!("[TERMINAL] failed to poll child status: {}", e);
                break;
            }
        }
    }
    let _ = child.kill();
    match child.wait() {
        Ok(status) => Some(status.exit_code()),
        Err(e) => {
            eprintln!("[TERMINAL] failed to reap child: {}", e);
            None
        }
    }
}

fn output_reader_loop(
    app: AppHandle,
    session_id: String,
    mut reader: Box<dyn Read + Send>,
    mut child: Box<dyn Child + Send + Sync>,
) {
    let mut buffer = vec![0u8; READ_CHUNK_SIZE];

    loop {
        match reader.read(&mut buffer) {
            Ok(0) => break,
            Ok(bytes_read) => {
                let payload = encode_output_payload(&session_id, &buffer[..bytes_read]);
                if let Err(e) = app.emit(TERMINAL_OUTPUT_EVENT, payload) {
                    eprintln!("[TERMINAL] could not emit output event: {}", e);
                }
            }
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => {
                eprintln!("[TERMINAL] PTY read failed: {}", e);
                break;
            }
        }
    }

    let exit_code = reap_child(child.as_mut());
    let payload = TerminalClosedPayload {
        session_id,
        exit_code,
    };
    if let Err(e) = app.emit(TERMINAL_CLOSED_EVENT, payload) {
        eprintln!("[TERMINAL] could not emit closed event: {}", e);
    }
}

#[cfg(target_os = "windows")]
fn spawn_pty(
    shell: &TerminalShellInfo,
    cwd: &Path,
    cols: u16,
    rows: u16,
) -> Result<SessionHandles, String> {
    let pair = native_pty_system()
        .openpty(to_pty_size(cols, rows))
        .map_err(|e| format!("Could not create a terminal: {}", e))?;

    let mut command = CommandBuilder::new(&shell.executable);
    // The validated, terminal-normalized directory is passed to the real shell.
    command.cwd(cwd);

    let child = pair
        .slave
        .spawn_command(command)
        .map_err(|e| format!("Could not start {}: {}", shell.name, e))?;
    drop(pair.slave);

    let killer = child.clone_killer();
    let pid = child.process_id();
    let reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("Could not attach to terminal output: {}", e))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("Could not attach to terminal input: {}", e))?;

    Ok(SessionHandles {
        master: pair.master,
        writer,
        reader,
        child,
        killer,
        pid,
    })
}

#[cfg(not(target_os = "windows"))]
fn spawn_pty(
    _shell: &TerminalShellInfo,
    _cwd: &Path,
    _cols: u16,
    _rows: u16,
) -> Result<SessionHandles, String> {
    Err("Real terminal sessions are only available on Windows in this release.".to_string())
}

fn resolve_shell(shell_id: &str) -> Result<TerminalShellInfo, String> {
    shell_infos_from_lookup(&lookup_executable)
        .into_iter()
        .find(|shell| shell.id == shell_id && shell.available)
        .ok_or_else(|| format!("Shell is not available on this computer: {}", shell_id))
}

fn create_session(
    app: &AppHandle,
    state: &TerminalState,
    shell_id: &str,
    cwd: Option<&str>,
    cols: u16,
    rows: u16,
) -> Result<TerminalSessionInfo, String> {
    let shell = resolve_shell(shell_id)?;
    let validated_cwd = resolve_cwd(cwd)?;
    let working_dir = normalize_terminal_cwd(&validated_cwd)?;
    let (cols, rows) = clamp_size(cols, rows);

    let handles = spawn_pty(&shell, &working_dir, cols, rows)?;
    let SessionHandles {
        master,
        writer,
        reader,
        child,
        mut killer,
        pid,
    } = handles;

    let session_id = Uuid::new_v4().to_string();
    let thread_session_id = session_id.clone();
    let thread_app = app.clone();
    // Keep an emergency killer in case the reader thread cannot be spawned:
    // dropping the closure would otherwise drop the child handle without
    // terminating the process.
    let mut emergency_killer = killer.clone_killer();
    let reader_handle = thread::Builder::new()
        .name(format!("auraos-pty-{}", session_id))
        .spawn(move || output_reader_loop(thread_app, thread_session_id, reader, child))
        .map_err(|e| {
            let _ = kill_process_tree_with(emergency_killer.as_mut(), pid);
            format!("Could not start terminal reader thread: {}", e)
        })?;

    let info = TerminalSessionInfo {
        session_id: session_id.clone(),
        shell_id: shell.id.clone(),
        shell_name: shell.name.clone(),
        cwd: working_dir.to_string_lossy().into_owned(),
        cols,
        rows,
    };

    let session = Arc::new(TerminalSession {
        info: Mutex::new(info.clone()),
        master: Mutex::new(master),
        writer: Mutex::new(Some(writer)),
        killer: Mutex::new(killer),
        pid,
        reader_handle: Mutex::new(Some(reader_handle)),
        closed: AtomicBool::new(false),
    });

    state
        .sessions
        .lock()
        .map_err(|_| "Terminal session registry lock poisoned".to_string())?
        .insert(session_id, session);

    Ok(info)
}

#[cfg(target_os = "windows")]
fn kill_process_tree_with(killer: &mut dyn ChildKiller, pid: Option<u32>) -> io::Result<()> {
    kill_process_tree(pid, killer);
    Ok(())
}

#[cfg(not(target_os = "windows"))]
fn kill_process_tree_with(killer: &mut dyn ChildKiller, _pid: Option<u32>) -> io::Result<()> {
    let _ = killer.kill();
    Ok(())
}

// ============================================================================
// Tauri commands
// ============================================================================

/// Detected shells. Unavailable shells are listed with `available: false`.
#[command]
pub fn terminal_list_shells() -> Vec<TerminalShellInfo> {
    shell_infos_from_lookup(&lookup_executable)
}

#[command]
pub fn terminal_create_session(
    app: AppHandle,
    state: State<'_, TerminalState>,
    shell_id: String,
    cwd: Option<String>,
    cols: u16,
    rows: u16,
) -> Result<TerminalSessionInfo, String> {
    create_session(&app, &state, &shell_id, cwd.as_deref(), cols, rows)
}

/// Send raw bytes (typically keystrokes) to the PTY. Data is never logged.
#[command]
pub fn terminal_write(
    state: State<'_, TerminalState>,
    session_id: String,
    data: String,
) -> Result<(), String> {
    if data.is_empty() {
        return Ok(());
    }

    let session = get_session(&state, &session_id)?;
    if session.closed.load(Ordering::Acquire) {
        return Err("Terminal session is closed".to_string());
    }

    let mut writer_guard = session
        .writer
        .lock()
        .map_err(|_| "Terminal session writer lock poisoned".to_string())?;
    let writer = writer_guard
        .as_mut()
        .ok_or_else(|| "Terminal session input is closed".to_string())?;

    writer
        .write_all(data.as_bytes())
        .map_err(|e| format!("Could not write to terminal: {}", e))?;
    writer
        .flush()
        .map_err(|e| format!("Could not flush terminal input: {}", e))?;
    Ok(())
}

#[command]
pub fn terminal_resize(
    state: State<'_, TerminalState>,
    session_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let (cols, rows) = clamp_size(cols, rows);
    let session = get_session(&state, &session_id)?;

    session
        .master
        .lock()
        .map_err(|_| "Terminal session device lock poisoned".to_string())?
        .resize(to_pty_size(cols, rows))
        .map_err(|e| format!("Could not resize terminal: {}", e))?;

    let mut info = session
        .info
        .lock()
        .map_err(|_| "Terminal session info lock poisoned".to_string())?;
    info.cols = cols;
    info.rows = rows;
    Ok(())
}

#[command]
pub fn terminal_close(state: State<'_, TerminalState>, session_id: String) -> Result<(), String> {
    let session = {
        let mut sessions = state
            .sessions
            .lock()
            .map_err(|_| "Terminal session registry lock poisoned".to_string())?;
        sessions
            .remove(&session_id)
            .ok_or_else(|| format!("Terminal session is not running: {}", session_id))?
    };
    session.shutdown();
    Ok(())
}

#[command]
pub fn terminal_list_sessions(
    state: State<'_, TerminalState>,
) -> Result<Vec<TerminalSessionInfo>, String> {
    let mut sessions: Vec<TerminalSessionInfo> = state
        .sessions
        .lock()
        .map_err(|_| "Terminal session registry lock poisoned".to_string())?
        .values()
        .map(|session| session.snapshot())
        .collect();
    sessions.sort_by(|a, b| a.session_id.cmp(&b.session_id));
    Ok(sessions)
}

// ============================================================================
// Internal helper functions for other modules
// ============================================================================

/// Internal helper to execute a command in a terminal session.
/// NOTE: This is a stub - full implementation requires Tauri context.
/// Use the frontend integration via terminal_create_session, terminal_write, etc.
pub async fn execute_terminal_command_internal(
    _app: tauri::AppHandle,
    _state: tauri::State<'_, TerminalState>,
    _command: &str,
    _timeout_ms: u32,
) -> Result<serde_json::Value, String> {
    Err("Terminal execute requires Tauri context. Use frontend integration via terminal_create_session, terminal_write, terminal_read events.".to_string())
}

// ============================================================================
// Tests (pure helpers only; no shell processes are spawned)
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    #[test]
    fn shell_list_has_expected_shape_and_honest_availability() {
        let mut found = HashMap::<&str, PathBuf>::new();
        found.insert(
            "powershell.exe",
            PathBuf::from(r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe"),
        );

        let infos = shell_infos_from_lookup(&|name: &str| found.get(name).cloned());

        assert_eq!(infos.len(), 3);
        assert_eq!(infos[0].id, "powershell");
        assert_eq!(infos[0].name, "Windows PowerShell");
        assert!(infos[0].available);
        assert!(Path::new(&infos[0].executable).is_absolute());
        assert_eq!(infos[1].id, "pwsh");
        assert!(!infos[1].available);
        assert_eq!(infos[1].executable, "pwsh.exe");
        assert_eq!(infos[2].id, "cmd");
        assert!(!infos[2].available);

        let none = shell_infos_from_lookup(&|_name: &str| None);
        assert_eq!(none.len(), 3);
        assert!(none.iter().all(|shell| !shell.available));
    }

    #[test]
    fn cwd_validation_accepts_directories_and_rejects_files_and_missing_paths() {
        let dir = tempfile::tempdir().expect("temp dir");
        let file = dir.path().join("not-a-directory.txt");
        fs::write(&file, b"test").expect("temp file");

        let resolved = resolve_cwd(Some(dir.path().to_str().expect("utf8 path")))
            .expect("existing directory should resolve");
        assert_eq!(
            resolved,
            fs::canonicalize(dir.path()).expect("canonical path")
        );
        assert!(resolved.is_dir());

        assert!(resolve_cwd(Some(file.to_str().expect("utf8 path"))).is_err());
        assert!(resolve_cwd(Some(
            Path::new("auraos-terminal-test-missing-directory")
                .to_str()
                .expect("utf8 path")
        ))
        .is_err());
        assert!(resolve_cwd(None).expect("default cwd").is_dir());
    }

    #[cfg(windows)]
    #[test]
    fn terminal_cwd_normalizes_extended_drive_path() {
        let normalized = normalize_terminal_cwd(Path::new(r"\\?\C:\Users\Test\Project"))
            .expect("extended drive path should normalize");
        assert_eq!(normalized, PathBuf::from(r"C:\Users\Test\Project"));
    }

    #[cfg(windows)]
    #[test]
    fn terminal_cwd_leaves_normal_drive_path_unchanged() {
        let original = Path::new(r"C:\Users\Test\Project");
        let normalized = normalize_terminal_cwd(original).expect("normal path should pass");
        assert_eq!(normalized, original);
    }

    #[cfg(windows)]
    #[test]
    fn terminal_cwd_handles_drive_roots() {
        let extended = normalize_terminal_cwd(Path::new(r"\\?\C:\"))
            .expect("extended drive root should normalize");
        let normal =
            normalize_terminal_cwd(Path::new(r"C:\")).expect("normal drive root should pass");

        assert_eq!(extended, PathBuf::from(r"C:\"));
        assert_eq!(normal, PathBuf::from(r"C:\"));
    }

    #[cfg(windows)]
    #[test]
    fn terminal_cwd_preserves_spaces_and_unicode() {
        let normalized =
            normalize_terminal_cwd(Path::new(r"\\?\C:\Users\Test\My Projects\café-日本語"))
                .expect("spaces and unicode should be preserved");
        assert_eq!(
            normalized,
            PathBuf::from(r"C:\Users\Test\My Projects\café-日本語")
        );
    }

    #[cfg(windows)]
    #[test]
    fn terminal_cwd_rejects_regular_and_extended_unc_paths() {
        for raw in [r"\\server\share\Project", r"\\?\UNC\server\share\Project"] {
            let error = normalize_terminal_cwd(Path::new(raw))
                .expect_err("UNC paths must not be stripped into drive paths");
            assert!(
                error.to_lowercase().contains("unc"),
                "expected an explicit UNC error, got: {}",
                error
            );
        }
    }

    #[cfg(windows)]
    #[test]
    fn terminal_cwd_rejects_invalid_paths() {
        for raw in ["", "relative\\path", "C:relative"] {
            let error = normalize_terminal_cwd(Path::new(raw))
                .err()
                .unwrap_or_else(|| panic!("expected an error for {:?}", raw));
            assert!(
                error.contains("absolute") || error.contains("empty"),
                "expected an absolute-path error, got: {}",
                error
            );
        }
    }

    #[cfg(windows)]
    #[test]
    fn terminal_normalization_does_not_change_filesystem_validation_paths() {
        let dir = tempfile::tempdir().expect("temp dir");
        let raw = dir.path().to_str().expect("utf8 path");
        let resolved = resolve_cwd(Some(raw)).expect("existing directory should resolve");

        assert_eq!(
            resolved,
            fs::canonicalize(dir.path()).expect("canonical path")
        );
        assert!(
            resolved.to_string_lossy().starts_with(r"\\?\"),
            "filesystem validation should still use the canonical verbatim path"
        );

        let normalized = normalize_terminal_cwd(&resolved).expect("terminal cwd");
        assert!(!normalized.to_string_lossy().starts_with(r"\\?\"));
        assert!(normalized.is_dir());
    }

    #[test]
    fn output_payload_is_base64_and_camel_case() {
        let payload = encode_output_payload("session-1", b"hello");
        assert_eq!(payload.data, "aGVsbG8=");

        let json = serde_json::to_value(&payload).expect("serialize output payload");
        assert_eq!(json["sessionId"], "session-1");
        assert_eq!(json["data"], "aGVsbG8=");

        let closed_json = serde_json::to_value(TerminalClosedPayload {
            session_id: "session-1".to_string(),
            exit_code: Some(0),
        })
        .expect("serialize closed payload");
        assert_eq!(closed_json["sessionId"], "session-1");
        assert_eq!(closed_json["exitCode"], 0);
    }

    #[test]
    fn resize_is_clamped_to_safe_bounds() {
        assert_eq!(clamp_size(0, 0), (MIN_COLS, MIN_ROWS));
        assert_eq!(clamp_size(u16::MAX, u16::MAX), (MAX_COLS, MAX_ROWS));
        assert_eq!(clamp_size(120, 40), (120, 40));

        let size = to_pty_size(1, 1);
        assert_eq!(size.cols, MIN_COLS);
        assert_eq!(size.rows, MIN_ROWS);
        assert_eq!(size.pixel_width, 0);
        assert_eq!(size.pixel_height, 0);
    }
}
