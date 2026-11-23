import test from 'node:test';
import assert from 'node:assert/strict';

// Mock localStorage before importing the module under test
const stored = new Map();
global.localStorage = {
  getItem: (key) => (stored.has(key) ? stored.get(key) : null),
  setItem: (key, value) => { stored.set(key, value); },
  removeItem: (key) => { stored.delete(key); },
  clear: () => { stored.clear(); },
  get length() { return stored.size; },
  key: (index) => {
    const keys = Array.from(stored.keys());
    return keys[index] ?? null;
  },
};

import {
  isWelcomeCompleted,
  markWelcomeCompleted,
  resetWelcome,
  getWelcomeStatus,
  CURRENT_WELCOME_VERSION,
} from './welcome.ts';

test('isWelcomeCompleted returns false when no state is stored', () => {
  stored.clear();
  assert.equal(isWelcomeCompleted(), false);
});

test('isWelcomeCompleted returns false when only completed flag is set', () => {
  stored.clear();
  stored.set('auraos.welcome_completed', 'true');
  assert.equal(isWelcomeCompleted(), false);
});

test('isWelcomeCompleted returns false when only version is set', () => {
  stored.clear();
  stored.set('auraos.welcome_version', String(CURRENT_WELCOME_VERSION));
  assert.equal(isWelcomeCompleted(), false);
});

test('isWelcomeCompleted returns true when both flags are correct', () => {
  stored.clear();
  stored.set('auraos.welcome_completed', 'true');
  stored.set('auraos.welcome_version', String(CURRENT_WELCOME_VERSION));
  assert.equal(isWelcomeCompleted(), true);
});

test('isWelcomeCompleted returns false when version is stale', () => {
  stored.clear();
  stored.set('auraos.welcome_completed', 'true');
  stored.set('auraos.welcome_version', '0');
  assert.equal(isWelcomeCompleted(), false);
});

test('markWelcomeCompleted sets both localStorage keys', () => {
  stored.clear();
  markWelcomeCompleted();
  assert.equal(stored.get('auraos.welcome_completed'), 'true');
  assert.equal(stored.get('auraos.welcome_version'), String(CURRENT_WELCOME_VERSION));
});

test('resetWelcome clears both localStorage keys', () => {
  stored.clear();
  stored.set('auraos.welcome_completed', 'true');
  stored.set('auraos.welcome_version', String(CURRENT_WELCOME_VERSION));
  resetWelcome();
  assert.equal(stored.get('auraos.welcome_completed'), undefined);
  assert.equal(stored.get('auraos.welcome_version'), undefined);
});

test('getWelcomeStatus reflects current state', () => {
  stored.clear();
  assert.equal(getWelcomeStatus().completed, false);
  assert.equal(getWelcomeStatus().version, CURRENT_WELCOME_VERSION);

  markWelcomeCompleted();
  assert.equal(getWelcomeStatus().completed, true);
  assert.equal(getWelcomeStatus().version, CURRENT_WELCOME_VERSION);
});

test('welcome completion state persists across checks', () => {
  stored.clear();
  assert.equal(isWelcomeCompleted(), false);
  markWelcomeCompleted();
  assert.equal(isWelcomeCompleted(), true);
  assert.equal(isWelcomeCompleted(), true);
});
