/**
 * Task Activity History Service
 *
 * Records and persists real actions performed by AuraOS.
 * No AI, no external APIs, purely local storage.
 * Account-isolated: each Firebase user gets their own activity history.
 */

export type ActivityStatus = 'completed' | 'failed' | 'cancelled' | 'awaiting_approval';

export type ActivitySource = 
  | 'file_import' 
  | 'app_launch' 
  | 'file_operation' 
  | 'system_command' 
  | 'workspace_management' 
  | 'agent_task' 
  | 'user_action';

export interface ActivityRecord {
  id: string;
  timestamp: number; // Unix ms when started
  completedAt?: number; // Unix ms when finished
  title: string;
  description: string;
  status: ActivityStatus;
  source: ActivitySource;
  sourceDetails?: Record<string, unknown>;
  result?: string;
  error?: string;
  durationMs?: number;
  metadata?: Record<string, unknown>;
}

/**
 * Storage key prefix for localStorage with account isolation.
 * For authenticated users: keyed by UID.
 * For guest/local: shared 'local' key.
 */
const STORAGE_KEY_PREFIX = 'auraos.activity_history.';

/**
 * Maximum number of activities to keep
 */
const MAX_ACTIVITIES = 1000;

/**
 * Generate a unique activity ID
 */
export function generateId(): string {
  return `activity-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function getStorageKey(userId: string | null): string {
  return `${STORAGE_KEY_PREFIX}${userId ?? 'local'}`;
}

/**
 * Load activities from localStorage for a specific user
 */
export function loadActivities(userId: string | null = null): ActivityRecord[] {
  try {
    const key = getStorageKey(userId);
    const stored = localStorage.getItem(key);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    // Validate each record has required fields
    return parsed.filter((r: unknown) => 
      r && typeof r === 'object' && 
      'id' in r && 'timestamp' in r && 'title' in r && 'status' in r && 'source' in r
    ) as ActivityRecord[];
  } catch {
    return [];
  }
}

/**
 * Save activities to localStorage for a specific user
 */
export function saveActivities(userId: string | null, activities: ActivityRecord[]): void {
  try {
    const key = getStorageKey(userId);
    localStorage.setItem(key, JSON.stringify(activities));
  } catch (error) {
    console.error('[ActivityHistory] Failed to save:', error);
  }
}

/**
 * Add a new activity (started) for a specific user
 */
export function startActivity(userId: string | null, activity: Omit<ActivityRecord, 'id' | 'timestamp'> & { timestamp?: number }): ActivityRecord {
  const activities = loadActivities(userId);
  const now = activity.timestamp ?? Date.now();
  
  const record: ActivityRecord = {
    ...activity,
    id: generateId(),
    timestamp: now,
  };
  
  // Add to beginning (most recent first)
  activities.unshift(record);
  
  // Trim to max
  if (activities.length > MAX_ACTIVITIES) {
    activities.length = MAX_ACTIVITIES;
  }
  
  saveActivities(userId, activities);
  return record;
}

/**
 * Complete an activity (success)
 */
export function completeActivity(userId: string | null, id: string, result?: string, metadata?: Record<string, unknown>): ActivityRecord | null {
  const activities = loadActivities(userId);
  const index = activities.findIndex(a => a.id === id);
  if (index === -1) return null;
  
  const completedAt = Date.now();
  const activity = activities[index];
  
  activities[index] = {
    ...activity,
    status: 'completed',
    completedAt,
    result,
    durationMs: completedAt - activity.timestamp,
    metadata: { ...activity.metadata, ...metadata },
  };
  
  saveActivities(userId, activities);
  return activities[index];
}

/**
 * Fail an activity
 */
export function failActivity(userId: string | null, id: string, error: string, metadata?: Record<string, unknown>): ActivityRecord | null {
  const activities = loadActivities(userId);
  const index = activities.findIndex(a => a.id === id);
  if (index === -1) return null;
  
  const completedAt = Date.now();
  const activity = activities[index];
  
  activities[index] = {
    ...activity,
    status: 'failed',
    completedAt,
    error,
    durationMs: completedAt - activity.timestamp,
    metadata: { ...activity.metadata, ...metadata },
  };
  
  saveActivities(userId, activities);
  return activities[index];
}

/**
 * Cancel an activity
 */
export function cancelActivity(userId: string | null, id: string, reason?: string): ActivityRecord | null {
  const activities = loadActivities(userId);
  const index = activities.findIndex(a => a.id === id);
  if (index === -1) return null;
  
  const completedAt = Date.now();
  const activity = activities[index];
  
  activities[index] = {
    ...activity,
    status: 'cancelled',
    completedAt,
    result: reason ?? 'Cancelled by user',
    durationMs: completedAt - activity.timestamp,
  };
  
  saveActivities(userId, activities);
  return activities[index];
}

/**
 * Update activity status to awaiting approval
 */
export function setAwaitingApproval(userId: string | null, id: string): ActivityRecord | null {
  const activities = loadActivities(userId);
  const index = activities.findIndex(a => a.id === id);
  if (index === -1) return null;
  
  activities[index] = {
    ...activities[index],
    status: 'awaiting_approval',
  };
  
  saveActivities(userId, activities);
  return activities[index];
}

/**
 * Get all activities (most recent first)
 */
export function getActivities(userId: string | null = null): ActivityRecord[] {
  return loadActivities(userId);
}

/**
 * Get activities filtered by status
 */
export function getActivitiesByStatus(userId: string | null, status: ActivityStatus): ActivityRecord[] {
  return loadActivities(userId).filter(a => a.status === status);
}

/**
 * Get activities filtered by source
 */
export function getActivitiesBySource(userId: string | null, source: ActivitySource): ActivityRecord[] {
  return loadActivities(userId).filter(a => a.source === source);
}

/**
 * Get recent activities (last N)
 */
export function getRecentActivities(userId: string | null, limit: number = 50): ActivityRecord[] {
  return loadActivities(userId).slice(0, limit);
}

/**
 * Search activities by title/description
 */
export function searchActivities(userId: string | null, query: string): ActivityRecord[] {
  const normalized = query.toLowerCase().trim();
  if (!normalized) return loadActivities(userId);
  
  return loadActivities(userId).filter(a => 
    a.title.toLowerCase().includes(normalized) ||
    a.description.toLowerCase().includes(normalized) ||
    (a.result?.toLowerCase().includes(normalized) ?? false) ||
    (a.error?.toLowerCase().includes(normalized) ?? false)
  );
}

/**
 * Clear all activity history for a user
 */
export function clearActivities(userId: string | null): void {
  saveActivities(userId, []);
}

/**
 * Delete a single activity
 */
export function deleteActivity(userId: string | null, id: string): boolean {
  const activities = loadActivities(userId);
  const filtered = activities.filter(a => a.id !== id);
  if (filtered.length === activities.length) return false;
  saveActivities(userId, filtered);
  return true;
}

/**
 * Get activity by ID
 */
export function getActivity(userId: string | null, id: string): ActivityRecord | null {
  return loadActivities(userId).find(a => a.id === id) ?? null;
}

/**
 * Helper: Record a file import activity
 */
export function recordFileImport(
  userId: string | null,
  fileCount: number,
  totalSize: number,
  sourcePaths: string[],
  success: boolean,
  error?: string
): ActivityRecord {
  const record = startActivity(userId, {
    title: success ? `Imported ${fileCount} item${fileCount !== 1 ? 's' : ''} to Workspace` : `Failed to import ${fileCount} item${fileCount !== 1 ? 's' : ''}`,
    description: `From: ${sourcePaths.slice(0, 3).join(', ')}${sourcePaths.length > 3 ? '...' : ''}`,
    status: 'completed', // Will be updated
    source: 'file_import',
    sourceDetails: { fileCount, totalSize, sourcePaths },
  });
  
  if (success) {
    completeActivity(userId, record.id, `Imported ${formatBytes(totalSize)}`);
  } else {
    failActivity(userId, record.id, error ?? 'Import failed');
  }
  
  return getActivity(userId, record.id)!;
}

/**
 * Helper: Record an app launch activity
 */
export function recordAppLaunch(
  userId: string | null,
  appName: string,
  appId: string,
  success: boolean,
  error?: string
): ActivityRecord {
  const record = startActivity(userId, {
    title: success ? `Launched ${appName}` : `Failed to launch ${appName}`,
    description: `Application: ${appName}`,
    status: 'completed',
    source: 'app_launch',
    sourceDetails: { appName, appId },
  });
  
  if (success) {
    completeActivity(userId, record.id, `${appName} started successfully`);
  } else {
    failActivity(userId, record.id, error ?? 'Launch failed');
  }
  
  return getActivity(userId, record.id)!;
}

/**
 * Helper: Record a system command activity
 */
export function recordSystemCommand(
  userId: string | null,
  command: string,
  args: string[],
  success: boolean,
  output?: string,
  error?: string
): ActivityRecord {
  const record = startActivity(userId, {
    title: success ? `Executed: ${command}` : `Failed: ${command}`,
    description: args.length > 0 ? `Args: ${args.join(' ')}` : 'No arguments',
    status: 'completed',
    source: 'system_command',
    sourceDetails: { command, args },
  });
  
  if (success) {
    completeActivity(userId, record.id, output ?? 'Command completed');
  } else {
    failActivity(userId, record.id, error ?? 'Command failed');
  }
  
  return getActivity(userId, record.id)!;
}

/**
 * Helper: Record a workspace management activity
 */
export function recordWorkspaceAction(
  userId: string | null,
  action: 'added' | 'removed' | 'cleared',
  itemCount: number,
  itemNames?: string[],
  success: boolean = true,
  error?: string
): ActivityRecord {
  const actionLabels = { added: 'Added', removed: 'Removed', cleared: 'Cleared' };
  const record = startActivity(userId, {
    title: `${actionLabels[action]} ${itemCount} item${itemCount !== 1 ? 's' : ''} from Workspace`,
    description: itemNames ? `Items: ${itemNames.slice(0, 5).join(', ')}${itemNames.length > 5 ? '...' : ''}` : '',
    status: 'completed',
    source: 'workspace_management',
    sourceDetails: { action, itemCount, itemNames },
  });
  
  if (success) {
    completeActivity(userId, record.id, `${actionLabels[action]} ${itemCount} item${itemCount !== 1 ? 's' : ''}`);
  } else {
    failActivity(userId, record.id, error ?? 'Workspace action failed');
  }
  
  return getActivity(userId, record.id)!;
}

/**
 * Helper: Record a file operation activity (move/rename/delete)
 */
export function recordFileOperation(
  userId: string | null,
  operation: 'move' | 'rename' | 'delete',
  source: string,
  destination: string,
  success: boolean,
  error?: string
): ActivityRecord {
  const record = startActivity(userId, {
    title: success ? `${operation.charAt(0).toUpperCase() + operation.slice(1)}d file` : `Failed to ${operation} file`,
    description: operation === 'delete' ? `Deleted: ${source}` : `From: ${source} → To: ${destination}`,
    status: 'completed',
    source: 'file_operation',
    sourceDetails: { operation, source, destination },
  });
  
  if (success) {
    completeActivity(userId, record.id, operation === 'delete' ? `Deleted: ${source}` : `${operation.charAt(0).toUpperCase() + operation.slice(1)}d: ${source} → ${destination}`);
  } else {
    failActivity(userId, record.id, error ?? `${operation} failed`);
  }
  
  return getActivity(userId, record.id)!;
}

/**
 * Helper: Record an agent task activity
 */
export function recordAgentTask(
  userId: string | null,
  taskName: string,
  description: string,
  status: ActivityStatus,
  result?: string,
  error?: string,
  metadata?: Record<string, unknown>
): ActivityRecord {
  const record = startActivity(userId, {
    title: taskName,
    description,
    status,
    source: 'agent_task',
    metadata,
  });
  
  if (status === 'completed') {
    completeActivity(userId, record.id, result, metadata);
  } else if (status === 'failed') {
    failActivity(userId, record.id, error ?? 'Task failed', metadata);
  } else if (status === 'cancelled') {
    cancelActivity(userId, record.id, result);
  }
  
  return getActivity(userId, record.id)!;
}

/**
 * Format bytes for display
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Get activity statistics
 */
export function getActivityStats(userId: string | null = null): {
  total: number;
  completed: number;
  failed: number;
  cancelled: number;
  awaiting_approval: number;
  bySource: Record<ActivitySource, number>;
} {
  const activities = loadActivities(userId);
  const stats = {
    total: activities.length,
    completed: 0,
    failed: 0,
    cancelled: 0,
    awaiting_approval: 0,
    bySource: {
      file_import: 0,
      app_launch: 0,
      file_operation: 0,
      system_command: 0,
      workspace_management: 0,
      agent_task: 0,
      user_action: 0,
    } as Record<ActivitySource, number>,
  };
  
  for (const a of activities) {
    stats[a.status]++;
    stats.bySource[a.source]++;
  }
  
  return stats;
}