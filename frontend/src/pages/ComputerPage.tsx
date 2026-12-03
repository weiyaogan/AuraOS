import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  HardDrive,
  Loader2,
  MemoryStick,
  Monitor,
  Activity,
  Settings,
  Play,
  Square,
  RefreshCw,
  Star,
  Clock,
  Search,
  Eye,
} from 'lucide-react';
import { useEffect, useRef, useState, useCallback, useMemo, type ReactNode } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Tooltip } from '../components/Tooltip';
import { TerminalView } from '../components/TerminalView';
import { InspectWindowTab, type ToolResult } from '../components/InspectWindowTab';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';
import {
  useSystemResources,
  type CpuHistorySample,
  type CpuInfo,
  type DisplayInfo,
  type GpuInfo,
  type MemoryHistorySample,
  type MemoryInfo,
  type NetworkHistorySample,
  type NetworkInfo,
  type OsInfo,
  type StorageInfo,
  type SystemInformation,
} from '../hooks/useSystemResources';

/** Mirrors the Rust ApplicationSummary contract (camelCase over IPC). */
interface AppSummary {
  id: string;
  name: string;
  iconBase64?: string | null;
  iconMimeType?: string | null;
  publisher?: string | null;
  category?: string | null;
}

/** Mirrors the Rust window info from desktop.list_windows. */
import type { InspectableWindow, InspectionResult } from '../components/InspectWindowTab';

type LaunchState = { status: 'idle' | 'loading' | 'success' | 'error'; message: string };

// ============================================================================
// Formatting helpers
// ============================================================================

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || bytes === 0) return 'Not available';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

function formatFrequency(mhz: number | null | undefined): string {
  if (mhz === null || mhz === undefined || mhz === 0) return 'Not available';
  if (mhz >= 1000) return `${(mhz / 1000).toFixed(1)} GHz`;
  return `${mhz} MHz`;
}

function formatResolution(
  width: number | null | undefined,
  height: number | null | undefined
): string {
  if (width === null || width === undefined || height === null || height === undefined)
    return 'Not available';
  return `${width} × ${height}`;
}

function formatRefreshRate(hz: number | null | undefined): string {
  if (hz === null || hz === undefined || hz === 0) return 'Not available';
  return `${hz} Hz`;
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Not available';
  return value;
}

function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'Not available';
  return `${value.toFixed(0)}%`;
}

/** Format a measured byte rate. null means the backend has no second sample yet. */
function formatRate(bytesPerSecond: number | null | undefined): string {
  if (bytesPerSecond === null || bytesPerSecond === undefined) return 'Collecting…';
  const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s'];
  let value = Math.max(0, bytesPerSecond);
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 100 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function formatClockTime(timestamp: number | null | undefined): string {
  if (!timestamp) return 'Not available';
  return new Date(timestamp).toLocaleTimeString();
}

function clampPercent(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Math.min(100, Math.max(0, value));
}

function storageUsedPercent(drive: StorageInfo): number | null {
  if (drive.usedPercent !== null && drive.usedPercent !== undefined) {
    return clampPercent(drive.usedPercent);
  }
  if (
    drive.totalBytes === null ||
    drive.totalBytes === undefined ||
    drive.usedBytes === null ||
    drive.usedBytes === undefined ||
    drive.totalBytes <= 0
  ) {
    return null;
  }
  return clampPercent((drive.usedBytes / drive.totalBytes) * 100);
}

function statusLabel(status: string | null | undefined): string | null {
  if (!status || status === 'available') return null;
  return status;
}

const BASE64_DATA_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/** Render an icon only when the backend supplied verified PNG data. */
function getAppIconSource(app: AppSummary): string | null {
  const base64 = app.iconBase64;
  const mime = app.iconMimeType;
  if (!base64 || !mime || mime !== 'image/png') return null;
  if (!BASE64_DATA_PATTERN.test(base64)) return null;
  return `data:${mime};base64,${base64}`;
}

type FallbackTone = {
  backgroundColor: string;
  borderColor: string;
  color: string;
  label: string;
};

/** Use verified category metadata for the tint, and the real name for the glyph. */
function getAppFallbackTone(app: AppSummary): FallbackTone {
  const category = app.category?.trim().toLowerCase() ?? '';
  let palette = {
    backgroundColor: '#eef2ed',
    borderColor: '#cbd8ce',
    color: '#496957',
  };

  if (/(game|play|arcade)/.test(category)) {
    palette = { backgroundColor: '#efeaf5', borderColor: '#d8cbe8', color: '#6d5a8c' };
  } else if (/(browser|internet|network|web)/.test(category)) {
    palette = { backgroundColor: '#eaf1f7', borderColor: '#cbdcea', color: '#436d8e' };
  } else if (/(system|admin|utility|tool|settings)/.test(category)) {
    palette = { backgroundColor: '#f7f1e5', borderColor: '#e6d8bb', color: '#8a6d2f' };
  } else if (/(media|audio|video|photo|design|graphics)/.test(category)) {
    palette = { backgroundColor: '#f7ecee', borderColor: '#e9d0d5', color: '#965a67' };
  }

  return {
    ...palette,
    label: app.name.trim().charAt(0).toUpperCase() || 'A',
  };
}

function getAppMetadataLine(app: AppSummary): string | null {
  const parts = [app.publisher, app.category]
    .map(value => value?.trim())
    .filter((value): value is string => Boolean(value));
  return parts.length > 0 ? parts.join(' · ') : null;
}

// ============================================================================
// Storage helpers for favorites and recent apps
// ============================================================================

const FAVORITES_STORAGE_KEY = 'auraos.favorite_apps';
const RECENT_APPS_STORAGE_KEY = 'auraos.recent_apps';
const MAX_RECENT_APPS = 10;

function getStorageKey(userId: string | null, prefix: string): string {
  // Guest data keeps the original key; signed-in users are isolated by UID.
  return userId ? `${prefix}.${userId}` : prefix;
}

function loadFavorites(userId: string | null): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = getStorageKey(userId, FAVORITES_STORAGE_KEY);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveFavorites(userId: string | null, favorites: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getStorageKey(userId, FAVORITES_STORAGE_KEY);
    localStorage.setItem(key, JSON.stringify(favorites));
  } catch (e) {
    console.error('Failed to save favorites:', e);
  }
}

