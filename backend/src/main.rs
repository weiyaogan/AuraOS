#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod applications;
mod calculator;
mod filesystem;
mod oauth_callback;
mod project_files;
mod system_info;
mod terminal;
mod workspace;

use reqwest::Client;
use serde_json;
use std::path::PathBuf;

// Load backend .env file at startup using CARGO_MANIFEST_DIR
// This must happen before any std::env::var() calls that depend on it
fn load_backend_env() {
    let env_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(".env");
    if let Err(e) = dotenvy::from_path(&env_path) {
        eprintln!(
            "[BACKEND_ENV] Warning: Failed to load .env from {}: {}",
            env_path.display(),
            e
        );
    } else {
        eprintln!("[BACKEND_ENV] Loaded .env from {}", env_path.display());
    }
}

#[tauri::command(async)]
fn launch_calculator() -> Result<String, String> {
    calculator::launch()
}

#[tauri::command(async)]
fn find_application(name: String) -> applications::FindResponse {
    applications::find_by_name(&name)
}

#[tauri::command(async)]
fn launch_application(name: String) -> applications::LaunchResponse {
    applications::launch_by_name(&name)
}

#[tauri::command(async)]
fn launch_application_by_id(id: String) -> applications::LaunchResponse {
    applications::launch_by_id(&id)
}

#[tauri::command(async)]
fn refresh_application_catalogue() -> Result<usize, String> {
    applications::refresh_catalogue()
}

#[tauri::command(async)]
fn get_all_applications() -> Result<Vec<applications::ApplicationSummary>, String> {
    applications::get_all_applications()
}

#[tauri::command(async)]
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
    // Check if server is already running (without holding lock across await)
    let already_running = {
        let guard = server_state.lock().map_err(|e| e.to_string())?;
        guard.is_some()
    };

    if already_running {
        eprintln!("[TAURI_CMD] start_google_oauth_callback: server already running");
        return Err("OAuth callback server already running".to_string());
    }

    let timeout_secs = timeout_secs.unwrap_or(300); // Default 5 minutes
    eprintln!(
        "[TAURI_CMD] start_google_oauth_callback: starting server with timeout {}s",
        timeout_secs
    );
    let (server, port) = OAuthCallbackServer::start(timeout_secs)
        .await
        .map_err(|e| format!("Failed to start OAuth callback server: {}", e))?;

    eprintln!(
        "[TAURI_CMD] start_google_oauth_callback: server started on port {}",
        port
    );

    // Store server after await (lock released during await)
    {
        let mut guard = server_state.lock().map_err(|e| e.to_string())?;
        *guard = Some(server);
    }

    eprintln!("[TAURI_CMD] start_google_oauth_callback: server stored in state");
    Ok(port)
}

#[tauri::command(async)]
async fn stop_google_oauth_callback(
    server_state: tauri::State<'_, OAuthServerState>,
) -> Result<(), String> {
    eprintln!("[TAURI_CMD] stop_google_oauth_callback: called");
    let server = {
        let mut guard = server_state.lock().map_err(|e| e.to_string())?;
        guard.take()
    };

    if let Some(mut server) = server {
        eprintln!("[TAURI_CMD] stop_google_oauth_callback: stopping server");
        server.stop().await;
    } else {
        eprintln!("[TAURI_CMD] stop_google_oauth_callback: no server to stop");
    }
    Ok(())
}

#[tauri::command(async)]
async fn wait_for_google_oauth_callback(
    server_state: tauri::State<'_, OAuthServerState>,
) -> Result<oauth_callback::OAuthCallbackResult, String> {
    eprintln!("[TAURI_CMD] wait_for_google_oauth_callback: called");
    // Take the server out of the mutex
    let server = {
        let mut guard = server_state.lock().map_err(|e| e.to_string())?;
        guard.take()
    };

    if let Some(mut server) = server {
        eprintln!("[TAURI_CMD] wait_for_google_oauth_callback: waiting for callback");
        let result = server.wait_for_callback().await;
        eprintln!("[TAURI_CMD] wait_for_google_oauth_callback: callback received, has_code={} has_state={} has_error={}", result.code.is_some(), result.state.is_some(), result.error.is_some());
        // Server is consumed after waiting for callback
        Ok(result)
    } else {
        eprintln!(
            "[TAURI_CMD] wait_for_google_oauth_callback: no server or callback already awaited"
        );
        Err("OAuth callback server not running or callback already awaited".to_string())
    }
}

