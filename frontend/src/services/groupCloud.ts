import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, type UploadTask } from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import {
  getActiveMode,
  getFirebaseAuth,
  getFirebaseFunctions,
  getFirestoreDb,
  getFirebaseStorage,
  isEmulatorMode,
  isFirebaseReady,
  type UserProfile,
} from './firebase.ts';
import {
  clearCachedGroup,
  clearGroupCache,
  readCachedGroupDetail,
  readCachedGroups,
  readGroupCache,
  saveGroupDetailCache,
  saveGroupsCache,
  type CachedGroupDetail,
} from './groupCache.ts';

export interface Workspace {
  id: string;
  name: string;
  workspace_type: 'personal' | 'group';
  description?: string;
  created_at: number;
  updated_at: number;
  owner_id: string;
  member_count: number;
}

export type GroupRoleValue = 'owner' | 'admin' | 'member';

export interface GroupMember {
  user_id: string;
  user_name: string;
  role: GroupRoleValue;
  joined_at: number;
  invited_by: string;
}

export interface GroupSettings {
  allow_member_invites: boolean;
  require_approval: boolean;
  default_role: GroupRoleValue;
  allow_member_requests: boolean;
}

export interface GroupWorkspace {
  id: string;
  name: string;
  description?: string;
  owner_id: string;
  owner_name: string;
  members: GroupMember[];
  created_at: number;
  updated_at: number;
  settings: GroupSettings;
}

export type InvitationStatusValue = 'pending' | 'accepted' | 'rejected' | 'revoked' | 'expired';

export interface GroupInvitation {
  id: string;
  group_id: string;
  group_name: string;
  inviter_id: string;
  inviter_name: string;
  invitee_id?: string;
  invitee_name?: string;
  invitee_email?: string;
  role: GroupRoleValue;
  token: string;
  created_at: number;
  expires_at: number;
  status: InvitationStatusValue;
}

export type JoinRequestStatusValue = 'pending' | 'approved' | 'rejected' | 'expired';

export interface JoinRequest {
  id: string;
  group_id: string;
  group_name: string;
  requester_uid: string;
  requester_name: string;
  status: JoinRequestStatusValue;
  created_at: number;
  resolved_at?: number;
}

export interface GroupActivityEvent {
  id: string;
  group_id: string;
  actor_id: string;
  actor_name: string;
  kind: string;
  summary: string;
  timestamp: number;
}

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

export interface CloudFileSpec {
  name: string;
  size: number;
  path: string;
  checksum: string;
  contentType: string;
}

export interface PreparedUpload {
  reservationId: string;
  objectPath: string;
  finalPath: string;
  duplicate?: boolean;
}

export interface UploadResult {
  fileId: string;
  path: string;
  duplicate: boolean;
}

export interface UploadHandle {
  promise: Promise<UploadResult>;
  cancel: () => void;
  retry: () => Promise<UploadResult>;
}

type FirestoreRecord = Record<string, any>;

type CallableName =
  | 'groupCreate'
  | 'groupRename'
  | 'groupDelete'
  | 'groupUpdateSettings'
  | 'groupInvite'
  | 'groupListInvitations'
  | 'invitationListMine'
  | 'invitationAccept'
  | 'invitationRespond'
  | 'invitationRevoke'
  | 'groupRequestJoin'
  | 'groupResolveJoin'
  | 'groupRemoveMember'
  | 'groupChangeRole'
  | 'groupLeave'
  | 'groupTransferOwner'
  | 'groupCreateFolder'
  | 'groupRenameFile'
  | 'groupDeleteFile'
  | 'groupMoveFile'
  | 'groupFilePrepare'
  | 'groupFileMarkUploaded'
  | 'groupFileFinalize'
  | 'groupUploadCancel';

export const GROUP_CLOUD_UNAVAILABLE_MESSAGE =
  'Group cloud collaboration is available only with local Firebase emulators.';
export const GROUP_CLOUD_OFFLINE_MESSAGE = 'Group changes require an online connection.';

