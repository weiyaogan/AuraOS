/**
 * App Context Retrieval Service
 *
 * Provides structured access to current AuraOS application state for Chat.
 * All retrieval is on-demand (no polling, no background scanning).
 * Data is account-isolated and respects workspace boundaries.
 *
 * Sources used:
 * - chatStore: Conversations and messages (localStorage, account-scoped)
 * - taskStore: Tasks (localStorage, account-scoped)
 * - activityHistory: Activity records (localStorage, account-scoped)
 * - files.ts: Filesystem via Tauri IPC (fs_read_dir, fs_stat, fs_exists)
 * - ComputerPage: System info via Tauri IPC (get_system_info)
 * - ComputerPage: Applications via Tauri IPC (get_all_applications)
 * - settings.ts: Settings (localStorage)
 * - workspace.ts: Workspaces via Tauri IPC
 * - AuthContext: User/auth state
 */

import { invoke } from '@tauri-apps/api/core';

// ============================================================================
// Types
// ============================================================================

export type ContextCategory = 'files' | 'computer' | 'settings' | 'tasks' | 'activity' | 'sessions' | 'workspaces' | 'applications';

export interface ContextResult {
  category: ContextCategory;
  data: unknown;
  error?: string;
  truncated?: boolean;
}

export interface FileInfo {
  name: string;
  path: string;
  is_dir: boolean;
  is_file: boolean;
  size: number;
  modified: number | null;
  extension: string | null;
}

export interface AppInfo {
  id: string;
  name: string;
}

export interface SystemInfo {
  cpu: { name: string | null; physicalCores: number | null; logicalProcessors: number | null; maxClockSpeedMhz: number | null };
  memory: { totalBytes: number | null; availableBytes: number | null; usedBytes: number | null; usagePercent: number | null };
  storage: { drive: string; volumeName: string | null; totalBytes: number | null; usedBytes: number | null; freeBytes: number | null }[];
  operatingSystem: { name: string | null; version: string | null; architecture: string | null };
}

export interface TaskInfo {
  id: string;
  title: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'paused';
  priority: 'low' | 'medium' | 'high' | 'critical';
  createdAt: number;
}

export interface ActivityInfo {
  id: string;
  title: string;
  status: 'completed' | 'failed' | 'cancelled' | 'awaiting_approval';
  source: string;
  timestamp: number;
}

export interface SessionInfo {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
  archivedAt?: number;
}

export interface SettingsSnapshot {
  theme: string;
  language: string;
  autoStart: boolean;
  confirmClose: boolean;
  minimizeToTray: boolean;
  localFirst: boolean;
  dataCollection: boolean;
  crashReports: boolean;
}

// ============================================================================
// Context Retrieval Functions
// ============================================================================

/**
 * Get available applications from the catalogue.
 * Calls the existing get_all_applications Tauri command.
 */
export async function getApplications(): Promise<AppInfo[]> {
  try {
    const apps = await invoke<AppInfo[]>('get_all_applications');
    return apps;
  } catch (error) {
    return [];
  }
}

/**
 * Get system information.
 * Calls the existing get_system_info Tauri command.
 */
export async function getSystemInfo(): Promise<SystemInfo | null> {
  try {
    const info = await invoke<SystemInformation>('get_system_info');
    return {
      cpu: {
        name: info.cpu.name,
        physicalCores: info.cpu.physicalCores,
        logicalProcessors: info.cpu.logicalProcessors,
        maxClockSpeedMhz: info.cpu.maxClockSpeedMhz,
      },
      memory: {
        totalBytes: info.memory.totalBytes,
        availableBytes: info.memory.availableBytes,
        usedBytes: info.memory.usedBytes,
        usagePercent: info.memory.usagePercent,
      },
      storage: info.storage.map(d => ({
        drive: d.drive,
        volumeName: d.volumeName,
        totalBytes: d.totalBytes,
        usedBytes: d.usedBytes,
        freeBytes: d.freeBytes,
      })),
      operatingSystem: {
        name: info.operatingSystem.name,
        version: info.operatingSystem.version,
        architecture: info.operatingSystem.architecture,
      },
    };
  } catch {
    return null;
  }
}

// ============================================================================
// SystemInformation type (matches ComputerPage contract)
// ============================================================================

interface SystemInformation {
  cpu: {
    name: string | null;
    manufacturer: string | null;
    physicalCores: number | null;
    logicalProcessors: number | null;
    maxClockSpeedMhz: number | null;
    currentClockSpeedMhz: number | null;
    status: 'available' | 'partial' | 'unavailable';
    error: string | null;
  };
  gpus: Array<{
    name: string;
    manufacturer: string | null;
    dedicatedMemoryBytes: number | null;
    sharedSystemMemoryBytes: number | null;
    status: 'available' | 'partial' | 'unavailable';
    error: string | null;
  }>;
  displays: Array<{
    name: string | null;
    width: number | null;
    height: number | null;
    refreshRateHz: number | null;
    orientation: string | null;
  }>;
  operatingSystem: {
    name: string | null;
    version: string | null;
    build: string | null;
    architecture: string | null;
    status: 'available' | 'partial' | 'unavailable';
    error: string | null;
  };
  storage: Array<{
    drive: string;
    volumeName: string | null;
    totalBytes: number | null;
    usedBytes: number | null;
    freeBytes: number | null;
    status: 'available' | 'partial' | 'unavailable';
  }>;
  memory: {
    totalBytes: number | null;
    availableBytes: number | null;
    usedBytes: number | null;
    usagePercent: number | null;
  };
}

/**
 * Read directory contents.
 * Calls fs_read_dir Tauri command.
 */
