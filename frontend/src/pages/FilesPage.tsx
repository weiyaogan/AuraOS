import { PageTransition } from '../components/PageTransition';
import { 
  FolderOpen, File, Search, ChevronRight, ChevronDown, MoreVertical, 
  Grid, List, Upload, Download, Trash2, Copy, Plus, Filter, Loader2, 
  AlertCircle, RefreshCw, HardDrive, X, Move, Edit2, Users, Home, FolderPlus
} from 'lucide-react';
import React, { useState, useMemo, useEffect, useCallback, useRef, DragEvent, KeyboardEvent } from 'react';
import { open } from '@tauri-apps/plugin-dialog';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { Tooltip, DisabledButton } from '../components/Tooltip';
import { 
  readDir, FileEntry, ReadDirParams, ReadDirResult, formatFileSize, formatModified, 
  getFolderSizesBatch, moveFile, renameFile 
} from '../services/files';
import { 
  WorkspaceItem, WORKSPACE_DRAG_MIME, toWorkspaceItem, normalizeImportPaths, 
  resolveDragPaths, parseWorkspaceDragPayload, isDuplicateDrop, describeImportResult 
} from '../services/workspaceImport';
import { 
  listWorkspaces, createGroupWorkspace, readWorkspaceDir, 
  importToWorkspace, deleteWorkspaceItem, moveWorkspaceFile,
  renameWorkspaceFile, configureWorkspaceUser, Workspace,
  uploadCloudFile, ensureCloudFolderPath, isLikelyCloudGroupWorkspace
} from '../services/workspace';
import type { UploadHandle } from '../services/groupCloud';
import { recordFileOperation } from '../services/activityHistory';
import { useCurrentUser } from '../context/AuthContext';

interface FileItem {
  id: string;
  name: string;
  type: 'folder' | 'file';
  size: number; // raw bytes for sorting
  sizeFormatted: string; // human-readable for display
  modified: string;
  extension?: string;
  path: string;
}

type ViewMode = 'grid' | 'list';
type Section = 'my-files' | 'workspace';
type SortBy = 'name' | 'size' | 'modified';

function convertFileEntry(entry: FileEntry): FileItem {
  return {
    id: entry.path,
    name: entry.name,
    type: entry.is_dir ? 'folder' : 'file',
    size: entry.size, // raw bytes for sorting
    sizeFormatted: entry.is_dir ? '—' : formatFileSize(entry.size),
    modified: formatModified(entry.modified),
    extension: entry.extension ?? undefined,
    path: entry.path,
  };
}

function CheckIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>;
}

interface FileCardGridProps {
  file: FileItem | WorkspaceItem;
  selected: boolean;
  onClick: () => void;
  onSelect: () => void;
  folderSize?: { size: number; complete: boolean; calculating: boolean; errorCount: number; fileCount: number };
  onDragStart?: (e: DragEvent) => void;
  onDragEnd?: () => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  onRename?: () => void;
  onMove?: () => void;
}