export interface GroupCloudAvailabilityInput {
  emulatorMode: boolean;
  activeMode: 'emulator' | 'production' | null;
  ready: boolean;
  user: Pick<UserProfile, 'uid' | 'isAnonymous'> | null;
  configuredUid: string | null;
  online?: boolean;
}

/**
 * Pure fail-closed check shared by every cloud operation. Returns an error
 * message when the operation must be refused, otherwise null.
 */
export function evaluateGroupCloudAvailability(input: GroupCloudAvailabilityInput): string | null {
  const { emulatorMode, activeMode, ready, user, configuredUid, online = true } = input;
  if (!emulatorMode || activeMode !== 'emulator' || !ready || !user || user.isAnonymous) {
    return GROUP_CLOUD_UNAVAILABLE_MESSAGE;
  }
  if (!user.uid || !configuredUid || configuredUid !== user.uid) {
    return GROUP_CLOUD_UNAVAILABLE_MESSAGE;
  }
  if (!online) {
    return GROUP_CLOUD_OFFLINE_MESSAGE;
  }
  return null;
}

let configuredUid: string | null = null;

export function configureGroupCloudUser(userId: string | null): void {
  configuredUid = userId && userId.trim() ? userId.trim() : null;
}

export function assertGroupCloudAvailable(): void {
  const auth = getFirebaseAuth();
  const failure = evaluateGroupCloudAvailability({
    emulatorMode: isEmulatorMode(),
    activeMode: getActiveMode(),
    ready: isFirebaseReady(),
    user: auth?.currentUser ?? null,
    configuredUid,
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
  });
  if (failure) {
    throw new Error(failure);
  }
}

function isOfflineError(error: unknown): boolean {
  return error instanceof Error && error.message === GROUP_CLOUD_OFFLINE_MESSAGE;
}

function isOfflineNow(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** Read operations still fail closed on emulator/UID checks but may use cache offline. */
async function withCloudRead<T>(readLive: () => Promise<T>, readCached: () => T): Promise<T> {
  try {
    assertGroupCloudAvailable();
  } catch (error) {
    if (isOfflineError(error)) return readCached();
    throw error;
  }
  try {
    return await readLive();
  } catch (error) {
    if (isOfflineNow()) return readCached();
    throw error;
  }
}

function requireFirestore() {
  const db = getFirestoreDb();
  if (!db) throw new Error(GROUP_CLOUD_UNAVAILABLE_MESSAGE);
  return db;
}

function requireStorage() {
  const storage = getFirebaseStorage();
  if (!storage) throw new Error(GROUP_CLOUD_UNAVAILABLE_MESSAGE);
  return storage;
}

function callable<T>(name: CallableName, data: Record<string, unknown>): Promise<T> {
  assertGroupCloudAvailable();
  const functions = getFirebaseFunctions();
  if (!functions) throw new Error(GROUP_CLOUD_UNAVAILABLE_MESSAGE);
  const wrapped = httpsCallable<Record<string, unknown>, T>(functions, name);
  return wrapped(data).then(
    (response) => response.data,
    (error: unknown) => {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(`${name} failed: ${detail}`);
    }
  );
}

function asRecord(value: unknown): FirestoreRecord {
  return value && typeof value === 'object' ? (value as FirestoreRecord) : {};
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function normalizeRole(value: unknown): GroupRoleValue {
  return value === 'owner' || value === 'admin' || value === 'member' ? value : 'member';
}

function normalizeStatus(value: unknown): InvitationStatusValue {
  switch (value) {
    case 'accepted':
    case 'rejected':
    case 'revoked':
    case 'expired':
      return value;
    default:
      return 'pending';
  }
}

function normalizeJoinStatus(value: unknown): JoinRequestStatusValue {
  switch (value) {
    case 'approved':
    case 'rejected':
    case 'expired':
      return value;
    default:
      return 'pending';
  }
}

function timestampToMillis(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof value === 'object') {
    const candidate = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof candidate.toMillis === 'function') {
      const ms = candidate.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof candidate.seconds === 'number') {
      return candidate.seconds * 1000 + Math.floor(readNumber(candidate.nanoseconds) / 1_000_000);
    }
  }
  return null;
}

