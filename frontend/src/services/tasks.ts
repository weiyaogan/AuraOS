/**
 * Task persistence service.
 *
 * Tasks are stored locally in `localStorage` with account isolation.
 * Each Firebase user gets their own task list keyed by UID.
 * Guest/local users share a common 'local' namespace.
 */

export type TaskStatus = 'pending' | 'running' | 'completed' | 'failed' | 'paused';
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';
export type TaskAssignee = 'AuraOS' | 'User' | 'Agent';

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: TaskAssignee;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  progress: number;
  tags: string[];
}

export interface TaskDraft {
  title: string;
  description?: string;
  priority?: TaskPriority;
  assignee?: TaskAssignee;
  tags?: string[];
}

export interface TaskStats {
  total: number;
  pending: number;
  running: number;
  completed: number;
  failed: number;
  paused: number;
}

export interface TaskStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const TASK_STORAGE_PREFIX = 'auraos.tasks.';
export const TASK_TITLE_MAX_LENGTH = 120;
export const TASK_DESCRIPTION_MAX_LENGTH = 2000;
export const TASK_TAG_MAX_LENGTH = 30;
export const TASK_TAG_LIMIT = 10;
export const TASK_LIMIT = 500;

const TASK_STATUSES: readonly TaskStatus[] = [
  'pending',
  'running',
  'completed',
  'failed',
  'paused',
];

const TASK_PRIORITIES: readonly TaskPriority[] = ['low', 'medium', 'high', 'critical'];
const TASK_ASSIGNEES: readonly TaskAssignee[] = ['AuraOS', 'User', 'Agent'];

export class TaskValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskValidationError';
  }
}

export class TaskStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskStorageError';
  }
}

/**
 * Returns a user-facing validation error, or `null` when the title is valid.
 * Exported so the form and the store apply exactly the same rule.
 */
export function validateTaskTitle(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return 'Task title is required.';
  if (trimmed.length > TASK_TITLE_MAX_LENGTH) {
    return `Task title must be ${TASK_TITLE_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

/** Generates a stable, collision-resistant task id. */
export function createTaskId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `task-${uuid}`;
  return `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Counts are always derived from the current task list. */
export function computeTaskStats(tasks: readonly Task[]): TaskStats {
  const stats: TaskStats = {
    total: tasks.length,
    pending: 0,
    running: 0,
    completed: 0,
    failed: 0,
    paused: 0,
  };

  for (const task of tasks) {
    stats[task.status] += 1;
  }

  return stats;
}

function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && TASK_STATUSES.includes(value as TaskStatus);
}

function isTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === 'string' && TASK_PRIORITIES.includes(value as TaskPriority);
}

function isTaskAssignee(value: unknown): value is TaskAssignee {
  return typeof value === 'string' && TASK_ASSIGNEES.includes(value as TaskAssignee);
}

function normalizeTags(tags: readonly unknown[] | undefined): string[] {
  if (!Array.isArray(tags)) return [];

  const result: string[] = [];
  const seen = new Set<string>();

  for (const tag of tags) {
    if (typeof tag !== 'string') continue;
    const trimmed = tag.trim();
    if (!trimmed) continue;

    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(trimmed.slice(0, TASK_TAG_MAX_LENGTH));
    if (result.length >= TASK_TAG_LIMIT) break;
  }

  return result;
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

function normalizeDraft(input: TaskDraft) {
  const title = typeof input.title === 'string' ? input.title : '';
  const titleError = validateTaskTitle(title);
  if (titleError) throw new TaskValidationError(titleError);

  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length > TASK_DESCRIPTION_MAX_LENGTH) {
    throw new TaskValidationError(
      `Task description must be ${TASK_DESCRIPTION_MAX_LENGTH} characters or fewer.`
    );
  }

  const priority = input.priority ?? 'medium';
  if (!isTaskPriority(priority)) {
    throw new TaskValidationError('Invalid task priority.');
  }

  const assignee = input.assignee ?? 'AuraOS';
  if (!isTaskAssignee(assignee)) {
    throw new TaskValidationError('Invalid task assignee.');
  }

  return {
    title: title.trim(),
    description,
    priority,
    assignee,
    tags: normalizeTags(input.tags),
  };
}