#[tauri::command(async)]
async fn exchange_google_code(
    authorization_code: String,
    client_id: String,
    code_verifier: String,
    redirect_uri: String,
) -> Result<GoogleSignInResult, String> {
    // Clone client_id early for logging to avoid borrow issues
    let client_id_for_log = client_id.clone();

    eprintln!("[TAURI_CMD] exchange_google_code: entered, has_authorization_code={} has_client_id={} has_code_verifier={} has_redirect_uri={}",
        !authorization_code.is_empty(),
        !client_id.is_empty(),
        !code_verifier.is_empty(),
        !redirect_uri.is_empty());

    // Verify the client_id matches the expected Desktop client ID
    const EXPECTED_DESKTOP_CLIENT_ID: &str =
        "421730699207-6ndpctdfnufn0l5k6a4j6c9ro5och9c9.apps.googleusercontent.com";
    if client_id != EXPECTED_DESKTOP_CLIENT_ID {
        eprintln!(
            "[TAURI_CMD] exchange_google_code: WARNING - client_id mismatch! expected={} got={}",
            EXPECTED_DESKTOP_CLIENT_ID, client_id
        );
    }

    // Load Desktop app client secret from environment
    // This is loaded at runtime from the environment (GOOGLE_DESKTOP_CLIENT_SECRET)
    // The backend .env file should have been loaded at startup via load_backend_env()
    let client_secret = std::env::var("GOOGLE_DESKTOP_CLIENT_SECRET").ok();
    eprintln!(
        "[TAURI_CMD] exchange_google_code: client_secret configured={}",
        client_secret.is_some()
    );

    // Require client_secret for Desktop app token exchange
    let client_secret = match client_secret {
        Some(secret) if !secret.is_empty() => {
            eprintln!("[TAURI_CMD] exchange_google_code: client_secret included in request");
            secret
        }
        Some(_) => {
            eprintln!(
                "[TAURI_CMD] exchange_google_code: ERROR - GOOGLE_DESKTOP_CLIENT_SECRET is empty"
            );
            return Ok(GoogleSignInResult {
                success: false,
                error: Some(
                    "GOOGLE_DESKTOP_CLIENT_SECRET is configured but empty. Set it in backend/.env"
                        .to_string(),
                ),
                error_code: Some("config-error".to_string()),
                credential: None,
            });
        }
        None => {
            eprintln!("[TAURI_CMD] exchange_google_code: ERROR - GOOGLE_DESKTOP_CLIENT_SECRET not configured");
            return Ok(GoogleSignInResult {
                success: false,
                error: Some("GOOGLE_DESKTOP_CLIENT_SECRET not configured. Set it in backend/.env (not frontend) with your Desktop app's client secret from Google Cloud Console".to_string()),
                error_code: Some("config-error".to_string()),
                credential: None,
            });
        }
    };

    let client = reqwest::Client::new();

    // Desktop app flow: include client_secret (Desktop app's generated secret) + PKCE
    // Per Google's documentation for installed applications
    let params = vec![
        ("code", authorization_code),
        ("client_id", client_id),
        ("redirect_uri", redirect_uri),
        ("grant_type", "authorization_code".to_string()),
        ("code_verifier", code_verifier),
        ("client_secret", client_secret),
    ];

    // Log the parameters we're sending (sanitized - no secrets)
    eprintln!("[TAURI_CMD] exchange_google_code: sending token request with params: code, client_id={}, redirect_uri, grant_type=authorization_code, code_verifier, client_secret=<present>", client_id_for_log);

    let response = client
        .post("https://oauth2.googleapis.com/token")
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("Token exchange request failed: {}", e))?;

    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|e| format!("Failed to read response: {}", e))?;

    if !status.is_success() {
        return Ok(GoogleSignInResult {
            success: false,
            error: Some(format!("Token exchange failed: {} {}", status, body)),
            error_code: Some("token-exchange-failed".to_string()),
            credential: None,
        });
    }

    // Define a proper response structure for Google's token endpoint
    #[derive(serde::Deserialize, Debug)]
    struct GoogleTokenResponse {
        access_token: Option<String>,
        id_token: Option<String>,
        refresh_token: Option<String>,
        scope: Option<String>,
        token_type: Option<String>,
        expires_in: Option<u64>,
        // Error fields for unsuccessful responses
        error: Option<String>,
        error_description: Option<String>,
    }

    // Parse the response using a typed struct
    let token_response: GoogleTokenResponse = serde_json::from_str(&body)
        .map_err(|e| format!("Failed to parse token response: {}", e))?;

    // Log response diagnostics (sanitized - no token values)
    eprintln!("[TAURI_CMD] exchange_google_code: response status={} has_id_token={} has_access_token={} has_refresh_token={} has_scope={} has_token_type={} has_expires_in={} has_error={}",
        status,
        token_response.id_token.is_some(),
        token_response.access_token.is_some(),
        token_response.refresh_token.is_some(),
        token_response.scope.is_some(),
        token_response.token_type.is_some(),
        token_response.expires_in.is_some(),
        token_response.error.is_some(),
    );

    // Log scope if present
    if let Some(scope) = &token_response.scope {
        eprintln!("[TAURI_CMD] exchange_google_code: response scope={}", scope);
    }

    // Check for Google OAuth error in response body (even with HTTP 200)
    if let Some(error) = &token_response.error {
        let error_desc = token_response
            .error_description
            .as_deref()
            .unwrap_or("no description");
        eprintln!(
            "[TAURI_CMD] exchange_google_code: Google OAuth error: {} - {}",
            error, error_desc
        );
        return Ok(GoogleSignInResult {
            success: false,
            error: Some(format!("Google OAuth error: {} - {}", error, error_desc)),
            error_code: Some("google-oauth-error".to_string()),
            credential: None,
        });
    }

    // Extract tokens without unwrapping untrusted token-endpoint data.
    let id_token = match token_response.id_token {
        Some(token) if !token.is_empty() => token,
        _ => {
            eprintln!("[TAURI_CMD] exchange_google_code: No id_token in successful response");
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
            eprintln!("[TAURI_CMD] exchange_google_code: No access_token in successful response");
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

#[tauri::command(async)]
fn get_system_info() -> system_info::SystemInfo {
    system_info::collect_system_info()
}

fn main() {
    // Load backend .env file first, before any std::env::var() calls
    load_backend_env();

    let oauth_server_state: OAuthServerState = Arc::new(Mutex::new(None));

    tauri::Builder::default()
        .setup(|_| {
            // Warm the application catalogue on a background thread so the
            // first launch command is fast without delaying the main window.
            applications::warm_up();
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    #[test]
    fn registers_file_operation_commands() {
        const SOURCE: &str = include_str!("main.rs");
        let handler = SOURCE
            .split("generate_handler![")
            .nth(1)
            .expect("generate_handler! block not found");

        for command in [
            "filesystem::fs_create_file_operation_plan",
            "filesystem::fs_execute_file_operation_plan",
            "filesystem::fs_cancel_file_operation_plan",
            "filesystem::fs_move_file",
            "filesystem::fs_rename_file",
            "filesystem::fs_copy_to_workspace",
        ] {
            assert!(
                handler.contains(command),
                "{command} is missing from the Tauri invoke handler"
            );
        }
    }
}
