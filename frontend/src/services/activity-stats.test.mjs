import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const values = new Map();
globalThis.localStorage = {
  getItem: (key) => values.has(key) ? values.get(key) : null,
  setItem: (key, value) => { values.set(key, String(value)); },
  removeItem: (key) => { values.delete(key); },
};

const { getActivityStats, saveActivities } = await import('./activityHistory.ts');

describe('getActivityStats', () => {
  it('scopes statistics to the signed-in user', () => {
    saveActivities('user-a', [{
      id: 'a-1',
      timestamp: 1,
      title: 'Launch Calculator',
      description: '',
      status: 'completed',
      source: 'app_launch',
    }]);
    saveActivities('user-b', [{
      id: 'b-1',
      timestamp: 2,
      title: 'Import failed',
      description: '',
      status: 'failed',
      source: 'file_import',
    }]);

    const userA = getActivityStats('user-a');
    assert.equal(userA.total, 1);
    assert.equal(userA.completed, 1);
    assert.equal(userA.failed, 0);
    assert.equal(userA.bySource.app_launch, 1);
    assert.equal(userA.bySource.file_import, 0);

    const userB = getActivityStats('user-b');
    assert.equal(userB.total, 1);
    assert.equal(userB.completed, 0);
    assert.equal(userB.failed, 1);
    assert.equal(userB.bySource.app_launch, 0);
    assert.equal(userB.bySource.file_import, 1);
  });
});
