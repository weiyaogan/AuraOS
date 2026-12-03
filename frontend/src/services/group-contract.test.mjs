import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { beforeEach, describe, it } from 'node:test';

import * as workspace from './workspace.ts';

describe('Group workspace cloud contract', () => {
  beforeEach(() => {
    workspace.configureWorkspaceUser(null);
  });

  it('fails closed for cloud group operations outside local emulator mode', async () => {
    workspace.configureWorkspaceUser('uid-a');
    await assert.rejects(
      () => workspace.createGroupWorkspace('Team', 'desc'),
      /available only with local Firebase emulators/
    );
    await assert.rejects(
      () => workspace.listGroupInvitations('group-1'),
      /available only with local Firebase emulators/
    );
  });

  it('clears configured user on account changes', async () => {
    workspace.configureWorkspaceUser('uid-a');
    workspace.configureWorkspaceUser(null);
    await assert.rejects(
      () => workspace.getGroupWorkspace('group-1'),
      /available only with local Firebase emulators|unavailable/
    );
  });

  it('keeps group page wired to service helpers and cloud-era UI states', async () => {
    const page = await readFile(
      new URL('../pages/GroupsWorkspacePage.tsx', import.meta.url),
      'utf8'
    );

    assert.doesNotMatch(page, /from '@tauri-apps\/api\/core'/);
    assert.doesNotMatch(page, /\binvoke\s*\(/);
    assert.match(page, /configureWorkspaceUser\(userId\)/);
    assert.match(page, /listGroupInvitations|listInvitations/);
    assert.match(page, /Member's AuraOS ID|AuraOS ID/);
  });
});