function loadRecentApps(userId: string | null): Array<{ id: string; launchedAt: number }> {
  if (typeof window === 'undefined') return [];
  try {
    const key = getStorageKey(userId, RECENT_APPS_STORAGE_KEY);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveRecentApps(userId: string | null, recent: Array<{ id: string; launchedAt: number }>): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getStorageKey(userId, RECENT_APPS_STORAGE_KEY);
    localStorage.setItem(key, JSON.stringify(recent));
  } catch (e) {
    console.error('Failed to save recent apps:', e);
  }
}

function addToRecentApps(userId: string | null, appId: string): void {
  const recent = loadRecentApps(userId);
  const filtered = recent.filter(r => r.id !== appId);
  filtered.unshift({ id: appId, launchedAt: Date.now() });
  saveRecentApps(userId, filtered.slice(0, MAX_RECENT_APPS));
}

function toggleFavorite(userId: string | null, appId: string): void {
  const favorites = loadFavorites(userId);
  const index = favorites.indexOf(appId);
  if (index >= 0) {
    favorites.splice(index, 1);
  } else {
    favorites.unshift(appId);
  }
  saveFavorites(userId, favorites);
}

function isFavorite(userId: string | null, appId: string): boolean {
  return loadFavorites(userId).includes(appId);
}

// ============================================================================
// ComputerPage
// ============================================================================

