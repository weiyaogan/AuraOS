/**
 * useSystemResources Hook
 *
 * Polls the real `get_system_info` Tauri command for live system telemetry.
 * No sample is fabricated: when the backend reports `null`, the hook records
 * `null` and leaves it to the UI to describe the value as unavailable.
 *
 * The command returns CPU/memory/network/storage together, so every poll
 * refreshes all sections. Storage is only *published* on the slower disk
 * cadence via `diskUpdated` / `diskHistory`.
 */

import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState } from 'react';

// ============================================================================
// Contract types (camelCase, matching the Rust serde contract)
// ============================================================================

export type CollectionStatus = 'available' | 'partial' | 'unavailable';

export interface CpuInfo {
  name: string | null;
  manufacturer: string | null;
  physicalCores: number | null;
  logicalProcessors: number | null;
  maxClockSpeedMhz: number | null;
  currentClockSpeedMhz: number | null;
  status: CollectionStatus;
  error: string | null;
  cpuUsagePercent: number | null;
  perCoreUsagePercent: number[];
  sampleIntervalMs: number | null;
  usageStatus: CollectionStatus;
  usageError: string | null;
}

export interface GpuInfo {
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
  utilizationUnavailableReason: string | null;
}

export interface DisplayInfo {
  name: string | null;
  width: number | null;
  height: number | null;
  refreshRateHz: number | null;
  orientation: string | null;
}

export interface OsInfo {
  name: string | null;
  version: string | null;
  displayVersion: string | null;
  build: string | null;
  architecture: string | null;
  installDate: string | null;
  lastBootTime: string | null;
  uptimeSeconds: number | null;
  kernelVersion: string | null;
  hostname: string | null;
  status: CollectionStatus;
  error: string | null;
}

export interface StorageInfo {
  drive: string;
  volumeName: string | null;
  fileSystem: string | null;
  totalBytes: number | null;
  usedBytes: number | null;
  freeBytes: number | null;
  usedPercent: number | null;
  status: CollectionStatus;
  error: string | null;
}

export interface MemoryInfo {
  totalBytes: number | null;
  availableBytes: number | null;
  usedBytes: number | null;
  usagePercent: number | null;
  status: CollectionStatus;
  error: string | null;
}

export interface NetworkInterfaceInfo {
  name: string;
  receivedBytes: number;
  sentBytes: number;
  receivedBytesPerSec: number | null;
  sentBytesPerSec: number | null;
  status: CollectionStatus;
}

export interface NetworkInfo {
  interfaces: NetworkInterfaceInfo[];
  receivedBytesPerSec: number | null;
  sentBytesPerSec: number | null;
  activeInterface: string | null;
  sampleIntervalMs: number | null;
  status: CollectionStatus;
  error: string | null;
}

export interface SystemInfo {
  cpu: CpuInfo;
  gpus: GpuInfo[];
  displays: DisplayInfo[];
  operatingSystem: OsInfo;
  storage: StorageInfo[];
  memory: MemoryInfo;
  network: NetworkInfo;
}

/** Alias matching the name used by the existing ComputerPage types. */
export type SystemInformation = SystemInfo;

// ============================================================================
// Hook API
// ============================================================================

export interface UseSystemResourcesOptions {
  /** Poll interval for CPU/memory/network samples. Default: 1500 ms. */
  intervalMs?: number;
  /** Whether polling is active. Default: true. */
  enabled?: boolean;
}

export interface ResourceSample {
  at: number;
  cpuUsagePercent: number | null;
  memoryUsagePercent: number | null;
  receivedBytesPerSec: number | null;
  sentBytesPerSec: number | null;
}

export interface CpuHistorySample {
  at: number;
  value: number | null;
}

export interface MemoryHistorySample {
  at: number;
  value: number | null;
}

export interface NetworkHistorySample {
  at: number;
  receivedBytesPerSec: number | null;
  sentBytesPerSec: number | null;
}

export interface DiskHistorySample {
  at: number;
  drives: StorageInfo[];
}

export interface UseSystemResourcesResult {
  snapshot: SystemInfo | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  lastUpdated: number | null;
  diskUpdated: number | null;
  refresh: () => Promise<void>;
  history: ResourceSample[];
  cpuHistory: CpuHistorySample[];
  memoryHistory: MemoryHistorySample[];
  networkHistory: NetworkHistorySample[];
  diskHistory: DiskHistorySample[];
}

