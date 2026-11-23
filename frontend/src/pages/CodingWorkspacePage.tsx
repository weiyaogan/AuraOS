import { PageTransition } from '../components/PageTransition';
import {
  AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Code, Edit2, Eye,
  File, FolderOpen, FolderPlus, Info, Plus, RefreshCw, Save, Search, Trash2, X
} from 'lucide-react';
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { open as openFolderDialog } from '@tauri-apps/plugin-dialog';
import { Compartment, EditorState, Transaction, type Extension } from '@codemirror/state';
import {
  EditorView, crosshairCursor, drawSelection, dropCursor, highlightActiveLine,
  highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers,
  rectangularSelection
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  bracketMatching, foldGutter, indentOnInput, indentUnit
} from '@codemirror/language';
import {
  highlightSelectionMatches, openSearchPanel, search, searchKeymap
} from '@codemirror/search';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';
import { Tooltip } from '../components/Tooltip';
import TerminalView from '../components/TerminalView';
import {
  completeActivity, failActivity, recordFileOperation, startActivity
} from '../services/activityHistory';
import { useCurrentUser } from '../context/AuthContext';

// ---------------------------------------------------------------------------
// Backend contract (backend/src/project_files.rs)
// ---------------------------------------------------------------------------

interface ProjectFileEntry {
  name: string;
  relativePath: string;
  isDir: boolean;
  isFile: boolean;
  isSymlink: boolean;
  size: number;
  modified: number | null;
  extension: string | null;
}

interface ProjectDirListing {
  relativePath: string;
  entries: ProjectFileEntry[];
  truncated: boolean;
}

interface ProjectFileContent {
  relativePath: string;
  content: string;
  size: number;
  modified: number | null;
}

interface ProjectWriteResult {
  relativePath: string;
  bytesWritten: number;
  modified: number | null;
}

interface ProjectStat {
  relativePath: string;
  isDir: boolean;
  isFile: boolean;
  isSymlink: boolean;
  size: number;
  modified: number | null;
}

async function projectReadDir(projectRoot: string, relativePath: string): Promise<ProjectDirListing> {
  return invoke<ProjectDirListing>('project_read_dir', { projectRoot, relativePath });
}

async function projectReadFile(projectRoot: string, relativePath: string): Promise<ProjectFileContent> {
  return invoke<ProjectFileContent>('project_read_file', { projectRoot, relativePath });
}

async function projectWriteFile(
  projectRoot: string,
  relativePath: string,
  content: string,
): Promise<ProjectWriteResult> {
  return invoke<ProjectWriteResult>('project_write_file', { projectRoot, relativePath, content });
}

async function projectCreateFile(projectRoot: string, relativePath: string): Promise<void> {
  await invoke('project_create_file', { projectRoot, relativePath });
}

async function projectCreateDir(projectRoot: string, relativePath: string): Promise<void> {
  await invoke('project_create_dir', { projectRoot, relativePath });
}

async function projectRename(
  projectRoot: string,
  relativePath: string,
  newRelativePath: string,
): Promise<void> {
  await invoke('project_rename', { projectRoot, relativePath, newRelativePath });
}

async function projectDelete(projectRoot: string, relativePath: string): Promise<void> {
  await invoke('project_delete', { projectRoot, relativePath });
}

async function projectStat(projectRoot: string, relativePath: string): Promise<ProjectStat> {
  return invoke<ProjectStat>('project_stat', { projectRoot, relativePath });
}

// ---------------------------------------------------------------------------
// Local models and helpers
// ---------------------------------------------------------------------------

type LanguageId =
  | 'auto' | 'plaintext' | 'javascript' | 'typescript' | 'tsx'
  | 'python' | 'rust' | 'css' | 'html' | 'json';

interface OpenFileTab {
  id: string;
  name: string;
  relativePath: string;
  content: string;
  originalContent: string;
  originalSize: number;
  originalModified: number | null;
  isDirty: boolean;
  isLoading: boolean;
  loadError: string | null;
  languageMode: LanguageId;
}

interface ContextMenuState {
  x: number;
  y: number;
  path: string;
  entry: ProjectFileEntry;
}

