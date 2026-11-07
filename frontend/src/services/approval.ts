/**
 * Action Approval System
 *
 * Reusable approval framework for sensitive actions.
 * Requires explicit user approval before executing sensitive operations.
 * No AI, no external APIs, purely local.
 */

export type ApprovalActionType = 
  | 'delete_file'
  | 'delete_folder'
  | 'move_file'
  | 'move_folder'
  | 'copy_file'
  | 'copy_folder'
  | 'rename_file'
  | 'rename_folder'
  | 'create_folder'
  | 'create_file'
  | 'modify_permissions'
  | 'execute_command'
  | 'launch_application'
  | 'workspace_import'
  | 'workspace_remove'
  | 'workspace_clear'
  | 'system_setting_change'
  | 'custom';

export interface ApprovalRequest {
  id: string;
  type: ApprovalActionType;
  title: string;
  description: string;
  details: Record<string, unknown>;
  requestedAt: number;
  expiresAt: number;
  status: 'pending' | 'approved' | 'cancelled' | 'expired';
  resolvedAt?: number;
  outcome?: 'success' | 'failed';
  error?: string;
}

/**
 * Approval timeout: 60 seconds
 */
const APPROVAL_TIMEOUT_MS = 60 * 1000;

/**
 * Storage key for pending approvals
 */
const APPROVAL_STORAGE_KEY = 'auraos.pending_approvals';

/**
 * Generate a unique approval ID
 */