export async function readDirectory(path: string, limit: number = 50): Promise<FileInfo[]> {
  try {
    const result = await invoke<{ entries: Array<FileInfo>; truncated: boolean }>('fs_read_dir', {
      params: { path, offset: 0, limit },
    });
    return result.entries;
  } catch {
    return [];
  }
}

/**
 * Check if a path exists.
 */
export async function pathExists(path: string): Promise<boolean> {
  try {
    return await invoke<boolean>('fs_exists', { path });
  } catch {
    return false;
  }
}

/**
 * Get file metadata.
 */
export async function getFileMetadata(path: string): Promise<FileInfo | null> {
  try {
    const meta = await invoke<FileInfo>('fs_stat', { path });
    return meta;
  } catch {
    return null;
  }
}

/**
 * Get settings snapshot (non-sensitive fields only).
 */
export function getSettingsSnapshot(): SettingsSnapshot {
  try {
    const stored = localStorage.getItem('auraos-settings');
    if (stored) {
      const parsed = JSON.parse(stored);
      return {
        theme: parsed.theme ?? 'system',
        language: parsed.language ?? 'en',
        autoStart: parsed.autoStart ?? true,
        confirmClose: parsed.confirmClose ?? true,
        minimizeToTray: parsed.minimizeToTray ?? true,
        localFirst: parsed.localFirst ?? true,
        dataCollection: parsed.dataCollection ?? false,
        crashReports: parsed.crashReports ?? true,
      };
    }
  } catch {
    // Ignore parse errors
  }
  return {
    theme: 'system',
    language: 'en',
    autoStart: true,
    confirmClose: true,
    minimizeToTray: true,
    localFirst: true,
    dataCollection: false,
    crashReports: true,
  };
}

/**
 * Get tasks for the current user.
 */
export function getTasks(userId: string | null): TaskInfo[] {
  try {
    const stored = localStorage.getItem(`auraos.tasks.${userId ?? 'local'}`);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((t: unknown) => {
      const r = t as Record<string, unknown>;
      const status = r.status as TaskInfo['status'];
      const priority = r.priority as TaskInfo['priority'];
      return {
        id: String(r.id ?? ''),
        title: String(r.title ?? ''),
        status,
        priority,
        createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
      };
    }).filter((t: TaskInfo) => t.id && t.title);
  } catch {
    return [];
  }
}

/**
 * Get recent activity records.
 */
export function getActivity(userId: string | null, limit: number = 20): ActivityInfo[] {
  try {
    const stored = localStorage.getItem(`auraos.activity_history.${userId ?? 'local'}`);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, limit).map((a: unknown) => {
      const r = a as Record<string, unknown>;
      const status = r.status as ActivityInfo['status'];
      const source = r.source as ActivityInfo['source'];
      return {
        id: String(r.id ?? ''),
        title: String(r.title ?? ''),
        status,
        source,
        timestamp: typeof r.timestamp === 'number' ? r.timestamp : 0,
      };
    }).filter((a: ActivityInfo) => a.id && a.title);
  } catch {
    return [];
  }
}

/**
 * Get conversation sessions for the current user.
 */
export function getSessions(userId: string | null): SessionInfo[] {
  try {
    const stored = localStorage.getItem(`auraos.conversations.${userId ?? 'local'}`);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((c: unknown) => {
      const r = c as Record<string, unknown>;
      return {
        id: String(r.id ?? ''),
        title: String(r.title ?? ''),
        updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
        messageCount: typeof r.messageCount === 'number' ? r.messageCount : 0,
        archivedAt: typeof r.archivedAt === 'number' ? r.archivedAt : undefined,
      };
    }).filter((s: SessionInfo) => s.id && s.title);
  } catch {
    return [];
  }
}

/**
 * Get workspaces for the current user.
 */
export async function getWorkspaces(): Promise<Array<{ id: string; name: string; description?: string }>> {
  try {
    return await invoke<Array<{ id: string; name: string; description?: string }>>('ws_list_workspaces');
  } catch {
    return [];
  }
}

/**
 * Get all context for a given set of categories.
 * Used by the orchestrator to gather information efficiently.
 */
export async function getContext(
  categories: ContextCategory[],
  userId: string | null,
  options: { maxResults?: number } = {}
): Promise<ContextResult[]> {
  const maxResults = options.maxResults ?? 20;
  const results: ContextResult[] = [];

  for (const category of categories) {
    switch (category) {
      case 'applications': {
        const apps = await getApplications();
        results.push({
          category: 'applications' as ContextCategory,
          data: { applications: apps.slice(0, maxResults), count: apps.length },
        });
        break;
      }
      case 'computer': {
        const info = await getSystemInfo();
        if (info) {
          results.push({ category, data: info });
        } else {
          results.push({ category, data: null, error: 'System information unavailable' });
        }
        break;
      }
      case 'settings': {
        results.push({ category, data: getSettingsSnapshot() });
        break;
      }
      case 'tasks': {
        const tasks = getTasks(userId).slice(0, maxResults);
        results.push({ category, data: { tasks, count: tasks.length } });
        break;
      }
      case 'activity': {
        const activity = getActivity(userId, maxResults);
        results.push({ category, data: { activities: activity, count: activity.length } });
        break;
      }
      case 'sessions': {
        const sessions = getSessions(userId).slice(0, maxResults);
        results.push({ category, data: { sessions, count: sessions.length } });
        break;
      }
      case 'workspaces': {
        const workspaces = await getWorkspaces();
        results.push({ category, data: { workspaces, count: workspaces.length } });
        break;
      }
      case 'files': {
        // Files require a specific path; return empty with a hint
        results.push({
          category,
          data: { files: [], message: 'Specify a path to browse files' },
        });
        break;
      }
    }
  }

  return results;
}
