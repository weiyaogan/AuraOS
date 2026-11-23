/**
 * Tests for Chat session persistence.
 * Covers backward compatibility, account isolation, archive, restore, and delete.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createChatStore } from './chat.ts';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: (key) => { values.delete(key); },
    dump: () => Object.fromEntries(values),
  };
}

describe('chatStore', () => {
  it('treats legacy conversations without archivedAt as active', () => {
    const storage = memoryStorage({
      'auraos.conversations.user-a': JSON.stringify([
        {
          id: 'legacy',
          title: 'Legacy chat',
          messages: [{ id: 'm1', role: 'user', content: 'Hello', timestamp: 1000 }],
          createdAt: 1000,
          updatedAt: 1000,
        },
      ]),
    });
    const store = createChatStore(storage);

    const summary = store.loadConversationSummaries('user-a')[0];

    assert.equal(summary.id, 'legacy');
    assert.equal(summary.archivedAt, undefined);
    assert.equal(summary.lastMessagePreview, 'Hello');
  });

  it('archives and restores a conversation with persistence', () => {
    const storage = memoryStorage();
    const store = createChatStore(storage);
    const conversation = store.createConversation('user-a', 'Project chat');

    const archived = store.archiveConversation('user-a', conversation.id);
    assert.ok(archived);
    assert.equal(typeof archived.archivedAt, 'number');
    assert.equal(createChatStore(storage).loadConversationSummaries('user-a')[0].archivedAt, archived.archivedAt);

    const restored = store.restoreConversation('user-a', conversation.id);
    assert.ok(restored);
    assert.equal(restored.archivedAt, undefined);
    assert.equal(createChatStore(storage).loadConversationSummaries('user-a')[0].archivedAt, undefined);
  });

  it('clears the active id when the active conversation is archived', () => {
    const storage = memoryStorage();
    const store = createChatStore(storage);
    const first = store.createConversation('user-a', 'First chat');
    const active = store.createConversation('user-a', 'Active chat');

    const archived = store.archiveConversation('user-a', active.id);
    assert.ok(archived);
    assert.equal(storage.getItem('auraos.active_conversation.user-a'), first.id);
  });

  it('deletes a conversation and clears the active id when needed', () => {
    const storage = memoryStorage();
    const store = createChatStore(storage);
    const conversation = store.createConversation('user-a', 'Delete me');

    assert.equal(store.deleteConversation('user-a', conversation.id), true);
    assert.equal(store.loadConversations('user-a').length, 0);
    assert.equal(storage.getItem('auraos.active_conversation.user-a'), null);
  });

  it('isolates conversations between accounts', () => {
    const storage = memoryStorage();
    const store = createChatStore(storage);
    store.createConversation('user-a', 'Private chat');

    assert.equal(store.loadConversations('user-b').length, 0);
    assert.equal(store.loadConversations('user-a').length, 1);
  });
});
