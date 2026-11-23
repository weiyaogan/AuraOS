/**
 * Tests for App Context Retrieval Service
 * All retrieval is local and deterministic - no network, no AI.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  getSettingsSnapshot,
  getTasks,
  getActivity,
  getSessions,
} from './appContext.ts';

// Mock localStorage
const localStorageMock = (() => {
  let store = {};
  return {
    getItem: (key) => store[key] ?? null,
    setItem: (key, value) => { store[key] = value; },
    removeItem: (key) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();

Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, writable: true });

beforeEach(() => {
  localStorageMock.clear();
});

describe('getSettingsSnapshot', () => {
  it('returns default settings when nothing is stored', () => {
    const settings = getSettingsSnapshot();
    assert.equal(settings.theme, 'system');
    assert.equal(settings.language, 'en');
    assert.equal(settings.autoStart, true);
    assert.equal(settings.confirmClose, true);
    assert.equal(settings.minimizeToTray, true);
    assert.equal(settings.localFirst, true);
    assert.equal(settings.dataCollection, false);
    assert.equal(settings.crashReports, true);
  });

  it('returns stored settings when available', () => {
    localStorageMock.setItem('auraos-settings', JSON.stringify({
      theme: 'dark',
      language: 'fr',
      autoStart: false,
      confirmClose: false,
      minimizeToTray: false,
      localFirst: false,
      dataCollection: true,
      crashReports: false,
    }));

    const settings = getSettingsSnapshot();
    assert.equal(settings.theme, 'dark');
    assert.equal(settings.language, 'fr');
    assert.equal(settings.autoStart, false);
    assert.equal(settings.confirmClose, false);
    assert.equal(settings.minimizeToTray, false);
    assert.equal(settings.localFirst, false);
    assert.equal(settings.dataCollection, true);
    assert.equal(settings.crashReports, false);
  });

  it('falls back to defaults on invalid JSON', () => {
    localStorageMock.setItem('auraos-settings', 'not valid json');
    const settings = getSettingsSnapshot();
    assert.equal(settings.theme, 'system');
    assert.equal(settings.language, 'en');
  });
});

describe('getTasks', () => {
  it('returns empty array when no tasks stored', () => {
    assert.deepEqual(getTasks('test-user'), []);
  });

  it('returns tasks for the correct user', () => {
    localStorageMock.setItem('auraos.tasks.test-user', JSON.stringify([
      { id: '1', title: 'Task 1', status: 'pending', priority: 'high', createdAt: 1000 },
      { id: '2', title: 'Task 2', status: 'completed', priority: 'low', createdAt: 2000 },
    ]));
    localStorageMock.setItem('auraos.tasks.other-user', JSON.stringify([
      { id: '3', title: 'Other Task', status: 'pending', priority: 'medium', createdAt: 3000 },
    ]));

    const tasks = getTasks('test-user');
    assert.equal(tasks.length, 2);
    assert.equal(tasks[0].title, 'Task 1');
    assert.equal(tasks[1].title, 'Task 2');

    const otherTasks = getTasks('other-user');
    assert.equal(otherTasks.length, 1);
    assert.equal(otherTasks[0].title, 'Other Task');
  });

  it('handles guest/local user', () => {
    localStorageMock.setItem('auraos.tasks.local', JSON.stringify([
      { id: '1', title: 'Guest Task', status: 'pending', priority: 'medium', createdAt: 1000 },
    ]));
    const tasks = getTasks(null);
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].title, 'Guest Task');
  });

  it('filters out invalid records', () => {
    localStorageMock.setItem('auraos.tasks.test-user', JSON.stringify([
      { id: '1', title: 'Valid', status: 'pending', priority: 'medium', createdAt: 1000 },
      { id: '', title: 'No ID', status: 'pending', priority: 'medium', createdAt: 1000 },
      { title: 'No ID field', status: 'pending', priority: 'medium', createdAt: 1000 },
    ]));
    const tasks = getTasks('test-user');
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].title, 'Valid');
  });
});

describe('getActivity', () => {
  it('returns empty array when no activity stored', () => {
    assert.deepEqual(getActivity('test-user'), []);
  });

  it('returns limited activity records', () => {
    localStorageMock.setItem('auraos.activity_history.test-user', JSON.stringify([
      { id: '1', title: 'Activity 1', status: 'completed', source: 'app_launch', timestamp: 1000 },
      { id: '2', title: 'Activity 2', status: 'failed', source: 'file_operation', timestamp: 2000 },
      { id: '3', title: 'Activity 3', status: 'cancelled', source: 'system_command', timestamp: 3000 },
    ]));

    const activity = getActivity('test-user', 2);
    assert.equal(activity.length, 2);
    assert.equal(activity[0].title, 'Activity 1');
    assert.equal(activity[1].title, 'Activity 2');
  });
});

describe('getSessions', () => {
  it('returns empty array when no sessions stored', () => {
    assert.deepEqual(getSessions('test-user'), []);
  });

  it('returns sessions with archived flag', () => {
    localStorageMock.setItem('auraos.conversations.test-user', JSON.stringify([
      { id: '1', title: 'Active Session', updatedAt: 1000, messageCount: 5 },
      { id: '2', title: 'Archived Session', updatedAt: 2000, messageCount: 3, archivedAt: 3000 },
    ]));

    const sessions = getSessions('test-user');
    assert.equal(sessions.length, 2);
    assert.equal(sessions[0].archivedAt, undefined);
    assert.equal(sessions[1].archivedAt, 3000);
  });
});