const LANGUAGE_OPTIONS: Array<{ id: LanguageId; label: string }> = [
  { id: 'auto', label: 'Auto detect' },
  { id: 'plaintext', label: 'Plain text' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'tsx', label: 'JSX / TSX' },
  { id: 'python', label: 'Python' },
  { id: 'rust', label: 'Rust' },
  { id: 'css', label: 'CSS' },
  { id: 'html', label: 'HTML' },
  { id: 'json', label: 'JSON' },
];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readStoredNumber(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function joinRelative(parent: string, name: string): string {
  if (!parent) return name;
  return `${parent.replace(/\/+$/, '')}/${name}`;
}

function parentRelative(relativePath: string): string {
  const index = relativePath.lastIndexOf('/');
  return index < 0 ? '' : relativePath.slice(0, index);
}

function baseName(relativePath: string): string {
  const index = relativePath.lastIndexOf('/');
  return index < 0 ? relativePath : relativePath.slice(index + 1);
}

function nativeBaseName(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : 'Project';
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function makeTabId(): string {
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function detectLanguageId(name: string): LanguageId {
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  switch (extension) {
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'cjs':
      return 'javascript';
    case 'ts':
      return 'typescript';
    case 'tsx':
      return 'tsx';
    case 'py':
    case 'pyw':
      return 'python';
    case 'rs':
      return 'rust';
    case 'css':
      return 'css';
    case 'html':
    case 'htm':
      return 'html';
    case 'json':
    case 'jsonc':
      return 'json';
    default:
      return 'plaintext';
  }
}

function languageExtension(id: LanguageId, name: string): Extension {
  switch (id) {
    case 'auto':
      return languageExtension(detectLanguageId(name), name);
    case 'javascript':
      return javascript();
    case 'typescript':
      return javascript({ typescript: true });
    case 'tsx':
      return javascript({ typescript: true, jsx: true });
    case 'python':
      return python();
    case 'rust':
      return rust();
    case 'css':
      return css();
    case 'html':
      return html();
    case 'json':
      return json();
    case 'plaintext':
    default:
      return [];
  }
}

function entryIcon(entry: ProjectFileEntry): React.ReactNode {
  if (entry.isSymlink) return <AlertCircle className="w-4 h-4 text-[#b45454]" aria-hidden="true" />;
  if (entry.isDir) return <FolderOpen className="w-4 h-4 text-[#bdbd5f]" aria-hidden="true" />;
  const extension = entry.extension ?? '';
  if (['ts', 'tsx', 'js', 'jsx', 'rs', 'py', 'go', 'java', 'c', 'cpp', 'cs', 'php', 'rb'].includes(extension)) {
    return <Code className="w-4 h-4 text-[#496957]" aria-hidden="true" />;
  }
  if (['json', 'jsonc', 'yaml', 'yml', 'toml'].includes(extension)) {
    return <File className="w-4 h-4 text-[#6f7f9e]" aria-hidden="true" />;
  }
  return <File className="w-4 h-4 text-[#7d8d82]" aria-hidden="true" />;
}

// ---------------------------------------------------------------------------
// CodeMirror editor
// ---------------------------------------------------------------------------

interface CodeEditorHandle {
  focus: () => void;
  openFind: () => void;
  openReplace: () => void;
}

interface CodeEditorProps {
  tab: OpenFileTab | null;
  onChange: (content: string) => void;
  onSave: () => void;
  onCursorChange: (line: number, column: number) => void;
}

const CodeEditor = React.forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  { tab, onChange, onSave, onCursorChange },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const activeTabIdRef = useRef<string | null>(null);
  const tabStatesRef = useRef(new Map<string, EditorState>());
  const externalUpdateRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const onCursorRef = useRef(onCursorChange);
  const languageCompartment = useMemo(() => new Compartment(), []);
  const readOnlyCompartment = useMemo(() => new Compartment(), []);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { onSaveRef.current = onSave; }, [onSave]);
  useEffect(() => { onCursorRef.current = onCursorChange; }, [onCursorChange]);

  const extensions = useMemo<Extension[]>(() => [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    foldGutter(),
    drawSelection(),
    dropCursor(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    highlightSelectionMatches(),
    indentOnInput(),
    indentUnit.of('  '),
    bracketMatching(),
    search({ top: true }),
    EditorState.allowMultipleSelections.of(true),
    EditorView.lineWrapping,
    oneDark,
    EditorView.theme({
      '&': { height: '100%', backgroundColor: '#1e1e20', color: '#e1e1e3', fontSize: '13px' },
      '.cm-editor': { height: '100%' },
      '.cm-scroller': {
        fontFamily: '"JetBrains Mono", "Fira Code", "Consolas", "Menlo", monospace',
        lineHeight: '1.6',
        overflow: 'auto',
      },
      '.cm-content': { caretColor: '#8fc3a4', padding: '8px 0' },
      '.cm-gutters': {
        backgroundColor: '#25252e',
        color: '#829087',
        borderRight: '1px solid #3a3d43',
        minWidth: '48px',
      },
      '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,0.05)' },
      '.cm-activeLineGutter': { backgroundColor: 'rgba(255,255,255,0.08)' },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
        backgroundColor: 'rgba(73,105,87,0.45)',
      },
      '.cm-panels': { backgroundColor: '#25252e', color: '#e1e1e3' },
      '.cm-panel input, .cm-panel button': { fontSize: '12px' },
    }, { dark: true }),
    keymap.of([
      {
        key: 'Mod-s',
        preventDefault: true,
        run: () => {
          onSaveRef.current();
          return true;
        },
      },
      ...searchKeymap,
      ...historyKeymap,
      ...defaultKeymap,
      indentWithTab,
    ]),
    languageCompartment.of([]),
    readOnlyCompartment.of(EditorState.readOnly.of(false)),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const tabId = activeTabIdRef.current;
        if (tabId) tabStatesRef.current.set(tabId, update.state);
        if (!externalUpdateRef.current) {
          onChangeRef.current(update.state.doc.toString());
        }
      }
      if (update.docChanged || update.selectionSet) {
        const head = update.state.selection.main.head;
        const line = update.state.doc.lineAt(head);
        onCursorRef.current(line.number, head - line.from + 1);
      }
    }),
  ], [languageCompartment, readOnlyCompartment]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const view = new EditorView({
      state: EditorState.create({ doc: '', extensions }),
      parent: host,
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [extensions]);

  // Swap document state when a different tab becomes active. Per-tab state
  // preserves undo history and cursor position.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const nextId = tab?.id ?? null;
    if (nextId === activeTabIdRef.current) return;

    const previousId = activeTabIdRef.current;
    if (previousId) tabStatesRef.current.set(previousId, view.state);
    activeTabIdRef.current = nextId;

    const cached = nextId ? tabStatesRef.current.get(nextId) : undefined;
    view.setState(
      cached ?? EditorState.create({ doc: tab?.content ?? '', extensions }),
    );
  }, [tab?.id, extensions]);

  // Apply content that changed outside the editor (open, project switch).
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !tab) return;
    if (view.state.doc.toString() === tab.content) return;
    externalUpdateRef.current = true;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: tab.content },
      annotations: Transaction.addToHistory.of(false),
    });
    externalUpdateRef.current = false;
    tabStatesRef.current.set(tab.id, view.state);
  }, [tab?.id, tab?.content]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        languageCompartment.reconfigure(
          languageExtension(tab?.languageMode ?? 'auto', tab?.name ?? ''),
        ),
        readOnlyCompartment.reconfigure(EditorState.readOnly.of(Boolean(tab?.loadError))),
      ],
    });
  }, [tab?.id, tab?.languageMode, tab?.name, tab?.loadError, languageCompartment, readOnlyCompartment]);

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    openFind: () => {
      const view = viewRef.current;
      if (view) openSearchPanel(view);
    },
    openReplace: () => {
      const view = viewRef.current;
      // The CodeMirror search panel includes both find and replace fields.
      if (view) openSearchPanel(view);
    },
  }), []);

  return <div ref={hostRef} className="h-full w-full overflow-hidden" aria-label="Code editor" />;
});

// ---------------------------------------------------------------------------
// Explorer tree
// ---------------------------------------------------------------------------

interface TreeNodeProps {
  entry: ProjectFileEntry;
  relativePath: string;
  depth: number;
  childrenByPath: Record<string, ProjectFileEntry[]>;
  expandedPaths: Set<string>;
  loadingPaths: Set<string>;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  onOpen: (path: string, name: string) => void;
  onToggle: (path: string) => void;
  onContextMenu: (event: React.MouseEvent<HTMLDivElement>, path: string, entry: ProjectFileEntry) => void;
}

const TreeNode = React.memo(function TreeNode({
  entry, relativePath, depth, childrenByPath, expandedPaths, loadingPaths,
  selectedPath, onSelect, onOpen, onToggle, onContextMenu,
}: TreeNodeProps) {
  const isFolder = entry.isDir;
  const isExpanded = expandedPaths.has(relativePath);
  const isLoading = loadingPaths.has(relativePath);
  const isSelected = selectedPath === relativePath;
  const children = childrenByPath[relativePath];

  return (
    <>
      <div
        role="treeitem"
        aria-level={depth + 2}
        aria-selected={isSelected}
        aria-expanded={isFolder ? isExpanded : undefined}
        tabIndex={0}
        className={`group flex items-center gap-1 py-1 pr-2 rounded text-[13px] cursor-pointer select-none outline-none focus-visible:ring-1 focus-visible:ring-[#496957] ${
          isSelected ? 'bg-[#496957]/10 text-[#496957]' : 'text-[#2e4037] hover:bg-[#f5f6f2]'
        }`}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        onClick={() => onSelect(relativePath)}
        onDoubleClick={() => {
          if (entry.isSymlink) {
            onOpen(relativePath, entry.name);
          } else if (isFolder) {
            onToggle(relativePath);
          } else {
            onOpen(relativePath, entry.name);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (isFolder) onToggle(relativePath);
            else onOpen(relativePath, entry.name);
          }
        }}
        onContextMenu={(event) => onContextMenu(event, relativePath, entry)}
        title={entry.isSymlink ? 'Symbolic links cannot be opened for safety' : relativePath}
      >
        {isFolder ? (
          <button
            type="button"
            className="w-4 h-4 flex items-center justify-center text-[#7d8d82] hover:text-[#496957]"
            aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
            onClick={(event) => {
              event.stopPropagation();
              onToggle(relativePath);
            }}
          >
            <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-90' : ''}`} aria-hidden="true" />
          </button>
        ) : (
          <span className="w-4 flex-shrink-0" />
        )}
        <span className="w-5 flex items-center justify-center flex-shrink-0">{entryIcon(entry)}</span>
        <span className="flex-1 min-w-0 truncate">{entry.name}</span>
        {isLoading && <RefreshCw className="w-3 h-3 animate-spin text-[#829087]" aria-hidden="true" />}
        {!isFolder && !isFileHidden(entry) && (
          <span className="text-[10px] font-mono text-[#829087]">{formatBytes(entry.size)}</span>
        )}
      </div>
      {isFolder && isExpanded && (
        <div>
          {isLoading && !children && (
            <div className="py-1 text-[11px] text-[#829087]" style={{ paddingLeft: `${30 + depth * 14}px` }}>Loading…</div>
          )}
          {children?.map((child) => (
            <TreeNode
              key={child.relativePath}
              entry={child}
              relativePath={child.relativePath}
              depth={depth + 1}
              childrenByPath={childrenByPath}
              expandedPaths={expandedPaths}
              loadingPaths={loadingPaths}
              selectedPath={selectedPath}
              onSelect={onSelect}
              onOpen={onOpen}
              onToggle={onToggle}
              onContextMenu={onContextMenu}
            />
          ))}
          {children && children.length === 0 && !isLoading && (
            <div className="py-1 text-[11px] text-[#829087]" style={{ paddingLeft: `${30 + depth * 14}px` }}>Empty folder</div>
          )}
        </div>
      )}
    </>
  );
});

