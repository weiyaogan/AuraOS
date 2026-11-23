import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { describe, it } from 'node:test';

register('./tauri-core-loader.mjs', import.meta.url);

const { calls } = await import('./tauri-core-stub.mjs');
const workspace = await import('./workspace.ts');
const files = await import('./files.ts');

function lastCall() {
  assert.ok(calls.length > 0, 'expected an invoke call');
  return calls.at(-1);
}

describe('Tauri IPC argument contracts', () => {
  it('sends camelCase command arguments for workspace commands', async () => {
    await workspace.getWorkspace('group-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_get_workspace',
      args: { workspaceId: 'group-1' },
    });

    await workspace.inviteMember('group-1', 'Alice', 'member');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_invite_member',
      args: { workspaceId: 'group-1', inviteeName: 'Alice', role: 'member' },
    });

    await workspace.removeMember('group-1', 'user-2');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_remove_member',
      args: { workspaceId: 'group-1', targetUserId: 'user-2' },
    });

    await workspace.changeMemberRole('group-1', 'user-2', 'admin');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_change_member_role',
      args: { workspaceId: 'group-1', targetUserId: 'user-2', newRole: 'admin' },
    });

    await workspace.transferOwnership('group-1', 'user-2');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_transfer_ownership',
      args: { workspaceId: 'group-1', newOwnerId: 'user-2' },
    });
  });

  it('sends camelCase workspace file command arguments', async () => {
    await workspace.readWorkspaceDir('group-1', '.', 0, 25);
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_read_dir',
      args: { workspaceId: 'group-1', path: '.', offset: 0, limit: 25 },
    });

    await workspace.renameWorkspaceFile('group-1', 'notes.txt', 'old.txt');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_rename_file',
      args: { workspaceId: 'group-1', path: 'notes.txt', newName: 'old.txt' },
    });
  });

  it('sends a nested request payload for file operation planning', async () => {
    await files.createFileOperationPlan({
      type: 'organize_files',
      source: 'downloads',
      rules: [{ category: 'pdf', destination: 'documents' }],
      unmatchedPolicy: 'leave_untouched',
    });

    assert.deepStrictEqual(lastCall(), {
      command: 'fs_create_file_operation_plan',
      args: {
        request: {
          source: 'downloads',
          rules: [{ category: 'pdf', destination: 'documents' }],
          unmatched_policy: 'leave_untouched',
        },
      },
    });
  });

  it('uses camelCase timeoutSecs for the OAuth callback command', async () => {
    const source = await readFile(
      new URL('./firebaseAuthProvider.ts', import.meta.url),
      'utf8',
    );

    assert.match(
      source,
      /start_google_oauth_callback', \{ timeoutSecs: 300 \}/,
    );
    assert.doesNotMatch(
      source,
      /start_google_oauth_callback', \{ timeout_secs:/,
    );
  });

  it('sends camelCase file command arguments', async () => {
    await files.executeFileOperationPlan('plan-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'fs_execute_file_operation_plan',
      args: { planId: 'plan-1' },
    });

    await files.cancelFileOperationPlan('plan-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'fs_cancel_file_operation_plan',
      args: { planId: 'plan-1' },
    });

    await files.renameFile('documents/a.txt', 'b.txt');
    assert.deepStrictEqual(lastCall(), {
      command: 'fs_rename_file',
      args: { path: 'documents/a.txt', newName: 'b.txt' },
    });
  });
});
