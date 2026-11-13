#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod applications;
mod calculator;
mod filesystem;
mod system_info;
mod workspace;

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
fn ping() -> String {
    "pong".to_string()
}

#[tauri::command(async)]
fn get_system_info() -> system_info::SystemInfo {
    system_info::collect_system_info()
}

fn main() {
    tauri::Builder::default()
        .setup(|_| {
            // Warm the application catalogue on a background thread so the
            // first launch command is fast without delaying the main window.
            applications::warm_up();
            Ok(())
        })
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            ping,
            get_system_info,
            launch_calculator,
            find_application,
            launch_application,
            launch_application_by_id,
            refresh_application_catalogue,
            filesystem::fs_read_dir,
            filesystem::fs_stat,
            filesystem::fs_exists,
            filesystem::fs_folder_size,
            filesystem::fs_folder_sizes_batch,
            filesystem::fs_import_to_workspace,
            filesystem::fs_delete_workspace_item,
            workspace::ws_list_workspaces,
            workspace::ws_get_workspace,
            workspace::ws_create_group_workspace,
            workspace::ws_get_group,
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
