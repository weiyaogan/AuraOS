import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Regression test for Tauri v2 command allowlist.
 *
 * This test documents every IPC command invoked by the frontend and verifies
 * that each command name is a valid Rust identifier (snake_case) that could
 * be registered in backend/src/main.rs invoke_handler and included in the
 * backend/build.rs AppManifest::commands() allowlist.
 *
 * If a new invoke() call is added to the frontend, it must also be:
 * 1. Registered as a #[tauri::command] in backend/src/main.rs
 * 2. Added to the AppManifest::commands() allowlist in backend/build.rs
 *
 * Commands called dynamically (via variable) are listed here with their
 * known string values.
 */

const FRONTEND_INVOKE_COMMANDS = [
  // System
  'ping',
  'get_system_info',
  // AI providers
  'ai_get_credential_status',
  'ai_get_openai_models',
  'ai_test_openai_connection',
  'ai_openai_chat_completion',
  'ai_nvidia_get_available_models',
  'ai_nvidia_test_connection',
  'ai_nvidia_chat_completion',
  'ai_openrouter_get_available_models',
  'ai_openrouter_test_connection',
  'ai_openrouter_chat_completion',
  // Filesystem
  'fs_read_dir',
  'fs_stat',
  'fs_exists',
  'fs_read_file',
  'fs_write_file',
  'fs_create_dir',
  'fs_folder_size',
  'fs_folder_sizes_batch',
  'fs_import_to_workspace',
  'fs_delete_workspace_item',
  'fs_create_file_operation_plan',
  'fs_execute_file_operation_plan',
  'fs_cancel_file_operation_plan',
  'fs_move_file',
  'fs_rename_file',
  'fs_copy_to_workspace',
  // Workspace
  'ws_list_workspaces',
  'ws_get_workspace',
  'ws_read_dir',
  'ws_import_to_workspace',
  'ws_create_folder',
  'ws_delete_workspace_item',
  'ws_move_file',
  'ws_rename_file',
  // Terminal
  'terminal_list_shells',
  'terminal_create_session',
  'terminal_write',
  'terminal_resize',
  'terminal_close',
  'terminal_list_sessions',
  // Project files
  'project_read_dir',
  'project_read_file',
  'project_write_file',
  'project_stat',
  // Computer control
  'computer_control_execute_tool',
  // Applications
  'get_all_applications',
  'launch_application_by_id',
  'refresh_application_catalogue',
  'find_application',
  // OAuth
  'start_google_oauth_callback',
  'stop_google_oauth_callback',
  'wait_for_google_oauth_callback',
  'exchange_google_code',
];

describe('Tauri Command Allowlist Regression Tests', () => {
  it('all frontend invoke commands are valid Rust identifiers (snake_case)', () => {
    const snakeCaseRegex = /^[a-z][a-z0-9_]*(_[a-z0-9]+)*$/;
    for (const cmd of FRONTEND_INVOKE_COMMANDS) {
      assert.match(
        cmd,
        snakeCaseRegex,
        `Command '${cmd}' is not a valid Rust snake_case identifier`
      );
    }
  });

  it('all frontend invoke commands are unique', () => {
    const unique = new Set(FRONTEND_INVOKE_COMMANDS);
    assert.strictEqual(
      unique.size,
      FRONTEND_INVOKE_COMMANDS.length,
      'duplicate command names found in frontend invoke list'
    );
  });

  it('AI chat completion commands use the params wrapper pattern', () => {
    const chatCommands = FRONTEND_INVOKE_COMMANDS.filter((c) =>
      c.endsWith('_chat_completion')
    );
    assert.strictEqual(chatCommands.length, 3, 'expected 3 chat completion commands');
    assert.ok(chatCommands.includes('ai_openai_chat_completion'));
    assert.ok(chatCommands.includes('ai_nvidia_chat_completion'));
    assert.ok(chatCommands.includes('ai_openrouter_chat_completion'));
  });

  it('command count matches expectation', () => {
    // This count should be updated whenever commands are added/removed
    assert.strictEqual(FRONTEND_INVOKE_COMMANDS.length, 55);
  });
});
