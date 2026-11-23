/**
 * App Tool Registry
 *
 * Defines the tools Chat can use to interact with AuraOS.
 * Each tool has an id, description, input schema, output type,
 * permission category, and implementation.
 *
 * Permission categories:
 * - read_only: Safe read operations (no approval needed)
 * - reversible: Changes that can be undone (approval recommended)
 * - destructive: Irreversible changes (explicit approval required)
 */

import { invoke } from '@tauri-apps/api/core';
import { getApplications, getSystemInfo, readDirectory, pathExists, getFileMetadata, getSettingsSnapshot, getTasks, getActivity, getSessions, getWorkspaces } from './appContext.ts';


// ============================================================================
// Types
// ============================================================================

export type PermissionCategory = 'read_only' | 'reversible' | 'destructive';

export interface ToolInputSchema {
  type: 'object';
  properties: Record<string, { type: string; description?: string; enum?: string[] }>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface ToolDefinition {
  id: string;
  name: string;
  description: string;
  inputSchema: ToolInputSchema;
  permission: PermissionCategory;
  execute: (args: Record<string, unknown>, userId: string | null) => Promise<unknown>;
}

export interface ToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
}

// ============================================================================
// Tool Registry
// ============================================================================

export const TOOLS: ToolDefinition[] = [
  // ---------------------------------------------------------------
  // READ ONLY - Applications
  // ---------------------------------------------------------------
  {
    id: 'applications.list',
    name: 'List Installed Applications',
    description: 'Retrieve the list of installed applications from the AuraOS application catalogue',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async () => {
      const apps = await getApplications();
      return { applications: apps, count: apps.length };
    },
  },

  // ---------------------------------------------------------------
  // READ ONLY - Computer/System Info
  // ---------------------------------------------------------------
  {
    id: 'system.info',
    name: 'Get System Information',
    description: 'Retrieve current system information (CPU, memory, storage, OS)',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async () => {
      const info = await getSystemInfo();
      if (!info) throw new Error('System information unavailable');
      return info;
    },
  },

  // ---------------------------------------------------------------
  // READ ONLY - Settings
  // ---------------------------------------------------------------
  {
    id: 'settings.get',
    name: 'Get Settings',
    description: 'Retrieve current AuraOS settings (theme, language, etc. - no secrets)',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async () => {
      return getSettingsSnapshot();
    },
  },

  // ---------------------------------------------------------------
  // READ ONLY - Tasks
  // ---------------------------------------------------------------
  {
    id: 'tasks.list',
    name: 'List Tasks',
    description: 'Retrieve the user\'s tasks with their status and priority',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async (_args: Record<string, unknown>, userId: string | null) => {
      const tasks = getTasks(userId);
      return { tasks, count: tasks.length };
    },
  },

  // ---------------------------------------------------------------
  // READ ONLY - Activity History
  // ---------------------------------------------------------------
  {
    id: 'activity.list',
    name: 'List Recent Activity',
    description: 'Retrieve recent activity records (app launches, file operations, etc.)',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Maximum number of activities to return (default 20)' },
      },
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async (args: Record<string, unknown>, userId: string | null) => {
      const limit = typeof args.limit === 'number' ? args.limit : 20;
      const activity = getActivity(userId, limit);
      return { activities: activity, count: activity.length };
    },
  },

  // ---------------------------------------------------------------
  // READ ONLY - Sessions/Conversations
  // ---------------------------------------------------------------
  {
    id: 'sessions.list',
    name: 'List Conversation Sessions',
    description: 'Retrieve the user\'s chat sessions (active and archived)',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async (_args: Record<string, unknown>, userId: string | null) => {
      const sessions = getSessions(userId);
      return { sessions, count: sessions.length };
    },
  },

  // ---------------------------------------------------------------
  // READ ONLY - Workspaces
  // ---------------------------------------------------------------
  {
    id: 'workspaces.list',
    name: 'List Workspaces',
    description: 'Retrieve the user\'s workspaces',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async () => {
      const workspaces = await getWorkspaces();
      return { workspaces, count: workspaces.length };
    },
  },

  // ---------------------------------------------------------------
  // READ ONLY - Files (path-specific)
  // ---------------------------------------------------------------
  {
    id: 'files.read_dir',
    name: 'Read Directory',
    description: 'List files and folders in a directory path',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Directory path to read' },
        limit: { type: 'number', description: 'Maximum entries to return (default 50)' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async (args: Record<string, unknown>) => {
      const path = args.path as string;
      const limit = typeof args.limit === 'number' ? args.limit : 50;
      const files = await readDirectory(path, limit);
      return { path, files, count: files.length };
    },
  },

  {
    id: 'files.stat',
    name: 'Get File Metadata',
    description: 'Get metadata for a file or folder path',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'File or folder path' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async (args: Record<string, unknown>) => {
      const path = args.path as string;
      const meta = await getFileMetadata(path);
      if (!meta) throw new Error('File not found or inaccessible');
      return meta;
    },
  },

  {
    id: 'files.exists',
    name: 'Check Path Exists',
    description: 'Check if a file or folder path exists',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path to check' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    permission: 'read_only',
    execute: async (args: Record<string, unknown>) => {
      const path = args.path as string;
      const exists = await pathExists(path);
      return { path, exists };
    },
  },

  // ---------------------------------------------------------------
  // REVERSIBLE - Application Launch
  // ---------------------------------------------------------------
  {
    id: 'applications.launch',
    name: 'Launch Application',
    description: 'Launch an installed application by its identifier',
    inputSchema: {
      type: 'object',
      properties: {
        appId: { type: 'string', description: 'Application identifier from the catalogue' },
        appName: { type: 'string', description: 'Human-readable application name' },
      },
      required: ['appId'],
      additionalProperties: false,
    },
    permission: 'reversible',
    execute: async (args: Record<string, unknown>) => {
      const appId = typeof args.appId === 'string' ? args.appId.trim() : '';
      if (!appId) throw new Error('An application identifier is required');

      const explicitName = typeof args.appName === 'string' ? args.appName.trim() : '';
      const appName = explicitName || appId;
      const result = await invoke<{ status: string; message: string }>('launch_application_by_id', { id: appId });
      if (result.status !== 'launched') {
        throw new Error(result.message || `Launch failed with status ${result.status}`);
      }
      return { appId, appName, status: result.status, message: result.message };
    },
  },

  // ---------------------------------------------------------------
  // REVERSIBLE - Create Task
  // ---------------------------------------------------------------
  {
    id: 'tasks.create',
    name: 'Create Task',
    description: 'Create a new task with title, description, priority, and assignee',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Task title' },
        description: { type: 'string', description: 'Task description' },
        priority: { type: 'string', enum: ['low', 'medium', 'high', 'critical'], description: 'Task priority' },
        assignee: { type: 'string', enum: ['AuraOS', 'User', 'Agent'], description: 'Who should complete the task' },
      },
      required: ['title'],
      additionalProperties: false,
    },
    permission: 'reversible',
    execute: async (args: Record<string, unknown>, userId: string | null) => {
      const title = args.title as string;
      const description = args.description as string ?? '';
      const priority = args.priority as 'low' | 'medium' | 'high' | 'critical' ?? 'medium';
      const assignee = args.assignee as 'AuraOS' | 'User' | 'Agent' ?? 'AuraOS';

      // Import task store dynamically to avoid circular dependency
      const { createTaskStore } = await import('./tasks.ts');
      const store = createTaskStore(userId);
      const task = store.create({ title, description, priority, assignee });
      return { task };
    },
  },

  // ---------------------------------------------------------------
  // REVERSIBLE - Complete Task
  // ---------------------------------------------------------------
  {
    id: 'tasks.complete',
    name: 'Complete Task',
    description: 'Mark a task as completed',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task identifier' },
      },
      required: ['taskId'],
      additionalProperties: false,
    },
    permission: 'reversible',
    execute: async (args: Record<string, unknown>, userId: string | null) => {
      const taskId = args.taskId as string;
      const { createTaskStore } = await import('./tasks.ts');
      const store = createTaskStore(userId);
      const task = store.complete(taskId);
      if (!task) throw new Error('Task not found');
      return { task };
    },
  },

  // ---------------------------------------------------------------
  // DESTRUCTIVE - Delete Task
  // ---------------------------------------------------------------
  {
    id: 'tasks.delete',
    name: 'Delete Task',
    description: 'Permanently delete a task (requires confirmation)',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Task identifier' },
      },
      required: ['taskId'],
      additionalProperties: false,
    },
    permission: 'destructive',
    execute: async (args: Record<string, unknown>, userId: string | null) => {
      const taskId = args.taskId as string;
      const { createTaskStore } = await import('./tasks.ts');
      const store = createTaskStore(userId);
      const success = store.remove(taskId);
      if (!success) throw new Error('Task not found');
      return { taskId, deleted: true };
    },
  },
];

// ============================================================================
// Tool Lookup & Execution
// ============================================================================

/**
 * Find a tool definition by id.
 */
export function findTool(toolId: string): ToolDefinition | undefined {
  return TOOLS.find(t => t.id === toolId);
}

/**
 * List all tool definitions (for schema exposure to AI).
 */
export function listTools(): ToolDefinition[] {
  return TOOLS;
}

/**
 * Execute a tool with permission checking.
 * Returns a ToolResult with success/data/error.
 */
export async function executeTool(
  toolId: string,
  args: Record<string, unknown>,
  userId: string | null,
  requireConfirmation: boolean = false
): Promise<ToolResult> {
  const tool = findTool(toolId);
  if (!tool) {
    return { success: false, error: `Unknown tool: ${toolId}` };
  }

  // Destructive tools require explicit confirmation
  if (tool.permission === 'destructive' && !requireConfirmation) {
    return {
      success: false,
      error: `Tool '${tool.name}' requires explicit confirmation before execution`,
      data: { requiresConfirmation: true },
    };
  }

  try {
    const data = await tool.execute(args, userId);
    return { success: true, data };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
