/**
 * Approval Hook
 *
 * React hook for requesting and managing approvals in components.
 * Handles the approval lifecycle: request -> wait for user -> execute -> log outcome.
 */

import { useCallback, useRef, useState, useEffect } from 'react';
import { 
  requestApproval, 
  getPendingApproval, 
  approveAction, 
  cancelApproval,
  markActionOutcome,
  ApprovalRequest,
} from '../services/approval';

interface UseApprovalOptions {
  onApprove?: (approval: ApprovalRequest) => Promise<void> | void;
  onCancel?: (approval: ApprovalRequest) => void;
  onOutcome?: (approval: ApprovalRequest, outcome: 'success' | 'failed', error?: string) => void;
}

interface UseApprovalReturn {
  request: (action: Omit<ApprovalRequest, 'id' | 'requestedAt' | 'expiresAt' | 'status' | 'resolvedAt' | 'outcome' | 'error'>) => ApprovalRequest;
  pendingApproval: ApprovalRequest | null;
  isProcessing: boolean;
  approve: () => Promise<void>;
  cancel: () => void;
  dismiss: () => void;
}

export function useApproval(options: UseApprovalOptions = {}): UseApprovalReturn {
  const { onApprove, onCancel, onOutcome } = options;
  const [pendingApproval, setPendingApproval] = useState<ApprovalRequest | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const currentApprovalRef = useRef<ApprovalRequest | null>(null);

  // Check for existing pending approval on mount
  const checkPending = useCallback(() => {
    const pending = getPendingApproval();
    if (pending) {
      setPendingApproval(pending);
      currentApprovalRef.current = pending;
    } else {
      setPendingApproval(null);
      currentApprovalRef.current = null;
    }
  }, []);

  // Initialize - use useEffect to avoid calling during render
  useEffect(() => {
    if (typeof window !== 'undefined') {
      checkPending();
    }
  }, [checkPending]);

  const request = useCallback((
    action: Omit<ApprovalRequest, 'id' | 'requestedAt' | 'expiresAt' | 'status' | 'resolvedAt' | 'outcome' | 'error'>
  ): ApprovalRequest => {
    const approval = requestApproval(action);
    setPendingApproval(approval);
    currentApprovalRef.current = approval;
    return approval;
  }, []);

  const approve = useCallback(async () => {
    const approval = currentApprovalRef.current;
    if (!approval || isProcessing) return;

    setIsProcessing(true);

    try {
      const approved = approveAction(approval.id);

      if (approved) {
        setPendingApproval(approved);
        currentApprovalRef.current = approved;

        try {
          await onApprove?.(approved);
          markActionOutcome(approval.id, 'success');
          onOutcome?.(approved, 'success');
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          markActionOutcome(approval.id, 'failed', errorMessage);
          onOutcome?.(approved, 'failed', errorMessage);
        }
      }
    } finally {
      setIsProcessing(false);
    }
  }, [onApprove, onOutcome, isProcessing]);

  const cancel = useCallback(() => {
    const approval = currentApprovalRef.current;
    if (!approval) return;

    const cancelled = cancelApproval(approval.id, 'Cancelled by user');
    if (cancelled) {
      setPendingApproval(cancelled);
      currentApprovalRef.current = cancelled;
      onCancel?.(cancelled);
    }
  }, [onCancel]);

  const dismiss = useCallback(() => {
    const current = currentApprovalRef.current;
    if (!current) return;

    // If approved but not yet processed, mark as cancelled
    if (current.status === 'approved') {
      cancelApproval(current.id, 'Dismissed before processing');
    } else if (current.status === 'pending') {
      cancelApproval(current.id, 'Dismissed by user');
    }
    setPendingApproval(null);
    currentApprovalRef.current = null;
  }, []);

  return {
    request,
    pendingApproval,
    isProcessing,
    approve,
    cancel,
    dismiss,
  };
};

/**
 * Helper: Create a file delete approval request
 */
export function createFileDeleteApproval(
  filePath: string, 
  fileName: string, 
  isFolder = false
) {
  return {
    type: isFolder ? 'delete_folder' : 'delete_file',
    title: isFolder ? 'Delete Folder' : 'Delete File',
    description: `Permanently delete ${isFolder ? 'folder' : 'file'}: ${fileName}`,
    details: { filePath, fileName, isFolder },
  } as Omit<ApprovalRequest, 'id' | 'requestedAt' | 'expiresAt' | 'status' | 'resolvedAt' | 'outcome' | 'error'>;
}

/**
 * Helper: Create a file move approval request
 */
export function createFileMoveApproval(
  sourcePath: string, 
  destPath: string, 
  fileName: string, 
  isFolder = false
) {
  return {
    type: isFolder ? 'move_folder' : 'move_file',
    title: isFolder ? 'Move Folder' : 'Move File',
    description: `Move ${isFolder ? 'folder' : 'file'} "${fileName}" to new location`,
    details: { sourcePath, destPath, fileName, isFolder },
  } as Omit<ApprovalRequest, 'id' | 'requestedAt' | 'expiresAt' | 'status' | 'resolvedAt' | 'outcome' | 'error'>;
}

/**
 * Helper: Create a workspace import approval request
 */
export function createWorkspaceImportApproval(
  fileCount: number, 
  totalSize: number, 
  sourcePaths: string[]
) {
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  return {
    type: 'workspace_import',
    title: 'Import to Workspace',
    description: `Import ${fileCount} item${fileCount !== 1 ? 's' : ''} (${formatBytes(totalSize)}) to Workspace`,
    details: { fileCount, totalSize, sourcePaths },
  } as Omit<ApprovalRequest, 'id' | 'requestedAt' | 'expiresAt' | 'status' | 'resolvedAt' | 'outcome' | 'error'>;
}