import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';

// Source-contract tests (not UI runtime tests): verify key UX strings/wiring exist
// in the owned pages without launching a browser/Tauri runtime.

describe('UID copy and invite contract (source-contract tests)', () => {
  it('SettingsPage exposes My AuraOS ID copy flow and guest warning', async () => {
    const source = await readFile(new URL('../pages/SettingsPage.tsx', import.meta.url), 'utf8');

    assert.match(source, /My AuraOS ID/);
    assert.match(source, /navigator\.clipboard\.writeText\(user\.uid\)/);
    assert.match(source, /Guest accounts cannot join cloud groups until linked to a permanent account\./);
    assert.match(source, /Copy AuraOS ID to clipboard|Copy/);
    assert.match(source, /aria-label=\{copiedUid \? 'Copied to clipboard' : 'Copy AuraOS ID to clipboard'\}/);
  });

  it('GroupsWorkspacePage uses AuraOS ID invite label/help and trimmed input', async () => {
    const source = await readFile(new URL('../pages/GroupsWorkspacePage.tsx', import.meta.url), 'utf8');

    assert.match(source, /Member's AuraOS ID/);
    assert.match(source, /The recipient can find their ID in Settings &gt; Account &gt; My AuraOS ID/);
    assert.match(source, /inviteeId: e\.target\.value\.trim\(\)/);
  });
});