function normalizeStoredTask(value: unknown): Task | null {
  if (!value || typeof value !== 'object') return null;

  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id) return null;
  if (typeof record.title !== 'string') return null;

  const title = record.title.trim();
  if (!title) return null;

  const createdAt = parseTimestamp(record.createdAt);
  if (createdAt === null) return null;

  const description =
    typeof record.description === 'string'
      ? record.description.slice(0, TASK_DESCRIPTION_MAX_LENGTH)
      : '';

  const status = isTaskStatus(record.status) ? record.status : 'pending';
  const priority = isTaskPriority(record.priority) ? record.priority : 'medium';
  const assignee = isTaskAssignee(record.assignee) ? record.assignee : 'AuraOS';

  const progressValue =
    typeof record.progress === 'number' && Number.isFinite(record.progress)
      ? record.progress
      : status === 'completed'
        ? 100
        : 0;

  const startedAt = parseTimestamp(record.startedAt);
  const completedAt = parseTimestamp(record.completedAt);

  const task: Task = {
    id: record.id,
    title: title.slice(0, TASK_TITLE_MAX_LENGTH),
    description,
    status,
    priority,
    assignee,
    createdAt,
    progress: Math.min(100, Math.max(0, Math.round(progressValue))),
    tags: normalizeTags(Array.isArray(record.tags) ? record.tags : []),
  };

  // Optional keys are only present when they have a value, so in-memory and
  // reloaded objects keep the same shape.
  if (startedAt !== null) task.startedAt = startedAt;
  if (completedAt !== null) task.completedAt = completedAt;

  return task;
}

function defaultStorage(): TaskStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    // Access can throw in hardened browser contexts.
    return null;
  }
}

function getTaskStorageKey(userId: string | null): string {
  return `${TASK_STORAGE_PREFIX}${userId ?? 'local'}`;
}

export function createTaskStore(
  userId: string | null = null,
  storage: TaskStorage | null = defaultStorage()
) {
  function requireStorage(): TaskStorage {
    if (!storage) {
      throw new TaskStorageError(
        'Task storage is unavailable in this environment. Tasks cannot be saved.'
      );
    }
    return storage;
  }

  function load(): Task[] {
    const store = requireStorage();
    const key = getTaskStorageKey(userId);

    let raw: string | null;
    try {
      raw = store.getItem(key);
    } catch {
      throw new TaskStorageError('Task data could not be read from local storage.');
    }

    if (raw === null) return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new TaskStorageError(
        'Stored task data is invalid. Reload the page or clear the task data to continue.'
      );
    }

    if (!Array.isArray(parsed)) {
      throw new TaskStorageError(
        'Stored task data is invalid. Reload the page or clear the task data to continue.'
      );
    }

    return parsed
      .map(normalizeStoredTask)
      .filter((task): task is Task => task !== null);
  }

  function save(tasks: Task[]): void {
    const store = requireStorage();
    const key = getTaskStorageKey(userId);
    try {
      store.setItem(key, JSON.stringify(tasks));
    } catch {
      throw new TaskStorageError('Tasks could not be saved to local storage.');
    }
  }

  function create(input: TaskDraft, options: { id?: string; now?: number } = {}): Task {
    const normalized = normalizeDraft(input);
    const tasks = load();

    // Idempotency guard: retrying the same submission must not create a
    // second task. The UI also disables submission while saving.
    if (options.id) {
      const existing = tasks.find((task) => task.id === options.id);
      if (existing) return existing;
    }

    const now = options.now ?? Date.now();
    const task: Task = {
      id: options.id ?? createTaskId(),
      title: normalized.title,
      description: normalized.description,
      status: 'pending',
      priority: normalized.priority,
      assignee: normalized.assignee,
      createdAt: now,
      progress: 0,
      tags: normalized.tags,
    };

    tasks.unshift(task);
    if (tasks.length > TASK_LIMIT) tasks.length = TASK_LIMIT;

    save(tasks);
    return task;
  }

  function update(id: string, input: TaskDraft): Task | null {
    const normalized = normalizeDraft(input);
    const tasks = load();
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) return null;

    const updated: Task = {
      ...tasks[index],
      title: normalized.title,
      description: normalized.description,
      priority: normalized.priority,
      assignee: normalized.assignee,
      tags: normalized.tags,
    };

    tasks[index] = updated;
    save(tasks);
    return updated;
  }

  function complete(id: string, now = Date.now()): Task | null {
    const tasks = load();
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) return null;

    const updated: Task = {
      ...tasks[index],
      status: 'completed',
      progress: 100,
      completedAt: now,
    };

    tasks[index] = updated;
    save(tasks);
    return updated;
  }

  function reopen(id: string): Task | null {
    const tasks = load();
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) return null;

    const updated: Task = {
      ...tasks[index],
      status: 'pending',
      progress: 0,
    };
    delete updated.startedAt;
    delete updated.completedAt;

    tasks[index] = updated;
    save(tasks);
    return updated;
  }

  function remove(id: string): boolean {
    const tasks = load();
    const remaining = tasks.filter((task) => task.id !== id);
    if (remaining.length === tasks.length) return false;

    save(remaining);
    return true;
  }

  return { load, create, update, complete, reopen, remove };
}

/**
 * Creates a task store scoped to the current authenticated user.
 * The userId should come from the auth context (user?.uid ?? null).
 */
export function createUserTaskStore(userId: string | null) {
  return createTaskStore(userId);
}