function toSeconds(value: unknown): number {
  const milliseconds = timestampToMillis(value);
  return milliseconds === null ? 0 : Math.floor(milliseconds / 1000);
}

function toSecondsOrNull(value: unknown): number | null {
  const milliseconds = timestampToMillis(value);
  return milliseconds === null ? null : Math.floor(milliseconds / 1000);
}

function resultString(result: FirestoreRecord, ...keys: string[]): string {
  for (const key of keys) {
    const value = result[key];
    if (typeof value === 'string' && value) return value;
  }
  throw new Error(`Cloud function response is missing ${keys.join(' or ')}.`);
}

function extensionFor(name: string): string | null {
  const index = name.lastIndexOf('.');
  if (index <= 0 || index === name.length - 1) return null;
  return name.slice(index + 1).toLowerCase();
}

function mapSettings(value: unknown): GroupSettings {
  const data = asRecord(value);
  return {
    allow_member_invites: data.allowMemberInvites ?? data.allow_member_invites ?? true,
    require_approval: data.requireApproval ?? data.require_approval ?? true,
    default_role: normalizeRole(data.defaultRole ?? data.default_role ?? 'member'),
    allow_member_requests: data.allowMemberRequests ?? data.allow_member_requests ?? false,
  };
}

function mapWorkspace(snapshot: QueryDocumentSnapshot<DocumentData>): Workspace {
  const data = asRecord(snapshot.data());
  return {
    id: snapshot.id,
    name: readString(data.name, 'Untitled group'),
    workspace_type: 'group',
    description: optionalString(data.description),
    created_at: toSeconds(data.createdAt),
    updated_at: toSeconds(data.updatedAt ?? data.createdAt),
    owner_id: readString(data.ownerUid ?? data.ownerId),
    member_count: Array.isArray(data.memberUids)
      ? data.memberUids.length
      : readNumber(data.memberCount),
  };
}

function mapMember(snapshot: QueryDocumentSnapshot<DocumentData>): GroupMember {
  const data = asRecord(snapshot.data());
  const userId = readString(data.uid ?? data.userId, snapshot.id);
  return {
    user_id: userId,
    user_name: readString(data.displayName ?? data.userName, userId),
    role: normalizeRole(data.role),
    joined_at: toSeconds(data.joinedAt ?? data.createdAt),
    invited_by: readString(data.invitedBy ?? data.inviterUid),
  };
}

function mapInvitation(snapshot: QueryDocumentSnapshot<DocumentData>): GroupInvitation;
function mapInvitation(id: string, data: unknown): GroupInvitation;
function mapInvitation(
  source: string | QueryDocumentSnapshot<DocumentData>,
  rawData?: unknown
): GroupInvitation {
  const id = typeof source === 'string' ? source : source.id;
  const data = asRecord(typeof source === 'string' ? rawData : source.data());
  return {
    id,
    group_id: readString(data.groupId),
    group_name: readString(data.groupName),
    inviter_id: readString(data.inviterUid ?? data.inviterId),
    inviter_name: readString(data.inviterName),
    invitee_id: optionalString(data.inviteeUid ?? data.inviteeId),
    invitee_name: optionalString(data.inviteeName),
    invitee_email: optionalString(data.inviteeEmail),
    role: normalizeRole(data.role),
    token: readString(data.token),
    created_at: toSeconds(data.createdAt),
    expires_at: toSeconds(data.expiresAt),
    status: normalizeStatus(data.status ?? 'pending'),
  };
}

function mapActivity(snapshot: QueryDocumentSnapshot<DocumentData>, groupId: string): GroupActivityEvent {
  const data = asRecord(snapshot.data());
  const actorId = readString(data.actorUid ?? data.actorId);
  return {
    id: snapshot.id,
    group_id: groupId,
    actor_id: actorId,
    actor_name: readString(data.actorName, actorId),
    kind: readString(data.kind, 'unknown'),
    summary: readString(data.summary),
    timestamp: toSeconds(data.createdAt ?? data.timestamp),
  };
}

