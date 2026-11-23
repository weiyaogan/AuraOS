/**
 * Tests for App Tool Registry permission enforcement.
 * Read-only tools run directly; destructive tools require explicit confirmation.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { executeTool, findTool } from './appTools.ts';
import { getTasks } from './appContext.ts';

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

const invokeCalls = [];
let invokeImpl = async () => {
  throw new Error('Unexpected Tauri invocation');
};

Object.defineProperty(globalThis, 'window', {
  value: {
    localStorage: localStorageMock,
    __TAURI_INTERNALS__: {
      invoke: (command, args) => invokeImpl(command, args),
    },
  },
  writable: true,
  configurable: true,
});

beforeEach(() => {
  localStorageMock.clear();
  invokeCalls.length = 0;
  invokeImpl = async () => {
    throw new Error('Unexpected Tauri invocation');
  };
});

describe('executeTool', () => {
  it('rejects unknown tools', async () => {
    const result = await executeTool('tools.unknown', {}, 'test-user');

    assert.equal(result.success, false);
    assert.equal(result.error, 'Unknown tool: tools.unknown');
  });

  it('executes read-only tools without confirmation', async () => {
    localStorageMock.setItem('auraos-settings', JSON.stringify({ theme: 'dark' }));

    const result = await executeTool('settings.get', {}, 'test-user');

    assert.equal(result.success, true);
    assert.equal(result.data.theme, 'dark');
  });

  it('blocks destructive tools without confirmation', async () => {
    const created = await executeTool('tasks.create', { title: 'Delete me' }, 'test-user');
    assert.equal(created.success, true);
    const taskId = created.data.task.id;
    assert.equal(getTasks('test-user').length, 1);

    const result = await executeTool('tasks.delete', { taskId }, 'test-user', false);

    assert.equal(result.success, false);
    assert.match(result.error, /requires explicit confirmation/);
    assert.equal(result.data.requiresConfirmation, true);
    assert.equal(getTasks('test-user').length, 1);
  });

  it('executes destructive tools with explicit confirmation', async () => {
    const created = await executeTool('tasks.create', { title: 'Delete me' }, 'test-user');
    assert.equal(created.success, true);
    const taskId = created.data.task.id;

    const result = await executeTool('tasks.delete', { taskId }, 'test-user', true);

    assert.equal(result.success, true);
    assert.deepEqual(result.data, { taskId, deleted: true });
    assert.equal(getTasks('test-user').length, 0);
  });

  it('reports task-not-found errors from confirmed destructive tools', async () => {
    const result = await executeTool('tasks.delete', { taskId: 'missing' }, 'test-user', true);

    assert.equal(result.success, false);
    assert.equal(result.error, 'Task not found');
  });
});

describe('applications.launch', () => {
  it('requires an opaque application id instead of a human-readable name', async () => {
    const result = await executeTool(
      'applications.launch',
      { appName: 'AuraOS_Nonexistent_App_98731' },
      'test-user'
    );

    assert.equal(result.success, false);
    assert.match(result.error, /application identifier is required/i);
    assert.equal(invokeCalls.length, 0);
  });

  it('passes only the opaque id to Tauri and reports stale ids as failures', async () => {
    invokeImpl = async (command, args) => {
      invokeCalls.push({ command, args });
      return {
        status: 'not_found',
        message: 'That application is no longer available. Please search again.',
      };
    };

    const result = await executeTool(
      'applications.launch',
      { appId: 'auraos-stale-id-98731', appName: 'Calculator' },
      'test-user'
    );

    assert.equal(result.success, false);
    assert.equal(result.error, 'That application is no longer available. Please search again.');
    assert.deepEqual(invokeCalls, [
      {
        command: 'launch_application_by_id',
        args: { id: 'auraos-stale-id-98731' },
      },
    ]);
  });

  it('returns launch data only when Tauri reports a launch', async () => {
    invokeImpl = async (command, args) => {
      invokeCalls.push({ command, args });
      return {
        status: 'launched',
        message: 'Calculator process started successfully.',
      };
    };

    const result = await executeTool(
      'applications.launch',
      { appId: 'builtin:calculator', appName: 'Calculator' },
      'test-user'
    );

    assert.equal(result.success, true);
    assert.deepEqual(result.data, {
      appId: 'builtin:calculator',
      appName: 'Calculator',
      status: 'launched',
      message: 'Calculator process started successfully.',
    });
  });
});

describe('findTool', () => {
  it('exposes permission categories for review', () => {
    assert.equal(findTool('settings.get')?.permission, 'read_only');
    assert.equal(findTool('applications.launch')?.permission, 'reversible');
    assert.equal(findTool('tasks.delete')?.permission, 'destructive');
  });
});
