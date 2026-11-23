import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeTaskStats,
  createTaskStore,
  TASK_TITLE_MAX_LENGTH,
  TaskStorageError,
  TaskValidationError,
  validateTaskTitle,
} from './tasks.ts';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
    dump() {
      return Object.fromEntries(values);
    },
  };
}

const draft = {
  title: '  Prepare release notes  ',
  description: '  Summarise the changes.  ',
  priority: 'high',
  assignee: 'AuraOS',
  tags: [' release ', 'Release', 'docs'],
};

test('creating a task trims input, persists it, and reloads after remount', () => {
  const storage = memoryStorage();
  const store = createTaskStore(null, storage);
  const task = store.create(draft, { id: 'task-create', now: 1000 });

  assert.equal(task.id, 'task-create');
  assert.equal(task.title, 'Prepare release notes');
  assert.equal(task.description, 'Summarise the changes.');
  assert.equal(task.status, 'pending');
  assert.equal(task.priority, 'high');
  assert.equal(task.assignee, 'AuraOS');
  assert.equal(task.progress, 0);
  assert.equal(task.createdAt, 1000);
  assert.deepEqual(task.tags, ['release', 'docs']);

  // A new store instance with the same storage simulates a page remount.
  const reloaded = createTaskStore(null, storage).load();
  assert.equal(reloaded.length, 1);
  assert.deepEqual(reloaded[0], task);
});

test('duplicate submissions with the same id create only one task', () => {
  const storage = memoryStorage();
  const store = createTaskStore(null, storage);

  const first = store.create(draft, { id: 'task-duplicate', now: 1000 });
  const second = store.create(draft, { id: 'task-duplicate', now: 1001 });

  assert.deepEqual(second, first);
  assert.equal(store.load().length, 1, 'a retried submission must be idempotent');
});

test('editing a task updates only editable fields', () => {
  const storage = memoryStorage();
  const store = createTaskStore(null, storage);
  const original = store.create(draft, { id: 'task-edit', now: 1000 });
  const completed = store.complete(original.id, 2000);

  const updated = store.update(original.id, {
    title: 'Updated title',
    description: '',
    priority: 'critical',
    assignee: 'User',
    tags: ['ship'],
  });

  assert.ok(updated);
  assert.equal(updated.id, original.id);
  assert.equal(updated.title, 'Updated title');
  assert.equal(updated.description, '');
  assert.equal(updated.priority, 'critical');
  assert.equal(updated.assignee, 'User');
  assert.deepEqual(updated.tags, ['ship']);
  assert.equal(updated.status, 'completed', 'editing must not reset status');
  assert.equal(updated.createdAt, original.createdAt);
  assert.equal(updated.completedAt, completed?.completedAt);
  assert.deepEqual(store.load()[0], updated);
});

test('editing an unknown task returns null and does not write', () => {
  const storage = memoryStorage();
  const store = createTaskStore(null, storage);

  assert.equal(store.update('missing', draft), null);
  assert.equal(store.load().length, 0);
});

test('completing and reopening update status, progress and timestamps', () => {
  const storage = memoryStorage();
  const store = createTaskStore(null, storage);
  const task = store.create(draft, { id: 'task-status', now: 1000 });

  const completed = store.complete(task.id, 5000);
  assert.ok(completed);
  assert.equal(completed.status, 'completed');
  assert.equal(completed.progress, 100);
  assert.equal(completed.completedAt, 5000);

  const reopened = store.reopen(task.id);
  assert.ok(reopened);
  assert.equal(reopened.status, 'pending');
  assert.equal(reopened.progress, 0);
  assert.equal(reopened.completedAt, undefined);
  assert.equal(reopened.startedAt, undefined);

  assert.equal(store.load()[0].status, 'pending');
});

test('deleting a task removes only that task', () => {
  const storage = memoryStorage();
  const store = createTaskStore(null, storage);
  const keep = store.create({ ...draft, title: 'Keep me' }, { id: 'task-keep', now: 1000 });
  const remove = store.create({ ...draft, title: 'Remove me' }, { id: 'task-remove', now: 1001 });

  assert.equal(store.remove(remove.id), true);
  assert.equal(store.remove('missing'), false);

  const remaining = store.load();
  assert.deepEqual(remaining.map((task) => task.id), [keep.id]);
});

test('empty and invalid titles are rejected with a clear message', () => {
  const store = createTaskStore(null, memoryStorage());

  assert.equal(validateTaskTitle('   '), 'Task title is required.');
  assert.equal(
    validateTaskTitle('x'.repeat(TASK_TITLE_MAX_LENGTH + 1)),
    `Task title must be ${TASK_TITLE_MAX_LENGTH} characters or fewer.`
  );

  assert.throws(() => store.create({ title: '   ' }), TaskValidationError);
  assert.throws(
    () => store.create({ title: 'x'.repeat(TASK_TITLE_MAX_LENGTH + 1) }),
    TaskValidationError
  );
  assert.throws(
    () => store.create({ title: 'Valid', priority: 'urgent' }),
    TaskValidationError
  );
  assert.throws(
    () => store.create({ title: 'Valid', assignee: 'Nobody' }),
    TaskValidationError
  );
  assert.throws(
    () => store.create({ title: 'Valid', description: 'x'.repeat(2001) }),
    TaskValidationError
  );
  assert.equal(store.load().length, 0);
});

test('task statistics stay consistent with the current task list', () => {
  const store = createTaskStore(null, memoryStorage());
  const a = store.create({ ...draft, title: 'A' }, { id: 'task-a', now: 1000 });
  const b = store.create({ ...draft, title: 'B' }, { id: 'task-b', now: 1001 });
  store.create({ ...draft, title: 'C' }, { id: 'task-c', now: 1002 });

  store.complete(b.id, 2000);
  store.remove(a.id);

  const tasks = store.load();
  const stats = computeTaskStats(tasks);

  assert.deepEqual(stats, {
    total: 2,
    pending: 1,
    running: 0,
    completed: 1,
    failed: 0,
    paused: 0,
  });
  assert.equal(stats.total, tasks.length);
  assert.equal(stats.completed, tasks.filter((task) => task.status === 'completed').length);
  assert.equal(stats.pending, tasks.filter((task) => task.status === 'pending').length);
});

test('stored data survives reload and invalid records are ignored safely', () => {
  const storage = memoryStorage({
    'auraos.tasks.local': JSON.stringify([
      {
        id: 'task-stored',
        title: 'Stored task',
        description: '',
        status: 'pending',
        priority: 'medium',
        assignee: 'User',
        createdAt: 1234,
        progress: 0,
        tags: [],
      },
      { id: 'broken' },
      null,
    ]),
  });

  const tasks = createTaskStore(null, storage).load();
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].id, 'task-stored');
});

test('corrupt or non-array storage produces a storage error', () => {
  for (const raw of ['not json', '{"tasks":[]}']) {
    const store = createTaskStore(null, memoryStorage({ 'auraos.tasks.local': raw }));
    assert.throws(() => store.load(), TaskStorageError);
  }
});

test('storage write failures are reported instead of silently succeeding', () => {
  const storage = memoryStorage();
  storage.setItem = () => {
    throw new Error('quota exceeded');
  };
  const store = createTaskStore(null, storage);

  assert.throws(() => store.create(draft, { id: 'task-fail' }), TaskStorageError);
  assert.equal(store.load().length, 0);
});
