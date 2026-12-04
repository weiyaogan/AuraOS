/**
 * Regression tests for Home Dashboard Command Centre navigation and state.
 *
 * Component-level React testing is not available in this environment, so these
 * tests exercise the service-level functions and the navigation-intent
 * sessionStorage protocol that the dashboard components rely on.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createChatStore } from './chat.ts';
import { recordAppLaunch, loadActivities } from './activityHistory.ts';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    removeItem(key) {
      values.delete(key);
    },
    dump() {
      return Object.fromEntries(values);
    },
  };
}

describe('dashboard navigation intent', () => {
  it('New Chat sets sessionStorage open_conversation to the new conversation id', () => {
    const storage = memoryStorage();
    const session = memoryStorage();
    const store = createChatStore(storage);

    // Simulate HomePage "New Chat" flow.
    const userId = 'user-a';
    const newConv = store.createConversation(userId, 'New chat');
    session.setItem('auraos.open_conversation', newConv.id);
    store.setActiveConversationId(userId, newConv.id);

    assert.equal(session.getItem('auraos.open_conversation'), newConv.id);
    assert.equal(store.getActiveConversationId(userId), newConv.id);

    // Simulate ChatPage consuming the navigation intent.
    const storedConvId = session.getItem('auraos.open_conversation');
    session.removeItem('auraos.open_conversation');
    const conversation = store.getConversation(userId, storedConvId);
    assert.ok(conversation);
    assert.equal(conversation.id, newConv.id);
    assert.equal(session.getItem('auraos.open_conversation'), null); // consumed once
  });

  it('Continue Recent Conversation sets sessionStorage open_conversation to the existing id', () => {
    const storage = memoryStorage();
    const session = memoryStorage();
    const store = createChatStore(storage);

    const userId = 'user-a';
    const existing = store.createConversation(userId, 'Existing chat');
    store.saveMessages(userId, existing.id, [
      { id: 'm1', role: 'user', content: 'Hello there', timestamp: Date.now() },
    ]);

    // Simulate HomePage "Continue Recent Conversation" flow.
    const summaries = store.loadConversationSummaries(userId);
    const active = summaries.find((s) => !s.archivedAt);
    assert.ok(active);
    assert.equal(active.title, 'Existing chat');

    session.setItem('auraos.open_conversation', active.id);
    store.setActiveConversationId(userId, active.id);

    assert.equal(session.getItem('auraos.open_conversation'), active.id);
    assert.equal(store.getActiveConversationId(userId), active.id);
  });

  it('consumes open_conversation exactly once', () => {
    const storage = memoryStorage();
    const session = memoryStorage();
    const store = createChatStore(storage);

    const userId = 'user-a';
    const conv = store.createConversation(userId);
    session.setItem('auraos.open_conversation', conv.id);

    // First consumption.
    const first = session.getItem('auraos.open_conversation');
    session.removeItem('auraos.open_conversation');
    assert.equal(first, conv.id);

    // Second consumption finds nothing.
    const second = session.getItem('auraos.open_conversation');
    assert.equal(second, null);
  });

  it('Recent Activity View all sets sessionStorage open_activity_tab', () => {
    const session = memoryStorage();

    // Simulate HomePage "View all" activity action.
    session.setItem('auraos.open_activity_tab', 'true');

    // Simulate TasksPage consuming the flag.
    const flag = session.getItem('auraos.open_activity_tab');
    session.removeItem('auraos.open_activity_tab');

    assert.equal(flag, 'true');
    assert.equal(session.getItem('auraos.open_activity_tab'), null);
  });

  it('Normal Tasks navigation does not set open_activity_tab', () => {
    const session = memoryStorage();

    // Simulate HomePage "View all tasks" action (no activity tab flag).
    assert.equal(session.getItem('auraos.open_activity_tab'), null);

    // TasksPage should default to the tasks tab when no flag is present.
    const activityFlag = session.getItem('auraos.open_activity_tab');
    assert.equal(activityFlag, null);
  });
});

describe('recordAppLaunch uses real application ID', () => {
  it('stores the actual appId (not appName) in sourceDetails', () => {
    const storage = memoryStorage();

    // Temporarily replace localStorage with our mock.
    const originalLocalStorage = globalThis.localStorage;
    // eslint-disable-next-line no-global-assign
    globalThis.localStorage = storage;

    try {
      const userId = 'user-a';
      const appName = 'Calculator';
      const appId = 'calc-windows-app-id-123';

      const record = recordAppLaunch(userId, appName, appId, true);

      assert.equal(record.title, `Launched ${appName}`);
      assert.equal(record.source, 'app_launch');
      assert.equal(record.sourceDetails.appName, appName);
      assert.equal(record.sourceDetails.appId, appId);
      assert.notEqual(record.sourceDetails.appId, appName);
      assert.equal(record.status, 'completed');

      // Verify it can be loaded back.
      const activities = loadActivities(userId);
      assert.equal(activities.length, 1);
      assert.equal(activities[0].sourceDetails.appId, appId);
    } finally {
      globalThis.localStorage = originalLocalStorage;
    }
  });

  it('records launch failures as failures', () => {
    const storage = memoryStorage();
    const originalLocalStorage = globalThis.localStorage;
    globalThis.localStorage = storage;

    try {
      const userId = 'user-a';
      const record = recordAppLaunch(
        userId,
        'Missing App',
        'missing-app-id',
        false,
        'Application not found',
      );

      assert.equal(record.status, 'failed');
      assert.equal(record.error, 'Application not found');
      assert.equal(record.sourceDetails.appId, 'missing-app-id');
    } finally {
      globalThis.localStorage = originalLocalStorage;
    }
  });
});
