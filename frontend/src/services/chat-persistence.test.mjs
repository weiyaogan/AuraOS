import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createChatStore } from './chat.ts';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: (key) => { values.delete(key); },
  };
}

describe('chatStore.saveMessages', () => {
  it('persists the full UI message array with stable ids', () => {
    const storage = memoryStorage();
    const store = createChatStore(storage);
    const conversation = store.createConversation('user-a');

    const messages = [
      { id: 'ui-1', role: 'user', content: 'Hello', timestamp: 1000 },
      { id: 'ui-2', role: 'assistant', content: 'Hi', timestamp: 2000, tone: 'success' },
    ];

    const saved = store.saveMessages('user-a', conversation.id, messages);
    assert.equal(saved.messages.length, 2);
    assert.equal(saved.messageCount, 2);
    assert.deepStrictEqual(saved.messages.map((m) => m.id), ['ui-1', 'ui-2']);
    assert.equal(saved.messages[1].tone, 'success');

    const updated = store.saveMessages('user-a', conversation.id, [
      messages[0],
      { ...messages[1], content: 'Hi again' },
      { id: 'ui-3', role: 'user', content: 'One more', timestamp: 3000 },
    ]);
    assert.deepStrictEqual(updated.messages.map((m) => m.id), ['ui-1', 'ui-2', 'ui-3']);
    assert.equal(updated.messages[1].content, 'Hi again');
    assert.equal(updated.messageCount, 3);

    const reloaded = createChatStore(storage).getConversation('user-a', conversation.id);
    assert.deepStrictEqual(reloaded.messages.map((m) => m.id), ['ui-1', 'ui-2', 'ui-3']);
    assert.equal(reloaded.messages[1].content, 'Hi again');
  });

  it('isolates saved messages between accounts', () => {
    const storage = memoryStorage();
    const store = createChatStore(storage);
    const conversation = store.createConversation('user-a');

    store.saveMessages('user-a', conversation.id, [
      { id: 'private-1', role: 'user', content: 'private', timestamp: 1000 },
    ]);

    assert.equal(store.saveMessages('user-b', conversation.id, [
      { id: 'other-1', role: 'user', content: 'other', timestamp: 2000 },
    ]), null);
  });
});