function mapFile(snapshot: QueryDocumentSnapshot<DocumentData>, parentPath: string): FileEntry {
  const data = asRecord(snapshot.data());
  const name = readString(data.name, snapshot.id);
  const isDir = data.isDir === true || data.isDirectory === true || data.type === 'dir' || data.type === 'folder';
  const logicalPath = readString(
    data.logicalPath ?? data.relativePath ?? data.path,
    [parentPath, name].filter(Boolean).join('/')
  );
  const modified = toSecondsOrNull(data.modifiedAt ?? data.modified ?? data.updatedAt);
  const ext = data.extension === null ? null : (optionalString(data.extension) ?? (isDir ? null : extensionFor(name)));
  return {
    name,
    path: logicalPath,
    is_dir: isDir,
    is_file: data.isFile === true || (!isDir && data.type !== 'folder'),
    is_symlink: data.isSymlink === true,
    size: readNumber(data.size ?? data.sizeBytes),
    modified,
    extension: ext ?? null,
  };
}

function mapJoinRequest(snapshot: QueryDocumentSnapshot<DocumentData>): JoinRequest {
  const data = asRecord(snapshot.data());
  const requesterUid = readString(data.requesterUid ?? data.userId);
  return {
    id: snapshot.id,
    group_id: readString(data.groupId),
    group_name: readString(data.groupName),
    requester_uid: requesterUid,
    requester_name: readString(data.requesterName ?? data.displayName, requesterUid),
    status: normalizeJoinStatus(data.status ?? 'pending'),
    created_at: toSeconds(data.createdAt),
    resolved_at: toSecondsOrNull(data.resolvedAt) ?? undefined,
  };
}

function workspaceFromGroup(group: GroupWorkspace): Workspace {
  return {
    id: group.id,
    name: group.name,
    workspace_type: 'group',
    description: group.description,
    created_at: group.created_at,
    updated_at: group.updated_at,
    owner_id: group.owner_id,
    member_count: group.members.length,
  };
}

function cacheWorkspace(workspace: Workspace): void {
  if (!configuredUid) return;
  const cached = readGroupCache(configuredUid);
  if (cached && cached.stale) return;
  const groups = cached ? cached.groups : [];
  saveGroupsCache(configuredUid, [workspace, ...groups.filter((item) => item.id !== workspace.id)]);
}

function patchCachedDetail(groupId: string, patch: Partial<CachedGroupDetail>): void {
  if (!configuredUid) return;
  const cached = readGroupCache(configuredUid);
  if (!cached || cached.stale) return;
  const existing = cached.details[groupId];
  if (!existing) return;
  saveGroupDetailCache(configuredUid, groupId, { ...existing, ...patch });
}

async function loadMembers(groupId: string): Promise<GroupMember[]> {
  const snapshot = await getDocs(collection(requireFirestore(), 'groups', groupId, 'members'));
  return snapshot.docs.map(mapMember);
}

export async function listCloudGroups(): Promise<Workspace[]> {
  return withCloudRead(
    async () => {
      const uid = configuredUid as string;
      const snapshot = await getDocs(
        query(collection(requireFirestore(), 'groups'), where('memberUids', 'array-contains', uid))
      );
      const groups = snapshot.docs.map(mapWorkspace);
      saveGroupsCache(uid, groups);
      return groups;
    },
    () => {
      const uid = configuredUid ?? '';
      return readCachedGroups(uid);
    }
  );
}

