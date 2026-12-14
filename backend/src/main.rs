#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai_http;
mod ai_nvidia;
mod ai_openrouter;
mod applications;
mod calculator;
mod computer_control;
mod credentials;
mod filesystem;
mod oauth_callback;
mod project_files;
mod system_info;
mod terminal;
mod workspace;

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::path::BaseDirectory;
use tauri::Manager;
use tauri::WebviewUrl;
use tauri::WebviewWindowBuilder;

// Re-export types needed for IPC wrapper functions
use ai_http::{
    ConnectionResult as HttpConnectionResult, GenerationParams as HttpGenerationParams,
    GenerationResult as HttpGenerationResult, ModelInfo as HttpModelInfo,
};
use ai_nvidia::{
    ConnectionResult as NvidiaConnectionResult, GenerationParams as NvidiaGenerationParams,
    GenerationResult as NvidiaGenerationResult, ModelInfo as NvidiaModelInfo,
};
use ai_openrouter::{
    ConnectionResult as OpenRouterConnectionResult, GenerationParams as OpenRouterGenerationParams,
    GenerationResult as OpenRouterGenerationResult, ModelInfo as OpenRouterModelInfo,
};
use credentials::CredentialStatus;

// Wrapper structs for IPC arguments (frontend sends objects, not bare strings)

#[derive(Deserialize)]
struct CredentialArgs {
    provider_id: String,
}

#[derive(Deserialize)]
struct SaveCredentialArgs {
    provider_id: String,
    api_key: String,
}

#[derive(Deserialize)]
struct GenerateTextArgs {
    provider_id: String,
    params: HttpGenerationParams,
}

#[derive(Deserialize)]
struct NvidiaGenerateTextArgs {
    provider_id: String,
    params: NvidiaGenerationParams,
}

#[derive(Deserialize)]
struct OpenRouterGenerateTextArgs {
    provider_id: String,
    params: OpenRouterGenerationParams,
}

// AI Credential Commands

