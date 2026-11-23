/**
 * Tests for App Context Orchestrator
 * Deterministic intent detection and response generation.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildToolArgs, detectIntent, orchestrate, selectTools } from './appOrchestrator.ts';
import { createContext } from './conversationContext.ts';

describe('detectIntent', () => {
  it('detects system info intent', () => {
    const result = detectIntent('what is my cpu usage');
    assert.equal(result.intent, 'system.info');
    assert.equal(result.confidence, 'high');
    assert.ok(result.tools.includes('system.info'));
  });

  it('detects applications list intent', () => {
    const result = detectIntent('list installed applications');
    assert.equal(result.intent, 'applications.list');
    assert.equal(result.confidence, 'high');
    assert.ok(result.tools.includes('applications.list'));
  });

  it('detects tasks list intent', () => {
    const result = detectIntent('show my tasks');
    assert.equal(result.intent, 'tasks.list');
    assert.equal(result.confidence, 'high');
    assert.ok(result.tools.includes('tasks.list'));
  });

  it('detects settings intent', () => {
    const result = detectIntent('what theme am i using');
    assert.equal(result.intent, 'settings.get');
    assert.equal(result.confidence, 'high');
    assert.ok(result.tools.includes('settings.get'));
  });

  it('detects activity intent', () => {
    const result = detectIntent('recent activity');
    assert.equal(result.intent, 'activity.list');
    assert.equal(result.confidence, 'high');
    assert.ok(result.tools.includes('activity.list'));
  });

  it('detects sessions intent', () => {
    const result = detectIntent('my conversations');
    assert.equal(result.intent, 'sessions.list');
    assert.equal(result.confidence, 'high');
    assert.ok(result.tools.includes('sessions.list'));
  });

  it('detects launch intent with entity extraction', () => {
    const result = detectIntent('open calculator');
    assert.equal(result.intent, 'applications.launch');
    assert.equal(result.confidence, 'high');
    assert.equal(result.entities.appName, 'calculator');
  });

  it('does not automatically execute the launch tool for launch intent', () => {
    const result = detectIntent('open AuraOS_Nonexistent_App_98731');

    assert.equal(result.intent, 'applications.launch');
    assert.ok(!selectTools(result).includes('applications.launch'));
    assert.equal(buildToolArgs('applications.launch', result).appId, undefined);
  });

  it('returns unknown for unrecognized input', () => {
    const result = detectIntent('asdfghjkl random nonsense');
    assert.equal(result.intent, 'unknown');
    assert.equal(result.confidence, 'low');
  });

  it('detects help intent', () => {
    const result = detectIntent('help');
    assert.equal(result.intent, 'help');
    assert.equal(result.confidence, 'medium');
  });
});

describe('orchestrate', () => {
  const context = createContext();
  const userId = 'test-user';

  it('handles deterministic greetings', async () => {
    const result = await orchestrate('hello', context, userId);
    assert.equal(result.handled, true);
    assert.ok(result.response.content.includes('Hello'));
  });

  it('does not report a misleading launch status for nonexistent applications', async () => {
    const result = await orchestrate('open AuraOS_Nonexistent_App_98731', context, userId);

    assert.equal(result.handled, true);
    assert.doesNotMatch(result.response.content, /Launching/i);
    assert.ok(!(result.response.toolResults ?? []).some(tool => tool.tool === 'applications.launch'));
  });

  it('returns unhandled for unknown intents', async () => {
    const result = await orchestrate('asdfghjkl', context, userId);
    assert.equal(result.handled, false);
  });

  it('generates settings response without tools executing', async () => {
    // settings.get is read_only and doesn't need Tauri, so it will execute
    // but in test env it returns defaults.
    const result = await orchestrate('what is my theme', context, userId);
    assert.equal(result.handled, true);
    assert.match(result.response.content, /Theme:/i);
  });
});