export async function getCloudGroup(id: string): Promise<GroupWorkspace> {
  return withCloudRead(
    async () => {
      const groupSnapshot = await getDoc(doc(requireFirestore(), 'groups', id));
      if (!groupSnapshot.exists()) throw new Error(`Group ${id} was not found.`);
      const data = asRecord(groupSnapshot.data());
      const members = await loadMembers(id);
      const owner = members.find(
        (member) => member.role === 'owner' || member.user_id === readString(data.ownerUid ?? data.ownerId)
      );
      const ownerId = readString(data.ownerUid ?? data.ownerId);
      const group: GroupWorkspace = {
        id: groupSnapshot.id,
        name: readString(data.name, 'Untitled group'),
        description: optionalString(data.description),
        owner_id: ownerId,
        owner_name: owner?.user_name || ownerId,
        members,
        created_at: toSeconds(data.createdAt),
        updated_at: toSeconds(data.updatedAt ?? data.createdAt),
        settings: mapSettings(data.settings),
      };
      cacheWorkspace(workspaceFromGroup(group));
      return group;
    },
    () => {
      const uid = configuredUid ?? '';
      const cached = readCachedGroupDetail(uid, id);
      return cached.group;
    }
  );
}

export async function listCloudMembers(id: string): Promise<GroupMember[]> {
  return withCloudRead(
    () => loadMembers(id),
    () => {
      const uid = configuredUid ?? '';
      return readCachedGroupDetail(uid, id).members;
    }
  );
}

export async function getCloudActivity(id: string): Promise<GroupActivityEvent[]> {
  return withCloudRead(
    async () => {
      const snapshot = await getDocs(
        query(
          collection(requireFirestore(), 'groups', id, 'activity'),
          orderBy('createdAt', 'desc'),
          limit(500)
        )
      );
      const activity = snapshot.docs.map((item) => mapActivity(item, id));
      patchCachedDetail(id, { activity });
      return activity;
    },
    () => {
      const uid = configuredUid ?? '';
      return readCachedGroupDetail(uid, id).activity;
    }
  );
}

export async function listCloudFiles(
  id: string,
  parentPath = ''
): Promise<{ entries: FileEntry[]; truncated: boolean; total_count: number; errors: string[] }> {
  return withCloudRead(
    async () => {
      const snapshot = await getDocs(
        query(
          collection(requireFirestore(), 'groups', id, 'files'),
          where('parentPath', '==', parentPath),
          orderBy('name'),
          limit(500)
        )
      );
      const entries = snapshot.docs.map((item) => mapFile(item, parentPath));
      const result = { entries, truncated: entries.length >= 500, total_count: entries.length, errors: [] as string[] };
      if (!parentPath) patchCachedDetail(id, { files: entries });
      return result;
    },
    () => {
      const uid = configuredUid ?? '';
      const entries = readCachedGroupDetail(uid, id).files;
      return { entries, truncated: false, total_count: entries.length, errors: [] as string[] };
    }
  );
}

export async function listCloudInvitations(id: string): Promise<GroupInvitation[]> {
  return withCloudRead(
    async () => {
      const result = await callable<{ invitations?: FirestoreRecord[] }>('groupListInvitations', { groupId: id });
      const invitations = (result.invitations ?? []).map((record) =>
        mapInvitation(readString(record.id, ''), record)
      );
      patchCachedDetail(id, { invitations });
      return invitations;
    },
    () => {
      const uid = configuredUid ?? '';
      return readCachedGroupDetail(uid, id).invitations;
    }
  );
}

export async function listMyInvitations(): Promise<GroupInvitation[]> {
  const result = await callable<{ invitations?: FirestoreRecord[] }>('invitationListMine', {});
  return (result.invitations ?? []).map((record) =>
    mapInvitation(readString(record.id, ''), record)
  );
}

export async function listJoinRequests(id: string): Promise<JoinRequest[]> {
  return withCloudRead(
    async () => {
      const snapshot = await getDocs(
        query(collection(requireFirestore(), 'joinRequests'), where('groupId', '==', id))
      );
      return snapshot.docs.map(mapJoinRequest);
    },
    () => {
      const uid = configuredUid ?? '';
      readCachedGroupDetail(uid, id);
      return [];
    }
  );
}