function isFileHidden(entry: ProjectFileEntry): boolean {
  return entry.isSymlink;
}

// ---------------------------------------------------------------------------
// Coding workspace page
// ---------------------------------------------------------------------------

export function CodingWorkspacePage() {
  const user = useCurrentUser();
  const userId = user?.uid ?? null;

  const [projectRoot, setProjectRoot] = useState('');
  const [projectName, setProjectName] = useState('');
  const [childrenByPath, setChildrenByPath] = useState<Record<string, ProjectFileEntry[]>>({});
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set(['']));
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(() => new Set());
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [openTabs, setOpenTabs] = useState<OpenFileTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });

  const [explorerWidth, setExplorerWidth] = useState(() => readStoredNumber('auraos.codingWorkspace.explorerWidth', 260));
  const [terminalHeight, setTerminalHeight] = useState(() => readStoredNumber('auraos.codingWorkspace.terminalHeight', 200));
  const [explorerCollapsed, setExplorerCollapsed] = useState(false);
  const [terminalCollapsed, setTerminalCollapsed] = useState(false);
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [renameState, setRenameState] = useState<{ path: string; name: string } | null>(null);
  const [deleteState, setDeleteState] = useState<{ path: string; name: string; isFolder: boolean } | null>(null);
  const [createState, setCreateState] = useState<{ parentPath: string; isFolder: boolean; name: string } | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [terminalSession, setTerminalSession] = useState<{ sessionId: string; shellName: string; cwd: string } | null>(null);

  const openTabsRef = useRef(openTabs);
  const editorRef = useRef<CodeEditorHandle>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);
  const pendingOpensRef = useRef(new Set<string>());
  const savingTabsRef = useRef(new Set<string>());

  useEffect(() => { openTabsRef.current = openTabs; }, [openTabs]);

  const explorerMin = 180;
  const explorerMax = Math.max(explorerMin, Math.min(480, Math.floor(viewport.width * 0.35)));
  const terminalMin = 140;
  const terminalMax = Math.max(terminalMin, Math.min(420, Math.floor(viewport.height * 0.5)));
  const explorerSize = clamp(explorerWidth, explorerMin, explorerMax);
  const terminalSize = clamp(terminalHeight, terminalMin, terminalMax);

  const showError = useCallback((message: string) => {
    setError(message);
    setSuccess(null);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setError(null), 4500);
  }, []);

  const showSuccess = useCallback((message: string) => {
    setSuccess(message);
    setError(null);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setSuccess(null), 2500);
  }, []);

  const audit = useCallback((
    title: string,
    description: string,
    succeeded: boolean,
    detail: Record<string, unknown>,
    failure?: string,
  ) => {
    const record = startActivity(userId, {
      title: succeeded ? title : `Failed: ${title}`,
      description,
      status: 'completed',
      source: 'user_action',
      sourceDetails: { area: 'coding_workspace', ...detail },
    });
    if (succeeded) completeActivity(userId, record.id, description);
    else failActivity(userId, record.id, failure ?? description);
  }, [userId]);

  // Restore persisted workspace and panel preferences.
  useEffect(() => {
    try {
      const workspaceRaw = localStorage.getItem('auraos.codingWorkspace');
      if (workspaceRaw) {
        const parsed = JSON.parse(workspaceRaw) as { projectRoot?: string; projectName?: string };
        if (parsed.projectRoot) {
          setProjectRoot(parsed.projectRoot);
          setProjectName(parsed.projectName ?? nativeBaseName(parsed.projectRoot));
        }
      }
      const panelsRaw = localStorage.getItem('auraos.codingWorkspace.panels');
      if (panelsRaw) {
        const parsed = JSON.parse(panelsRaw) as { explorerCollapsed?: boolean; terminalCollapsed?: boolean };
        if (typeof parsed.explorerCollapsed === 'boolean') setExplorerCollapsed(parsed.explorerCollapsed);
        if (typeof parsed.terminalCollapsed === 'boolean') setTerminalCollapsed(parsed.terminalCollapsed);
      }
    } catch {
      // Ignore malformed local preferences.
    }
  }, []);

  useEffect(() => {
    const handleResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    localStorage.setItem('auraos.codingWorkspace', JSON.stringify({ projectRoot, projectName }));
  }, [projectRoot, projectName]);

  useEffect(() => {
    localStorage.setItem('auraos.codingWorkspace.panels', JSON.stringify({ explorerCollapsed, terminalCollapsed }));
  }, [explorerCollapsed, terminalCollapsed]);

  useEffect(() => {
    localStorage.setItem('auraos.codingWorkspace.explorerWidth', String(explorerSize));
  }, [explorerSize]);

  useEffect(() => {
    localStorage.setItem('auraos.codingWorkspace.terminalHeight', String(terminalSize));
  }, [terminalSize]);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    resizeCleanupRef.current?.();
  }, []);

  const loadDirectory = useCallback(async (
    root: string,
    directoryPath: string,
    options?: { keepCollapsed?: boolean; silent?: boolean },
  ) => {
    if (!root) return;
    setLoadingPaths((prev) => new Set(prev).add(directoryPath));
    try {
      const listing = await projectReadDir(root, directoryPath);
      setChildrenByPath((prev) => ({ ...prev, [listing.relativePath]: listing.entries }));
      if (!options?.keepCollapsed) {
        setExpandedPaths((prev) => new Set(prev).add(directoryPath));
      }
      if (listing.truncated && !options?.silent) {
        showError(`Showing only the first ${listing.entries.length} entries in ${directoryPath || 'the project root'}.`);
      }
    } catch (err) {
      if (!options?.silent) showError(errorMessage(err));
    } finally {
      setLoadingPaths((prev) => {
        const next = new Set(prev);
        next.delete(directoryPath);
        return next;
      });
    }
  }, [showError]);

  useEffect(() => {
    if (!projectRoot) return;
    void loadDirectory(projectRoot, '');
  }, [projectRoot, loadDirectory]);

  const allLoadedEntries = useMemo(() => {
    const result: Array<{ entry: ProjectFileEntry; path: string }> = [];
    const walk = (parent: string) => {
      for (const entry of childrenByPath[parent] ?? []) {
        const path = joinRelative(parent, entry.name);
        result.push({ entry, path });
        if (entry.isDir) walk(path);
      }
    };
    walk('');
    return result;
  }, [childrenByPath]);

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return [];
    return allLoadedEntries
      .filter(({ entry, path }) => entry.name.toLowerCase().includes(query) || path.toLowerCase().includes(query))
      .slice(0, 200);
  }, [allLoadedEntries, searchQuery]);

  const isFolderPath = useCallback((path: string): boolean => {
    if (path === '') return true;
    return allLoadedEntries.some((item) => item.path === path && item.entry.isDir);
  }, [allLoadedEntries]);

  const openFile = useCallback(async (relativePath: string, name?: string) => {
    if (!projectRoot) return;
    const existing = openTabsRef.current.find((tab) => tab.relativePath === relativePath);
    if (existing) {
      setActiveTabId(existing.id);
      return;
    }
    if (pendingOpensRef.current.has(relativePath)) return;
    pendingOpensRef.current.add(relativePath);

    const tabId = makeTabId();
    const displayName = name ?? baseName(relativePath);
    setOpenTabs((prev) => [...prev, {
      id: tabId,
      name: displayName,
      relativePath,
      content: '',
      originalContent: '',
      originalSize: 0,
      originalModified: null,
      isDirty: false,
      isLoading: true,
      loadError: null,
      languageMode: 'auto',
    }]);
    setActiveTabId(tabId);

    try {
      const file = await projectReadFile(projectRoot, relativePath);
      setOpenTabs((prev) => prev.map((tab) => tab.id === tabId ? {
        ...tab,
        content: file.content,
        originalContent: file.content,
        originalSize: file.size,
        originalModified: file.modified,
        isLoading: false,
      } : tab));
      audit('Open file', relativePath, true, { action: 'open', relativePath });
    } catch (err) {
      const message = errorMessage(err);
      setOpenTabs((prev) => prev.map((tab) => tab.id === tabId ? {
        ...tab,
        isLoading: false,
        loadError: message,
      } : tab));
      showError(`Cannot open ${displayName}: ${message}`);
      audit('Open file', relativePath, false, { action: 'open', relativePath }, message);
    } finally {
      pendingOpensRef.current.delete(relativePath);
    }
  }, [projectRoot, audit, showError]);

  const saveTab = useCallback(async (tabId: string, force = false) => {
    const tab = openTabsRef.current.find((item) => item.id === tabId);
    if (!tab || !projectRoot || tab.isLoading || tab.loadError) return;
    if (!force && !tab.isDirty) return;
    if (savingTabsRef.current.has(tabId)) return;
    savingTabsRef.current.add(tabId);

    try {
      if (!force) {
        const current = await projectStat(projectRoot, tab.relativePath).catch(() => null);
        if (
          current &&
          (current.modified !== tab.originalModified || current.size !== tab.originalSize)
        ) {
          const overwrite = window.confirm(
            `${tab.name} changed on disk since it was opened. Save your changes over it?`,
          );
          if (!overwrite) return;
        }
      }
      const result = await projectWriteFile(projectRoot, tab.relativePath, tab.content);
      setOpenTabs((prev) => prev.map((item) => item.id === tabId ? {
        ...item,
        originalContent: item.content,
        originalSize: result.bytesWritten,
        originalModified: result.modified,
        isDirty: false,
      } : item));
      showSuccess(`Saved ${tab.name}`);
      audit('Save file', tab.relativePath, true, { action: 'save', relativePath: tab.relativePath });
    } catch (err) {
      const message = errorMessage(err);
      showError(`Cannot save ${tab.name}: ${message}`);
      audit('Save file', tab.relativePath, false, { action: 'save', relativePath: tab.relativePath }, message);
    } finally {
      savingTabsRef.current.delete(tabId);
    }
  }, [projectRoot, showError, showSuccess, audit]);

  const handleContentChange = useCallback((content: string) => {
    if (!activeTabId) return;
    setOpenTabs((prev) => prev.map((tab) => tab.id === activeTabId ? {
      ...tab,
      content,
      isDirty: content !== tab.originalContent,
    } : tab));
  }, [activeTabId]);

  const closeTab = useCallback((tabId: string) => {
    const tab = openTabsRef.current.find((item) => item.id === tabId);
    if (tab?.isDirty && !window.confirm(`${tab.name} has unsaved changes. Close anyway?`)) return;
    const remaining = openTabsRef.current.filter((item) => item.id !== tabId);
    setOpenTabs(remaining);
    if (activeTabId === tabId) {
      setActiveTabId(remaining.length > 0 ? remaining[remaining.length - 1].id : null);
    }
  }, [activeTabId]);

  const handleSelectProject = useCallback(async () => {
    if (openTabsRef.current.some((tab) => tab.isDirty) &&
      !window.confirm('You have unsaved changes. Open a different project anyway?')) {
      return;
    }
    try {
      const selected = await openFolderDialog({
        directory: true,
        multiple: false,
        title: 'Open Project Folder',
      });
      if (!selected || Array.isArray(selected)) return;
      setProjectRoot(selected);
      setProjectName(nativeBaseName(selected));
      setChildrenByPath({});
      setExpandedPaths(new Set(['']));
      setSelectedPath(null);
      setSearchQuery('');
      setOpenTabs([]);
      setActiveTabId(null);
      setTerminalSession(null);
    } catch (err) {
      showError(errorMessage(err));
    }
  }, [showError]);

  const refreshExplorer = useCallback(() => {
    if (projectRoot) void loadDirectory(projectRoot, '', { silent: false });
  }, [projectRoot, loadDirectory]);

  const toggleFolder = useCallback((path: string) => {
    const isExpanded = expandedPaths.has(path);
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (isExpanded) next.delete(path);
      else next.add(path);
      return next;
    });
    if (!isExpanded && childrenByPath[path] === undefined && projectRoot) {
      void loadDirectory(projectRoot, path);
    }
  }, [expandedPaths, childrenByPath, projectRoot, loadDirectory]);

  const openCreateDialog = useCallback((parentPath: string, isFolder: boolean) => {
    setContextMenu(null);
    setCreateState({ parentPath, isFolder, name: '' });
  }, []);

  const confirmCreate = useCallback(async () => {
    if (!createState || !projectRoot) return;
    const name = createState.name.trim();
    if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) {
      showError('Enter a file or folder name without path separators.');
      return;
    }
    const targetPath = joinRelative(createState.parentPath, name);
    const siblings = childrenByPath[createState.parentPath] ?? [];
    if (siblings.some((entry) => entry.name.toLowerCase() === name.toLowerCase())) {
      showError(`"${name}" already exists in this folder.`);
      return;
    }

    try {
      if (createState.isFolder) {
        await projectCreateDir(projectRoot, targetPath);
      } else {
        await projectCreateFile(projectRoot, targetPath);
      }
      setCreateState(null);
      await loadDirectory(projectRoot, createState.parentPath, { silent: true });
      setSelectedPath(targetPath);
      showSuccess(`Created ${name}`);
      audit(createState.isFolder ? 'Create folder' : 'Create file', targetPath, true, {
        action: createState.isFolder ? 'create_dir' : 'create_file',
        relativePath: targetPath,
      });
      if (!createState.isFolder) void openFile(targetPath, name);
    } catch (err) {
      const message = errorMessage(err);
      showError(`Cannot create ${name}: ${message}`);
      audit(createState.isFolder ? 'Create folder' : 'Create file', targetPath, false, {
        action: createState.isFolder ? 'create_dir' : 'create_file',
        relativePath: targetPath,
      }, message);
    }
  }, [createState, projectRoot, childrenByPath, loadDirectory, showError, showSuccess, audit, openFile]);

  const confirmRename = useCallback(async () => {
    if (!renameState || !projectRoot) return;
    const name = renameState.name.trim();
    const oldPath = renameState.path;
    if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) {
      showError('Enter a name without path separators.');
      return;
    }
    const newPath = joinRelative(parentRelative(oldPath), name);
    if (newPath === oldPath) {
      setRenameState(null);
      return;
    }
    try {
      await projectRename(projectRoot, oldPath, newPath);
      setRenameState(null);
      setOpenTabs((prev) => prev.map((tab) => {
        if (tab.relativePath === oldPath) {
          return { ...tab, relativePath: newPath, name, languageMode: 'auto' };
        }
        if (tab.relativePath.startsWith(`${oldPath}/`)) {
          return { ...tab, relativePath: `${newPath}${tab.relativePath.slice(oldPath.length)}` };
        }
        return tab;
      }));
      setSelectedPath(newPath);
      await loadDirectory(projectRoot, parentRelative(oldPath), { silent: true });
      if (isFolderPath(oldPath)) {
        await loadDirectory(projectRoot, newPath, { silent: true });
      }
      recordFileOperation(userId, 'rename', oldPath, newPath, true);
      showSuccess(`Renamed to ${name}`);
    } catch (err) {
      const message = errorMessage(err);
      showError(`Cannot rename: ${message}`);
      recordFileOperation(userId, 'rename', oldPath, newPath, false, message);
    }
  }, [renameState, projectRoot, loadDirectory, isFolderPath, userId, showError, showSuccess]);

  const confirmDelete = useCallback(async () => {
    if (!deleteState || !projectRoot) return;
    try {
      await projectDelete(projectRoot, deleteState.path);
      setOpenTabs((prev) => prev.filter((tab) =>
        tab.relativePath !== deleteState.path &&
        !tab.relativePath.startsWith(`${deleteState.path}/`),
      ));
      setActiveTabId((prev) => {
        const stillOpen = openTabsRef.current.filter((tab) =>
          tab.relativePath !== deleteState.path &&
          !tab.relativePath.startsWith(`${deleteState.path}/`),
        );
        return prev && stillOpen.some((tab) => tab.id === prev) ? prev : (stillOpen[0]?.id ?? null);
      });
      setDeleteState(null);
      setSelectedPath(null);
      await loadDirectory(projectRoot, parentRelative(deleteState.path), { silent: true });
      recordFileOperation(userId, 'delete', deleteState.path, '', true);
      showSuccess(`Deleted ${deleteState.name}`);
    } catch (err) {
      const message = errorMessage(err);
      showError(`Cannot delete ${deleteState.name}: ${message}`);
      recordFileOperation(userId, 'delete', deleteState.path, '', false, message);
    }
  }, [deleteState, projectRoot, loadDirectory, userId, showError, showSuccess]);

  const handleContextMenu = useCallback((
    event: React.MouseEvent<HTMLDivElement>,
    path: string,
    entry: ProjectFileEntry,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setSelectedPath(path);
    setContextMenu({
      x: clamp(event.clientX, 8, Math.max(8, window.innerWidth - 220)),
      y: clamp(event.clientY, 8, Math.max(8, window.innerHeight - 260)),
      path,
      entry,
    });
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    window.addEventListener('keydown', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
      window.removeEventListener('keydown', close);
    };
  }, [contextMenu]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (openTabsRef.current.some((tab) => tab.isDirty)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // Tooltip-advertised shortcuts. Ctrl+S inside CodeMirror is handled by its
  // keymap; the global handler covers the rest of the page.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === 'o') {
        event.preventDefault();
        void handleSelectProject();
      } else if (event.key === 'F5') {
        event.preventDefault();
        refreshExplorer();
      } else if (mod && key === 'p') {
        event.preventDefault();
        if (explorerCollapsed) setExplorerCollapsed(false);
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (mod && key === 's') {
        if (event.defaultPrevented) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest?.('.cm-editor')) return;
        event.preventDefault();
        if (activeTabId) void saveTab(activeTabId);
      } else if (mod && key === 'w' && activeTabId) {
        event.preventDefault();
        closeTab(activeTabId);
      } else if (mod && key === 'n') {
        event.preventDefault();
        const parent = selectedPath && isFolderPath(selectedPath) ? selectedPath : '';
        openCreateDialog(parent, event.shiftKey);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSelectProject, refreshExplorer, explorerCollapsed, activeTabId, saveTab, closeTab, selectedPath, isFolderPath, openCreateDialog]);

  const startExplorerResize = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = explorerSize;
    const onMove = (moveEvent: MouseEvent) => {
      setExplorerWidth(clamp(startWidth + (moveEvent.clientX - startX), explorerMin, explorerMax));
    };
    const finish = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', finish);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      resizeCleanupRef.current = null;
    };
    resizeCleanupRef.current = finish;
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', finish);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [explorerSize, explorerMin, explorerMax]);

  const startTerminalResize = useCallback((event: React.MouseEvent) => {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = terminalSize;
    const onMove = (moveEvent: MouseEvent) => {
      setTerminalHeight(clamp(startHeight + (startY - moveEvent.clientY), terminalMin, terminalMax));
    };
    const finish = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', finish);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      resizeCleanupRef.current = null;
    };
    resizeCleanupRef.current = finish;
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', finish);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
  }, [terminalSize, terminalMin, terminalMax]);

  const activeTab = openTabs.find((tab) => tab.id === activeTabId) ?? null;
  const dirtyCount = openTabs.filter((tab) => tab.isDirty).length;

  const explorerBody = () => {
    if (!projectRoot) {
      return (
        <div className="flex flex-col items-center justify-center h-full px-4 text-center text-[#829087]">
          <div className="w-14 h-14 rounded-2xl bg-[#e0dfa0]/20 flex items-center justify-center mb-3">
            <Code className="w-7 h-7 text-[#bdbd5f]" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-[#7d8d82] mb-1">No project open</p>
          <p className="text-xs mb-4">Choose a project folder to browse and edit its files.</p>
          <button
            type="button"
            onClick={() => void handleSelectProject()}
            className="px-4 py-2 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b]"
          >
            Open Project
          </button>
        </div>
      );
    }

    if (searchQuery.trim()) {
      if (searchResults.length === 0) {
        return <p className="p-3 text-[12px] text-[#829087]">No loaded files match “{searchQuery}”.</p>;
      }
      return (
        <div className="space-y-0.5">
          {searchResults.map(({ entry, path }) => (
            <div
              key={path}
              role="treeitem"
              tabIndex={0}
              className="flex items-center gap-2 py-1 px-2 rounded text-[13px] text-[#2e4037] hover:bg-[#f5f6f2] cursor-pointer"
              onClick={() => {
                setSelectedPath(path);
                if (entry.isDir) {
                  setExpandedPaths((prev) => new Set(prev).add(path));
                  if (childrenByPath[path] === undefined) void loadDirectory(projectRoot, path);
                } else {
                  void openFile(path, entry.name);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !entry.isDir) void openFile(path, entry.name);
              }}
              title={path}
            >
              {entryIcon(entry)}
              <span className="truncate flex-1">{entry.name}</span>
              <span className="text-[10px] text-[#829087] truncate max-w-[110px]">{parentRelative(path)}</span>
            </div>
          ))}
          <p className="pt-2 text-[10px] text-[#829087]">Searching files loaded in this session.</p>
        </div>
      );
    }

    const rootChildren = childrenByPath[''];
    return (
      <div role="tree" aria-label="Project files">
        <div
          className="flex items-center gap-1 py-1.5 px-2 rounded text-[13px] font-medium text-[#2e4037] hover:bg-[#f5f6f2] cursor-pointer"
          onClick={() => toggleFolder('')}
          role="treeitem"
          aria-expanded={expandedPaths.has('')}
          tabIndex={0}
        >
          <ChevronRight className={`w-4 h-4 text-[#7d8d82] transition-transform ${expandedPaths.has('') ? 'rotate-90' : ''}`} aria-hidden="true" />
          <FolderOpen className="w-4 h-4 text-[#bdbd5f]" aria-hidden="true" />
          <span className="truncate">{projectName || 'Project'}</span>
        </div>
        {expandedPaths.has('') && (
          <>
            {loadingPaths.has('') && !rootChildren && (
              <div className="py-2 px-4 text-[11px] text-[#829087]">Loading project…</div>
            )}
            {rootChildren?.map((entry) => (
              <TreeNode
                key={entry.relativePath}
                entry={entry}
                relativePath={entry.relativePath}
                depth={0}
                childrenByPath={childrenByPath}
                expandedPaths={expandedPaths}
                loadingPaths={loadingPaths}
                selectedPath={selectedPath}
                onSelect={setSelectedPath}
                onOpen={(path) => void openFile(path)}
                onToggle={toggleFolder}
                onContextMenu={handleContextMenu}
              />
            ))}
            {rootChildren && rootChildren.length === 0 && (
              <div className="py-4 px-4 text-[12px] text-[#829087]">This project folder is empty.</div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        <header className="flex items-center justify-between px-4 py-3 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0">
              <Code className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[#2e4037] leading-tight">Coding Workspace</h2>
              <p className="text-[11px] text-[#829087] truncate" title={projectRoot}>
                {projectRoot ? `${projectName} — ${projectRoot}` : 'No project open'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Tooltip content="Open Project (Ctrl+O)" position="bottom">
              <button
                type="button"
                onClick={() => void handleSelectProject()}
                className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] flex items-center gap-1.5"
              >
                <FolderOpen className="w-4 h-4" aria-hidden="true" />
                <span>Open Project</span>
              </button>
            </Tooltip>
            <Tooltip content="Refresh (F5)" position="bottom">
              <button
                type="button"
                onClick={refreshExplorer}
                disabled={!projectRoot}
                className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] disabled:opacity-50"
                aria-label="Refresh project tree"
              >
                <RefreshCw className="w-5 h-5" aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </header>

        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 flex min-h-0">
            <aside
              className="bg-white border-r border-[#d7dfd6] flex flex-col flex-shrink-0 min-h-0 overflow-hidden"
              style={{ width: explorerCollapsed ? 40 : explorerSize }}
              aria-label="Project explorer"
            >
              {explorerCollapsed ? (
                <div className="flex flex-col items-center gap-3 pt-3">
                  <Tooltip content="Show explorer" position="right">
                    <button
                      type="button"
                      onClick={() => setExplorerCollapsed(false)}
                      className="p-1.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5]"
                      aria-label="Show explorer"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </Tooltip>
                  <Tooltip content="Open Project (Ctrl+O)" position="right">
                    <button
                      type="button"
                      onClick={() => void handleSelectProject()}
                      className="p-1.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5]"
                      aria-label="Open project"
                    >
                      <FolderOpen className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </Tooltip>
                </div>
              ) : (
                <>
                  <div className="px-3 py-2 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between flex-shrink-0">
                    <span className="text-[11px] font-semibold text-[#2e4037] uppercase tracking-wider">Explorer</span>
                    <div className="flex items-center gap-0.5">
                      <Tooltip content="New file (Ctrl+N)" position="bottom">
                        <button
                          type="button"
                          onClick={() => openCreateDialog(selectedPath && isFolderPath(selectedPath) ? selectedPath : '', false)}
                          className="p-1.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] disabled:opacity-40"
                          disabled={!projectRoot}
                          aria-label="New file"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </Tooltip>
                      <Tooltip content="New folder (Ctrl+Shift+N)" position="bottom">
                        <button
                          type="button"
                          onClick={() => openCreateDialog(selectedPath && isFolderPath(selectedPath) ? selectedPath : '', true)}
                          className="p-1.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] disabled:opacity-40"
                          disabled={!projectRoot}
                          aria-label="New folder"
                        >
                          <FolderPlus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </Tooltip>
                      <Tooltip content="Refresh (F5)" position="bottom">
                        <button
                          type="button"
                          onClick={refreshExplorer}
                          disabled={!projectRoot}
                          className="p-1.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] disabled:opacity-40"
                          aria-label="Refresh"
                        >
                          <RefreshCw className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </Tooltip>
                      <Tooltip content="Hide explorer" position="bottom">
                        <button
                          type="button"
                          onClick={() => setExplorerCollapsed(true)}
                          className="p-1.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5]"
                          aria-label="Hide explorer"
                        >
                          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                  <div className="px-3 py-2 border-b border-[#d7dfd6] flex-shrink-0">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#829087]" aria-hidden="true" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Search files (Ctrl+P)"
                        className="w-full pl-8 pr-2 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-[12px] text-[#2e4037] placeholder-[#829087] focus:outline-none focus:border-[#496957]"
                        aria-label="Search loaded project files"
                      />
                    </div>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto p-2">{explorerBody()}</div>
                </>
              )}
            </aside>

            <div
              onMouseDown={startExplorerResize}
              className={`w-1 flex-shrink-0 cursor-col-resize hover:bg-[#496957]/40 ${explorerCollapsed ? 'hidden' : ''}`}
              role="separator"
              aria-label="Resize explorer"
              aria-orientation="vertical"
            />

            <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-white">
              <div className="flex items-center h-9 bg-[#f5f6f2] border-b border-[#d7dfd6] px-2 overflow-x-auto flex-shrink-0">
                {openTabs.map((tab) => (
                  <div
                    key={tab.id}
                    className={`flex items-center gap-1.5 px-2.5 h-full border-r border-[#d7dfd6] flex-shrink-0 cursor-pointer text-[12px] ${
                      tab.id === activeTabId
                        ? 'bg-white text-[#2e4037] border-b-2 border-b-[#496957]'
                        : 'text-[#7d8d82] hover:bg-[#e8ebe5]'
                    }`}
                    onClick={() => setActiveTabId(tab.id)}
                    title={tab.relativePath}
                  >
                    {entryIcon({
                      name: tab.name,
                      relativePath: tab.relativePath,
                      isDir: false,
                      isFile: true,
                      isSymlink: false,
                      size: 0,
                      modified: null,
                      extension: tab.name.includes('.') ? tab.name.slice(tab.name.lastIndexOf('.') + 1).toLowerCase() : null,
                    })}
                    <span className={`truncate max-w-[160px] ${tab.isDirty ? 'font-medium text-[#b45454]' : ''}`}>{tab.name}</span>
                    {tab.isLoading && <RefreshCw className="w-3 h-3 animate-spin text-[#829087]" aria-hidden="true" />}
                    {tab.loadError && <AlertCircle className="w-3 h-3 text-[#b45454]" aria-hidden="true" />}
                    {tab.isDirty && <span className="w-1.5 h-1.5 rounded-full bg-[#b45454]" aria-label="Unsaved changes" />}
                    <Tooltip content={tab.isDirty ? 'Save (Ctrl+S)' : 'Close tab (Ctrl+W)'} position="bottom">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          if (tab.isDirty) void saveTab(tab.id);
                          else closeTab(tab.id);
                        }}
                        className="p-0.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5]"
                        aria-label={tab.isDirty ? 'Save file' : 'Close tab'}
                      >
                        {tab.isDirty ? <Save className="w-3.5 h-3.5" aria-hidden="true" /> : <X className="w-3.5 h-3.5" aria-hidden="true" />}
                      </button>
                    </Tooltip>
                  </div>
                ))}
                <Tooltip content="New file (Ctrl+N)" position="bottom">
                  <button
                    type="button"
                    onClick={() => openCreateDialog(selectedPath && isFolderPath(selectedPath) ? selectedPath : '', false)}
                    className="p-2 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] flex-shrink-0"
                    aria-label="New file"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </Tooltip>
              </div>

              <div className="flex-1 min-h-0 relative bg-[#1e1e20]">
                <div
                  className="absolute inset-0"
                  style={{ display: activeTab && !activeTab.isLoading && !activeTab.loadError ? 'flex' : 'none' }}
                >
                  <CodeEditor
                    ref={editorRef}
                    tab={activeTab}
                    onChange={handleContentChange}
                    onSave={() => { if (activeTabId) void saveTab(activeTabId); }}
                    onCursorChange={(line, column) => setCursor({ line, column })}
                  />
                </div>

                {!activeTab && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[#829087] gap-2 pointer-events-none">
                    <Info className="w-8 h-8 text-[#6f7f72]" aria-hidden="true" />
                    <p className="text-sm">No file open</p>
                    <p className="text-[12px]">Select a file in the explorer, or press Ctrl+P to search.</p>
                  </div>
                )}
                {activeTab?.isLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-[#a0a0a0] gap-2 pointer-events-none">
                    <RefreshCw className="w-6 h-6 animate-spin" aria-hidden="true" />
                    <p className="text-[12px]">Opening {activeTab.name}…</p>
                  </div>
                )}
                {activeTab?.loadError && (
                  <div className="absolute inset-0 flex items-center justify-center p-6">
                    <div className="max-w-lg bg-[#2b2b2f] border border-[#b45454]/50 rounded-xl p-5 text-[#e1e1e3]">
                      <div className="flex items-center gap-2 text-[#e28a8a] mb-2">
                        <AlertCircle className="w-5 h-5" aria-hidden="true" />
                        <h3 className="text-sm font-semibold">Cannot display this file</h3>
                      </div>
                      <p className="text-[12px] text-[#b9c0bb]">{activeTab.loadError}</p>
                      <p className="text-[11px] text-[#829087] mt-3">
                        Text, UTF-8 files up to 10 MB are supported. Binary files and symbolic links are not opened.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="h-9 flex items-center justify-between gap-2 px-3 border-t border-[#3a3d43] bg-[#25252e] flex-shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] text-[#a0a0a0] font-mono truncate" title={activeTab?.relativePath}>
                    {activeTab?.relativePath ?? 'No file'}
                  </span>
                  {activeTab?.isDirty && <span className="text-[10px] text-[#e28a8a]">Unsaved</span>}
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <select
                    value={activeTab?.languageMode ?? 'auto'}
                    onChange={(event) => {
                      const languageMode = event.target.value as LanguageId;
                      setOpenTabs((prev) => prev.map((tab) => tab.id === activeTabId ? { ...tab, languageMode } : tab));
                    }}
                    disabled={!activeTab || Boolean(activeTab.loadError)}
                    className="bg-[#3a3d43] text-[#d6dad7] text-[11px] rounded px-2 py-1 outline-none disabled:opacity-50"
                    aria-label="Editor language mode"
                  >
                    {LANGUAGE_OPTIONS.map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                  <Tooltip content="Find (Ctrl+F)" position="top">
                    <button
                      type="button"
                      onClick={() => editorRef.current?.openFind()}
                      disabled={!activeTab || Boolean(activeTab.loadError)}
                      className="p-1.5 rounded text-[#a0a0a0] hover:text-white hover:bg-[#3a3d43] disabled:opacity-40"
                      aria-label="Find in file"
                    >
                      <Search className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </Tooltip>
                  <Tooltip content="Replace (Ctrl+H)" position="top">
                    <button
                      type="button"
                      onClick={() => editorRef.current?.openReplace()}
                      disabled={!activeTab || Boolean(activeTab.loadError)}
                      className="px-1.5 py-1 rounded text-[#a0a0a0] hover:text-white hover:bg-[#3a3d43] text-[11px] disabled:opacity-40"
                      aria-label="Replace in file"
                    >
                      Aa→Bb
                    </button>
                  </Tooltip>
                  <Tooltip content="Save (Ctrl+S)" position="top">
                    <button
                      type="button"
                      onClick={() => { if (activeTabId) void saveTab(activeTabId); }}
                      disabled={!activeTab?.isDirty}
                      className="p-1.5 rounded text-[#a0a0a0] hover:text-white hover:bg-[#3a3d43] disabled:opacity-40"
                      aria-label="Save file"
                    >
                      <Save className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </Tooltip>
                </div>
              </div>
            </main>
          </div>

          <section
            className="relative flex flex-col flex-shrink-0 bg-[#1e1e20] border-t border-[#3a3d43]"
            style={{ height: terminalCollapsed ? 34 : terminalSize }}
            aria-label="Terminal dock"
          >
            {!terminalCollapsed && (
              <div
                onMouseDown={startTerminalResize}
                className="absolute -top-1 left-0 right-0 h-2 cursor-row-resize hover:bg-[#496957]/50 z-10"
                role="separator"
                aria-label="Resize terminal"
                aria-orientation="horizontal"
              />
            )}
            <div className="h-[34px] flex items-center justify-between px-3 flex-shrink-0 text-[11px] text-[#a0a0a0]">
              <span className="tracking-wide uppercase">
                Terminal{terminalSession ? ` — ${terminalSession.shellName}` : ''}
              </span>
              <Tooltip content={terminalCollapsed ? 'Show terminal' : 'Hide terminal'} position="left">
                <button
                  type="button"
                  onClick={() => setTerminalCollapsed((prev) => !prev)}
                  className="p-1 rounded hover:text-white hover:bg-[#3a3d43]"
                  aria-label={terminalCollapsed ? 'Show terminal' : 'Hide terminal'}
                >
                  {terminalCollapsed
                    ? <ChevronRight className="w-4 h-4 rotate-180" aria-hidden="true" />
                    : <X className="w-4 h-4" aria-hidden="true" />}
                </button>
              </Tooltip>
            </div>
            {!terminalCollapsed && (
              <div className="flex-1 min-h-0">
                {projectRoot ? (
                  <TerminalView
                    key={projectRoot}
                    initialCwd={projectRoot}
                    compact={terminalSize < 220}
                    className="h-full"
                    onSessionChange={setTerminalSession}
                  />
                ) : (
                  <div className="h-full flex items-center justify-center text-[12px] text-[#829087]">
                    Open a project to start a terminal in its folder.
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <footer className="h-6 flex items-center justify-between px-3 bg-[#496957] text-white text-[10px] flex-shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="truncate">{projectRoot ? projectName : 'No project'}</span>
            <span className="truncate opacity-80">{activeTab?.relativePath ?? ''}</span>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <span>Ln {cursor.line}, Col {cursor.column}</span>
            <span>UTF-8</span>
            <span>{activeTab ? LANGUAGE_OPTIONS.find((option) => option.id === activeTab.languageMode)?.label : '—'}</span>
            <span>{dirtyCount > 0 ? `${dirtyCount} unsaved` : 'Saved'}</span>
            <span className="truncate max-w-[260px] opacity-80">{terminalSession?.cwd ?? 'No shell'}</span>
          </div>
        </footer>

        {(error || success) && (
          <div className="fixed bottom-10 right-4 z-50 flex flex-col gap-2 animate-slide-in">
            {error && (
              <div className="bg-white border border-[#b45454]/40 rounded-xl p-3 shadow-lg max-w-md flex items-start gap-2" role="alert">
                <AlertCircle className="w-4 h-4 text-[#b45454] flex-shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-[12px] text-[#2e4037] flex-1">{error}</p>
                <button type="button" onClick={() => setError(null)} className="text-[#7d8d82] hover:text-[#b45454]" aria-label="Dismiss error">
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
            {success && (
              <div className="bg-white border border-[#496957]/40 rounded-xl p-3 shadow-lg max-w-md flex items-start gap-2" role="status">
                <CheckCircle2 className="w-4 h-4 text-[#496957] flex-shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-[12px] text-[#385244] flex-1">{success}</p>
                <button type="button" onClick={() => setSuccess(null)} className="text-[#7d8d82] hover:text-[#496957]" aria-label="Dismiss message">
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}

        {contextMenu && (
          <div
            className="fixed z-50 w-52 py-1 bg-white border border-[#d7dfd6] rounded-lg shadow-xl text-[12px] text-[#2e4037]"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            role="menu"
            onClick={(event) => event.stopPropagation()}
          >
            {contextMenu.entry.isDir ? (
              <>
                <button type="button" className="w-full text-left px-3 py-1.5 hover:bg-[#f5f6f2]" onClick={() => toggleFolder(contextMenu.path)}>Expand / collapse</button>
                <button type="button" className="w-full text-left px-3 py-1.5 hover:bg-[#f5f6f2]" onClick={() => openCreateDialog(contextMenu.path, false)}>New file…</button>
                <button type="button" className="w-full text-left px-3 py-1.5 hover:bg-[#f5f6f2]" onClick={() => openCreateDialog(contextMenu.path, true)}>New folder…</button>
              </>
            ) : (
              <button type="button" className="w-full text-left px-3 py-1.5 hover:bg-[#f5f6f2] flex items-center gap-2" onClick={() => { void openFile(contextMenu.path, contextMenu.entry.name); setContextMenu(null); }}>
                <Eye className="w-3.5 h-3.5" aria-hidden="true" /> Open in editor
              </button>
            )}
            <button type="button" className="w-full text-left px-3 py-1.5 hover:bg-[#f5f6f2] flex items-center gap-2" onClick={() => { setRenameState({ path: contextMenu.path, name: contextMenu.entry.name }); setContextMenu(null); }}>
              <Edit2 className="w-3.5 h-3.5" aria-hidden="true" /> Rename…
            </button>
            <button type="button" className="w-full text-left px-3 py-1.5 hover:bg-[#fef2f2] text-[#b45454] flex items-center gap-2" onClick={() => { setDeleteState({ path: contextMenu.path, name: contextMenu.entry.name, isFolder: contextMenu.entry.isDir }); setContextMenu(null); }}>
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Delete…
            </button>
          </div>
        )}

        {renameState && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="rename-title">
            <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
              <h3 id="rename-title" className="text-lg font-semibold text-[#2e4037] mb-4">Rename</h3>
              <input
                type="text"
                value={renameState.name}
                onChange={(event) => setRenameState({ ...renameState, name: event.target.value })}
                onKeyDown={(event) => { if (event.key === 'Enter') void confirmRename(); }}
                className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957]"
                autoFocus
                aria-label="New name"
              />
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" onClick={() => setRenameState(null)} className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2]">Cancel</button>
                <button type="button" onClick={() => void confirmRename()} className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b]">Rename</button>
              </div>
            </div>
          </div>
        )}

        {deleteState && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
              <h3 id="delete-title" className="text-lg font-semibold text-[#2e4037] mb-2">Delete {deleteState.isFolder ? 'folder' : 'file'}</h3>
              <p className="text-[13px] text-[#7d8d82] mb-4">
                Delete <strong className="text-[#2e4037]">{deleteState.name}</strong>? This cannot be undone
                {deleteState.isFolder ? ' and all files inside it will be removed' : ''}.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setDeleteState(null)} className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2]">Cancel</button>
                <button type="button" onClick={() => void confirmDelete()} className="px-4 py-2 text-sm font-medium text-white bg-[#ef4444] rounded-lg hover:bg-[#dc2626]">Delete</button>
              </div>
            </div>
          </div>
        )}

        {createState && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="create-title">
            <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
              <h3 id="create-title" className="text-lg font-semibold text-[#2e4037] mb-1">New {createState.isFolder ? 'folder' : 'file'}</h3>
              <p className="text-[11px] text-[#829087] mb-4 truncate" title={createState.parentPath}>in {createState.parentPath || projectName || 'project root'}</p>
              <input
                type="text"
                value={createState.name}
                onChange={(event) => setCreateState({ ...createState, name: event.target.value })}
                onKeyDown={(event) => { if (event.key === 'Enter') void confirmCreate(); }}
                placeholder={createState.isFolder ? 'Folder name' : 'File name (e.g. main.ts)'}
                className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957]"
                autoFocus
                aria-label="Name"
              />
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" onClick={() => setCreateState(null)} className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2]">Cancel</button>
                <button type="button" onClick={() => void confirmCreate()} className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b]">Create</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
