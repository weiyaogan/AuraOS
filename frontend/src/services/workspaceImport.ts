import type { FileEntry, ImportResult } from './files';
import { formatFileSize, formatModified } from './files.ts';

export interface WorkspaceItem {
  id: string;
  name: string;
  type: 'folder' | 'file';
  size: number;
  sizeFormatted: string;
  modified: string;
  extension?: string;
  path: string;
}

export const WORKSPACE_DRAG_MIME = 'application/x-auraos-file-paths';
export const DROP_DEDUPE_WINDOW_MS = 1000;

export interface DropStamp {
  key: string;
  at: number;
}

/**
 * Maps a backend `fs_read_dir` entry to a Workspace item.
 *
 * Every displayed field (name, size, modified date, destination path) comes
 * from the backend entry. Nothing is synthesised optimistically.
 */
export function toWorkspaceItem(entry: FileEntry): WorkspaceItem {
  return {
    id: entry.path,
    name: entry.name,
    type: entry.is_dir ? 'folder' : 'file',
    size: entry.size,
    sizeFormatted: entry.is_dir ? '—' : formatFileSize(entry.size),
    modified: formatModified(entry.modified),
    extension: entry.extension ?? undefined,
    path: entry.path,
  };
}

/**
 * Drops empty/non-string paths and exact duplicates from an import batch.
 * Order is preserved so error messages stay predictable.
 */
export function normalizeImportPaths(paths: readonly unknown[]): string[] {
  const valid = paths.filter(
    (path): path is string => typeof path === 'string' && path.trim().length > 0
  );
  return Array.from(new Set(valid));
}

/**
 * Chooses which paths a My Files drag should import.
 *
 * Dragging a selected item imports the whole selection; dragging an
 * unselected item imports only that item, never the stale selection.
 */
export function resolveDragPaths(
  selectedPaths: ReadonlySet<string>,
  draggedPath: string
): string[] {
  if (selectedPaths.size > 0 && selectedPaths.has(draggedPath)) {
    return Array.from(selectedPaths);
  }
  return draggedPath ? [draggedPath] : [];
}

/**
 * Parses the in-app My Files drag payload. Returns `null` for malformed data
 * so callers can surface an error instead of silently importing nothing.
 */
export function parseWorkspaceDragPayload(raw: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    if (!parsed.every((path) => typeof path === 'string')) return null;
    return parsed as string[];
  } catch {
    return null;
  }
}

/**
 * Detects the same drop batch arriving twice in quick succession. Explicit
 * uploads pass `isDrop = false` and are never deduplicated.
 */
export function isDuplicateDrop(
  lastDrop: DropStamp | null,
  key: string,
  now: number,
  windowMs = DROP_DEDUPE_WINDOW_MS
): boolean {
  return Boolean(
    lastDrop && lastDrop.key === key && now - lastDrop.at < windowMs
  );
}

/**
 * Builds a user-facing message for a partial or complete import failure.
 * Returns `null` when every requested item was imported.
 */
export function describeImportResult(result: ImportResult): string | null {
  if (result.errors.length === 0) return null;

  const prefix =
    result.imported_count > 0
      ? `Imported ${result.imported_count} item(s), but some failed`
      : 'Import failed';

  return `${prefix}: ${result.errors.join('; ')}`;
}