export async function createCloudGroup(name: string, description?: string): Promise<GroupWorkspace> {
  const result = await callable<FirestoreRecord>('groupCreate', { name, description });
  return getCloudGroup(resultString(result, 'groupId', 'id'));
}

export async function renameCloudGroup(id: string, name: string): Promise<GroupWorkspace> {
  await callable<void>('groupRename', { groupId: id, name });
  return getCloudGroup(id);
}

export async function deleteCloudGroup(id: string): Promise<void> {
  await callable<void>('groupDelete', { groupId: id });
  if (configuredUid) clearCachedGroupEntry(configuredUid, id);
}

export async function updateCloudSettings(id: string, settings: GroupSettings): Promise<GroupWorkspace> {
  await callable<void>('groupUpdateSettings', {
    groupId: id,
    settings: {
      ...settings,
      allowMemberInvites: settings.allow_member_invites,
      requireApproval: settings.require_approval,
      defaultRole: settings.default_role,
      allowMemberRequests: settings.allow_member_requests,
    },
  });
  return getCloudGroup(id);
}

export async function inviteCloudMember(
  id: string,
  inviteeUid: string,
  role: GroupRoleValue
): Promise<GroupInvitation> {
  const result = await callable<FirestoreRecord>('groupInvite', { groupId: id, inviteeUid, role });
  const invitationId = resultString(result, 'invitationId', 'id');
  const snapshot = await getDoc(doc(requireFirestore(), 'invitations', invitationId));
  if (!snapshot.exists()) throw new Error(`Invitation ${invitationId} was not found.`);
  const invitation = mapInvitation(snapshot);
  patchCachedDetail(id, { invitations: [invitation] });
  return invitation;
}

export async function acceptCloudInvitation(invitationId: string): Promise<GroupWorkspace> {
  const result = await callable<FirestoreRecord>('invitationAccept', { invitationId });
  const groupId = resultString(result, 'groupId', 'id');
  if (configuredUid) clearCachedGroupEntry(configuredUid, groupId);
  return getCloudGroup(groupId);
}

export async function rejectCloudInvitation(invitationId: string): Promise<void> {
  // Fetch invitation to get groupId for cache invalidation
  let groupId: string | null = null;
  try {
    const db = requireFirestore();
    const snapshot = await getDoc(doc(db, 'invitations', invitationId));
    if (snapshot.exists()) {
      groupId = snapshot.data().groupId;
    }
  } catch {
    // If we can't fetch the invitation, clear all user cache as fallback
    if (configuredUid) clearGroupCache(configuredUid);
    return;
  }
  
  await callable<void>('invitationRespond', { invitationId, accept: false });
  
  if (configuredUid && groupId) {
    clearCachedGroupEntry(configuredUid, groupId);
  }
}

export async function revokeCloudInvitation(invitationId: string): Promise<void> {
  // Fetch invitation to get groupId for cache invalidation
  let groupId: string | null = null;
  try {
    const db = requireFirestore();
    const snapshot = await getDoc(doc(db, 'invitations', invitationId));
    if (snapshot.exists()) {
      groupId = snapshot.data().groupId;
    }
  } catch {
    // If we can't fetch the invitation, clear all user cache as fallback
    if (configuredUid) clearGroupCache(configuredUid);
    return;
  }
  
  await callable<void>('invitationRevoke', { invitationId });
  
  if (configuredUid && groupId) {
    clearCachedGroupEntry(configuredUid, groupId);
  }
}

export async function requestToJoinGroup(groupId: string): Promise<{ requestId: string }> {
  const result = await callable<FirestoreRecord>('groupRequestJoin', { groupId });
  return { requestId: resultString(result, 'requestId', 'id') };
}

export async function resolveJoinRequest(requestId: string, approve: boolean): Promise<{ status: 'approved' | 'denied'; invitationId?: string }> {
  const result = await callable<FirestoreRecord>('groupResolveJoin', { requestId, approve });
  const status = result.status === 'approved' ? 'approved' : 'denied';
  const invitationId = typeof result.invitationId === 'string' ? result.invitationId : undefined;
  return { status, invitationId };
}

