import type {
  FileEntry,
  GroupActivityEvent,
  GroupInvitation,
  GroupMember,
  GroupSettings,
  GroupWorkspace,
  Workspace,
} from './groupCloud.ts';

export interface CachedGroupDetail {
  group: GroupWorkspace;
  members: GroupMember[];
  files: FileEntry[];
  invitations: GroupInvitation[];
  activity: GroupActivityEvent[];
  settings: GroupSettings;
}

export interface GroupCacheSnapshot {
  groups: Workspace[];
  details: Record<string, CachedGroupDetail>;
  lastSyncedAt: number;
  stale: boolean;
}

interface GroupCachePayload {
  version: 1;
  savedAt: number;
  groups: Workspace[];
  details: Record<string, CachedGroupDetail>;
  stale: boolean;
}

export const GROUP_CACHE_KEY_PREFIX = 'auraos.groupCache.';
export const GROUP_CACHE_MAX_AGE_MS = 5 * 60 * 1000;

function cacheKey(uid: string): string {
  return `${GROUP_CACHE_KEY_PREFIX}${uid}`;
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isExpired(savedAt: number): boolean {
  return !Number.isFinite(savedAt) || Date.now() - savedAt > GROUP_CACHE_MAX_AGE_MS;
}

function isStale(savedAt: number): boolean {
  return isOffline() || isExpired(savedAt);
}

function emptyPayload(savedAt: number): GroupCachePayload {
  return { version: 1, savedAt, groups: [], details: {}, stale: false };
}

function parsePayload(raw: string | null): GroupCachePayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GroupCachePayload>;
    if (parsed.version !== 1 || typeof parsed.savedAt !== 'number') return null;
    if (!Array.isArray(parsed.groups) || !parsed.details || typeof parsed.details !== 'object') return null;
    return {
      version: 1,
      savedAt: parsed.savedAt,
      groups: parsed.groups as Workspace[],
      details: parsed.details as Record<string, CachedGroupDetail>,
      stale: parsed.stale === true,
    };
  } catch {
    return null;
  }
}

function readPayload(uid: string): GroupCachePayload | null {
  if (!uid) return null;
  const storage = getStorage();
  if (!storage) return null;
  try {
    return parsePayload(storage.getItem(cacheKey(uid)));
  } catch {
    return null;
  }
}

function writePayload(uid: string, payload: GroupCachePayload): void {
  if (!uid) return;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(cacheKey(uid), JSON.stringify({ ...payload, stale: isStale(payload.savedAt) }));
  } catch {
    // Cache writes are best-effort; never throw from a cache helper.
  }
}

export function saveGroupsCache(uid: string, groups: Workspace[]): void {
  const existing = readPayload(uid) ?? emptyPayload(Date.now());
  writePayload(uid, {
    ...existing,
    savedAt: Date.now(),
    groups: [...groups],
    stale: false,
  });
}

export function saveGroupDetailCache(uid: string, groupId: string, detail: CachedGroupDetail): void {
  if (!groupId) return;
  const existing = readPayload(uid) ?? emptyPayload(Date.now());
  writePayload(uid, {
    ...existing,
    savedAt: Date.now(),
    details: {
      ...existing.details,
      [groupId]: {
        group: detail.group,
        members: [...detail.members],
        files: [...detail.files],
        invitations: [...detail.invitations],
        activity: [...detail.activity],
        settings: detail.settings,
      },
    },
    stale: false,
  });
}

export function readGroupCache(uid: string): GroupCacheSnapshot | null {
  const payload = readPayload(uid);
  if (!payload) return null;
  return {
    groups: payload.groups,
    details: payload.details,
    lastSyncedAt: payload.savedAt,
    stale: payload.stale || isStale(payload.savedAt),
  };
}

export function clearCachedGroup(uid: string, groupId: string): void {
  if (!groupId) return;
  const payload = readPayload(uid);
  if (!payload || !(groupId in payload.details)) return;
  const details = { ...payload.details };
  delete details[groupId];
  writePayload(uid, { ...payload, details });
}

export function clearGroupCache(uid: string): void {
  if (!uid) return;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(cacheKey(uid));
  } catch {
    // Cache cleanup is best-effort and never touches other storage keys.
  }
}

export function markGroupCacheStale(uid: string, stale: true): void {
  const payload = readPayload(uid);
  if (!payload) return;
  writePayload(uid, { ...payload, stale });
}

export function readCachedGroups(uid: string): Workspace[] {
  const cached = readGroupCache(uid);
  if (!cached || cached.stale) {
    throw new Error('Group cache is missing or stale. Refresh group data from the local Firebase emulators first.');
  }
  return cached.groups;
}

export function readCachedGroupDetail(uid: string, groupId: string): CachedGroupDetail {
  const cached = readGroupCache(uid);
  if (!cached || cached.stale) {
    throw new Error('Group cache is missing or stale. Refresh group data from the local Firebase emulators first.');
  }
  const detail = cached.details[groupId];
  if (!detail) {
    throw new Error(`No cached details for group ${groupId}. Refresh group data first.`);
  }
  return detail;
}
