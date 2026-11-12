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
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Tooltip, DisabledButton } from '../components/Tooltip';

// ============================================================================
// Types matching the Rust backend contract (camelCase)
// ============================================================================

type CollectionStatus = 'available' | 'partial' | 'unavailable';

interface CpuInfo {
  name: string | null;
  manufacturer: string | null;
  physicalCores: number | null;
  logicalProcessors: number | null;
  maxClockSpeedMhz: number | null;
  currentClockSpeedMhz: number | null;
  status: CollectionStatus;
  error: string | null;
}

interface GpuInfo {
  name: string;
  manufacturer: string | null;
  vendorId: number | null;
  dedicatedMemoryBytes: number | null;
  sharedSystemMemoryBytes: number | null;
  driverVersion: string | null;
  driverDate: string | null;
  resolution: string | null;
  status: CollectionStatus;
  error: string | null;
}

interface DisplayInfo {
  name: string | null;
  width: number | null;
  height: number | null;
  refreshRateHz: number | null;
  orientation: string | null;
}

interface OsInfo {
  name: string | null;
  version: string | null;
  build: string | null;
  architecture: string | null;
  installDate: string | null;
  lastBootTime: string | null;
  kernelVersion: string | null;
  hostname: string | null;
  status: CollectionStatus;
  error: string | null;
}

interface StorageInfo {
  drive: string;
  volumeName: string | null;
  fileSystem: string | null;
  totalBytes: number | null;
  usedBytes: number | null;
  freeBytes: number | null;
  status: CollectionStatus;
  error: string | null;
}

interface MemoryInfo {
  totalBytes: number | null;
  availableBytes: number | null;
  usedBytes: number | null;
  usagePercent: number | null;
}

interface SystemInformation {
  cpu: CpuInfo;
  gpus: GpuInfo[];
  displays: DisplayInfo[];
  operatingSystem: OsInfo;
  storage: StorageInfo[];
  memory: MemoryInfo;
}

type CalculatorLaunchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string };

function getLaunchErrorMessage(error: unknown) {
  if (typeof error === 'string' && error.trim()) return error;
  return 'Unable to launch Calculator. Please try again.';
}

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

// ============================================================================
// ComputerPage
// ============================================================================