const DEFAULT_INTERVAL_MS = 1500;
const MIN_INTERVAL_MS = 250;
const DISK_REFRESH_INTERVAL_MS = 8000;
const MAX_HISTORY_SAMPLES = 120;

function toErrorMessage(caught: unknown): string {
  if (caught instanceof Error && caught.message) {
    return caught.message;
  }
  if (typeof caught === 'string' && caught.length > 0) {
    return caught;
  }
  if (typeof caught === 'object' && caught !== null && 'message' in caught) {
    const message = (caught as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) {
      return message;
    }
  }
  return 'Unable to collect system resources.';
}

function appendBounded<T>(samples: T[], sample: T): T[] {
  const next = [...samples, sample];
  return next.length > MAX_HISTORY_SAMPLES
    ? next.slice(next.length - MAX_HISTORY_SAMPLES)
    : next;
}

export function useSystemResources(
  options: UseSystemResourcesOptions = {}
): UseSystemResourcesResult {
  const { intervalMs = DEFAULT_INTERVAL_MS, enabled = true } = options;

  const [snapshot, setSnapshot] = useState<SystemInfo | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [diskUpdated, setDiskUpdated] = useState<number | null>(null);
  const [history, setHistory] = useState<ResourceSample[]>([]);
  const [cpuHistory, setCpuHistory] = useState<CpuHistorySample[]>([]);
  const [memoryHistory, setMemoryHistory] = useState<MemoryHistorySample[]>([]);
  const [networkHistory, setNetworkHistory] = useState<NetworkHistorySample[]>([]);
  const [diskHistory, setDiskHistory] = useState<DiskHistorySample[]>([]);

  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const hasSnapshotRef = useRef(false);
  const lastDiskRefreshRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled && !hasSnapshotRef.current) {
      setIsLoading(false);
    }
  }, [enabled]);

  const refresh = useCallback(async (): Promise<void> => {
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;

    if (hasSnapshotRef.current) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }

    try {
      const data = await invoke<SystemInfo>('get_system_info');
      if (!mountedRef.current) {
        return;
      }

      const at = Date.now();
      const cpuUsage = data.cpu?.cpuUsagePercent ?? null;
      const memoryUsage = data.memory?.usagePercent ?? null;
      const network = data.network;
      const received = network?.receivedBytesPerSec ?? null;
      const sent = network?.sentBytesPerSec ?? null;

      hasSnapshotRef.current = true;
      setSnapshot(data);
      setError(null);
      setLastUpdated(at);

      setHistory((previous) =>
        appendBounded(previous, {
          at,
          cpuUsagePercent: cpuUsage,
          memoryUsagePercent: memoryUsage,
          receivedBytesPerSec: received,
          sentBytesPerSec: sent,
        })
      );
      setCpuHistory((previous) => appendBounded(previous, { at, value: cpuUsage }));
      setMemoryHistory((previous) => appendBounded(previous, { at, value: memoryUsage }));
      setNetworkHistory((previous) =>
        appendBounded(previous, {
          at,
          receivedBytesPerSec: received,
          sentBytesPerSec: sent,
        })
      );

      const previousDiskRefresh = lastDiskRefreshRef.current;
      if (
        previousDiskRefresh === null ||
        at - previousDiskRefresh >= DISK_REFRESH_INTERVAL_MS
      ) {
        lastDiskRefreshRef.current = at;
        setDiskUpdated(at);
        setDiskHistory((previous) =>
          appendBounded(previous, { at, drives: data.storage ?? [] })
        );
      }
    } catch (caught) {
      if (!mountedRef.current) {
        return;
      }
      // Keep the last good snapshot and history; a temporary failure should
      // not blank the dashboard.
      setError(toErrorMessage(caught));
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    void refresh();
    const interval = window.setInterval(
      () => {
        void refresh();
      },
      Math.max(MIN_INTERVAL_MS, intervalMs)
    );

    return () => {
      window.clearInterval(interval);
    };
  }, [enabled, intervalMs, refresh]);

  return {
    snapshot,
    isLoading,
    isRefreshing,
    error,
    lastUpdated,
    diskUpdated,
    refresh,
    history,
    cpuHistory,
    memoryHistory,
    networkHistory,
    diskHistory,
  };
}