export async function removeCloudMember(id: string, targetUid: string): Promise<void> {
  await callable<void>('groupRemoveMember', { groupId: id, targetUid });
  if (configuredUid && targetUid === configuredUid) clearCachedGroupEntry(configuredUid, id);
}

export async function changeCloudMemberRole(
  id: string,
  targetUid: string,
  role: GroupRoleValue
): Promise<void> {
  await callable<void>('groupChangeRole', { groupId: id, targetUid, role });
}

export async function leaveCloudGroup(id: string): Promise<void> {
  await callable<void>('groupLeave', { groupId: id });
  if (configuredUid) clearCachedGroupEntry(configuredUid, id);
}

export async function transferCloudOwnership(id: string, newOwnerUid: string): Promise<void> {
  await callable<void>('groupTransferOwner', { groupId: id, newOwnerUid });
}

export async function createCloudFolder(id: string, parentPath: string, name: string): Promise<void> {
  await callable<void>('groupCreateFolder', { groupId: id, parentPath, name });
}

/**
 * Create every directory in a folder-upload relative path that does not yet
 * exist. Existing directories are reused so repeated uploads do not fail.
 */
export async function ensureCloudFolderPath(id: string, relativeDir: string): Promise<void> {
  assertGroupCloudAvailable();
  let currentPath = '';
  for (const segment of relativeDir.split('/').map((part) => part.trim()).filter(Boolean)) {
    const entries = (await listCloudFiles(id, currentPath)).entries;
    if (!entries.some((entry) => entry.is_dir && entry.name === segment)) {
      try {
        await createCloudFolder(id, currentPath, segment);
      } catch (error) {
        const refreshed = (await listCloudFiles(id, currentPath)).entries;
        if (!refreshed.some((entry) => entry.is_dir && entry.name === segment)) {
          throw error;
        }
      }
    }
    currentPath = currentPath ? `${currentPath}/${segment}` : segment;
  }
}

export async function renameCloudFile(id: string, path: string, newName: string): Promise<void> {
  await callable<void>('groupRenameFile', { groupId: id, path, newName });
}

export async function deleteCloudFile(id: string, path: string): Promise<void> {
  await callable<void>('groupDeleteFile', { groupId: id, path });
}

export async function moveCloudFile(id: string, source: string, destination: string): Promise<void> {
  await callable<void>('groupMoveFile', { groupId: id, source, destination });
}

