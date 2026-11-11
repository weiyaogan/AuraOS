import { invoke } from '@tauri-apps/api/core';

export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  is_file: boolean;
  is_symlink: boolean;
  size: number;
  modified: number | null;
  extension: string | null;
}

export interface FileMetadata {
  path: string;
  is_dir: boolean;
  is_file: boolean;
  is_symlink: boolean;
  size: number;
  modified: number | null;
}

export interface ReadDirParams {
  path: string;
  offset?: number;
  limit?: number;
}

export interface ReadDirResult {
  entries: FileEntry[];
  truncated: boolean;
  total_count: number;
  errors: string[];
}

export interface FolderSizeResult {
  size: number;
  complete: boolean;
  file_count: number;
  directory_count: number;
  error_count: number;
  skipped_count: number;
}

export interface ImportResult {
  imported_count: number;
  total_size: number;
  errors: string[];
}

export interface FilesError extends Error {
  code?: string;
}

function handleInvokeError(error: unknown, context: string): FilesError {
  const err = new Error(`${context}: ${error instanceof Error ? error.message : String(error)}`) as FilesError;
  if (error && typeof error === 'object' && 'code' in error) {
    err.code = String((error as Record<string, unknown>).code);
  }
  return err;
}

export async function readDir(params: ReadDirParams): Promise<ReadDirResult> {
  try {
    return await invoke<ReadDirResult>('fs_read_dir', { params });
  } catch (error) {
    throw handleInvokeError(error, `Failed to read directory: ${params.path}`);
  }
}

export async function stat(path: string): Promise<FileMetadata> {
  try {
    return await invoke<FileMetadata>('fs_stat', { path });
  } catch (error) {
    throw handleInvokeError(error, `Failed to stat path: ${path}`);
  }
}

export async function exists(path: string): Promise<boolean> {
  try {
    return await invoke<boolean>('fs_exists', { path });
  } catch (error) {
    throw handleInvokeError(error, `Failed to check existence: ${path}`);
  }
}

export async function getFolderSize(path: string): Promise<FolderSizeResult> {
  try {
    return await invoke<FolderSizeResult>('fs_folder_size', { path });
  } catch (error) {
    throw handleInvokeError(error, `Failed to get folder size: ${path}`);
  }
}

/**
 * Batch folder-size calculation: computes sizes for all immediate children
 * of a directory in a single traversal. Much more efficient than calling
 * `getFolderSize` once per child because it avoids redundant IPC round
 * trips and canonicalizations.
 */
export async function getFolderSizesBatch(path: string): Promise<FolderSizeEntry[]> {
  try {
    return await invoke<FolderSizeEntry[]>('fs_folder_sizes_batch', { path });
  } catch (error) {
    throw handleInvokeError(error, `Failed to get folder sizes: ${path}`);
  }
}

export interface FolderSizeEntry {
  path: string;
  size: number;
  complete: boolean;
  file_count: number;
  directory_count: number;
  error_count: number;
  skipped_count: number;
}

export async function importToWorkspace(paths: string[]): Promise<ImportResult> {
  try {
    return await invoke<ImportResult>('fs_import_to_workspace', { paths });
  } catch (error) {
    throw handleInvokeError(error, `Failed to import to workspace`);
  }
}

export async function deleteWorkspaceItem(path: string): Promise<DeleteResult> {
  try {
    return await invoke<DeleteResult>('fs_delete_workspace_item', { path });
  } catch (error) {
    throw handleInvokeError(error, `Failed to delete workspace item`);
  }
}

export interface DeleteResult {
  deleted: boolean;
  path: string;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

export function formatModified(timestamp: number | null): string {
  if (timestamp === null) return '—';
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getFileExtension(filename: string): string | null {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) return null;
  return filename.slice(lastDot + 1).toLowerCase();
}