function generateApprovalId(): string {
  return `approval-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Load pending approvals from localStorage
 */
function loadPendingApprovals(): ApprovalRequest[] {
  try {
    const stored = localStorage.getItem(APPROVAL_STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r: unknown) => 
      r && typeof r === 'object' && 'id' in r && 'type' in r && 'status' in r
    ) as ApprovalRequest[];
  } catch {
    return [];
  }
}

/**
 * Save pending approvals to localStorage
 */
function savePendingApprovals(approvals: ApprovalRequest[]): void {
  try {
    localStorage.setItem(APPROVAL_STORAGE_KEY, JSON.stringify(approvals));
  } catch (error) {
    console.error('[Approval] Failed to save:', error);
  }
}

/**
 * Check if an approval has expired
 */
export function isApprovalExpired(approval: ApprovalRequest): boolean {
  return Date.now() > approval.expiresAt;
}

/**
 * Get the current pending approval (only one can be pending at a time)
 */
export function getPendingApproval(): ApprovalRequest | null {
  const approvals = loadPendingApprovals();
  const pending = approvals.find(a => a.status === 'pending' && !isApprovalExpired(a));
  return pending ?? null;
}

/**
 * Get all pending approvals (for display)
 */
export function getAllPendingApprovals(): ApprovalRequest[] {
  return loadPendingApprovals().filter(a => a.status === 'pending');
}

/**
 * Create a new approval request
 */
export function requestApproval(request: Omit<ApprovalRequest, 'id' | 'requestedAt' | 'expiresAt' | 'status' | 'resolvedAt' | 'outcome' | 'error'>): ApprovalRequest {
  // Cancel any existing pending approval (only one at a time)
  const existing = getPendingApproval();
  if (existing) {
    cancelApproval(existing.id, 'Superseded by new request');
  }

  const now = Date.now();
  const approval: ApprovalRequest = {
    ...request,
    id: generateApprovalId(),
    requestedAt: now,
    expiresAt: now + APPROVAL_TIMEOUT_MS,
    status: 'pending',
  };

  const approvals = loadPendingApprovals();
  approvals.unshift(approval);
  savePendingApprovals(approvals);

  return approval;
}

/**
 * Approve a pending request
 */
export function approveAction(id: string): ApprovalRequest | null {
  const approvals = loadPendingApprovals();
  const index = approvals.findIndex(a => a.id === id);
  if (index === -1) return null;

  const approval = approvals[index];
  if (approval.status !== 'pending' || isApprovalExpired(approval)) {
    return null;
  }

  const now = Date.now();
  approvals[index] = {
    ...approval,
    status: 'approved',
    resolvedAt: now,
  };

  savePendingApprovals(approvals);
  return approvals[index];
}

/**
 * Cancel a pending request
 */
export function cancelApproval(id: string, reason?: string): ApprovalRequest | null {
  const approvals = loadPendingApprovals();
  const index = approvals.findIndex(a => a.id === id);
  if (index === -1) return null;

  const now = Date.now();
  approvals[index] = {
    ...approvals[index],
    status: 'cancelled',
    resolvedAt: now,
    error: reason,
  };

  savePendingApprovals(approvals);
  return approvals[index];
}

/**
 * Mark an approved action as executed (success or failure)
 */
export function markActionOutcome(id: string, outcome: 'success' | 'failed', error?: string): ApprovalRequest | null {
  const approvals = loadPendingApprovals();
  const index = approvals.findIndex(a => a.id === id);
  if (index === -1) return null;

  approvals[index] = {
    ...approvals[index],
    outcome,
    error,
  };

  savePendingApprovals(approvals);
  return approvals[index];
}

/**
 * Clean up expired approvals
 */
export function cleanupExpiredApprovals(): number {
  const approvals = loadPendingApprovals();
  const now = Date.now();
  let cleaned = 0;

  const updated = approvals.map(a => {
    if (a.status === 'pending' && now > a.expiresAt) {
      cleaned++;
      return { ...a, status: 'expired' as const, resolvedAt: now };
    }
    return a;
  });

  if (cleaned > 0) {
    savePendingApprovals(updated);
  }

  return cleaned;
}

/**
 * Clear all approval history
 */
export function clearApprovalHistory(): void {
  savePendingApprovals([]);
}

/**
 * Get approval history (for logging/display)
 */
export function getApprovalHistory(limit = 100): ApprovalRequest[] {
  return loadPendingApprovals().slice(0, limit);
}

/**
 * Helper: Create approval request for file deletion
 */
export function requestFileDeleteApproval(filePath: string, fileName: string, isFolder = false): ApprovalRequest {
  return requestApproval({
    type: isFolder ? 'delete_folder' : 'delete_file',
    title: isFolder ? 'Delete Folder' : 'Delete File',
    description: `Permanently delete ${isFolder ? 'folder' : 'file'}: ${fileName}`,
    details: { filePath, fileName, isFolder },
  });
}

/**
 * Helper: Create approval request for file move
 */
export function requestFileMoveApproval(sourcePath: string, destPath: string, fileName: string, isFolder = false): ApprovalRequest {
  return requestApproval({
    type: isFolder ? 'move_folder' : 'move_file',
    title: isFolder ? 'Move Folder' : 'Move File',
    description: `Move ${isFolder ? 'folder' : 'file'} "${fileName}" to new location`,
    details: { sourcePath, destPath, fileName, isFolder },
  });
}

/**
 * Helper: Create approval request for file copy
 */
export function requestFileCopyApproval(sourcePath: string, destPath: string, fileName: string, isFolder = false): ApprovalRequest {
  return requestApproval({
    type: isFolder ? 'copy_folder' : 'copy_file',
    title: isFolder ? 'Copy Folder' : 'Copy File',
    description: `Copy ${isFolder ? 'folder' : 'file'} "${fileName}" to new location`,
    details: { sourcePath, destPath, fileName, isFolder },
  });
}

/**
 * Helper: Create approval request for rename
 */
export function requestRenameApproval(oldPath: string, newName: string, isFolder = false): ApprovalRequest {
  return requestApproval({
    type: isFolder ? 'rename_folder' : 'rename_file',
    title: isFolder ? 'Rename Folder' : 'Rename File',
    description: `Rename ${isFolder ? 'folder' : 'file'} to "${newName}"`,
    details: { oldPath, newName, isFolder },
  });
}

/**
 * Helper: Create approval request for workspace import
 */
export function requestWorkspaceImportApproval(fileCount: number, totalSize: number, sourcePaths: string[]): ApprovalRequest {
  return requestApproval({
    type: 'workspace_import',
    title: 'Import to Workspace',
    description: `Import ${fileCount} item${fileCount !== 1 ? 's' : ''} (${formatBytes(totalSize)}) to Workspace`,
    details: { fileCount, totalSize, sourcePaths },
  });
}

/**
 * Helper: Create approval request for workspace removal
 */
export function requestWorkspaceRemoveApproval(itemNames: string[]): ApprovalRequest {
  return requestApproval({
    type: 'workspace_remove',
    title: 'Remove from Workspace',
    description: `Remove ${itemNames.length} item${itemNames.length !== 1 ? 's' : ''} from Workspace`,
    details: { itemCount: itemNames.length, itemNames },
  });
}

/**
 * Helper: Create approval request for custom action
 */
export function requestCustomApproval(
  type: ApprovalActionType,
  title: string,
  description: string,
  details: Record<string, unknown>
): ApprovalRequest {
  return requestApproval({ type, title, description, details });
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
 * Check if there's a currently pending approval
 */
export function hasPendingApproval(): boolean {
  return getPendingApproval() !== null;
}