export async function prepareCloudUpload(id: string, file: CloudFileSpec): Promise<PreparedUpload> {
  const result = await callable<FirestoreRecord>('groupFilePrepare', {
    groupId: id,
    name: file.name,
    size: file.size,
    path: file.path,
    checksum: file.checksum,
    contentType: file.contentType,
  });
  const duplicate = result.duplicate === true;
  return {
    // Duplicate responses intentionally carry no new reservation.
    reservationId: duplicate ? '' : resultString(result, 'reservationId'),
    objectPath: readString(result.objectPath),
    finalPath: resultString(result, 'finalPath', 'path'),
    duplicate,
  };
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto SHA-256 is unavailable in this environment.');
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function clearCachedGroupEntry(uid: string, groupId: string): void {
  clearCachedGroup(uid, groupId);
  const cached = readGroupCache(uid);
  if (!cached || cached.stale) return;
  saveGroupsCache(uid, cached.groups.filter((item) => item.id !== groupId));
}

function cacheUploadedFile(groupId: string, file: File, path: string, logicalName = file.name): void {
  if (!configuredUid) return;
  const cached = readGroupCache(configuredUid);
  if (!cached || cached.stale) return;
  const detail = cached.details[groupId];
  if (!detail) return;
  const entry: FileEntry = {
    name: logicalName,
    path,
    is_dir: false,
    is_file: true,
    is_symlink: false,
    size: file.size,
    modified: Math.floor(Date.now() / 1000),
    extension: extensionFor(logicalName),
  };
  saveGroupDetailCache(configuredUid, groupId, {
    ...detail,
    files: [...detail.files.filter((item) => item.path !== path), entry],
  });
}

function cancelReservation(reservationId: string | null): void {
  if (!reservationId) return;
  const id = reservationId;
  void callable<void>('groupUploadCancel', { reservationId: id }).catch(() => undefined);
}

export function uploadCloudFile(
  id: string,
  file: File,
  parentPath: string,
  onProgress?: (pct: number) => void,
  logicalName = file.name
): UploadHandle {
  assertGroupCloudAvailable();

  let task: UploadTask | null = null;
  let reservationId: string | null = null;
  let generation = 0;
  let cancelled = false;
  let rejectCurrent: ((error: Error) => void) | null = null;

  const run = (): Promise<UploadResult> => {
    const currentGeneration = ++generation;
    return new Promise<UploadResult>((resolve, reject) => {
      rejectCurrent = reject;
      const isCurrent = () => currentGeneration === generation;

      (async () => {
        try {
          assertGroupCloudAvailable();
          const name = logicalName || file.name;
          const logicalPath = name && parentPath ? `${parentPath.replace(/\/$/, '')}/${name}` : name;
          const checksum = await sha256Hex(await file.arrayBuffer());
          const prepared = await prepareCloudUpload(id, {
            name,
            size: file.size,
            path: logicalPath,
            checksum,
            contentType: file.type || 'application/octet-stream',
          });
          if (cancelled || !isCurrent()) {
            if (prepared.reservationId) cancelReservation(prepared.reservationId);
            return;
          }
          reservationId = prepared.reservationId;

          if (prepared.duplicate) {
            onProgress?.(100);
            resolve({ fileId: '', path: prepared.finalPath, duplicate: true });
            return;
          }

          const storageRef = ref(requireStorage(), prepared.objectPath);
          task = uploadBytesResumable(storageRef, file, {
            contentType: file.type || 'application/octet-stream',
            customMetadata: { reservationId: prepared.reservationId, sha256: checksum },
          });
          task.on(
            'state_changed',
            (snapshot) => {
              if (!isCurrent()) return;
              const pct = snapshot.totalBytes > 0 ? Math.floor((snapshot.bytesTransferred / snapshot.totalBytes) * 100) : 0;
              onProgress?.(pct);
            },
            (error) => {
              if (isCurrent()) reject(error instanceof Error ? error : new Error(String(error)));
            },
            async () => {
              if (!isCurrent()) return;
              try {
                await callable<void>('groupFileMarkUploaded', {
                  reservationId: prepared.reservationId,
                });
                const finalized = await callable<FirestoreRecord>('groupFileFinalize', {
                  reservationId: prepared.reservationId,
                });
                const fileId = readString(finalized.fileId, '');
                const path = readString(finalized.path, prepared.finalPath);
                cacheUploadedFile(id, file, path, name);
                onProgress?.(100);
                resolve({ fileId, path, duplicate: finalized.duplicate === true });
              } catch (error) {
                if (isCurrent()) reject(error instanceof Error ? error : new Error(String(error)));
              }
            }
          );
        } catch (error) {
          if (isCurrent()) reject(error instanceof Error ? error : new Error(String(error)));
        }
      })();
    });
  };

  const promise = run();
  return {
    promise,
    cancel: () => {
      cancelled = true;
      generation += 1;
      if (task) {
        const activeTask = task;
        task = null;
        activeTask.cancel();
      }
      cancelReservation(reservationId);
      reservationId = null;
      rejectCurrent?.(new Error('Upload cancelled.'));
    },
    retry: () => {
      cancelled = false;
      generation += 1;
      if (task) {
        const activeTask = task;
        task = null;
        activeTask.cancel();
      }
      cancelReservation(reservationId);
      reservationId = null;
      return run();
    },
  };
}

export async function cancelCloudUpload(reservationId: string): Promise<void> {
  await callable<void>('groupUploadCancel', { reservationId });
}
