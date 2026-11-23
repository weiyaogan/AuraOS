import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { register } from 'node:module';
import { beforeEach, describe, it } from 'node:test';

register('./tauri-core-loader.mjs', import.meta.url);

const { calls, resetCalls } = await import('./tauri-core-stub.mjs');
const workspace = await import('./workspace.ts');

function lastCall() {
  assert.ok(calls.length > 0, 'expected an invoke call');
  return calls.at(-1);
}

describe('Group workspace IPC contracts', () => {
  beforeEach(() => {
    resetCalls();
    workspace.configureWorkspaceUser(null);
  });

  it('sends the authenticated user id with group commands', async () => {
    workspace.configureWorkspaceUser('uid-a');

    await workspace.listWorkspaces();
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_list_workspaces',
      args: { userId: 'uid-a' },
    });

    await workspace.listGroupMembers('group-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_list_members',
      args: { workspaceId: 'group-1', userId: 'uid-a' },
    });

    await workspace.getGroupActivity('group-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_get_activity',
      args: { workspaceId: 'group-1', userId: 'uid-a' },
    });

    await workspace.renameGroup('group-1', 'New name');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_rename_group',
      args: { workspaceId: 'group-1', name: 'New name', userId: 'uid-a' },
    });

    await workspace.createWorkspaceFolder('group-1', '', 'Notes');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_create_folder',
      args: { workspaceId: 'group-1', path: '', name: 'Notes', userId: 'uid-a' },
    });

    await workspace.listGroupInvitations('group-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_list_invitations',
      args: { workspaceId: 'group-1', userId: 'uid-a' },
    });

    await workspace.inviteMemberById('group-1', 'uid-b', 'admin');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_invite_member',
      args: { workspaceId: 'group-1', inviteeId: 'uid-b', role: 'admin', userId: 'uid-a' },
    });

    await workspace.revokeInvitation('invitation-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_revoke_invitation',
      args: { invitationId: 'invitation-1', userId: 'uid-a' },
    });

    await workspace.importFromWorkspace('group-source', 'group-target', ['/home/a.txt']);
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_import_to_workspace',
      args: {
        workspaceId: 'group-target',
        paths: ['/home/a.txt'],
        sourceWorkspaceId: 'group-source',
        userId: 'uid-a',
      },
    });
  });

  it('does not send a stale user id after account changes', async () => {
    workspace.configureWorkspaceUser('uid-a');
    workspace.configureWorkspaceUser(null);

    await workspace.getGroupWorkspace('group-1');
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_get_group',
      args: { workspaceId: 'group-1' },
    });
  });

  it('uses only the implemented group command names and camelCase arguments', async () => {
    await workspace.readWorkspaceDir('group-1', '.', 0, 25);
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_read_dir',
      args: { workspaceId: 'group-1', path: '.', offset: 0, limit: 25 },
    });

    await workspace.updateGroupSettings('group-1', {
      allow_member_invites: false,
      require_approval: true,
      default_role: 'member',
    });
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_update_group_settings',
      args: {
        workspaceId: 'group-1',
        settings: {
          allow_member_invites: false,
          require_approval: true,
          default_role: 'member',
        },
      },
    });

    await workspace.deleteGroup('group-1', true);
    assert.deepStrictEqual(lastCall(), {
      command: 'ws_delete_group',
      args: { workspaceId: 'group-1', confirm: true },
    });
  });

  it('keeps the group page on service helpers with honest permission UI', async () => {
    const page = await readFile(
      new URL('../pages/GroupsWorkspacePage.tsx', import.meta.url),
      'utf8',
    );

    assert.doesNotMatch(page, /from '@tauri-apps\/api\/core'/);
    assert.doesNotMatch(page, /\binvoke\s*\(/);
    for (const staleCommand of [
      'ws_list_members\', { groupId',
      'ws_get_settings',
      'ws_get_activity\', { groupId',
      'ws_rename_group\', { groupId',
      'ws_delete_workspace',
      'ws_change_role',
      'ws_update_settings',
      'ws_cancel_invitation',
    ]) {
      assert.doesNotMatch(page, new RegExp(staleCommand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }

    assert.doesNotMatch(page, /<option value="owner">/);
    assert.match(page, /ownerOnly: true/);
    assert.match(page, /No email is sent and nothing is uploaded/);
    assert.match(page, /configureWorkspaceUser\(userId\)/);
    assert.match(page, /clearSelectedGroup\(\);\s*await loadGroups\(\{ selectFirst: false \}\)/);
    assert.match(page, /directory\.entries/);
  });
});