export function ComputerPage() {
  const { user } = useAuth();
  const { navigate, currentPage } = useNavigation();
  const userId = user?.uid ?? null;

  const [activeTab, setActiveTab] = useState<'overview' | 'apps' | 'terminal' | 'resources' | 'inspect'>('overview');
  const [applications, setApplications] = useState<AppSummary[]>([]);
  const [isLoadingApps, setIsLoadingApps] = useState(false);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [appLaunchStates, setAppLaunchStates] = useState<Record<string, LaunchState>>({});
  const [favoritesRevision, setFavoritesRevision] = useState(0);
  const [recentRevision, setRecentRevision] = useState(0);

  // Inspect Window state
  const [inspectableWindows, setInspectableWindows] = useState<InspectableWindow[]>([]);
  const [isLoadingWindows, setIsLoadingWindows] = useState(false);
  const [windowsError, setWindowsError] = useState<string | null>(null);
  const [selectedWindow, setSelectedWindow] = useState<InspectableWindow | null>(null);
  const [inspectionResult, setInspectionResult] = useState<InspectionResult | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const hasLoadedRef = useRef(false);

  // Poll only while this page is visible and a telemetry tab is selected.
  // All pages stay mounted in App.tsx, so this guard prevents background work.
  const resourcesActive =
    currentPage === 'computer' && (activeTab === 'overview' || activeTab === 'resources');

  const {
    snapshot: systemInfo,
    isLoading,
    isRefreshing: refreshInProgress,
    error,
    lastUpdated,
    cpuHistory,
    memoryHistory,
    networkHistory,
    diskHistory,
    refresh: refreshSystemResources,
  } = useSystemResources({ enabled: resourcesActive });

  const doRefreshSystemInfo = refreshSystemResources;

  // Load applications
  const loadApplications = useCallback(async () => {
    setIsLoadingApps(true);
    setAppsError(null);
    try {
      const apps = await invoke<AppSummary[]>('get_all_applications');
      setApplications(apps);
    } catch (error) {
      console.error('[ComputerPage] Failed to load applications:', error);
      setAppsError('Failed to load applications. Please try again.');
    } finally {
      setIsLoadingApps(false);
    }
  }, []);

  // Load apps on first mount
  useEffect(() => {
    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true;
      void loadApplications();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh applications catalogue
  const refreshApplications = async () => {
    setIsLoadingApps(true);
    setAppsError(null);
    try {
      type RefreshResult = { count: number };
      await invoke<RefreshResult>('refresh_application_catalogue');
      await loadApplications();
    } catch (error) {
      console.error('[ComputerPage] Failed to refresh applications:', error);
      setAppsError('AuraOS could not refresh the application list. Please try again.');
    } finally {
      setIsLoadingApps(false);
    }
  };

  // Launch application by ID
  const launchApplication = useCallback(async (appId: string, _appName: string) => {
    setAppLaunchStates(prev => ({
      ...prev,
      [appId]: { status: 'loading', message: 'Launching...' }
    }));

    try {
      type LaunchResult = { status: string; message: string; application?: AppSummary };
      const result = await invoke<LaunchResult>(
        'launch_application_by_id',
        { id: appId }
      );

      if (result.status === 'launched') {
        setAppLaunchStates(prev => ({
          ...prev,
          [appId]: { status: 'success', message: result.message || 'Launched successfully' }
        }));
        // Add to recent apps
        addToRecentApps(userId, appId);
        setRecentRevision(prev => prev + 1);
      } else {
        setAppLaunchStates(prev => ({
          ...prev,
          [appId]: { status: 'error', message: result.message || 'Failed to launch' }
        }));
      }
    } catch (error) {
      console.error('[ComputerPage] Failed to launch application:', error);
      setAppLaunchStates(prev => ({
        ...prev,
        [appId]: { status: 'error', message: 'Failed to launch application' }
      }));
    }
  }, [userId]);

  const toggleAppFavorite = useCallback((appId: string) => {
    toggleFavorite(userId, appId);
    setFavoritesRevision(prev => prev + 1);
  }, [userId]);

  // Load inspectable windows
  const loadInspectableWindows = useCallback(async () => {
    setIsLoadingWindows(true);
    setWindowsError(null);
    try {
      const toolResult = await invoke<ToolResult<{ windows: InspectableWindow[]; count: number }>>('computer_control_execute_tool', {
        toolId: 'desktop.list_windows',
        arguments: {},
        userId,
        sessionId: 'computer-page-inspect',
      });
      if (!toolResult.success) {
        const errMsg = toolResult.error || 'Unknown error';
        const traceId = `WIN-ENUM-${Date.now()}`;
        const isDev = (import.meta as any).env?.MODE === 'development';
        if (isDev) {
          console.error(`[ComputerPage] Window enumeration failed: ${errMsg}`, { traceId, toolResult });
          throw new Error(`[${traceId}] Window enumeration failed: ${errMsg}`);
        } else {
          throw new Error(`Window enumeration failed (${traceId}): ${errMsg}`);
        }
      }
      const result = toolResult.data;
      if (!result) {
        throw new Error('No data returned from window enumeration');
      }
      // Filter out AuraOS itself
      const filtered = result.windows.filter(w => !w.title.toLowerCase().includes('auraos'));
      setInspectableWindows(filtered);
    } catch (error) {
      console.error('[ComputerPage] Failed to load inspectable windows:', error, {
        errorType: typeof error,
        isError: error instanceof Error,
        errorKeys: error && typeof error === 'object' ? Object.keys(error) : [],
        errorMessage: error instanceof Error ? error.message : String(error),
        errorStack: error instanceof Error ? error.stack : undefined,
      });
      setWindowsError(error instanceof Error ? error.message : (typeof error === 'object' && error !== null && 'message' in error ? String((error as any).message) : 'Failed to load window list. Please try again.'));
    } finally {
      setIsLoadingWindows(false);
    }
  }, [userId]);

  // Inspect selected window
  const inspectWindow = useCallback(async (window: InspectableWindow) => {
    setIsInspecting(true);
    setInspectError(null);
    setInspectionResult(null);
    setSelectedWindow(window);
    try {
      const toolResult = await invoke<ToolResult<InspectionResult>>('computer_control_execute_tool', {
        toolId: 'desktop.inspect_window',
        arguments: {
          hwnd: window.handle,
          process_id: window.process_id,
          process_creation_time: window.process_creation_time,
          executable_path: window.executable_path,
          max_depth: 8,
          max_elements: 200,
        },
        userId,
        sessionId: 'computer-page-inspect',
      });
      if (!toolResult.success) {
        const errMsg = toolResult.error || 'Unknown error';
        const traceId = `WIN-INSPECT-${Date.now()}`;
        const isDev = (import.meta as any).env?.MODE === 'development';
        if (isDev) {
          console.error(`[ComputerPage] Window inspection failed: ${errMsg}`, { traceId, toolResult });
          throw new Error(`[${traceId}] Window inspection failed: ${errMsg}`);
        } else {
          throw new Error(`Window inspection failed (${traceId}): ${errMsg}`);
        }
      }
      const result = toolResult.data;
      if (!result) {
        throw new Error('No data returned from window inspection');
      }
      setInspectionResult(result);
    } catch (error) {
      console.error('[ComputerPage] Failed to inspect window:', error);
      setInspectError(error instanceof Error ? error.message : 'Failed to inspect window. The window may have closed or access was denied.');
    } finally {
      setIsInspecting(false);
    }
  }, [userId]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
      {/* Page Header */}
      <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-1.5">
            <Monitor className="w-5 h-5 text-[#496957]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-[#2e4037]">Computer</h2>
            <p className="text-[11px] text-[#829087]">Applications, system info & control</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Tooltip content="Refresh system information" position="top">
            <button
              type="button"
              onClick={() => void doRefreshSystemInfo()}
              disabled={isLoading || refreshInProgress}
              aria-label="Refresh system information"
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
            >
              <RefreshCw className={`w-5 h-5 ${(isLoading || refreshInProgress) ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content="Refresh application catalogue" position="top">
            <button
              type="button"
              onClick={() => void refreshApplications()}
              disabled={isLoadingApps}
              aria-label="Refresh application catalogue"
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
            >
              <RefreshCw className={`w-5 h-5 ${isLoadingApps ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content="Open AuraOS settings" position="top">
            <button
              type="button"
              onClick={() => navigate('settings')}
              aria-label="Open AuraOS settings"
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
            >
              <Settings className="w-5 h-5" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-[#d7dfd6] bg-white px-[17px_16px] flex-shrink-0 overflow-x-auto">
        {[
          { id: 'overview' as const, label: 'Overview', icon: Monitor },
          { id: 'apps' as const, label: 'Applications', icon: Square },
          { id: 'terminal' as const, label: 'Terminal', icon: Cpu },
          { id: 'resources' as const, label: 'Resources', icon: Activity },
          { id: 'inspect' as const, label: 'Inspect', icon: Eye },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-[#496957] text-[#496957]'
                : 'border-transparent text-[#7d8d82] hover:text-[#2e4037] hover:border-[#d7dfd6]'
            }`}
            aria-current={activeTab === tab.id ? 'page' : undefined}
          >
            <tab.icon className="w-4 h-4" aria-hidden="true" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <div className="h-full flex flex-col">
          <div className="flex-1 overflow-auto p-[17px_16px]">
            {activeTab === 'overview' && (
              <OverviewTab
                systemInfo={systemInfo}
                isLoading={isLoading}
                error={error}
                lastUpdated={lastUpdated}
              />
            )}
            {activeTab === 'apps' && (
              <AppsTab
                userId={userId}
                applications={applications}
                isLoading={isLoadingApps}
                error={appsError}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                showFavoritesOnly={showFavoritesOnly}
                setShowFavoritesOnly={setShowFavoritesOnly}
                onLaunch={launchApplication}
                onFavoriteToggle={toggleAppFavorite}
                launchStates={appLaunchStates}
                onRefresh={refreshApplications}
                favoritesRevision={favoritesRevision}
                recentRevision={recentRevision}
              />
            )}
            {activeTab === 'terminal' && (
              <TerminalView
                compact
                className="max-w-5xl mx-auto"
                disabled={currentPage !== 'computer'}
              />
            )}
            {activeTab === 'resources' && (
              <ResourcesTab
                snapshot={systemInfo}
                isLoading={isLoading}
                error={error}
                lastUpdated={lastUpdated}
                cpuHistory={cpuHistory}
                memoryHistory={memoryHistory}
                networkHistory={networkHistory}
                diskHistory={diskHistory}
              />
            )}
            {activeTab === 'inspect' && (
              <InspectWindowTab
                inspectableWindows={inspectableWindows}
                isLoadingWindows={isLoadingWindows}
                windowsError={windowsError}
                selectedWindow={selectedWindow}
                setSelectedWindow={setSelectedWindow}
                onLoadWindows={loadInspectableWindows}
                onInspect={inspectWindow}
                isInspecting={isInspecting}
                inspectError={inspectError}
                inspectionResult={inspectionResult}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Overview Tab
// ============================================================================

function OverviewTab({
  systemInfo,
  isLoading,
  error,
  lastUpdated,
}: {
  systemInfo: SystemInformation | null;
  isLoading: boolean;
  error: string | null;
  lastUpdated: number | null;
}) {
  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white border border-[#d7dfd6] rounded-xl p-10 flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-6 h-6 text-[#496957] animate-spin" aria-hidden="true" />
          <p className="text-[13px] text-[#7d8d82]">Collecting system information...</p>
        </div>
      </div>
    );
  }

  if (error || !systemInfo) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="bg-white border border-[#b45454]/40 rounded-xl p-6">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0" aria-hidden="true" />
            <p className="text-[13px] text-[#2e4037]">{error ?? 'System information is unavailable.'}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Live values are the same real samples used by the Resources tab. */}
      <section className="bg-white border border-[#d7dfd6] rounded-xl px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">
              Live status
            </h3>
            <p className="mt-1 text-[11px] text-[#7d8d82]">
              Updated {formatClockTime(lastUpdated)} · collected from this device
            </p>
          </div>
          <div className="flex flex-wrap gap-4 text-[12px]">
            <span className="text-[#7d8d82]">
              CPU <span className="ml-1 font-mono text-[#2e4037]">{formatPercent(systemInfo.cpu.cpuUsagePercent)}</span>
            </span>
            <span className="text-[#7d8d82]">
              Memory <span className="ml-1 font-mono text-[#2e4037]">{formatPercent(systemInfo.memory.usagePercent)}</span>
            </span>
            <span className="text-[#7d8d82]">
              Network <span className="ml-1 font-mono text-[#2e4037]">{formatRate(systemInfo.network.receivedBytesPerSec)} down</span>
            </span>
          </div>
        </div>
      </section>

      {/* CPU */}
      <CpuSection cpu={systemInfo.cpu} />

      {/* GPU */}
      <GpuSection gpus={systemInfo.gpus} />

      {/* Display */}
      <DisplaySection displays={systemInfo.displays} />

      {/* Operating System */}
      <OsSection os={systemInfo.operatingSystem} />

      {/* Storage */}
      <StorageSection storage={systemInfo.storage} />

      {/* Memory */}
      <MemorySection memory={systemInfo.memory} />
    </div>
  );
}

// ============================================================================
// CPU Section
// ============================================================================

function CpuSection({ cpu }: { cpu: CpuInfo }) {
  const statusColor = cpu.status === 'available' ? '#496957' : cpu.status === 'partial' ? '#f59e0b' : '#b45454';

  return (
    <section className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">CPU</h3>
        {cpu.status !== 'available' && (
          <span className={`text-[11px] font-medium px-2 py-1 rounded bg-[#f5f6f2] text-[${statusColor}]`}>
            {cpu.status}
          </span>
        )}
      </div>
      <div className="divide-y divide-[#d7dfd6]">
        {cpu.error && (
          <div className="px-5 py-3 bg-[#fbeaea] border border-[#b45454]/30">
            <p className="text-[12px] text-[#984747]">{cpu.error}</p>
          </div>
        )}
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Model</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{cpu.name ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Manufacturer</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{cpu.manufacturer ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Physical Cores</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{cpu.physicalCores ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Logical Processors</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{cpu.logicalProcessors ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Maximum Clock Speed</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatFrequency(cpu.maxClockSpeedMhz)}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Current Clock Speed</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatFrequency(cpu.currentClockSpeedMhz)}</span>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// GPU Section
// ============================================================================

function GpuSection({ gpus }: { gpus: GpuInfo[] }) {
  return (
    <section className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2]">
        <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">
          Graphics ({gpus.length})
        </h3>
      </div>
      <div className="divide-y divide-[#d7dfd6]">
        {gpus.map((gpu, index) => {
          const statusColor = gpu.status === 'available' ? '#496957' : gpu.status === 'partial' ? '#f59e0b' : '#b45454';
          return (
            <div key={`${gpu.name}-${index}`} className="px-5 py-4">
              {gpu.status !== 'available' && (
                <div className="mb-2">
                  <span className={`text-[11px] font-medium px-2 py-1 rounded bg-[#f5f6f2] text-[${statusColor}]`}>
                    {gpu.status}
                  </span>
                  {gpu.error && <p className="text-[11px] text-[#b45454] mt-1">{gpu.error}</p>}
                </div>
              )}
              <div className="flex items-center justify-between px-5 py-4">
                <span className="text-[13px] font-medium text-[#2e4037]">
                  GPU {gpus.length > 1 ? `#${index + 1}` : ''}
                </span>
                <span className="text-[13px] text-[#7d8d82] font-mono">
                  {gpu.manufacturer ? `${gpu.manufacturer} ${gpu.name}` : gpu.name}
                </span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Manufacturer</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{gpu.manufacturer ?? 'Not available'}</span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Dedicated Memory</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{formatBytes(gpu.dedicatedMemoryBytes)}</span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Maximum Shared Memory</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{formatBytes(gpu.sharedSystemMemoryBytes)}</span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Driver Version</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{gpu.driverVersion ?? 'Not available'}</span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Driver Date</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{formatDateTime(gpu.driverDate)}</span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Resolution</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{gpu.resolution ?? 'Not available'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================================
// Display Section
// ============================================================================

function DisplaySection({ displays }: { displays: DisplayInfo[] }) {
  return (
    <section className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2]">
        <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">
          Display ({displays.length} connected)
        </h3>
      </div>
      <div className="divide-y divide-[#d7dfd6]">
        {displays.map((display, index) => {
          return (
            <div key={index} className="px-5 py-4">
              <div className="flex items-center justify-between px-5 py-4">
                <span className="text-[13px] font-medium text-[#2e4037]">
                  Display {displays.length > 1 ? `#${index + 1}` : ''}
                </span>
                <span className="text-[13px] text-[#7d8d82] font-mono">
                  {display.name ?? 'Not available'}
                </span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Resolution</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">
                  {formatResolution(display.width, display.height)}
                </span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Refresh Rate</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{formatRefreshRate(display.refreshRateHz)}</span>
              </div>
              <div className="flex items-center justify-between px-5 py-4 border-t border-[#d7dfd6]/50">
                <span className="text-[13px] font-medium text-[#2e4037]">Orientation</span>
                <span className="text-[13px] text-[#7d8d82] font-mono">{display.orientation ?? 'Not available'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================================
// OS Section
// ============================================================================

function OsSection({ os }: { os: OsInfo }) {
  const statusColor = os.status === 'available' ? '#496957' : os.status === 'partial' ? '#f59e0b' : '#b45454';

  return (
    <section className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">Operating System</h3>
        {os.status !== 'available' && (
          <span className={`text-[11px] font-medium px-2 py-1 rounded bg-[#f5f6f2] text-[${statusColor}]`}>
            {os.status}
          </span>
        )}
      </div>
      <div className="divide-y divide-[#d7dfd6]">
        {os.error && (
          <div className="px-5 py-3 bg-[#fbeaea] border border-[#b45454]/30">
            <p className="text-[12px] text-[#984747]">{os.error}</p>
          </div>
        )}
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Edition</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{os.name ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Version</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{os.version ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Build</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{os.build ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Architecture</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{os.architecture ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Installation Date</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatDateTime(os.installDate)}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Last Boot Time</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatDateTime(os.lastBootTime)}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Kernel Version</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{os.kernelVersion ?? 'Not available'}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Hostname</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{os.hostname ?? 'Not available'}</span>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// Storage Section
// ============================================================================

function StorageSection({ storage }: { storage: StorageInfo[] }) {
  return (
    <section className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2]">
        <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">Storage</h3>
      </div>
      <div className="divide-y divide-[#d7dfd6]">
        {storage.map((drive, index) => {
          const statusColor = drive.status === 'available' ? '#496957' : drive.status === 'partial' ? '#f59e0b' : '#b45454';
          const total = drive.totalBytes;
          const used = drive.usedBytes;
          const pct = total !== null && used !== null && total > 0 ? Math.round((used / total) * 100) : null;

          return (
            <div key={`${drive.drive}-${index}`} className="px-5 py-4">
              {drive.status !== 'available' && (
                <div className="mb-2">
                  <span className={`text-[11px] font-medium px-2 py-1 rounded bg-[#f5f6f2] text-[${statusColor}]`}>
                    {drive.status}
                  </span>
                  {drive.error && <p className="text-[11px] text-[#b45454] mt-1">{drive.error}</p>}
                </div>
              )}
              <div className="flex items-center justify-between px-5 py-4">
                <span className="text-[13px] font-medium text-[#2e4037]">
                  {drive.volumeName ? `${drive.drive} (${drive.volumeName})` : drive.drive}
                </span>
                <span className="text-[13px] text-[#7d8d82] font-mono">
                  {drive.fileSystem ?? 'Not available'}
                </span>
              </div>
              <div className="px-5 py-2">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#7d8d82]">Used</span>
                  <span className="text-[#7d8d82] font-mono">{formatBytes(used)}</span>
                </div>
                <div className="h-1.5 bg-[#d7dfd6] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: pct !== null ? `${Math.min(pct, 100)}%` : '0%',
                      backgroundColor: statusColor,
                    }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] mt-1">
                <span className="text-[#7d8d82] font-mono">{formatBytes(total)} total</span>
                <span className="text-[#7d8d82] font-mono">{pct !== null ? `${pct}% used` : 'Not available'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================================
// Memory Section
// ============================================================================

function MemorySection({ memory }: { memory: MemoryInfo }) {
  return (
    <section className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2]">
        <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">Memory</h3>
      </div>
      <div className="divide-y divide-[#d7dfd6]">
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Total</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatBytes(memory.totalBytes)}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Available</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatBytes(memory.availableBytes)}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Used</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatBytes(memory.usedBytes)}</span>
        </div>
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-[13px] font-medium text-[#2e4037]">Usage</span>
          <span className="text-[13px] text-[#7d8d82] font-mono">{formatPercent(memory.usagePercent)}</span>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
// Apps Tab
// ============================================================================

interface AppsTabProps {
  userId: string | null;
  applications: AppSummary[];
  isLoading: boolean;
  error: string | null;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  showFavoritesOnly: boolean;
  setShowFavoritesOnly: (show: boolean) => void;
  onLaunch: (appId: string, appName: string) => void;
  onFavoriteToggle: (appId: string) => void;
  launchStates: Record<string, LaunchState>;
  onRefresh: () => void;
  favoritesRevision: number;
  recentRevision: number;
}

function AppsTab({
  userId,
  applications,
  isLoading,
  error,
  searchQuery,
  setSearchQuery,
  showFavoritesOnly,
  setShowFavoritesOnly,
  onLaunch,
  onFavoriteToggle,
  launchStates,
  onRefresh,
  favoritesRevision,
  recentRevision,
}: AppsTabProps) {
  // Filter applications
  const filteredApplications = useMemo(() => {
    let apps = applications;

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      apps = apps.filter(app =>
        app.name.toLowerCase().includes(query)
      );
    }

    // Filter by favorites
    if (showFavoritesOnly) {
      apps = apps.filter(app => isFavorite(userId, app.id));
    }

    return apps;
  }, [applications, searchQuery, showFavoritesOnly, favoritesRevision, userId]);

  // Get favorites
  const favoriteApps = useMemo(() =>
    applications.filter(app => isFavorite(userId, app.id))
  , [applications, favoritesRevision, userId]);

  // Get recent apps
  const recentAppsData = useMemo(() => loadRecentApps(userId), [recentRevision, userId]);
  const recentApps = useMemo(() =>
    recentAppsData
      .map(r => applications.find(a => a.id === r.id))
      .filter((a): a is AppSummary => a !== undefined)
  , [applications, recentAppsData]);

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col">
      {/* Header with search and filters */}
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-[#2e4037]">Applications</h3>
          <div className="flex items-center gap-2">
            <Tooltip content="Refresh application catalogue" position="top">
              <button
                type="button"
                onClick={() => void onRefresh()}
                disabled={isLoading}
                aria-label="Refresh application catalogue"
                className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
              >
                <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Search bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#829087]" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search applications..."
            className="w-full pl-10 pr-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#829087] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
            aria-label="Search applications"
          />
        </div>

        {/* Filter toggles */}
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showFavoritesOnly}
              onChange={(e) => setShowFavoritesOnly(e.target.checked)}
              className="w-4 h-4 rounded border-[#d7dfd6] text-[#496957] focus:ring-2 focus:ring-[#496957]/20"
            />
            <span className="text-sm text-[#2e4037]">Favorites only</span>
          </label>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="bg-white border border-[#b45454]/40 rounded-xl p-4 mb-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0" aria-hidden="true" />
            <p className="text-[13px] text-[#2e4037]">{error}</p>
          </div>
        </div>
      )}

      {/* Favorites section */}
      {favoriteApps.length > 0 && (
        <section className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-[#2e4037] flex items-center gap-2">
              <Star className="w-4 h-4 text-[#f59e0b]" aria-hidden="true" />
              Favorites
            </h4>
            <span className="text-xs text-[#829087]">{favoriteApps.length}</span>
          </div>
          <ApplicationGrid
            userId={userId}
            applications={favoriteApps}
            onLaunch={onLaunch}
            onFavoriteToggle={onFavoriteToggle}
            launchStates={launchStates}
          />
        </section>
      )}

      {/* Recently launched section */}
      {recentApps.length > 0 && (
        <section className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-[#2e4037] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#829087]" aria-hidden="true" />
              Recently Launched
            </h4>
            <span className="text-xs text-[#829087]">{recentApps.length}</span>
          </div>
          <ApplicationGrid
            userId={userId}
            applications={recentApps}
            onLaunch={onLaunch}
            onFavoriteToggle={onFavoriteToggle}
            launchStates={launchStates}
          />
        </section>
      )}

      {/* All applications section */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-[#2e4037]">All Applications</h4>
          <span className="text-xs text-[#829087]">{filteredApplications.length}</span>
        </div>
        {isLoading ? (
          <div className="bg-white border border-[#d7dfd6] rounded-xl p-10 flex flex-col items-center gap-3 text-center">
            <Loader2 className="w-6 h-6 text-[#496957] animate-spin" aria-hidden="true" />
            <p className="text-[13px] text-[#7d8d82]">Loading applications...</p>
          </div>
        ) : error ? (
          <div className="bg-white border border-[#b45454]/40 rounded-xl p-6">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0" aria-hidden="true" />
              <p className="text-[13px] text-[#2e4037]">{error}</p>
            </div>
          </div>
        ) : filteredApplications.length === 0 ? (
          <div className="bg-white border border-[#d7dfd6] rounded-xl p-10 flex flex-col items-center gap-3 text-center">
            <Square className="w-12 h-12 text-[#c9d7cc]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#7d8d82]">No applications found</p>
            <p className="text-xs text-[#829087]">Try adjusting your search or filters</p>
          </div>
        ) : (
          <ApplicationGrid
            userId={userId}
            applications={filteredApplications}
            onLaunch={onLaunch}
            onFavoriteToggle={onFavoriteToggle}
            launchStates={launchStates}
          />
        )}
      </section>
    </div>
  );
}

// ============================================================================
// Application Grid
// ============================================================================

function ApplicationGrid({
  userId,
  applications,
  onLaunch,
  onFavoriteToggle,
  launchStates,
}: {
  userId: string | null;
  applications: AppSummary[];
  onLaunch: (appId: string, appName: string) => void;
  onFavoriteToggle: (appId: string) => void;
  launchStates: Record<string, LaunchState>;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 p-4">
      {applications.map(app => (
        <ApplicationCard
          key={app.id}
          userId={userId}
          app={app}
          onLaunch={onLaunch}
          onFavoriteToggle={onFavoriteToggle}
          launchState={launchStates[app.id] || { status: 'idle', message: '' }}
        />
      ))}
    </div>
  );
}

function ApplicationCard({
  userId,
  app,
  onLaunch,
  onFavoriteToggle,
  launchState,
}: {
  userId: string | null;
  app: AppSummary;
  onLaunch: (appId: string, appName: string) => void;
  onFavoriteToggle: (appId: string) => void;
  launchState: LaunchState;
}) {
  const fav = isFavorite(userId, app.id);
  const launchStatus = launchState.status;
  const hasLaunched = launchStatus === 'success' || launchStatus === 'error';
  const iconSource = getAppIconSource(app);
  const { label: fallbackLabel, ...fallbackStyle } = getAppFallbackTone(app);
  const metadataLine = getAppMetadataLine(app);

  const handleLaunch = () => {
    onLaunch(app.id, app.name);
  };

  return (
    <div className="group p-4 bg-white rounded-xl border border-[#d7dfd6] hover:border-[#496957] hover:shadow-sm focus-within:border-[#496957] focus-within:ring-2 focus-within:ring-[#496957]/20 transition-all">
      <div className="flex items-start gap-3">
        <div
          className="w-12 h-12 rounded-xl border flex items-center justify-center overflow-hidden flex-shrink-0"
          style={fallbackStyle}
        >
          {iconSource ? (
            <img
              src={iconSource}
              alt=""
              className="w-full h-full object-contain"
              draggable={false}
            />
          ) : (
            <span className="text-[18px] font-semibold leading-none" aria-hidden="true">
              {fallbackLabel}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold text-[#2e4037] leading-snug break-words" title={app.name}>
            {app.name}
          </p>
          <p className="mt-0.5 text-[11px] text-[#7d8d82] truncate" title={metadataLine ?? undefined}>
            {metadataLine ?? 'Installed application'}
          </p>
        </div>
        <Tooltip content={fav ? 'Remove from favorites' : 'Add to favorites'} position="top">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFavoriteToggle(app.id);
            }}
            className={`p-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
              fav
                ? 'text-[#f59e0b] bg-[#fefce8]'
                : 'text-[#829087] hover:text-[#496957] hover:bg-[#eef2ed]'
            }`}
            aria-label={fav ? `Remove ${app.name} from favorites` : `Add ${app.name} to favorites`}
            aria-pressed={fav}
          >
            <Star className={`w-4 h-4 ${fav ? 'fill-current' : ''}`} aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="inline-flex items-center rounded-full bg-[#f2f4ef] px-2 py-1 text-[10px] font-medium text-[#7d8d82] truncate">
          {fav ? 'Favorite' : app.category ?? 'Application'}
        </span>
        <Tooltip content={launchStatus === 'loading' ? 'Launching...' : `Launch ${app.name}`} position="top">
          <button
            type="button"
            onClick={handleLaunch}
            disabled={launchStatus === 'loading'}
            aria-busy={launchStatus === 'loading'}
            aria-label={`Launch ${app.name}`}
            className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[11px] font-medium bg-[#496957] text-white transition-colors hover:bg-[#3d5a4b] active:bg-[#385244] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-wait disabled:opacity-80"
          >
            {launchStatus === 'loading' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Launching...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Launch
              </>
            )}
          </button>
        </Tooltip>
      </div>

      {/* Launch status message */}
      {hasLaunched && (
        <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium leading-snug ${
          launchStatus === 'success'
            ? 'border-[#496957]/30 bg-[#496957]/10 text-[#385244]'
            : 'border-[#b45454]/30 bg-[#fbeaea] text-[#984747]'
        }`}>
          {launchStatus === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-px text-[#496957]" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-px text-[#b45454]" aria-hidden="true" />
          )}
          <span>{launchState.message}</span>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Live Resources Tab
// ============================================================================

interface SeriesPoint {
  at: number;
  value: number | null;
}

/** A sparkline drawn only from samples actually returned by the backend. */
function Sparkline({
  values,
  color,
  label,
}: {
  values: SeriesPoint[];
  color: string;
  label: string;
}) {
  const samples = values.filter(
    (point): point is SeriesPoint & { value: number } =>
      point.value !== null && Number.isFinite(point.value)
  );

  if (samples.length < 2) {
    return (
      <div className="flex h-8 items-center rounded-md border border-dashed border-[#d7dfd6] px-2 text-[10px] text-[#829087]">
        Collecting real samples…
      </div>
    );
  }

  const minimum = Math.min(...samples.map((sample) => sample.value));
  const maximum = Math.max(...samples.map((sample) => sample.value));
  const span = maximum - minimum || 1;
  const points = samples
    .map((sample, index) => {
      const x = (index / (samples.length - 1)) * 100;
      const y = 29 - ((sample.value - minimum) / span) * 25;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="h-8 w-full"
      role="img"
      aria-label={label}
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Meter({ value, color }: { value: number | null; color: string }) {
  const percent = clampPercent(value);
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[#d7dfd6]" aria-hidden="true">
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: percent === null ? '0%' : `${percent}%`, backgroundColor: color }}
      />
    </div>
  );
}

function ResourceCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-[#d7dfd6] bg-white">
      <div className="flex items-center gap-2 border-b border-[#d7dfd6] bg-[#f5f6f2] px-4 py-3">
        {icon}
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#496957]">{title}</h3>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">{children}</div>
    </section>
  );
}

function NetworkInterfaceRows({ network }: { network: NetworkInfo }) {
  if (network.interfaces.length === 0) {
    return <p className="text-[11px] text-[#829087]">No network interfaces reported.</p>;
  }

  return (
    <div className="space-y-1.5">
      {network.interfaces.slice(0, 4).map((iface) => (
        <div key={iface.name} className="flex items-center justify-between gap-2 text-[10px]">
          <span className="min-w-0 truncate text-[#7d8d82]" title={iface.name}>
            {iface.name}
          </span>
          <span className="flex-shrink-0 font-mono text-[#2e4037]">
            {formatRate(iface.receivedBytesPerSec)} ↓ · {formatRate(iface.sentBytesPerSec)} ↑
          </span>
        </div>
      ))}
    </div>
  );
}

interface ResourcesTabProps {
  snapshot: SystemInformation | null;
  isLoading: boolean;
  error: string | null;
  lastUpdated: number | null;
  cpuHistory: CpuHistorySample[];
  memoryHistory: MemoryHistorySample[];
  networkHistory: NetworkHistorySample[];
  diskHistory: Array<{ at: number; drives: StorageInfo[] }>;
}

function ResourcesTab({
  snapshot,
  isLoading,
  error,
  lastUpdated,
  cpuHistory,
  memoryHistory,
  networkHistory,
  diskHistory,
}: ResourcesTabProps) {
  if (isLoading && !snapshot) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-[#d7dfd6] bg-white p-10 text-center">
        <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-[#496957]" aria-hidden="true" />
        <p className="text-[13px] text-[#7d8d82]">Collecting the first live hardware sample…</p>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="mx-auto max-w-5xl rounded-xl border border-[#b45454]/40 bg-white p-6">
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-px h-5 w-5 flex-shrink-0 text-[#b45454]" aria-hidden="true" />
          <p className="text-[13px] text-[#2e4037]">
            {error ?? 'Live resource information is unavailable. Use the refresh control to try again.'}
          </p>
        </div>
      </div>
    );
  }

  const cpu = snapshot.cpu;
  const memory = snapshot.memory;
  const network = snapshot.network;
  const gpu = snapshot.gpus[0] ?? null;
  const primaryDrive =
    snapshot.storage.find((drive) => drive.status === 'available') ?? snapshot.storage[0] ?? null;
  const primaryDrivePercent = primaryDrive ? storageUsedPercent(primaryDrive) : null;
  const warningParts = [
    statusLabel(cpu.usageStatus),
    statusLabel(cpu.status),
    statusLabel(memory.status),
    statusLabel(network.status),
  ].filter((part): part is string => Boolean(part));

  const diskSeries = diskHistory.map((sample) => {
    const drive =
      sample.drives.find((candidate) => candidate.drive === primaryDrive?.drive) ?? sample.drives[0];
    return { at: sample.at, value: drive ? storageUsedPercent(drive) : null };
  });

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-[#2e4037]">Live resource monitoring</h3>
          <p className="text-[11px] text-[#829087]">
            Updated {formatClockTime(lastUpdated)} · values come from this computer, not sample data
          </p>
        </div>
        <span className="rounded-full bg-[#eef2ed] px-2.5 py-1 text-[10px] text-[#496957]">
          {warningParts.length > 0 ? `Partial data: ${warningParts.join(', ')}` : 'Live telemetry'}
        </span>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-[#b45454]/30 bg-[#fbeaea] px-3 py-2 text-[11px] text-[#984747]">
          <AlertCircle className="mt-px h-4 w-4 flex-shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ResourceCard
          title="CPU"
          icon={<Cpu className="h-4 w-4 text-[#496957]" aria-hidden="true" />}
        >
          <div>
            <p className="text-[22px] font-semibold text-[#2e4037]">
              {formatPercent(cpu.cpuUsagePercent)}
            </p>
            <p className="truncate text-[11px] text-[#7d8d82]" title={cpu.name ?? undefined}>
              {cpu.name ?? 'Processor name unavailable'}
            </p>
          </div>
          <Meter value={cpu.cpuUsagePercent} color="#496957" />
          <Sparkline
            values={cpuHistory.map((sample) => ({ at: sample.at, value: sample.value }))}
            color="#496957"
            label="Real CPU utilization history"
          />
          <p className="text-[10px] text-[#829087]">
            {cpu.logicalProcessors ?? '?'} logical · {cpu.physicalCores ?? '?'} physical · sample interval{' '}
            {cpu.sampleIntervalMs !== null ? `${cpu.sampleIntervalMs} ms` : 'collecting'}
          </p>
          {(cpu.usageError ?? cpu.error) && (
            <p className="text-[10px] text-[#984747]">{cpu.usageError ?? cpu.error}</p>
          )}
        </ResourceCard>

        <ResourceCard
          title="Memory"
          icon={<MemoryStick className="h-4 w-4 text-[#3b82f6]" aria-hidden="true" />}
        >
          <div>
            <p className="text-[22px] font-semibold text-[#2e4037]">
              {formatPercent(memory.usagePercent)}
            </p>
            <p className="text-[11px] text-[#7d8d82]">
              {formatBytes(memory.usedBytes)} of {formatBytes(memory.totalBytes)}
            </p>
          </div>
          <Meter value={memory.usagePercent} color="#3b82f6" />
          <Sparkline
            values={memoryHistory.map((sample) => ({ at: sample.at, value: sample.value }))}
            color="#3b82f6"
            label="Real memory utilization history"
          />
          <p className="text-[10px] text-[#829087]">
            {formatBytes(memory.availableBytes)} available
          </p>
          {memory.error && <p className="text-[10px] text-[#984747]">{memory.error}</p>}
        </ResourceCard>

        <ResourceCard
          title="Storage"
          icon={<HardDrive className="h-4 w-4 text-[#8b5cf6]" aria-hidden="true" />}
        >
          {primaryDrive ? (
            <>
              <div>
                <p className="text-[22px] font-semibold text-[#2e4037]">
                  {formatPercent(primaryDrivePercent)}
                </p>
                <p className="truncate text-[11px] text-[#7d8d82]" title={primaryDrive.drive}>
                  {primaryDrive.volumeName
                    ? `${primaryDrive.drive} (${primaryDrive.volumeName})`
                    : primaryDrive.drive}
                </p>
              </div>
              <Meter value={primaryDrivePercent} color="#8b5cf6" />
              <Sparkline
                values={diskSeries}
                color="#8b5cf6"
                label="Real disk usage history"
              />
              <p className="text-[10px] text-[#829087]">
                {formatBytes(primaryDrive.usedBytes)} of {formatBytes(primaryDrive.totalBytes)} ·{' '}
                {primaryDrive.fileSystem ?? 'filesystem unavailable'}
              </p>
            </>
          ) : (
            <p className="text-[11px] text-[#829087]">No storage device was reported.</p>
          )}
          {snapshot.storage.length > 1 && (
            <div className="space-y-1 border-t border-[#d7dfd6] pt-2">
              {snapshot.storage.slice(0, 4).map((drive, index) => (
                <div key={`${drive.drive}-${index}`} className="flex justify-between text-[10px]">
                  <span className="text-[#7d8d82]">{drive.drive}</span>
                  <span className="font-mono text-[#2e4037]">{formatPercent(storageUsedPercent(drive))}</span>
                </div>
              ))}
            </div>
          )}
          {primaryDrive?.error && <p className="text-[10px] text-[#984747]">{primaryDrive.error}</p>}
        </ResourceCard>

        <ResourceCard
          title="Graphics"
          icon={<Monitor className="h-4 w-4 text-[#f59e0b]" aria-hidden="true" />}
        >
          {gpu ? (
            <>
              <div>
                <p className="break-words text-[13px] font-semibold text-[#2e4037]">
                  {gpu.manufacturer ? `${gpu.manufacturer} ${gpu.name}` : gpu.name}
                </p>
                <p className="text-[11px] text-[#7d8d82]">Utilization: not available</p>
              </div>
              <div className="rounded-md border border-dashed border-[#e6d8bb] bg-[#fbf7ef] px-2 py-2 text-[10px] leading-relaxed text-[#8a6d2f]">
                {gpu.utilizationUnavailableReason ??
                  'Windows telemetry exposes adapter details here, but not a reliable utilization percentage.'}
              </div>
              <p className="text-[10px] text-[#829087]">
                Dedicated {formatBytes(gpu.dedicatedMemoryBytes)} · shared{' '}
                {formatBytes(gpu.sharedSystemMemoryBytes)}
              </p>
              {gpu.resolution && (
                <p className="text-[10px] text-[#829087]">Resolution {gpu.resolution}</p>
              )}
              {gpu.error && <p className="text-[10px] text-[#984747]">{gpu.error}</p>}
            </>
          ) : (
            <p className="text-[11px] text-[#829087]">No graphics adapter was reported.</p>
          )}
        </ResourceCard>

        <ResourceCard
          title="Network"
          icon={<Activity className="h-4 w-4 text-[#0d9488]" aria-hidden="true" />}
        >
          <div>
            <p className="text-[18px] font-semibold text-[#2e4037]">
              {formatRate(network.receivedBytesPerSec)} <span className="text-[#496957]">↓</span>
            </p>
            <p className="text-[13px] text-[#7d8d82]">
              {formatRate(network.sentBytesPerSec)} <span className="text-[#496957]">↑</span>
            </p>
          </div>
          <Sparkline
            values={networkHistory.map((sample) => ({ at: sample.at, value: sample.receivedBytesPerSec }))}
            color="#0d9488"
            label="Real inbound network rate history"
          />
          <Sparkline
            values={networkHistory.map((sample) => ({ at: sample.at, value: sample.sentBytesPerSec }))}
            color="#496957"
            label="Real outbound network rate history"
          />
          <p className="text-[10px] text-[#829087]">
            Active: {network.activeInterface ?? 'not determined'}
            {network.sampleIntervalMs !== null ? ` · ${network.sampleIntervalMs} ms` : ''}
          </p>
          <NetworkInterfaceRows network={network} />
          {network.error && <p className="text-[10px] text-[#984747]">{network.error}</p>}
        </ResourceCard>
      </div>
    </div>
  );
}

export default ComputerPage;