export function ComputerPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'apps' | 'terminal' | 'resources'>('overview');
  const [systemInfo, setSystemInfo] = useState<SystemInformation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshInProgress, setRefreshInProgress] = useState(false);
  const hasLoadedRef = useRef(false);
  const refreshGenerationRef = useRef(0);

  const loadSystemInfo = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const info = await invoke<SystemInformation>('get_system_info');
      setSystemInfo(info);
    } catch (error) {
      console.error('[ComputerPage] Failed to load system info:', error);
      setError('AuraOS could not collect system information. Please try again.');
    } finally {
      setIsLoading(false);
      setRefreshInProgress(false);
    }
  };

  const refreshSystemInfo = async () => {
    if (refreshInProgress) return;
    setRefreshInProgress(true);
    refreshGenerationRef.current += 1;
    const generation = refreshGenerationRef.current;
    await loadSystemInfo();
    // If a newer refresh started while this one was in flight, don't overwrite
    if (generation !== refreshGenerationRef.current) return;
  };

  useEffect(() => {
    // Only load on first mount. Subsequent visits preserve the cached data.
    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true;
      void loadSystemInfo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
            <p className="text-[11px] text-[#829087]">System information and control</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshSystemInfo()}
            disabled={isLoading || refreshInProgress}
            aria-label="Refresh"
            title="Refresh system information"
            className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
          >
            <RefreshCw className={`w-5 h-5 ${(isLoading || refreshInProgress) ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
          <DisabledButton aria-label="Settings" title="System settings will be available in Phase 4">
            <Settings className="w-5 h-5" aria-hidden="true" />
          </DisabledButton>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-[#d7dfd6] bg-white px-[17px_16px] flex-shrink-0 overflow-x-auto">
        {[
          { id: 'overview' as const, label: 'Overview', icon: Monitor },
          { id: 'apps' as const, label: 'Applications', icon: Square },
          { id: 'terminal' as const, label: 'Terminal', icon: Cpu },
          { id: 'resources' as const, label: 'Resources', icon: Activity },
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
              />
            )}
            {activeTab === 'apps' && <AppsTab />}
            {activeTab === 'terminal' && <TerminalTab />}
            {activeTab === 'resources' && <ResourcesTab />}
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
}: {
  systemInfo: SystemInformation | null;
  isLoading: boolean;
  error: string | null;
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
                <div className="flex items-center justify-between text-[11px] mt-1">
                  <span className="text-[#7d8d82] font-mono">{formatBytes(total)} total</span>
                  <span className="text-[#7d8d82] font-mono">{pct !== null ? `${pct}% used` : 'Not available'}</span>
                </div>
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

function AppsTab() {
  const [calculatorLaunch, setCalculatorLaunch] = useState<CalculatorLaunchState>({ status: 'idle' });
  const launchInProgress = useRef(false);

  const apps = [
    { name: 'Firefox', category: 'Web Browser', status: 'running', icon: GlobeIcon },
    { name: 'VS Code', category: 'Development', status: 'running', icon: CodeIcon },
    { name: 'Terminal', category: 'System', status: 'running', icon: TerminalIcon },
    { name: 'Files', category: 'File Manager', status: 'stopped', icon: FolderIcon },
    { name: 'Settings', category: 'System', status: 'stopped', icon: SettingsIcon },
    { name: 'Calculator', category: 'Utility', status: 'stopped', icon: CalculatorIcon },
  ];

  const handleLaunchCalculator = async () => {
    if (launchInProgress.current) return;

    launchInProgress.current = true;
    setCalculatorLaunch({ status: 'loading' });

    try {
      const message = await invoke<string>('launch_calculator');
      setCalculatorLaunch({
        status: 'success',
        message: message || 'Calculator launched.',
      });
    } catch (error) {
      setCalculatorLaunch({
        status: 'error',
        message: getLaunchErrorMessage(error),
      });
    } finally {
      launchInProgress.current = false;
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-full">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-[14px] font-semibold text-[#2e4037]">Installed Applications (Sample Data)</h3>
        <div className="flex items-center gap-2">
          <input type="text" placeholder="Search apps..." className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#7d8d82] w-64" />
        </div>
      </div>
      <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden h-full">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 h-full">
          {apps.map((app) => (
            <AppCard
              key={app.name}
              app={app}
              launchState={app.name === 'Calculator' ? calculatorLaunch : undefined}
              onLaunch={app.name === 'Calculator' ? handleLaunchCalculator : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function GlobeIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>;
}
function CodeIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>;
}
function TerminalIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>;
}
function FolderIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>;
}
function SettingsIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
}
function CalculatorIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="10" x2="16" y2="14"/><line x1="12" y1="14" x2="12" y2="18"/></svg>;
}

// ============================================================================
// Terminal Tab
// ============================================================================

function TerminalTab() {
  return (
    <div className="max-w-4xl mx-auto h-full">
      <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden h-full flex flex-col">
        <div className="px-5 py-3 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[#e03e3e]" />
              <div className="w-3 h-3 rounded-full bg-[#ecc94b]" />
              <div className="w-3 h-3 rounded-full bg-[#38a169]" />
            </div>
            <span className="text-[12px] text-[#7d8d82] font-mono">terminal@auraos:~$ — Sample Data</span>
          </div>
          <div className="flex items-center gap-2">
            <DisabledButton title="New tab will be available in Phase 4">+</DisabledButton>
            <DisabledButton title="Split pane will be available in Phase 4">⧉</DisabledButton>
          </div>
        </div>
        <div className="p-4 font-mono text-[13px] bg-[#1e1e20] text-[#e1e1e3] h-[400px] overflow-y-auto">
          <div className="text-[#7d8d82] mb-4">Welcome to AuraOS Terminal</div>
          <div className="text-[#496957] mb-2">➜  ~ echo "AuraOS Terminal - Visual Demo"</div>
          <div className="text-[#e1e1e3] mb-2">AuraOS Terminal - Visual Demo</div>
          <div className="text-[#496957] mb-2">➜  ~ uname -a</div>
          <div className="text-[#e1e1e3] mb-2">Linux auraos-desktop 6.8.0-31-generic #31-Ubuntu SMP x86_64 GNU/Linux</div>
          <div className="text-[#496957] mb-2">➜  ~ _</div>
          <div className="flex items-center gap-2">
            <span className="text-[#496957]">➜  ~ </span>
            <input type="text" className="flex-1 bg-transparent border-none outline-none text-[#e1e1e3] font-mono text-[13px]" placeholder="Type a command..." disabled title="Terminal functionality will be available in Phase 4" />
          </div>
        </div>
        <p className="text-sm text-[#7d8d82] mt-4 text-center">Terminal functionality will be available in Phase 4</p>
      </div>
    </div>
  );
}

// ============================================================================
// Resources Tab
// ============================================================================

function ResourcesTab() {
  const resources = [
    { label: 'CPU Usage', value: '12%', icon: Cpu, color: '#496957', progress: 12 },
    { label: 'Memory', value: '3.8 / 32 GB', icon: MemoryStick, color: '#3b82f6', progress: 12 },
    { label: 'Disk', value: '153 / 1000 GB', icon: HardDrive, color: '#8b5cf6', progress: 15 },
    { label: 'GPU', value: '8%', icon: Monitor, color: '#f59e0b', progress: 8 },
    { label: 'Network ↑', value: '2.4 Mbps', icon: Monitor, color: '#06b6d4', progress: 5 },
    { label: 'Network ↓', value: '15.7 Mbps', icon: Monitor, color: '#06b6d4', progress: 8 },
    { label: 'Temperature', value: '42°C', icon: Monitor, color: '#ef4444', progress: 30 },
    { label: 'Battery', value: '87%', icon: Monitor, color: '#496957', progress: 87 },
  ];

  return (
    <div className="max-w-4xl mx-auto h-full">
      <p className="mb-4 text-sm text-[#7d8d82] text-center">Resource monitoring (Sample Data) - live data in Phase 4</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 h-full">
        {resources.map((resource) => (
          <ResourceCard key={resource.label} {...resource} />
        ))}
      </div>
    </div>
  );
}

function AppCard({
  app,
  launchState,
  onLaunch,
}: {
  app: { name: string; category: string; status: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> };
  launchState?: CalculatorLaunchState;
  onLaunch?: () => void;
}) {
  const Icon = app.icon;
  const isRunning = app.status === 'running';
  const isLaunching = launchState?.status === 'loading';
  const launchMessage =
    launchState?.status === 'loading'
      ? 'Launching Calculator...'
      : launchState?.status === 'success' || launchState?.status === 'error'
        ? launchState.message
        : '';
  const launchMessageClasses =
    launchState?.status === 'success'
      ? 'border-[#496957]/30 bg-[#496957]/10 text-[#385244]'
      : launchState?.status === 'error'
        ? 'border-[#b45454]/30 bg-[#fbeaea] text-[#984747]'
        : 'border-[#d7dfd6] bg-white text-[#7d8d82]';

  return (
    <div className="p-4 bg-[#f5f6f2] rounded-lg border border-[#d7dfd6] hover:border-[#496957]/50 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-white border border-[#d7dfd6] flex items-center justify-center">
            <Icon className="w-6 h-6 text-[#496957]" aria-hidden="true" />
          </div>
          <div>
            <p className="font-medium text-[#2e4037]">{app.name}</p>
            <p className="text-[12px] text-[#7d8d82]">{app.category}</p>
          </div>
        </div>
        <span className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium ${
          isRunning
            ? 'bg-[#496957]/10 text-[#496957]'
            : 'bg-[#d7dfd6] text-[#7d8d82]'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-[#496957]' : 'bg-[#7d8d82]'}`} />
          {isRunning ? 'Running' : 'Stopped'}
        </span>
      </div>
      <div className="mt-3 flex gap-2">
        {onLaunch ? (
          <button
            type="button"
            onClick={onLaunch}
            disabled={isLaunching}
            aria-busy={isLaunching}
            aria-label={isLaunching ? 'Launching Calculator' : 'Launch Calculator'}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[11px] font-medium transition-colors bg-[#496957] text-white hover:bg-[#3d5a4b] active:bg-[#385244] disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
          >
            {isLaunching ? (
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
        ) : (
          <Tooltip content={isRunning ? 'Stop application will be available in Phase 4' : 'Launch application will be available in Phase 4'} position="top">
            <button className={`flex-1 py-2 px-3 rounded-lg text-[11px] font-medium transition-colors opacity-50 cursor-not-allowed ${
              isRunning
                ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]'
                : 'bg-[#496957] text-white'
            }`} aria-disabled="true">
              {isRunning ? 'Stop' : 'Launch'}
            </button>
          </Tooltip>
        )}
        <Tooltip content="App details will be available in Phase 4" position="top">
          <button className="px-3 py-2 rounded-lg text-[11px] font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] hover:bg-[#d7dfd6] transition-colors opacity-50 cursor-not-allowed" aria-disabled="true">
            Details
          </button>
        </Tooltip>
      </div>
      {onLaunch && (
        <div role="status" aria-live="polite" aria-atomic="true">
          {launchMessage && (
            <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium leading-snug ${launchMessageClasses}`}>
              {launchState?.status === 'loading' ? (
                <Loader2 className="w-3.5 h-3.5 flex-shrink-0 mt-px animate-spin" aria-hidden="true" />
              ) : launchState?.status === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-px" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-px" aria-hidden="true" />
              )}
              <span>{launchMessage}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ResourceCard({ label, value, icon: Icon, color, progress }: { label: string; value: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string; progress: number }) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl p-5 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}15` }}>
          <Icon className="w-5 h-5" style={{ color }} aria-hidden="true" />
        </div>
        <div className="text-right">
          <p className="text-[20px] font-bold text-[#2e4037]" style={{ color }}>{value}</p>
        </div>
      </div>
      <p className="text-[12px] text-[#7d8d82] mb-3">{label} (Sample Data)</p>
      <div className="h-2 bg-[#d7dfd6] rounded-full overflow-hidden flex-1">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progress}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