const FileCardGrid = React.memo(function FileCardGrid({ file, selected, onClick, onSelect, folderSize, onDragStart, onDragEnd, onKeyDown, onRename, onMove }: FileCardGridProps & { onRename?: () => void; onMove?: () => void }) {
  const Icon = file.type === 'folder' ? FolderOpen : File;
  const isFolder = file.type === 'folder';

  const displaySize = isFolder
    ? folderSize?.calculating
      ? 'Calculating...'
      : folderSize
        ? folderSize.complete
          ? formatFileSize(folderSize.size)
          : `${formatFileSize(folderSize.size)} (partial)`
        : '—'
    : file.sizeFormatted;

  const isFileItem = Boolean(onDragStart);

  return (
    <div
      onClick={onClick}
      onKeyDown={(e) => onKeyDown?.(e)}
      onDragStart={(e) => {
        if (isFileItem && onDragStart) {
          onDragStart(e);
        }
      }}
      onDragEnd={onDragEnd}
      draggable={isFileItem}
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      aria-label={file.name}
      className={`group relative p-3 rounded-xl border-2 transition-all cursor-pointer user-select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2 ${
        selected
          ? 'border-[#496957] bg-[#496957]/5'
          : 'border-transparent hover:border-[#496957]/30 hover:bg-[#f5f6f2]'
      }`}
    >
      <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
        <input type="checkbox" checked={selected} onChange={onSelect} onClick={(e) => e.stopPropagation()} className="absolute top-2 left-2 w-4 h-4 accent-[#496957] z-10" />
      </Tooltip>
      <div className="flex flex-col items-center text-center h-full">
        <div className={`w-16 h-16 rounded-xl flex items-center justify-center mb-3 flex-shrink-0 ${
          isFolder ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]' : 'bg-white border border-[#d7dfd6] text-[#496957]'
        }`}>
          <Icon className="w-8 h-8" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-[#2e4037] truncate w-full px-1">{file.name}</p>
        {!isFolder && file.sizeFormatted && <p className="text-[11px] text-[#7d8d82]">{file.sizeFormatted}</p>}
        {isFolder && <p className="text-[11px] text-[#7d8d82]">{displaySize}</p>}
        <p className="text-[10px] text-[#829087] mt-auto">{file.modified}</p>
      </div>
      {!selected && (
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <Tooltip content="Select" position="top">
            <button onClick={(e) => { e.stopPropagation(); onSelect(); }} className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors">
              <CheckIcon className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      )}
      <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
        {onRename && (
          <Tooltip content="Rename" position="bottom">
            <button onClick={(e) => { e.stopPropagation(); onRename(); }} className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Rename">
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        )}
        {onMove && (
          <Tooltip content="Move" position="bottom">
            <button onClick={(e) => { e.stopPropagation(); onMove(); }} className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Move">
              <Move className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
});

interface FileRowProps {
  file: FileItem | WorkspaceItem;
  selected: boolean;
  onClick: () => void;
  onSelect: () => void;
  folderSize?: { size: number; complete: boolean; calculating: boolean; errorCount: number; fileCount: number };
  onDragStart?: (e: DragEvent) => void;
  onDragEnd?: () => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  onRename?: () => void;
  onMove?: () => void;
}

const FileRow = React.memo(function FileRow({ file, selected, onClick, onSelect, folderSize, onDragStart, onDragEnd, onKeyDown, onRename, onMove }: FileRowProps) {
  const Icon = file.type === 'folder' ? FolderOpen : File;
  const isFolder = file.type === 'folder';
  const ext = file.extension?.toUpperCase() || '';

  const displaySize = isFolder
    ? folderSize?.calculating
      ? 'Calculating...'
      : folderSize
        ? folderSize.complete
          ? formatFileSize(folderSize.size)
          : `${formatFileSize(folderSize.size)} (partial)`
        : '—'
    : file.sizeFormatted;

  const isFileItem = Boolean(onDragStart);

  return (
    <tr
      onDragStart={(e) => {
        if (isFileItem && onDragStart) {
          onDragStart(e);
        }
      }}
      onDragEnd={onDragEnd}
      draggable={isFileItem}
      onKeyDown={(e) => onKeyDown?.(e)}
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      aria-label={file.name}
      className={`border-b border-[#d7dfd6]/50 hover:bg-[#f5f6f2] transition-colors ${selected ? 'bg-[#496957]/5' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2 focus-visible:ring-offset-white user-select-none`}
    >
      <td className="p-3">
        <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
          <input type="checkbox" checked={selected} onChange={onSelect} onClick={(e) => e.stopPropagation()} className="w-4 h-4 accent-[#496957]" />
        </Tooltip>
      </td>
      <td className="px-3 py-3">
        <div onClick={onClick} className="flex items-center gap-3 cursor-pointer">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
            isFolder ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]' : 'bg-white border border-[#d7dfd6] text-[#496957]'
          }`}>
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-[#2e4037] truncate">{file.name}</p>
            {!isFolder && ext && <span className="text-[10px] text-[#7d8d82] bg-[#d7dfd6] px-1.5 py-0.5 rounded">{ext}</span>}
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-right text-[#7d8d82] text-sm font-mono w-32">{displaySize}</td>
      <td className="px-3 py-3 text-[#7d8d82] text-sm w-40">{file.modified}</td>
      <td className="p-3 text-right">
        <div className="flex items-center justify-end gap-1">
          <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
            <button onClick={(e) => { e.stopPropagation(); onSelect(); }} className="p-1.5 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label={selected ? 'Deselect' : 'Select'}>
              <CheckIcon className="w-4 h-4" />
            </button>
          </Tooltip>
          {onRename && (
            <Tooltip content="Rename" position="top">
              <button onClick={(e) => { e.stopPropagation(); onRename(); }} className="p-1.5 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Rename">
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}
          {onMove && (
            <Tooltip content="Move" position="top">
              <button onClick={(e) => { e.stopPropagation(); onMove(); }} className="p-1.5 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Move">
                <Move className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}
        </div>
      </td>
    </tr>
  );
});

function SectionTab({
  label,
  icon: Icon,
  isActive,
  onClick,
  count,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  role
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  onClick: () => void;
  count?: number;
  onDragEnter?: (e: DragEvent) => void;
  onDragLeave?: (e: DragEvent) => void;
  onDragOver?: (e: DragEvent) => void;
  onDrop?: (e: DragEvent) => void;
  role?: string;
}) {
  return (
    <button
      onClick={onClick}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      role={role}
      className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2 ${
        isActive
          ? 'bg-white text-[#496957] shadow-sm border border-[#496957]/20'
          : 'text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2]'
      }`}
      aria-selected={isActive}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
      <span>{label}</span>
      {count !== undefined && (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
          isActive ? 'bg-[#496957]/10 text-[#496957]' : 'bg-[#d7dfd6] text-[#7d8d82]'
        }`}>
          {count}
        </span>
      )}
    </button>
  );
}

function WorkspaceDropZone({
  isDragActive,
  isDragFromMyFiles,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
  onClick
}: {
  isDragActive: boolean;
  isDragFromMyFiles?: boolean;
  onDragEnter: (e: DragEvent) => void;
  onDragLeave: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onClick: () => void;
}) {
  return (
    <div
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={onClick}
      className={`relative rounded-2xl border-2 border-dashed transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2 ${
        isDragActive
          ? 'border-[#496957] bg-[#496957]/5'
          : 'border-[#d7dfd6] hover:border-[#496957]/50 hover:bg-[#f5f6f2]'
      }`}
      style={{ minHeight: '280px' }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}
      aria-label="Drag and drop files or click to upload"
    >
      <div className="absolute inset-0 flex flex-col items-center justify-center p-8">
        <div className={`w-20 h-20 rounded-2xl flex items-center justify-center mb-6 transition-transform ${isDragActive ? 'scale-110' : ''}`}>
          <div className={`w-full h-full rounded-2xl flex items-center justify-center ${isDragActive ? 'bg-[#496957] text-white' : 'bg-[#e0dfa0]/20 text-[#bdbd5f]'}`}>
            <Upload className="w-10 h-10" aria-hidden="true" />
          </div>
        </div>
        <p className="text-lg font-medium text-[#2e4037] mb-2">
          {isDragActive ? 'Drop files here' : 'Drag & drop files and folders'}
        </p>
        <p className="text-[#7d8d82] text-center max-w-xs mb-6">
          {isDragActive
            ? (isDragFromMyFiles ? 'Release to import from My Files' : 'Release to add files to your workspace')
            : 'Or click to browse and select files'}
        </p>
        <button
          onClick={(e) => { e.stopPropagation(); onClick(); }}
          className="px-6 py-2.5 bg-[#496957] text-white rounded-lg hover:bg-[#3d5a4b] transition-colors text-sm font-medium flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2"
          aria-label="Upload files"
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          <span>Upload Files</span>
        </button>
      </div>
      {isDragActive && (
        <div className="absolute inset-0 bg-[#496957]/10 rounded-[inherit] flex items-center justify-center pointer-events-none">
          <span className="text-[#496957] font-medium text-lg">Drop to import</span>
        </div>
      )}
    </div>
  );
}

function WorkspaceEmptyState({
  onUploadClick,
  isDragOverWorkspace,
  onDragEnter,
  onDragLeave,
  onDragOver,
  onDrop,
}: {
  onUploadClick: () => void;
  isDragOverWorkspace: boolean;
  onDragEnter: (e: DragEvent) => void;
  onDragLeave: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
}) {
  const isDragActive = isDragOverWorkspace;
  return (
    <div
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className="flex flex-col items-center justify-center flex-1 p-8 text-center"
    >
      <div className={`w-24 h-24 rounded-2xl flex items-center justify-center mb-6 transition-colors ${isDragActive ? 'bg-[#496957]/10' : 'bg-[#e0dfa0]/20'}`}>
        <HardDrive className={`w-12 h-12 transition-colors ${isDragActive ? 'text-[#496957]' : 'text-[#bdbd5f]'}`} aria-hidden="true" />
      </div>
      <h3 className="text-xl font-semibold text-[#2e4037] mb-2">Your Workspace is Empty</h3>
      <p className="text-[#7d8d82] max-w-md mb-6 leading-relaxed">
        Add files and folders that AuraOS can use when completing tasks.
        Your workspace items are kept separate from your personal files and are only accessible when you choose to share them with AuraOS.
      </p>
      <button
        onClick={onUploadClick}
        className="px-6 py-2.5 bg-[#496957] text-white rounded-lg hover:bg-[#3d5a4b] transition-colors text-sm font-medium flex items-center gap-2"
        aria-label="Upload files to workspace"
      >
        <Upload className="w-4 h-4" aria-hidden="true" />
        <span>Upload Files</span>
      </button>
      <p className="text-[11px] text-[#829087] mt-4">
        {isDragActive ? 'Release to import files into Workspace' : 'Drag & drop files and folders, or click the button above'}
      </p>
    </div>
  );
}

interface WorkspaceItemCardProps {
  item: WorkspaceItem;
  selected: boolean;
  onClick: () => void;
  onSelect: () => void;
  onRemove: (e: React.MouseEvent) => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  onRename?: () => void;
  onMove?: () => void;
}

const WorkspaceItemCard = React.memo(function WorkspaceItemCard({ item, selected, onClick, onSelect, onRemove, onKeyDown, onRename, onMove }: WorkspaceItemCardProps) {
  const Icon = item.type === 'folder' ? FolderOpen : File;
  const isFolder = item.type === 'folder';

  return (
    <div
      onClick={onClick}
      onKeyDown={(e) => onKeyDown?.(e)}
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      aria-label={item.name}
      className={`group relative p-3 rounded-xl border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
        selected
          ? 'border-[#496957] bg-[#496957]/5'
          : 'border-transparent hover:border-[#496957]/30 hover:bg-[#f5f6f2]'
      }`}
    >
      <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
        <input type="checkbox" checked={selected} onChange={onSelect} onClick={(e) => e.stopPropagation()} className="absolute top-2 left-2 w-4 h-4 accent-[#496957] z-10" />
      </Tooltip>
      <div className="flex flex-col items-center text-center h-full">
        <div className={`w-16 h-16 rounded-xl flex items-center justify-center mb-3 flex-shrink-0 ${
          isFolder ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]' : 'bg-white border border-[#d7dfd6] text-[#496957]'
        }`}>
          <Icon className="w-8 h-8" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-[#2e4037] truncate w-full px-1">{item.name}</p>
        {!isFolder && item.sizeFormatted && <p className="text-[11px] text-[#7d8d82]">{item.sizeFormatted}</p>}
        <p className="text-[10px] text-[#829087] mt-auto">{item.modified}</p>
      </div>
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
        {!selected && (
          <Tooltip content="Select" position="top">
            <button onClick={(e) => { e.stopPropagation(); onSelect(); }} className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Select">
              <CheckIcon className="w-4 h-4" />
            </button>
          </Tooltip>
        )}
        {onRename && (
          <Tooltip content="Rename" position="top">
            <button onClick={(e) => { e.stopPropagation(); onRename(); }} className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Rename">
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        )}
        {onMove && (
          <Tooltip content="Move" position="top">
            <button onClick={(e) => { e.stopPropagation(); onMove(); }} className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Move">
              <Move className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        )}
        <Tooltip content="Remove from workspace" position="top">
          <button
            onClick={onRemove}
            className="p-1.5 rounded bg-white border border-[#d7dfd6] text-[#b45454] hover:text-white hover:bg-[#b45454] hover:border-[#b45454] transition-colors"
            aria-label="Remove from workspace"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
});

interface WorkspaceItemRowProps {
  item: WorkspaceItem;
  selected: boolean;
  onClick: () => void;
  onSelect: () => void;
  onRemove: (e: React.MouseEvent) => void;
  onKeyDown?: (e: KeyboardEvent) => void;
  onRename?: () => void;
  onMove?: () => void;
}

const WorkspaceItemRow = React.memo(function WorkspaceItemRow({ item, selected, onClick, onSelect, onRemove, onKeyDown, onRename, onMove }: WorkspaceItemRowProps) {
  const Icon = item.type === 'folder' ? FolderOpen : File;
  const isFolder = item.type === 'folder';
  const ext = item.extension?.toUpperCase() || '';

  return (
    <tr
      onKeyDown={(e) => onKeyDown?.(e)}
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      aria-label={item.name}
      className={`border-b border-[#d7dfd6]/50 hover:bg-[#f5f6f2] transition-colors ${selected ? 'bg-[#496957]/5' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2 focus-visible:ring-offset-white`}
    >
      <td className="p-3">
        <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
          <input type="checkbox" checked={selected} onChange={onSelect} onClick={(e) => e.stopPropagation()} className="w-4 h-4 accent-[#496957]" />
        </Tooltip>
      </td>
      <td className="px-3 py-3">
        <div onClick={onClick} className="flex items-center gap-3 cursor-pointer">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
            isFolder ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]' : 'bg-white border border-[#d7dfd6] text-[#496957]'
          }`}>
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-[#2e4037] truncate">{item.name}</p>
            {!isFolder && ext && <span className="text-[10px] text-[#7d8d82] bg-[#d7dfd6] px-1.5 py-0.5 rounded">{ext}</span>}
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-right text-[#7d8d82] text-sm font-mono w-32">{item.sizeFormatted}</td>
      <td className="px-3 py-3 text-[#7d8d82] text-sm w-40">{item.modified}</td>
      <td className="p-3 text-right">
        <div className="flex items-center justify-end gap-1">
          <Tooltip content={selected ? 'Deselect' : 'Select'} position="top">
            <button onClick={(e) => { e.stopPropagation(); onSelect(); }} className="p-1.5 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label={selected ? 'Deselect' : 'Select'}>
              <CheckIcon className="w-4 h-4" />
            </button>
          </Tooltip>
          {onRename && (
            <Tooltip content="Rename" position="top">
              <button onClick={(e) => { e.stopPropagation(); onRename(); }} className="p-1.5 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Rename">
                <Edit2 className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}
          {onMove && (
            <Tooltip content="Move" position="top">
              <button onClick={(e) => { e.stopPropagation(); onMove(); }} className="p-1.5 rounded text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors" aria-label="Move">
                <Move className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          )}
          <Tooltip content="Remove from workspace" position="top">
            <button
              onClick={onRemove}
              className="p-1.5 rounded text-[#b45454] hover:text-white hover:bg-[#b45454] transition-colors"
              aria-label="Remove from workspace"
            >
              <X className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </td>
    </tr>
  );
});

export function FilesPage({ isActive = true }: { isActive?: boolean } = {}) {
  const user = useCurrentUser();
  const userId = user?.uid ?? null;

  useEffect(() => {
    configureWorkspaceUser(userId);
  }, [userId]);
  
  const [currentPath, setCurrentPath] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 50;

  // Section state
  const [activeSection, setActiveSection] = useState<Section>('my-files');

  // Folder size calculation state
  const [folderSizes, setFolderSizes] = useState<Map<string, { size: number; complete: boolean; calculating: boolean; errorCount: number; fileCount: number }>>(new Map());

  // Workspace selection state
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('personal');
  const [selectedWorkspace, setSelectedWorkspace] = useState<Workspace | null>(null);
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDescription, setNewGroupDescription] = useState('');

  // Workspace items state
  const [workspaceItems, setWorkspaceItems] = useState<WorkspaceItem[]>([]);
  const [workspaceViewMode, setWorkspaceViewMode] = useState<ViewMode>('grid');
  const [workspaceSortBy, setWorkspaceSortBy] = useState<SortBy>('name');
  const [workspaceSortAsc, setWorkspaceSortAsc] = useState(true);
  const [selectedWorkspaceItems, setSelectedWorkspaceItems] = useState<Set<string>>(new Set());
  const [isDragOverWorkspace, setIsDragOverWorkspace] = useState(false);
  const [dragSource, setDragSource] = useState<'my-files' | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const importInFlightRef = useRef(false);
  const pickerOpenRef = useRef(false);
  const deleteInFlightRef = useRef(false);
  const lastDropRef = useRef<{ key: string; at: number } | null>(null);
  const lastBatchRef = useRef<{ key: string; at: number } | null>(null);
  const batchGenerationRef = useRef(0);

  // Cloud upload state
  const [workspaceUploads, setWorkspaceUploads] = useState<Array<{ id: string; name: string; progress: number; status: 'uploading' | 'done' | 'error' | 'cancelled' | 'duplicate'; error?: string; handle?: UploadHandle }>>([]);

  // Dedup window for batch folder-size requests (ms)
  const BATCH_DEDUPE_WINDOW_MS = 1000;

  // Rename modal state
  const [renameState, setRenameState] = useState<{
    isOpen: boolean;
    file: FileItem | WorkspaceItem | null;
    source: 'my-files' | 'workspace';
    newName: string;
    error: string | null;
    isProcessing: boolean;
  }>({ isOpen: false, file: null, source: 'my-files', newName: '', error: null, isProcessing: false });

  // Move modal state
  const [moveState, setMoveState] = useState<{
    isOpen: boolean;
    files: (FileItem | WorkspaceItem)[];
    source: 'my-files' | 'workspace';
    destinationPath: string;
    error: string | null;
    isProcessing: boolean;
  }>({ isOpen: false, files: [], source: 'my-files', destinationPath: '', error: null, isProcessing: false });

  // Group creation modal state
  const [createGroupError, setCreateGroupError] = useState<string | null>(null);

  // Load workspaces on mount
  const loadWorkspaces = useCallback(async (): Promise<Workspace[]> => {
    try {
      const ws = await listWorkspaces();
      setWorkspaces(ws);
      // Select personal by default if available
      const personal = ws.find(w => w.id === 'personal');
      if (personal && !selectedWorkspace) {
        setSelectedWorkspaceId('personal');
        setSelectedWorkspace(personal);
      }
      return ws;
    } catch (err) {
      console.error('Failed to load workspaces:', err);
      return [];
    }
  }, [selectedWorkspace]);

  useEffect(() => {
    if (isActive) void loadWorkspaces();
  }, [loadWorkspaces, userId, isActive]);

  // Load workspace items when workspace changes. The backend already resolves
  // the selected workspace, so the relative path starts at its root.
  const loadWorkspaceItems = useCallback(async (workspaceId = selectedWorkspaceId) => {
    if (!workspaceId) return;
    setWorkspaceError(null);
    try {
      const result = await readWorkspaceDir(workspaceId, '.');
      const newItems: WorkspaceItem[] = result.entries.map(toWorkspaceItem);
      setWorkspaceItems(newItems);
      if (result.errors.length > 0) {
        console.warn('Workspace read errors:', result.errors);
      }
    } catch (err) {
      // Workspace directory may not exist yet on first run - that's OK
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes('does not exist') && !message.includes('Path does not exist')) {
        setWorkspaceError(message);
      } else {
        setWorkspaceError(null);
      }
      setWorkspaceItems([]);
    }
  }, [selectedWorkspaceId]);

  useEffect(() => {
    if (selectedWorkspaceId) {
      loadWorkspaceItems();
    }
  }, [loadWorkspaceItems]);

  // Handle workspace selection change
  const handleWorkspaceSelect = (workspaceId: string) => {
    const workspace = workspaces.find(w => w.id === workspaceId);
    if (workspace) {
      setSelectedWorkspaceId(workspaceId);
      setSelectedWorkspace(workspace);
    }
  };

  // Handle create group
  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) {
      setCreateGroupError('Group name cannot be empty');
      return;
    }
    setCreateGroupError(null);
    try {
      const group = await createGroupWorkspace(newGroupName.trim(), newGroupDescription.trim() || undefined);
      setShowCreateGroupModal(false);
      setNewGroupName('');
      setNewGroupDescription('');
      // Reload workspaces and select the new group.
      const workspacesAfterCreate = await loadWorkspaces();
      const createdWorkspace = workspacesAfterCreate.find(w => w.id === group.id);
      setSelectedWorkspaceId(group.id);
      if (createdWorkspace) setSelectedWorkspace(createdWorkspace);
      setActiveSection('workspace');
      await loadWorkspaceItems(group.id);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create group';
      setCreateGroupError(message);
    }
  };

  // Rename modal handler
  const handleRenameSubmit = async () => {
    if (!renameState.file || renameState.isProcessing) return;
    if (!renameState.newName.trim() || renameState.newName === renameState.file.name) {
      closeRenameModal();
      return;
    }

    setRenameState(prev => ({ ...prev, isProcessing: true, error: null }));

    try {
      const isWorkspaceFile = renameState.source === 'workspace';
      const result = isWorkspaceFile
        ? await renameWorkspaceFile(selectedWorkspaceId, renameState.file.path, renameState.newName.trim())
        : await renameFile(renameState.file.path, renameState.newName.trim());

      if (result.success) {
        recordFileOperation(userId, 'rename', result.source, result.destination, true);
        if (isWorkspaceFile) {
          loadWorkspaceItems();
        } else {
          loadDirectory(currentPath);
        }
        closeRenameModal();
      } else {
        setRenameState(prev => ({ ...prev, isProcessing: false, error: result.error ?? 'Rename failed' }));
        recordFileOperation(userId, 'rename', renameState.file.path, renameState.newName, false, result.error);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to rename file';
      setRenameState(prev => ({ ...prev, isProcessing: false, error: message }));
      recordFileOperation(userId, 'rename', renameState.file?.path ?? '', renameState.newName, false, message);
    }
  };

  const openMoveModal = (files: (FileItem | WorkspaceItem)[], source: 'my-files' | 'workspace') => {
    if (files.length === 0) return;
    setMoveState({
      isOpen: true,
      files,
      source,
      destinationPath: '',
      error: null,
      isProcessing: false,
    });
  };

  const closeMoveModal = () => {
    setMoveState({ isOpen: false, files: [], source: 'my-files', destinationPath: '', error: null, isProcessing: false });
  };

  const openRenameModal = (file: FileItem | WorkspaceItem, source: 'my-files' | 'workspace') => {
    setRenameState({
      isOpen: true,
      file,
      source,
      newName: file.name,
      error: null,
      isProcessing: false,
    });
  };

  const closeRenameModal = () => {
    setRenameState({ isOpen: false, file: null, source: 'my-files', newName: '', error: null, isProcessing: false });
  };

  const handleMoveSubmit = async () => {
    if (moveState.files.length === 0 || moveState.isProcessing) return;
    if (!moveState.destinationPath.trim()) {
      setMoveState(prev => ({ ...prev, error: 'Please enter a destination path' }));
      return;
    }

    setMoveState(prev => ({ ...prev, isProcessing: true, error: null }));

    try {
      const isWorkspaceFile = moveState.source === 'workspace';
      const results = await Promise.all(
        moveState.files.map(file => isWorkspaceFile
          ? moveWorkspaceFile(selectedWorkspaceId, file.path, moveState.destinationPath.trim())
          : moveFile(file.path, moveState.destinationPath.trim()))
      );

      const allSuccess = results.every(r => r.status === 'success');
      const firstError = results.find(r => r.status === 'failed')?.error;

      if (allSuccess) {
        for (const result of results) {
          if (result.status === 'success') {
            recordFileOperation(userId, 'move', result.source, result.destination, true);
          }
        }
        // Refresh both views since files could be from either
        loadWorkspaceItems();
        loadDirectory(currentPath);
        setSelectedFiles(new Set());
        setSelectedWorkspaceItems(new Set());
        closeMoveModal();
      } else {
        setMoveState(prev => ({ ...prev, isProcessing: false, error: firstError ?? 'Move failed' }));
        for (const result of results) {
          if (result.status === 'failed') {
            recordFileOperation(userId, 'move', result.source, result.destination, false, result.error);
          }
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to move files';
      setMoveState(prev => ({ ...prev, isProcessing: false, error: message }));
      for (const file of moveState.files) {
        recordFileOperation(userId, 'move', file.path, moveState.destinationPath, false, message);
      }
    }
  };

  const loadDirectory = useCallback(async (pathSegments: string[], offsetParam = 0) => {
    setIsLoading(true);
    setError(null);
    try {
      const relativePath = pathSegments.join('/');
      const params: ReadDirParams = { path: relativePath, offset: offsetParam, limit };
      const result: ReadDirResult = await readDir(params);
      const newFiles = result.entries.map(convertFileEntry);
      setFiles(prev => offsetParam === 0 ? newFiles : [...prev, ...newFiles]);
      setTruncated(result.truncated);
      setTotalCount(result.total_count);
      setOffset(offsetParam);
      if (result.errors.length > 0) {
        console.warn('Directory read errors:', result.errors);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load directory';
      setError(message);
      if (offsetParam === 0) setFiles([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load home directory on first visit
  useEffect(() => {
    loadDirectory(currentPath);
  }, [currentPath, loadDirectory]);

  // Import paths through the backend, then reload the Workspace so all
  // metadata (size, modified date, destination path) comes from the backend.
  const importPathsToWorkspace = useCallback(async (
    paths: string[],
    isDrop = false,
    workspaceId = selectedWorkspaceId,
  ) => {
    const uniquePaths = normalizeImportPaths(paths);
    if (uniquePaths.length === 0) {
      setWorkspaceError('No valid file paths were provided for import.');
      return;
    }

    // Guard against duplicate drop events delivering the same batch twice.
    // Explicit uploads are not deduplicated.
    const dropKey = uniquePaths.join('\n');
    const now = Date.now();
    if (isDrop && isDuplicateDrop(lastDropRef.current, dropKey, now)) {
      return;
    }

    // Only one import may run at a time. Distinct batches get feedback
    // instead of being silently discarded.
    if (importInFlightRef.current) {
      setWorkspaceError('Another import is already in progress. Please wait for it to finish.');
      return;
    }

    if (isDrop) lastDropRef.current = { key: dropKey, at: now };
    importInFlightRef.current = true;
    setIsImporting(true);
    setWorkspaceError(null);

    try {
      const result = await importToWorkspace(workspaceId, uniquePaths);
      await loadWorkspaceItems(workspaceId);

      const errorMessage = describeImportResult(result);
      if (errorMessage) {
        setWorkspaceError(errorMessage);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to import files into Workspace';
      setWorkspaceError(message);
      console.error('Failed to import files:', err);
    } finally {
      importInFlightRef.current = false;
      setIsImporting(false);
    }
  }, [loadWorkspaceItems, selectedWorkspaceId]);

  // Cloud upload handler for cloud group workspaces
  const uploadFilesToCloudWorkspace = useCallback(async (
    fileList: FileList | File[] | null,
    workspaceId = selectedWorkspaceId,
  ) => {
    if (!fileList || fileList.length === 0) return;
    const isCloudGroup = isLikelyCloudGroupWorkspace(workspaceId);
    if (!isCloudGroup) return; // Should not be called for non-cloud groups

    for (const file of Array.from(fileList)) {
      const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setWorkspaceUploads(prev => [{ id: uploadId, name: file.name, progress: 0, status: 'uploading' }, ...prev]);
      let handle: UploadHandle;
      try {
        handle = uploadCloudFile(workspaceId, file, '', (progress) => {
          setWorkspaceUploads(prev => prev.map(u => u.id === uploadId ? { ...u, progress } : u));
        });
      } catch (err) {
        // uploadCloudFile can fail synchronously (offline/unconfigured).
        const msg = err instanceof Error ? err.message : 'Upload failed';
        setWorkspaceUploads(prev => prev.map(u => u.id === uploadId ? { ...u, status: 'error', error: msg } : u));
        continue;
      }
      setWorkspaceUploads(prev => prev.map(u => u.id === uploadId ? { ...u, handle } : u));
      handle.promise.then((result) => {
        setWorkspaceUploads(prev => prev.map(u => u.id === uploadId ? { ...u, progress: 100, status: result.duplicate ? 'duplicate' : 'done' } : u));
        void loadWorkspaceItems(workspaceId);
      }).catch((err) => {
        const msg = err instanceof Error ? err.message : 'Upload failed';
        const cancelled = /cancel/i.test(msg);
        setWorkspaceUploads(prev => prev.map(u => u.id === uploadId ? { ...u, status: cancelled ? 'cancelled' : 'error', error: cancelled ? undefined : msg } : u));
      });
    }
  }, [selectedWorkspaceId, loadWorkspaceItems]);

  const handleCancelWorkspaceUpload = useCallback((uploadId: string) => {
    setWorkspaceUploads(prev => {
      const target = prev.find(item => item.id === uploadId);
      target?.handle?.cancel();
      return prev.map(item => item.id === uploadId ? { ...item, status: 'cancelled' } : item);
    });
  }, []);

  // Unified import/upload handler that routes to cloud or local based on workspace type
  const handleWorkspaceImport = useCallback(async (
    pathsOrFiles: string[] | FileList | File[] | null,
    isDrop = false,
    workspaceId = selectedWorkspaceId,
  ) => {
    if (!pathsOrFiles) return;

    const isCloudGroup = isLikelyCloudGroupWorkspace(workspaceId);

    if (isCloudGroup) {
      // For cloud groups, we need File objects - paths won't work.
      // File arrays are snapshotted from the input before its value is reset.
      const fileItems = pathsOrFiles instanceof FileList
        ? Array.from(pathsOrFiles)
        : Array.isArray(pathsOrFiles) && pathsOrFiles.length > 0 && typeof pathsOrFiles[0] !== 'string'
          ? (pathsOrFiles as File[])
          : null;
      if (fileItems) {
        await uploadFilesToCloudWorkspace(fileItems, workspaceId);
      }
      // Note: Native drag-drop and Tauri file picker return paths, not File objects
      // For cloud groups, users should use the HTML5 file input (handled separately)
      return;
    }

    // Local/personal workspace: use existing import logic with paths
    const stringPaths = pathsOrFiles as string[];
    const uniquePaths = normalizeImportPaths(stringPaths);
    if (uniquePaths.length === 0) {
      setWorkspaceError('No valid file paths were provided for import.');
      return;
    }

    const dropKey = uniquePaths.join('\n');
    const now = Date.now();
    if (isDrop && isDuplicateDrop(lastDropRef.current, dropKey, now)) {
      return;
    }

    if (importInFlightRef.current) {
      setWorkspaceError('Another import is already in progress. Please wait for it to finish.');
      return;
    }

    if (isDrop) lastDropRef.current = { key: dropKey, at: now };
    importInFlightRef.current = true;
    setIsImporting(true);
    setWorkspaceError(null);

    try {
      const result = await importToWorkspace(workspaceId, uniquePaths);
      await loadWorkspaceItems(workspaceId);

      const errorMessage = describeImportResult(result);
      if (errorMessage) {
        setWorkspaceError(errorMessage);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to import files into Workspace';
      setWorkspaceError(message);
      console.error('Failed to import files:', err);
    } finally {
      importInFlightRef.current = false;
      setIsImporting(false);
    }
  }, [selectedWorkspaceId, loadWorkspaceItems, uploadFilesToCloudWorkspace]);

  useEffect(() => {
    if (activeSection === 'workspace') {
      loadWorkspaceItems();
    }
  }, [activeSection, loadWorkspaceItems]);

  // OS file drag-and-drop: Tauri intercepts native file drops, so the HTML5
  // `dataTransfer.files` path cannot be trusted. Listen for the supported
  // native event only while the Files page and Workspace view are visible.
  useEffect(() => {
    if (!isActive || activeSection !== 'workspace') return;
    if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;

    let disposed = false;
    let unlisten: (() => void) | undefined;

    void getCurrentWebview()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === 'enter' || payload.type === 'over') {
          setIsDragOverWorkspace(true);
        } else if (payload.type === 'leave') {
          setIsDragOverWorkspace(false);
        } else if (payload.type === 'drop') {
          setIsDragOverWorkspace(false);
          setDragSource(null);
          void importPathsToWorkspace(payload.paths, true);
        }
      })
      .then((cleanup) => {
        if (disposed) cleanup();
        else unlisten = cleanup;
      })
      .catch((err) => {
        console.error('Failed to subscribe to native drag-drop events:', err);
        setWorkspaceError('OS file drag-and-drop is unavailable in this environment. Please use "Upload Files" instead.');
      });

    return () => {
      disposed = true;
      unlisten?.();
      setIsDragOverWorkspace(false);
      setDragSource(null);
    };
  }, [isActive, activeSection, importPathsToWorkspace]);

  // Derived data - must be declared before useEffect that depends on them
  const filteredFiles = useMemo(() => {
    let result = files;
    if (searchQuery) {
      result = result.filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()));
    }
    result = [...result].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'name') comparison = a.name.localeCompare(b.name);
      else if (sortBy === 'size') comparison = a.size - b.size;
      else if (sortBy === 'modified') comparison = a.modified.localeCompare(b.modified);
      return sortAsc ? comparison : -comparison;
    });
    return result;
  }, [files, searchQuery, sortBy, sortAsc]);

  const filteredWorkspaceItems = useMemo(() => {
    const result = [...workspaceItems];
    result.sort((a, b) => {
      let comparison = 0;
      if (workspaceSortBy === 'name') comparison = a.name.localeCompare(b.name);
      else if (workspaceSortBy === 'size') comparison = a.size - b.size;
      else if (workspaceSortBy === 'modified') comparison = a.modified.localeCompare(b.modified);
      return workspaceSortAsc ? comparison : -comparison;
    });
    return result;
  }, [workspaceItems, workspaceSortBy, workspaceSortAsc]);

  // Trigger batch folder size calculation for directories in the current view.
  // A single batch command is far more efficient than one IPC call per folder.
  useEffect(() => {
    if (isLoading || error) return;

    const directories = filteredFiles.filter(f => f.type === 'folder');
    if (directories.length === 0) return;

    const dirPaths = directories.map(d => d.path);

    // Avoid starting a batch scan if one is already in flight for this directory set.
    const batchKey = dirPaths.join('\n');
    const now = Date.now();
    if (lastBatchRef.current?.key === batchKey && now - lastBatchRef.current.at < BATCH_DEDUPE_WINDOW_MS) {
      return;
    }
    lastBatchRef.current = { key: batchKey, at: now };

    // Mark all directories as calculating
    setFolderSizes(prev => {
      const next = new Map(prev);
      for (const dir of directories) {
        const existing = next.get(dir.path);
        if (!existing || (!existing.complete && !existing.calculating)) {
          next.set(dir.path, { size: 0, complete: false, calculating: true, errorCount: 0, fileCount: 0 });
        }
      }
      return next;
    });

    // Track this batch's generation to detect stale results
    const batchGeneration = ++batchGenerationRef.current;

    getFolderSizesBatch(currentPath.join('/') || '.')
      .then(results => {
        // Ignore stale results from a previous batch
        if (batchGeneration !== batchGenerationRef.current) return;

        const resultMap = new Map(results.map(r => [r.path, r]));

        setFolderSizes(prev => {
          const next = new Map(prev);
          for (const dir of directories) {
            const result = resultMap.get(dir.path);
            if (result) {
              next.set(dir.path, {
                size: result.size,
                complete: result.complete,
                calculating: false,
                errorCount: result.error_count,
                fileCount: result.file_count,
              });
            }
          }
          return next;
        });
      })
      .catch(() => {
        // Ignore stale errors from a previous batch
        if (batchGeneration !== batchGenerationRef.current) return;

        setFolderSizes(prev => {
          const next = new Map(prev);
          for (const dir of directories) {
            const existing = next.get(dir.path);
            if (existing && existing.calculating) {
              next.set(dir.path, {
                size: 0,
                complete: false,
                calculating: false,
                errorCount: 1,
                fileCount: 0,
              });
            }
          }
          return next;
        });
      });
  }, [filteredFiles, isLoading, error, currentPath]); // Re-run when directory contents change

  // Clean up folder sizes cache when navigating away from current directory
  useEffect(() => {
    return () => {
      // Keep only folder sizes for current directory's subdirectories
      const currentDirPaths = new Set(filteredFiles.filter(f => f.type === 'folder').map(f => f.path));
      setFolderSizes(prev => {
        const next = new Map(prev);
        for (const key of next.keys()) {
          if (!currentDirPaths.has(key)) {
            next.delete(key);
          }
        }
        return next;
      });
    };
  }, [filteredFiles]);

  const breadcrumbs = useMemo(() => {
    const crumbs: { name: string; path: string[] }[] = [{ name: 'Home', path: [] }];
    let current: string[] = [];
    for (const segment of currentPath) {
      current = [...current, segment];
      crumbs.push({ name: segment, path: [...current] });
    }
    return crumbs;
  }, [currentPath]);

  const isEmptyDirectory = files.length === 0 && !searchQuery && !isLoading && !error;
  const isSearchNoResults = files.length > 0 && filteredFiles.length === 0 && searchQuery;
  const isWorkspaceEmpty = workspaceItems.length === 0;

  const handleNavigate = (path: string[]) => {
    setSelectedFiles(new Set());
    setOffset(0);
    setCurrentPath(path);
  };

  const handleFileClick = (file: FileItem) => {
    if (file.type === 'folder') {
      setSelectedFiles(new Set());
      setOffset(0);
      setCurrentPath([...currentPath, file.name]);
    }
  };

  const handleRefresh = () => {
    loadDirectory(currentPath);
  };

  const toggleSelect = (id: string) => {
    setSelectedFiles(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedFiles.size === filteredFiles.length) {
      setSelectedFiles(new Set());
    } else {
      setSelectedFiles(new Set(filteredFiles.map(f => f.id)));
    }
  };

  const isSelected = (id: string) => selectedFiles.has(id);
  const anySelected = selectedFiles.size > 0;
  const allSelected = selectedFiles.size === filteredFiles.length && filteredFiles.length > 0;

  // Workspace handlers
  const toggleWorkspaceSelect = (id: string) => {
    setSelectedWorkspaceItems(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleWorkspaceSelectAll = () => {
    if (selectedWorkspaceItems.size === filteredWorkspaceItems.length) {
      setSelectedWorkspaceItems(new Set());
    } else {
      setSelectedWorkspaceItems(new Set(filteredWorkspaceItems.map(f => f.id)));
    }
  };

  const isWorkspaceSelected = (id: string) => selectedWorkspaceItems.has(id);
  const anyWorkspaceSelected = selectedWorkspaceItems.size > 0;
  const allWorkspaceSelected = selectedWorkspaceItems.size === filteredWorkspaceItems.length && filteredWorkspaceItems.length > 0;

  const handleWorkspaceFileClick = (item: WorkspaceItem) => {
    if (item.type === 'folder') {
      // Future: navigate into workspace folder
    }
  };

  const removeWorkspaceItem = async (id: string) => {
    const item = workspaceItems.find(i => i.id === id);
    if (!item || deleteInFlightRef.current) return;

    deleteInFlightRef.current = true;
    setWorkspaceError(null);
    try {
      await deleteWorkspaceItem(selectedWorkspaceId, item.path);
      setWorkspaceItems(prev => prev.filter(i => i.id !== id));
      setSelectedWorkspaceItems(prev => { const next = new Set(prev); next.delete(id); return next; });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete item';
      setWorkspaceError(`Could not remove "${item.name}": ${message}`);
      console.error('Failed to delete workspace item:', err);
    } finally {
      deleteInFlightRef.current = false;
    }
  };

  const removeSelectedWorkspaceItems = async () => {
    if (deleteInFlightRef.current) return;
    const ids = Array.from(selectedWorkspaceItems);
    const itemsToDelete = workspaceItems.filter(item => ids.includes(item.id));
    if (itemsToDelete.length === 0) return;

    deleteInFlightRef.current = true;
    setWorkspaceError(null);
    const deletedIds = new Set<string>();
    const errors: string[] = [];

    try {
      for (const item of itemsToDelete) {
        try {
          await deleteWorkspaceItem(selectedWorkspaceId, item.path);
          deletedIds.add(item.id);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed to delete item';
          errors.push(`${item.name}: ${message}`);
        }
      }

      if (deletedIds.size > 0) {
        setWorkspaceItems(prev => prev.filter(item => !deletedIds.has(item.id)));
        setSelectedWorkspaceItems(prev => {
          const next = new Set(prev);
          for (const id of deletedIds) next.delete(id);
          return next;
        });
      }

      if (errors.length > 0) {
        setWorkspaceError(`Some items could not be deleted: ${errors.join('; ')}`);
      }
    } finally {
      deleteInFlightRef.current = false;
    }
  };

  // Keyboard navigation handler for file items
  const handleFileKeyDown = (e: KeyboardEvent, file: FileItem | WorkspaceItem, isWorkspace: boolean) => {
    // Space or Enter to select/deselect
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (isWorkspace) toggleWorkspaceSelect(file.id);
      else toggleSelect(file.id);
    }
    // ArrowRight to open folder (My Files only)
    if (e.key === 'ArrowRight' && file.type === 'folder' && !isWorkspace) {
      e.preventDefault();
      handleFileClick(file);
    }
    // Delete to remove from workspace
    if (e.key === 'Delete' && isWorkspace) {
      e.preventDefault();
      void removeWorkspaceItem(file.id);
    }
  };

  const cloudFileInputRef = useRef<HTMLInputElement>(null);
  const cloudFolderInputRef = useRef<HTMLInputElement | null>(null);
  const setCloudFolderInputRef = useCallback((element: HTMLInputElement | null) => {
    cloudFolderInputRef.current = element;
    if (element) {
      // React drops these non-standard attributes, so set them directly on
      // every mount. Without them the picker accepts one file instead of a
      // directory tree and folder uploads lose their relative paths.
      element.setAttribute('webkitdirectory', '');
      element.setAttribute('directory', '');
    }
  }, []);
  const [folderUploads, setFolderUploads] = useState<Array<{ id: string; name: string; progress: number; status: 'uploading' | 'done' | 'error' | 'cancelled' | 'duplicate'; error?: string; totalFiles: number; completedFiles: number }>>([]);

  const handleFolderClick = () => {
    const isCloudGroup = isLikelyCloudGroupWorkspace(selectedWorkspaceId);
    if (isCloudGroup) {
      cloudFolderInputRef.current?.click();
    }
  };

  const handleUploadClick = async () => {
    if (pickerOpenRef.current || importInFlightRef.current) return;

    const isCloudGroup = isLikelyCloudGroupWorkspace(selectedWorkspaceId);

    if (isCloudGroup) {
      // For cloud groups, use HTML5 file input to get File objects
      cloudFileInputRef.current?.click();
      return;
    }

    pickerOpenRef.current = true;

    try {
      const selected = await open({
        multiple: true,
        multipleDirectories: false,
        directories: false,
      });

      if (!selected || selected.length === 0) {
        return;
      }

      const paths = Array.isArray(selected) ? selected : [selected];
      await importPathsToWorkspace(paths);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to open the file picker';
      setWorkspaceError(message);
      console.error('Failed to open the file picker:', err);
    } finally {
      pickerOpenRef.current = false;
    }
  };

  const handleCloudFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      // Reset the input value so the same file can be selected again.
      // Snapshot first: clearing the value empties the live FileList.
      e.target.value = '';
      void handleWorkspaceImport(files, false);
    }
  };

  // Recursively collect all files from a folder with their relative paths
  const collectFilesFromFolder = (files: FileList | File[], basePath = ''): Array<{ file: File; relativePath: string }> => {
    const result: Array<{ file: File; relativePath: string }> = [];
    for (const file of Array.from(files)) {
      const relativePath = basePath ? `${basePath}/${file.name}` : file.name;
      // Check if it's a directory entry (webkitdirectory creates entries for all files)
      // File objects from webkitdirectory have a webkitRelativePath property
      const webkitPath = (file as any).webkitRelativePath;
      if (webkitPath) {
        result.push({ file, relativePath: webkitPath });
      } else {
        result.push({ file, relativePath });
      }
    }
    return result;
  };

  // Upload a folder to cloud workspace
  const uploadFolderToCloudWorkspace = useCallback(async (
    fileList: FileList | File[] | null,
    workspaceId = selectedWorkspaceId,
  ) => {
    if (!fileList || fileList.length === 0) return;
    const isCloudGroup = isLikelyCloudGroupWorkspace(workspaceId);
    if (!isCloudGroup) return;

    const folderId = `folder-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const folderFiles = collectFilesFromFolder(fileList);

    setFolderUploads(prev => [{
      id: folderId,
      name: folderFiles.length > 0 ? folderFiles[0].relativePath.split('/')[0] : 'Unknown folder',
      progress: 0,
      status: 'uploading',
      totalFiles: folderFiles.length,
      completedFiles: 0,
    }, ...prev]);

    let completedCount = 0;
    let hasError = false;

    for (const { file, relativePath } of folderFiles) {
      if (hasError) break;

      const segments = relativePath.split('/').filter(Boolean);
      const logicalName = segments.pop() ?? file.name;
      const parentPath = segments.join('/');
      if (parentPath) {
        try {
          await ensureCloudFolderPath(workspaceId, parentPath);
        } catch (err) {
          hasError = true;
          const msg = err instanceof Error ? err.message : 'Failed to create folder structure';
          setFolderUploads(prev => prev.map(u => u.id === folderId ? { ...u, status: 'error', error: msg } : u));
          break;
        }
      }

      const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setWorkspaceUploads(prev => [{ id: uploadId, name: relativePath, progress: 0, status: 'uploading' }, ...prev]);
      let handle: UploadHandle;
      try {
        handle = uploadCloudFile(workspaceId, file, parentPath, (progress) => {
          // Update per-file progress within folder progress
          setFolderUploads(prev => prev.map(u =>
            u.id === folderId ? { ...u, progress: Math.floor(((completedCount + progress / 100) / u.totalFiles) * 100) } : u
          ));
        }, logicalName);
      } catch (err) {
        hasError = true;
        const msg = err instanceof Error ? err.message : 'Upload failed';
        setFolderUploads(prev => prev.map(u =>
          u.id === folderId ? { ...u, status: 'error', error: msg } : u
        ));
        setWorkspaceUploads(prev => prev.map(u =>
          u.id === uploadId ? { ...u, status: 'error', error: msg } : u
        ));
        break;
      }
      setWorkspaceUploads(prev => prev.map(u => u.id === uploadId ? { ...u, handle } : u));

      try {
        const result = await handle.promise;
        completedCount++;
        setFolderUploads(prev => prev.map(u =>
          u.id === folderId ? { ...u, completedFiles: completedCount, progress: Math.floor((completedCount / u.totalFiles) * 100) } : u
        ));
        setWorkspaceUploads(prev => prev.map(u =>
          u.id === uploadId ? { ...u, progress: 100, status: result.duplicate ? 'duplicate' : 'done' } : u
        ));
      } catch (err) {
        hasError = true;
        const msg = err instanceof Error ? err.message : 'Upload failed';
        const cancelled = /cancel/i.test(msg);
        setFolderUploads(prev => prev.map(u =>
          u.id === folderId ? { ...u, status: cancelled ? 'cancelled' : 'error', error: cancelled ? undefined : msg } : u
        ));
        setWorkspaceUploads(prev => prev.map(u =>
          u.id === uploadId ? { ...u, status: cancelled ? 'cancelled' : 'error', error: cancelled ? undefined : msg } : u
        ));
      }
    }

    setFolderUploads(prev => prev.map(u =>
      u.id === folderId ? { ...u, status: hasError ? 'error' : 'done', progress: 100, completedFiles: u.totalFiles } : u
    ));
    void loadWorkspaceItems(workspaceId);
  }, [selectedWorkspaceId, loadWorkspaceItems]);

  const handleFolderSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      e.target.value = '';
      void uploadFolderToCloudWorkspace(files);
    }
  };

  const handleDragEnter = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverWorkspace(true);
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Only deactivate if leaving the drop zone entirely
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      setIsDragOverWorkspace(false);
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDrop = async (e: DragEvent, workspaceId = selectedWorkspaceId) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverWorkspace(false);

    const isCloudGroup = isLikelyCloudGroupWorkspace(workspaceId);

    // For cloud groups, use HTML5 File API (dataTransfer.files) for native OS drops
    if (isCloudGroup) {
      setDragSource(null);
      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        await handleWorkspaceImport(files, true, workspaceId);
      }
      return;
    }

    // For local groups: in-app drags from My Files use a custom MIME payload.
    // Native OS drops are handled by the Tauri `onDragDropEvent` listener,
    // because `dataTransfer.files` / `File.path` is not reliable inside the webview.
    const pathsData = e.dataTransfer.getData(WORKSPACE_DRAG_MIME);
    setDragSource(null);
    if (!pathsData) return;

    const paths = parseWorkspaceDragPayload(pathsData);
    if (paths === null) {
      setWorkspaceError('The dragged items could not be read. Please try again.');
      return;
    }
    if (paths.length === 0) return;

    await importPathsToWorkspace(paths, true, workspaceId);
  };

  // Drag and drop from My Files to Workspace
  const handleMyFilesDragStart = (e: DragEvent, draggedPath: string) => {
    // Dragging a selected item imports the whole selection; dragging an
    // unselected item imports only that item.
    const pathsToDrag = resolveDragPaths(selectedFiles, draggedPath);

    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData(WORKSPACE_DRAG_MIME, JSON.stringify(pathsToDrag));
    setDragSource('my-files');
  };

  const handleMyFilesDragEnd = () => {
    setDragSource(null);
    setIsDragOverWorkspace(false);
  };

  const handleWorkspaceTabDragEnter = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const isMyFilesDrag = dragSource === 'my-files'
      || Array.from(e.dataTransfer.types).includes(WORKSPACE_DRAG_MIME);
    if (isMyFilesDrag) {
      setIsDragOverWorkspace(true);
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleWorkspaceTabDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      setIsDragOverWorkspace(false);
    }
  };

  const handleWorkspaceTabDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const isMyFilesDrag = dragSource === 'my-files'
      || Array.from(e.dataTransfer.types).includes(WORKSPACE_DRAG_MIME);
    if (isMyFilesDrag) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const isMyFilesActive = activeSection === 'my-files';
  const isWorkspaceActive = activeSection === 'workspace';

  // Build workspace tabs
  const personalWorkspace = workspaces.find(w => w.id === 'personal');
  const groupWorkspaces = workspaces.filter(w => w.id !== 'personal');

  return (
    <>
      <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-1.5">
              <FolderOpen className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">Files</h2>
              <p className="text-[11px] text-[#829087]">Browse and manage your files</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              aria-label="Refresh"
              title="Refresh directory"
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            <DisabledButton aria-label="Upload" title="Upload files will be available in Phase 4">
              <Upload className="w-5 h-5" aria-hidden="true" />
            </DisabledButton>
            <DisabledButton aria-label="New folder" title="Create new folder will be available in Phase 4">
              <Plus className="w-5 h-5" aria-hidden="true" />
            </DisabledButton>
            <DisabledButton aria-label="More options" title="More options will be available in Phase 4">
              <MoreVertical className="w-5 h-5" aria-hidden="true" />
            </DisabledButton>
          </div>
        </div>

        {/* Workspace Selector Tabs */}
        <div className="flex items-center gap-2 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0">
          <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1 ml-2 flex-1 min-w-0" role="tablist" aria-label="Workspaces">
            {/* Personal Workspace */}
            {personalWorkspace && (
              <SectionTab
                role="tab"
                label="Personal"
                icon={Home}
                isActive={activeSection === 'my-files' || (activeSection === 'workspace' && selectedWorkspaceId === 'personal')}
                onClick={() => {
                  if (activeSection === 'workspace' && selectedWorkspaceId === 'personal') {
                    setActiveSection('my-files');
                  } else {
                    setActiveSection('my-files');
                    handleWorkspaceSelect('personal');
                  }
                }}
                count={activeSection === 'my-files' ? totalCount : undefined}
              />
            )}
            
            {/* Group Workspaces */}
            {groupWorkspaces.map((ws) => (
              <SectionTab
                key={ws.id}
                role="tab"
                label={ws.name}
                icon={Users}
                isActive={activeSection === 'workspace' && selectedWorkspaceId === ws.id}
                onClick={() => {
                  setActiveSection('workspace');
                  handleWorkspaceSelect(ws.id);
                }}
                count={activeSection === 'workspace' && selectedWorkspaceId === ws.id ? workspaceItems.length : undefined}
                onDragEnter={handleWorkspaceTabDragEnter}
                onDragLeave={handleWorkspaceTabDragLeave}
                onDragOver={handleWorkspaceTabDragOver}
                onDrop={(e) => {
                  setActiveSection('workspace');
                  handleWorkspaceSelect(ws.id);
                  void handleDrop(e, ws.id);
                }}
              />
            ))}
            
            {/* Create Group Button */}
            <button
              type="button"
              onClick={() => setShowCreateGroupModal(true)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors"
              aria-label="Create new group workspace"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Group</span>
            </button>
          </div>
        </div>

        {/* Toolbar - only shown for My Files */}
        {isMyFilesActive && (
          <div className="flex items-center gap-4 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0 flex-wrap">
            {/* Breadcrumbs */}
            <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto" role="navigation" aria-label="File path">
              {breadcrumbs.map((crumb, i) => (
                <span key={crumb.path.join('/')} className="flex items-center gap-1.5">
                  {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#7d8d82] flex-shrink-0" />}
                  <button
                    onClick={() => handleNavigate(crumb.path)}
                    className={`px-2 py-1 rounded text-sm transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2 ${
                      i === breadcrumbs.length - 1
                        ? 'text-[#2e4037] font-medium'
                        : 'text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6]'
                    }`}
                    aria-current={i === breadcrumbs.length - 1 ? 'page' : undefined}
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </div>

            {/* Search */}
            <div className="relative flex-shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7d8d82]" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search files..."
                className="pl-9 pr-9 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#7d8d82] w-56 focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
              />
            </div>

            {/* View & Sort */}
            <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1">
              <button onClick={() => setViewMode('grid')} className={`p-2 rounded transition-colors ${viewMode === 'grid' ? 'bg-white text-[#496957] shadow-sm' : 'text-[#7d8d82] hover:text-[#2e4037]'}`} aria-label="Grid view" aria-pressed={viewMode === 'grid'}>
                <Grid className="w-4 h-4" aria-hidden="true" />
              </button>
              <button onClick={() => setViewMode('list')} className={`p-2 rounded transition-colors ${viewMode === 'list' ? 'bg-white text-[#496957] shadow-sm' : 'text-[#7d8d82] hover:text-[#2e4037]'}`} aria-label="List view" aria-pressed={viewMode === 'list'}>
                <List className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1">
              <Filter className="w-4 h-4 text-[#7d8d82] px-2" aria-hidden="true" />
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)} className="bg-transparent border-none outline-none text-sm text-[#2e4037] cursor-pointer" aria-label="Sort by">
                <option value="name">Name</option>
                <option value="size">Size</option>
                <option value="modified">Modified</option>
              </select>
              <button onClick={() => setSortAsc(!sortAsc)} className="p-1.5 rounded transition-colors text-[#7d8d82] hover:text-[#2e4037]" aria-label={sortAsc ? 'Sort descending' : 'Sort ascending'}>
                <ChevronDown className={`w-4 h-4 transition-transform ${sortAsc ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Workspace Toolbar */}
        {(activeSection === 'workspace' && selectedWorkspace) && (
          <div className="flex items-center gap-4 px-[17px_16px] py-3 border-b border-[#d7dfd6] bg-white flex-shrink-0 flex-wrap">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <span className="text-sm font-medium text-[#2e4037] ml-2">{selectedWorkspace.name}</span>
              <span className="text-[11px] text-[#829087] px-2 py-0.5 bg-[#e0dfa0]/20 rounded">
                {selectedWorkspace.workspace_type === 'personal' ? 'Personal' : 'Group'}
              </span>
            </div>
            {isLikelyCloudGroupWorkspace(selectedWorkspace.id) && (
              <Tooltip content="Upload folder (preserves directory structure)" position="top">
                <button
                  type="button"
                  onClick={handleFolderClick}
                  className="px-3 py-1.5 bg-white border border-[#d7dfd6] text-[#496957] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors flex items-center gap-1.5"
                  aria-label="Upload folder"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Upload Folder</span>
                </button>
              </Tooltip>
            )}
            <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1">
              <button onClick={() => setWorkspaceViewMode('grid')} className={`p-2 rounded transition-colors ${workspaceViewMode === 'grid' ? 'bg-white text-[#496957] shadow-sm' : 'text-[#7d8d82] hover:text-[#2e4037]'}`} aria-label="Grid view" aria-pressed={workspaceViewMode === 'grid'}>
                <Grid className="w-4 h-4" aria-hidden="true" />
              </button>
              <button onClick={() => setWorkspaceViewMode('list')} className={`p-2 rounded transition-colors ${workspaceViewMode === 'list' ? 'bg-white text-[#496957] shadow-sm' : 'text-[#7d8d82] hover:text-[#2e4037]'}`} aria-label="List view" aria-pressed={workspaceViewMode === 'list'}>
                <List className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg p-1">
              <Filter className="w-4 h-4 text-[#7d8d82] px-2" aria-hidden="true" />
              <select value={workspaceSortBy} onChange={(e) => setWorkspaceSortBy(e.target.value as SortBy)} className="bg-transparent border-none outline-none text-sm text-[#2e4037] cursor-pointer" aria-label="Sort by">
                <option value="name">Name</option>
                <option value="size">Size</option>
                <option value="modified">Modified</option>
              </select>
              <button onClick={() => setWorkspaceSortAsc(!workspaceSortAsc)} className="p-1.5 rounded transition-colors text-[#7d8d82] hover:text-[#2e4037]" aria-label={workspaceSortAsc ? 'Sort descending' : 'Sort ascending'}>
                <ChevronDown className={`w-4 h-4 transition-transform ${workspaceSortAsc ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* File List / Workspace Area */}
        <div className="flex-1 overflow-auto min-h-0">
          {activeSection === 'my-files' ? (
            // My Files content (home directory)
            <>
              {isLoading ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]">
                  <Loader2 className="w-8 h-8 text-[#496957] animate-spin mb-3" aria-hidden="true" />
                  <p className="text-[#829087]">Loading directory...</p>
                </div>
              ) : error ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]">
                  <AlertCircle className="w-12 h-12 text-[#b45454] mb-3" aria-hidden="true" />
                  <p className="text-[#829087]">Failed to load directory</p>
                  <p className="text-[12px] text-[#b45454] mt-1">{error}</p>
                  <button
                    onClick={handleRefresh}
                    className="mt-4 px-4 py-2 bg-[#496957] text-white rounded-lg hover:bg-[#3d5a4b] transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2"
                  >
                    Try Again
                  </button>
                </div>
              ) : filteredFiles.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-[#7d8d82]">
                  <FolderOpen className="w-12 h-12 text-[#d7dfd6] mb-3" />
                  {isSearchNoResults ? (
                    <>
                      <p className="text-[#829087]">No files found</p>
                      <p className="text-[12px]">No files match your search &ldquo;{searchQuery}&rdquo;</p>
                    </>
                  ) : isEmptyDirectory ? (
                    <>
                      <p className="text-[#829087]">No files yet</p>
                      <p className="text-[12px]">This folder is empty</p>
                    </>
                  ) : (
                    <>
                      <p className="text-[#829087]">No files found</p>
                      <p className="text-[12px]">Try adjusting your search or filter</p>
                    </>
                  )}
                </div>
              ) : (
                <>
                  {viewMode === 'grid' ? (
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                      {filteredFiles.map((file) => (
                        <FileCardGrid
                          key={file.id}
                          file={file}
                          selected={isSelected(file.id)}
                          onClick={() => handleFileClick(file)}
                          onSelect={() => toggleSelect(file.id)}
                          folderSize={folderSizes.get(file.path)}
                          onDragStart={(e) => handleMyFilesDragStart(e, file.path)}
                          onDragEnd={handleMyFilesDragEnd}
                          onKeyDown={(e) => handleFileKeyDown(e, file, false)}
                          onRename={() => openRenameModal(file, 'my-files')}
                          onMove={() => openMoveModal([file], 'my-files')}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-[#f5f6f2] border-b border-[#d7dfd6]">
                            <th className="w-10 p-3 text-left">
                              <label className="sr-only" htmlFor="select-all-files">{allSelected ? 'Deselect all' : 'Select all'} files</label>
                              <Tooltip content={allSelected ? 'Deselect all' : 'Select all'} position="top">
                                <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-[#496957]" />
                              </Tooltip>
                            </th>
                            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider cursor-pointer hover:text-[#2e4037]" onClick={() => { setSortBy('name'); setSortAsc(!sortAsc); }}>
                              Name <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                            </th>
                            <th className="px-3 py-3 text-right text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-32 cursor-pointer hover:text-[#2e4037]" onClick={() => { setSortBy('size'); setSortAsc(!sortAsc); }}>
                              Size <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                            </th>
                            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-40 cursor-pointer hover:text-[#2e4037]" onClick={() => { setSortBy('modified'); setSortAsc(!sortAsc); }}>
                              Modified <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                            </th>
                            <th className="w-10 p-3 text-right"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredFiles.map((file) => (
                            <FileRow
                              key={file.id}
                              file={file}
                              selected={isSelected(file.id)}
                              onClick={() => handleFileClick(file)}
                              onSelect={() => toggleSelect(file.id)}
                              folderSize={folderSizes.get(file.path)}
                              onDragStart={(e) => handleMyFilesDragStart(e, file.path)}
                              onDragEnd={handleMyFilesDragEnd}
                              onKeyDown={(e) => handleFileKeyDown(e, file, false)}
                              onRename={() => openRenameModal(file, 'my-files')}
                              onMove={() => openMoveModal([file], 'my-files')}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </>
          ) : (
            // Workspace content
            <div className="p-6">
              {workspaceError && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-3 rounded-lg border border-[#b45454]/30 bg-[#b45454]/5 px-4 py-3"
                >
                  <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="flex-1 text-sm text-[#7a3030] break-words">{workspaceError}</p>
                  <button
                    type="button"
                    onClick={() => setWorkspaceError(null)}
                    className="p-1 rounded text-[#7a3030] hover:bg-[#b45454]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b45454]"
                    aria-label="Dismiss workspace error"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
              {isImporting && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-4 flex items-center gap-3 rounded-lg border border-[#496957]/20 bg-[#496957]/5 px-4 py-3"
                >
                  <Loader2 className="w-5 h-5 text-[#496957] animate-spin flex-shrink-0" aria-hidden="true" />
                  <p className="text-sm text-[#496957]">Importing files into Workspace…</p>
                </div>
              )}
              {isWorkspaceEmpty ? (
                <WorkspaceEmptyState
                  onUploadClick={handleUploadClick}
                  isDragOverWorkspace={isDragOverWorkspace}
                  onDragEnter={handleDragEnter}
                  onDragLeave={handleDragLeave}
                  onDragOver={handleDragOver}
                  onDrop={handleDrop}
                />
              ) : (
                <>
                  {/* Workspace Items */}
                  {workspaceViewMode === 'grid' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                      {filteredWorkspaceItems.map((item) => (
                        <WorkspaceItemCard
                          key={item.id}
                          item={item}
                          selected={isWorkspaceSelected(item.id)}
                          onClick={() => handleWorkspaceFileClick(item)}
                          onSelect={() => toggleWorkspaceSelect(item.id)}
                          onRemove={(e) => { e.stopPropagation(); void removeWorkspaceItem(item.id); }}
                          onKeyDown={(e) => handleFileKeyDown(e, item, true)}
                          onRename={() => openRenameModal(item, 'workspace')}
                          onMove={() => openMoveModal([item], 'workspace')}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr className="bg-[#f5f6f2] border-b border-[#d7dfd6]">
                            <th className="w-10 p-3 text-left">
                              <label className="sr-only" htmlFor="select-all-workspace">{allWorkspaceSelected ? 'Deselect all' : 'Select all'} items</label>
                              <Tooltip content={allWorkspaceSelected ? 'Deselect all' : 'Select all'} position="top">
                                <input type="checkbox" checked={allWorkspaceSelected} onChange={toggleWorkspaceSelectAll} className="w-4 h-4 accent-[#496957]" />
                              </Tooltip>
                            </th>
                            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider cursor-pointer hover:text-[#2e4037]" onClick={() => { setWorkspaceSortBy('name'); setWorkspaceSortAsc(!workspaceSortAsc); }}>
                              Name <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                            </th>
                            <th className="px-3 py-3 text-right text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-32 cursor-pointer hover:text-[#2e4037]" onClick={() => { setWorkspaceSortBy('size'); setWorkspaceSortAsc(!workspaceSortAsc); }}>
                              Size <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                            </th>
                            <th className="px-3 py-3 text-left text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider w-40 cursor-pointer hover:text-[#2e4037]" onClick={() => { setWorkspaceSortBy('modified'); setWorkspaceSortAsc(!workspaceSortAsc); }}>
                              Modified <ChevronDown className="w-3.5 h-3.5 inline ml-1" />
                            </th>
                            <th className="w-10 p-3 text-right"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredWorkspaceItems.map((item) => (
                            <WorkspaceItemRow
                              key={item.id}
                              item={item}
                              selected={isWorkspaceSelected(item.id)}
                              onClick={() => handleWorkspaceFileClick(item)}
                              onSelect={() => toggleWorkspaceSelect(item.id)}
                              onRemove={(e) => { e.stopPropagation(); void removeWorkspaceItem(item.id); }}
                              onKeyDown={(e) => handleFileKeyDown(e, item, true)}
                              onRename={() => openRenameModal(item, 'workspace')}
                              onMove={() => openMoveModal([item], 'workspace')}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Drop Zone - always visible at bottom when not empty */}
                  <div className="mt-6">
                    <WorkspaceDropZone
                      isDragActive={isDragOverWorkspace}
                      isDragFromMyFiles={dragSource === 'my-files'}
                      onDragEnter={handleDragEnter}
                      onDragLeave={handleDragLeave}
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                      onClick={handleUploadClick}
                    />
                  </div>
                </>
              )}

              {/* Cloud inputs and progress must be mounted even when the workspace is empty. */}
              <input
                ref={cloudFileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleCloudFileSelect}
              />
              <input
                ref={setCloudFolderInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleFolderSelect}
              />

              {workspaceUploads.length > 0 && (
                <div className="mb-4 p-4 border border-[#d7dfd6] bg-[#f8faf7] rounded-xl space-y-2">
                  {workspaceUploads.slice(0, 5).map((u) => (
                    <div key={u.id} className="flex items-center gap-3 text-xs">
                      <span className="flex-1 truncate text-[#2e4037]">{u.name}</span>
                      {u.status === 'uploading' && (
                        <>
                          <div className="w-32 h-1.5 bg-[#d7dfd6] rounded-full overflow-hidden"><div className="h-full bg-[#496957]" style={{ width: `${u.progress}%` }} /></div>
                          <span className="text-[#829087] w-10">{u.progress}%</span>
                          <button onClick={() => handleCancelWorkspaceUpload(u.id)} className="text-[#b45454] hover:underline">Cancel</button>
                        </>
                      )}
                      {u.status === 'done' && <span className="text-[#496957]">Uploaded</span>}
                      {u.status === 'duplicate' && <span className="text-[#829087]">Duplicate (skipped)</span>}
                      {u.status === 'cancelled' && <span className="text-[#829087]">Cancelled</span>}
                      {u.status === 'error' && <span className="text-[#b45454] truncate max-w-[200px]" title={u.error}>{u.error || 'Failed'}</span>}
                    </div>
                  ))}
                </div>
              )}

              {folderUploads.length > 0 && (
                <div className="mt-4 p-4 border border-[#d7dfd6] bg-[#f8faf7] rounded-xl space-y-2">
                  {folderUploads.slice(0, 3).map((u) => (
                    <div key={u.id} className="flex items-center gap-3 text-xs">
                      <span className="flex-1 truncate text-[#2e4037]">{u.name} ({u.completedFiles}/{u.totalFiles})</span>
                      {u.status === 'uploading' && (
                        <>
                          <div className="w-32 h-1.5 bg-[#d7dfd6] rounded-full overflow-hidden"><div className="h-full bg-[#496957]" style={{ width: `${u.progress}%` }} /></div>
                          <span className="text-[#829087] w-10">{u.progress}%</span>
                        </>
                      )}
                      {u.status === 'done' && <span className="text-[#496957]">Uploaded</span>}
                      {u.status === 'error' && <span className="text-[#b45454] truncate max-w-[200px]" title={u.error}>{u.error || 'Failed'}</span>}
                      {u.status === 'cancelled' && <span className="text-[#829087]">Cancelled</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Load More Button - My Files only */}
        {isMyFilesActive && truncated && (
          <div className="flex justify-center p-4 border-t border-[#d7dfd6] bg-white">
            <button
              onClick={() => loadDirectory(currentPath, offset + limit)}
              disabled={isLoading}
              className="px-6 py-2 bg-[#496957] text-white rounded-lg hover:bg-[#3d5a4b] transition-colors text-sm disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957] focus-visible:ring-offset-2"
            >
              Load {limit} more ({totalCount} total)
            </button>
          </div>
        )}

        {/* Selection Bar - My Files */}
        {isMyFilesActive && anySelected && (
          <div className="flex items-center justify-between px-[17px_16px] py-3 bg-[#496957]/5 border-t border-[#496957]/20 flex-shrink-0">
            <span className="text-sm text-[#496957] font-medium">{selectedFiles.size} item(s) selected</span>
            <div className="flex items-center gap-2">
              <DisabledButton title="Copy selected items will be available in Phase 4">
                <Copy className="w-3.5 h-3.5 inline mr-1" /> Copy
              </DisabledButton>
              <DisabledButton title="Download selected items will be available in Phase 4">
                <Download className="w-3.5 h-3.5 inline mr-1" /> Download
              </DisabledButton>
              <DisabledButton title="Delete selected items will be available in Phase 4">
                <Trash2 className="w-3.5 h-3.5 inline mr-1" /> Delete
              </DisabledButton>
            </div>
          </div>
        )}

        {/* Selection Bar - Workspace */}
        {isWorkspaceActive && anyWorkspaceSelected && (
          <div className="flex items-center justify-between px-6 py-3 bg-[#496957]/5 border-t border-[#496957]/20 flex-shrink-0">
            <span className="text-sm text-[#496957] font-medium">{selectedWorkspaceItems.size} item(s) selected</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { void removeSelectedWorkspaceItems(); }}
                className="px-3 py-1.5 bg-[#b45454] text-white text-sm rounded-lg hover:bg-[#9a4545] transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b45454] focus-visible:ring-offset-2"
                aria-label="Remove selected items from workspace"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
              <DisabledButton title="Share with AuraOS will be available in Phase 4">
                <Copy className="w-3.5 h-3.5 inline mr-1" /> Share
              </DisabledButton>
            </div>
          </div>
        )}
      </div>
    </PageTransition>

    {/* Rename Modal */}
    {renameState.isOpen && renameState.file && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
        onClick={closeRenameModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-modal-title"
      >
        <div
          className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6"
          onClick={e => e.stopPropagation()}
        >
          <h2 id="rename-modal-title" className="text-lg font-semibold text-[#2e4037] mb-4">Rename</h2>
          <p className="text-sm text-[#7d8d82] mb-4">Enter a new name for <strong className="text-[#2e4037]">{renameState.file.name}</strong></p>
          
          <input
            type="text"
            value={renameState.newName}
            onChange={e => setRenameState(prev => ({ ...prev, newName: e.target.value, error: null }))}
            onKeyDown={e => { if (e.key === 'Enter') handleRenameSubmit(); if (e.key === 'Escape') closeRenameModal(); }}
            autoFocus
            className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20 mb-3"
            placeholder="New filename"
          />
          
          {renameState.error && (
            <p className="text-sm text-[#b45454] mb-3" role="alert">{renameState.error}</p>
          )}
          
          <div className="flex justify-end gap-2">
            <button
              onClick={closeRenameModal}
              disabled={renameState.isProcessing}
              className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleRenameSubmit}
              disabled={renameState.isProcessing || !renameState.newName.trim() || renameState.newName === renameState.file.name}
              className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {renameState.isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 inline mr-1 animate-spin" />
                  Renaming...
                </>
              ) : (
                'Rename'
              )}
            </button>
          </div>
        </div>
      </div>
    )}

    {/* Move Modal */}
    {moveState.isOpen && moveState.files.length > 0 && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
        onClick={closeMoveModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-modal-title"
      >
        <div
          className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6"
          onClick={e => e.stopPropagation()}
        >
          <h2 id="move-modal-title" className="text-lg font-semibold text-[#2e4037] mb-4">Move {moveState.files.length} item{moveState.files.length !== 1 ? 's' : ''}</h2>
          <p className="text-sm text-[#7d8d82] mb-4">Enter the destination folder path (relative to home directory)</p>
          
          <input
            type="text"
            value={moveState.destinationPath}
            onChange={e => setMoveState(prev => ({ ...prev, destinationPath: e.target.value, error: null }))}
            onKeyDown={e => { if (e.key === 'Enter') handleMoveSubmit(); if (e.key === 'Escape') closeMoveModal(); }}
            autoFocus
            className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20 mb-3"
            placeholder="e.g. Documents, Pictures, .auraos/workspace"
          />
          
          <p className="text-[11px] text-[#829087] mb-3">
            Examples: <code className="bg-[#f5f6f2] px-1.5 py-0.5 rounded text-[#496957]">Documents</code>, <code className="bg-[#f5f6f2] px-1.5 py-0.5 rounded text-[#496957]">Pictures/My Photos</code>, <code className="bg-[#f5f6f2] px-1.5 py-0.5 rounded text-[#496957]">.auraos/workspace</code>
          </p>
          
          {moveState.error && (
            <p className="text-sm text-[#b45454] mb-3" role="alert">{moveState.error}</p>
          )}
          
          <div className="flex justify-end gap-2">
            <button
              onClick={closeMoveModal}
              disabled={moveState.isProcessing}
              className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={handleMoveSubmit}
              disabled={moveState.isProcessing || !moveState.destinationPath.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {moveState.isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 inline mr-1 animate-spin" />
                  Moving...
                </>
              ) : (
                'Move'
              )}
            </button>
          </div>
        </div>
      </div>
    )}

    {/* Create Group Modal */}
    {showCreateGroupModal && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={() => setShowCreateGroupModal(false)} role="dialog" aria-modal="true" aria-labelledby="create-group-modal-title">
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6" onClick={e => e.stopPropagation()}>
          <h2 id="create-group-modal-title" className="text-lg font-semibold text-[#2e4037] mb-4">Create Group Workspace</h2>
          <p className="text-sm text-[#7d8d82] mb-4">Create a new shared workspace for collaboration.</p>
          
          <div className="space-y-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-[#2e4037] mb-1">Group Name</label>
              <input
                type="text"
                value={newGroupName}
                onChange={e => setNewGroupName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleCreateGroup(); if (e.key === 'Escape') setShowCreateGroupModal(false); }}
                autoFocus
                className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                placeholder="Enter group name"
                maxLength={50}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#2e4037] mb-1">Description (optional)</label>
              <textarea
                value={newGroupDescription}
                onChange={e => setNewGroupDescription(e.target.value)}
                className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20 min-h-[80px] resize-y"
                placeholder="Describe the purpose of this group..."
                maxLength={500}
              />
            </div>
          </div>
          
          {createGroupError && (
            <p className="text-sm text-[#b45454] mb-4" role="alert">{createGroupError}</p>
          )}
          
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowCreateGroupModal(false)}
              className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleCreateGroup}
              disabled={!newGroupName.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Create Group
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}