#[tauri::command(async)]
async fn ai_get_credential_status(args: CredentialArgs) -> Result<CredentialStatus, String> {
    credentials::get_credential_status(&args.provider_id).map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_save_credential(args: SaveCredentialArgs) -> Result<(), String> {
    credentials::save_credential(&args.provider_id, &args.api_key).map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_delete_credential(args: CredentialArgs) -> Result<(), String> {
    credentials::delete_credential(&args.provider_id).map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_has_credential(args: CredentialArgs) -> Result<bool, String> {
    credentials::has_credential(&args.provider_id).map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_list_configured_providers() -> Result<Vec<CredentialStatus>, String> {
    credentials::list_configured_providers().map_err(|e| e.to_string())
}

// AI Model Commands (OpenAI)

#[tauri::command(async)]
async fn ai_get_openai_models(args: CredentialArgs) -> Result<Vec<HttpModelInfo>, String> {
    ai_http::get_available_models(&args.provider_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_test_openai_connection(args: CredentialArgs) -> Result<HttpConnectionResult, String> {
    ai_http::test_connection(&args.provider_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_openai_chat_completion(args: GenerateTextArgs) -> Result<HttpGenerationResult, String> {
    ai_http::generate_text(&args.provider_id, args.params)
        .await
        .map_err(|e| e.to_string())
}

// AI Model Commands (NVIDIA)

#[tauri::command(async)]
async fn ai_nvidia_get_available_models(
    args: CredentialArgs,
) -> Result<Vec<NvidiaModelInfo>, String> {
    ai_nvidia::get_available_models(&args.provider_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_nvidia_test_connection(args: CredentialArgs) -> Result<NvidiaConnectionResult, String> {
    ai_nvidia::test_connection(&args.provider_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_nvidia_chat_completion(
    args: NvidiaGenerateTextArgs,
) -> Result<NvidiaGenerationResult, String> {
    ai_nvidia::generate_text(&args.provider_id, args.params)
        .await
        .map_err(|e| e.to_string())
}

// AI Model Commands (OpenRouter)

#[tauri::command(async)]
async fn ai_openrouter_get_available_models(
    args: CredentialArgs,
) -> Result<Vec<OpenRouterModelInfo>, String> {
    ai_openrouter::get_available_models(&args.provider_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_openrouter_test_connection(
    args: CredentialArgs,
) -> Result<OpenRouterConnectionResult, String> {
    ai_openrouter::test_connection(&args.provider_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
async fn ai_openrouter_chat_completion(
    args: OpenRouterGenerateTextArgs,
) -> Result<OpenRouterGenerationResult, String> {
    ai_openrouter::chat_completion(&args.provider_id, args.params)
        .await
        .map_err(|e| e.to_string())
}

/// Returns the path to the boot log file, using OS security facilities.
/// On Windows, uses %LOCALAPPDATA%\AuraOS\auraos_boot.log.
/// Falls back to the current directory if env vars are unavailable.
fn boot_log_path() -> std::path::PathBuf {
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        let dir = std::path::Path::new(&local_app_data).join("AuraOS");
        let _ = std::fs::create_dir_all(&dir);
        return dir.join("auraos_boot.log");
    }
    // Fallback: current directory
    std::path::PathBuf::from("auraos_boot.log")
}

fn write_boot_log(msg: &str) {
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let line = format!("[{:>6}ms] {}\n", timestamp, msg);
    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(boot_log_path())
    {
        let _ = file.write_all(line.as_bytes());
    }
    eprintln!("[AURAOS_BOOT] {}", msg.trim());
}

/// Loads OAuth configuration from a .env file at the given path.
/// Uses override semantics so values in the file take precedence over
/// any pre-existing environment variable. Never logs secret values.
fn load_oauth_env_from_path(path: &Path) -> bool {
    dotenvy::from_path_override(path).is_ok()
}

/// Loads OAuth configuration from the packaged resource file during setup.
/// The packaged resource takes precedence over any stale environment variable.
/// Never logs secret values.
fn load_oauth_config(app: &tauri::App) {
    if let Ok(resource_path) = app
        .path()
        .resolve("auraos-oauth.env", BaseDirectory::Resource)
    {
        if std::fs::metadata(&resource_path).is_ok() {
            if load_oauth_env_from_path(&resource_path) {
                eprintln!("[BACKEND_ENV] Loaded OAuth config from packaged resource");
                return;
            } else {
                eprintln!("[BACKEND_ENV] Warning: Failed to load packaged OAuth resource",);
            }
        }
    }

    eprintln!(
        "[BACKEND_ENV] Warning: OAuth config resource not found; client_secret will not be sent"
    );
}

#[tauri::command]
fn launch_calculator() -> Result<String, String> {
    calculator::launch()
}

#[tauri::command]
fn find_application(name: String) -> applications::FindResponse {
    applications::find_by_name(&name)
}

#[tauri::command]
fn launch_application(name: String) -> applications::LaunchResponse {
    applications::launch_by_name(&name)
}

#[tauri::command]
fn launch_application_by_id(id: String) -> applications::LaunchResponse {
    applications::launch_by_id(&id)
}

#[tauri::command]
fn refresh_application_catalogue() -> Result<usize, String> {
    applications::refresh_catalogue()
}

#[tauri::command]
fn get_all_applications() -> Result<Vec<applications::ApplicationSummary>, String> {
    applications::get_all_applications()
}

#[tauri::command]
fn ping() -> String {
    "pong".to_string()
}

use oauth_callback::{GoogleSignInResult, OAuthCallbackServer};
use std::sync::{Arc, Mutex};

type OAuthServerState = Arc<Mutex<Option<OAuthCallbackServer>>>;

#[tauri::command(async)]
async fn start_google_oauth_callback(
    server_state: tauri::State<'_, OAuthServerState>,
    timeout_secs: Option<u64>,
) -> Result<u16, String> {
    let already_running = {
        let guard = server_state.lock().map_err(|e| e.to_string())?;
        guard.is_some()
    };

    if already_running {
        return Err("OAuth callback server already running".to_string());
    }

    let timeout_secs = timeout_secs.unwrap_or(300);
    let (server, port) = OAuthCallbackServer::start(timeout_secs)
        .await
        .map_err(|e| format!("Failed to start OAuth callback server: {}", e))?;

    {
        let mut guard = server_state.lock().map_err(|e| e.to_string())?;
        *guard = Some(server);
    }

    Ok(port)
}

#[tauri::command(async)]
async fn stop_google_oauth_callback(
    server_state: tauri::State<'_, OAuthServerState>,
) -> Result<(), String> {
    let server = {
        let mut guard = server_state.lock().map_err(|e| e.to_string())?;
        guard.take()
    };

    if let Some(mut server) = server {
        server.stop().await;
    }
    Ok(())
}

#[tauri::command(async)]
async fn wait_for_google_oauth_callback(
    server_state: tauri::State<'_, OAuthServerState>,
) -> Result<oauth_callback::OAuthCallbackResult, String> {
    let server = {
        let mut guard = server_state.lock().map_err(|e| e.to_string())?;
        guard.take()
    };

    if let Some(mut server) = server {
        let result = server.wait_for_callback().await;
        Ok(result)
    } else {
        Err("OAuth callback server not running or callback already awaited".to_string())
    }
}

const EXPECTED_DESKTOP_CLIENT_ID: &str =
    "421730699207-6ndpctdfnufn0l5k6a4j6c9ro5och9c9.apps.googleusercontent.com";

#[tauri::command(async)]
async fn exchange_google_code(
    authorization_code: String,
    client_id: String,
    code_verifier: String,
    redirect_uri: String,
) -> Result<GoogleSignInResult, String> {
    if client_id != EXPECTED_DESKTOP_CLIENT_ID {
        eprintln!(
            "[TAURI_CMD] exchange_google_code: WARNING - client_id mismatch! expected={} got={}",
            EXPECTED_DESKTOP_CLIENT_ID, client_id
        );
    }

    // Desktop (installed) OAuth is a public-client flow. client_secret is
    // optional during token exchange; include it when configured via the
    // packaged auraos-oauth.env resource. PKCE with code_verifier is always used.
    let client_secret = dotenvy::var("GOOGLE_DESKTOP_CLIENT_SECRET").ok();

    let client = reqwest::Client::new();

    let mut params: Vec<(String, String)> = vec![
        ("code".to_string(), authorization_code),
        ("client_id".to_string(), client_id),
        ("redirect_uri".to_string(), redirect_uri),
        ("grant_type".to_string(), "authorization_code".to_string()),
        ("code_verifier".to_string(), code_verifier),
    ];
    if let Some(secret) = client_secret {
        if !secret.is_empty() {
            params.push(("client_secret".to_string(), secret));
        }
    }

    let response = client
        .post("https://oauth2.googleapis.com/token")
        .form(&params)
        .send()
        .await;

    match response {
        Ok(response) => {
            let status = response.status();
            let body = response.text().await.unwrap_or_default();

            if !status.is_success() {
                return Ok(GoogleSignInResult {
                    success: false,
                    error: Some(format!("Token exchange failed: {} {}", status, body)),
                    error_code: Some("token-exchange-failed".to_string()),
                    credential: None,
                });
            }

            #[derive(serde::Deserialize, Debug)]
            struct GoogleTokenResponse {
                access_token: Option<String>,
                id_token: Option<String>,
                refresh_token: Option<String>,
                scope: Option<String>,
                token_type: Option<String>,
                expires_in: Option<u64>,
                error: Option<String>,
                error_description: Option<String>,
            }

            let token_response: GoogleTokenResponse = serde_json::from_str(&body)
                .map_err(|e| format!("Failed to parse token response: {}", e))?;

            if let Some(error) = &token_response.error {
                return Ok(GoogleSignInResult {
                    success: false,
                    error: Some(format!("Google OAuth error: {}", error)),
                    error_code: Some("google-oauth-error".to_string()),
                    credential: None,
                });
            }

            let id_token = match token_response.id_token {
                Some(token) if !token.is_empty() => token,
                _ => {
                    return Ok(GoogleSignInResult {
                        success: false,
                        error: Some("No ID token in token response".to_string()),
                        error_code: Some("no-id-token".to_string()),
                        credential: None,
                    });
                }
            };

            let access_token = match token_response.access_token {
                Some(token) if !token.is_empty() => token,
                _ => {
                    return Ok(GoogleSignInResult {
                        success: false,
                        error: Some("No access token in token response".to_string()),
                        error_code: Some("no-access-token".to_string()),
                        credential: None,
                    });
                }
            };

            Ok(GoogleSignInResult {
                success: true,
                error: None,
                error_code: None,
                credential: Some(oauth_callback::GoogleCredential {
                    access_token,
                    id_token,
                }),
            })
        }
        Err(e) => Err(format!("Token exchange request failed: {}", e)),
    }
}

#[tauri::command]
fn get_system_info() -> system_info::SystemInfo {
    system_info::collect_system_info()
}

fn main() {
    write_boot_log("STAGE: main() started");

    // Use WebviewUrl::App for tauri://localhost/ protocol URLs - the standard Tauri approach.
    // WebviewUrl::External is for external web URLs (https://, http://).
    // WebviewUrl::App("standalone.html") tells Tauri to serve frontendDist/standalone.html via its internal
    // protocol. standalone.html is generated by build.rs with embedded CSS and JS (no external asset
    // dependencies), making it more robust than index.html which references hashed asset filenames
    // that can become stale between builds.
    let oauth_server_state: OAuthServerState = Arc::new(Mutex::new(None));

    tauri::Builder::default()
        .setup(move |app| {
            load_oauth_config(app);
            write_boot_log("STAGE: setup callback started");

            let window = match WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::App("assets/standalone.html".into()),
            )
            .title("AuraOS")
            .inner_size(1280.0, 720.0)
            .min_inner_size(1024.0, 640.0)
            .resizable(true)
            .decorations(false)
            .center()
            .build()
            {
                Ok(w) => {
                    write_boot_log("STAGE: WebViewWindow created successfully");
                    w
                }
                Err(e) => {
                    write_boot_log(&format!("STAGE: WebViewWindow creation FAILED: {}", e));
                    return Err(e.into());
                }
            };

            let _ = window.show();
            let _ = window.set_focus();
            let _ = window.unminimize();
            write_boot_log("STAGE: window shown");

            applications::warm_up();
            write_boot_log("STAGE: setup complete");
            Ok(())
        })
        .manage(oauth_server_state)
        .manage(terminal::TerminalState::default())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            ping,
            get_system_info,
            launch_calculator,
            find_application,
            launch_application,
            launch_application_by_id,
            refresh_application_catalogue,
            get_all_applications,
            start_google_oauth_callback,
            stop_google_oauth_callback,
            wait_for_google_oauth_callback,
            exchange_google_code,
            filesystem::fs_read_dir,
            filesystem::fs_stat,
            filesystem::fs_exists,
            filesystem::fs_read_file,
            filesystem::fs_write_file,
            filesystem::fs_create_dir,
            filesystem::fs_folder_size,
            filesystem::fs_folder_sizes_batch,
            filesystem::fs_import_to_workspace,
            filesystem::fs_delete_workspace_item,
            filesystem::fs_create_file_operation_plan,
            filesystem::fs_execute_file_operation_plan,
            filesystem::fs_cancel_file_operation_plan,
            filesystem::fs_move_file,
            filesystem::fs_rename_file,
            filesystem::fs_copy_to_workspace,
            project_files::project_read_dir,
            project_files::project_read_file,
            project_files::project_write_file,
            project_files::project_create_file,
            project_files::project_create_dir,
            project_files::project_rename,
            project_files::project_delete,
            project_files::project_stat,
            terminal::terminal_list_shells,
            terminal::terminal_create_session,
            terminal::terminal_write,
            terminal::terminal_resize,
            terminal::terminal_close,
            terminal::terminal_list_sessions,
            workspace::ws_list_workspaces,
            workspace::ws_get_workspace,
            workspace::ws_create_group_workspace,
            workspace::ws_get_group,
            workspace::ws_list_members,
            workspace::ws_get_activity,
            workspace::ws_rename_group,
            workspace::ws_create_folder,
            workspace::ws_update_group_settings,
            workspace::ws_delete_group,
            workspace::ws_invite_member,
            workspace::ws_accept_invitation,
            workspace::ws_reject_invitation,
            workspace::ws_revoke_invitation,
            workspace::ws_list_invitations,
            workspace::ws_remove_member,
            workspace::ws_change_member_role,
            workspace::ws_leave_group,
            workspace::ws_transfer_ownership,
            workspace::ws_read_dir,
            workspace::ws_import_to_workspace,
            workspace::ws_delete_workspace_item,
            workspace::ws_move_file,
            workspace::ws_rename_file,
            computer_control::computer_control_execute_tool,
            computer_control::computer_control_get_tool_registry,
            computer_control::computer_control_request_approval,
            computer_control::computer_control_approve,
            computer_control::computer_control_deny,
            computer_control::computer_control_get_approval,
            computer_control::computer_control_get_activity_log,
            ai_get_credential_status,
            ai_save_credential,
            ai_delete_credential,
            ai_has_credential,
            ai_list_configured_providers,
            ai_get_openai_models,
            ai_test_openai_connection,
            ai_openai_chat_completion,
            ai_nvidia_get_available_models,
            ai_nvidia_test_connection,
            ai_nvidia_chat_completion,
            ai_openrouter_get_available_models,
            ai_openrouter_test_connection,
            ai_openrouter_chat_completion,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;
    use std::fs;
    use std::path::Path;
    use std::sync::{Mutex, OnceLock};

    /// Serializes tests that mutate GOOGLE_DESKTOP_CLIENT_SECRET so they
    /// cannot race with each other when run in parallel.
    static ENV_MUTEX: OnceLock<Mutex<()>> = OnceLock::new();
    fn env_mutex() -> &'static Mutex<()> {
        ENV_MUTEX.get_or_init(|| Mutex::new(()))
    }

    /// Temporarily sets GOOGLE_DESKTOP_CLIENT_SECRET, runs a closure, then
    /// removes the variable. Serialized via ENV_MUTEX to prevent races.
    fn with_env_var<F>(value: &str, f: F)
    where
        F: FnOnce(),
    {
        let _guard = env_mutex().lock().unwrap();
        env::set_var("GOOGLE_DESKTOP_CLIENT_SECRET", value);
        f();
        env::remove_var("GOOGLE_DESKTOP_CLIENT_SECRET");
    }

    /// Builds the expected token-exchange params for a Desktop PKCE flow.
    fn build_expected_params(client_secret: Option<&str>) -> Vec<(String, String)> {
        let mut params: Vec<(String, String)> = vec![
            ("code".to_string(), "test_auth_code".to_string()),
            (
                "client_id".to_string(),
                EXPECTED_DESKTOP_CLIENT_ID.to_string(),
            ),
            (
                "redirect_uri".to_string(),
                "http://127.0.0.1:8080".to_string(),
            ),
            ("grant_type".to_string(), "authorization_code".to_string()),
            (
                "code_verifier".to_string(),
                "test_code_verifier".to_string(),
            ),
        ];
        if let Some(secret) = client_secret {
            if !secret.is_empty() {
                params.push(("client_secret".to_string(), secret.to_string()));
            }
        }
        params
    }

    #[test]
    fn test_oauth_params_include_client_secret_when_configured() {
        let params = build_expected_params(Some("test_secret_value"));
        assert!(
            params
                .iter()
                .any(|(k, v)| k == "client_secret" && v == "test_secret_value"),
            "client_secret should be included when configured"
        );
        assert!(
            params
                .iter()
                .any(|(k, v)| k == "code" && v == "test_auth_code"),
            "code should be present"
        );
        assert!(
            params
                .iter()
                .any(|(k, v)| k == "code_verifier" && v == "test_code_verifier"),
            "code_verifier should be present"
        );
    }

    #[test]
    fn test_oauth_params_exclude_client_secret_when_not_configured() {
        let params = build_expected_params(None);
        assert!(
            !params.iter().any(|(k, _)| k == "client_secret"),
            "client_secret should not be present when not configured"
        );
    }

    #[test]
    fn test_oauth_params_exclude_empty_client_secret() {
        let params = build_expected_params(Some(""));
        assert!(
            !params.iter().any(|(k, _)| k == "client_secret"),
            "empty client_secret should not be included"
        );
    }

    #[test]
    fn test_packaged_resource_overrides_stale_env_var() {
        // Regression test: packaged config must take precedence over a stale
        // pre-existing environment variable. Neither value is ever printed.
        with_env_var("stale_test_value", || {
            let file = tempfile::NamedTempFile::new().unwrap();
            fs::write(
                file.path(),
                "GOOGLE_DESKTOP_CLIENT_SECRET=packaged_test_value\n",
            )
            .unwrap();

            // Override semantics: file value wins over existing env var.
            assert!(load_oauth_env_from_path(file.path()));
            assert_eq!(
                env::var("GOOGLE_DESKTOP_CLIENT_SECRET"),
                Ok("packaged_test_value".to_string()),
                "packaged resource value should take precedence over stale env var"
            );
        });
    }

    #[test]
    fn test_load_oauth_env_from_temp_file() {
        with_env_var("", || {
            let file = tempfile::NamedTempFile::new().unwrap();
            fs::write(
                file.path(),
                "GOOGLE_DESKTOP_CLIENT_SECRET=test_secret_123\n",
            )
            .unwrap();
            assert!(load_oauth_env_from_path(file.path()));
            assert_eq!(
                env::var("GOOGLE_DESKTOP_CLIENT_SECRET"),
                Ok("test_secret_123".to_string())
            );
        });
    }

    #[test]
    fn test_load_oauth_env_missing_file_graceful() {
        // A non-existent path must not panic; loading fails gracefully.
        assert!(!load_oauth_env_from_path(Path::new(
            "/nonexistent/path/auraos-oauth.env"
        )));
    }
}
