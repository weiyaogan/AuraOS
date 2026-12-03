import { invoke } from '@tauri-apps/api/core';
import { getActiveMode, isEmulatorMode, isFirebaseReady } from './firebase.ts';
import * as groupCloud from './groupCloud.ts';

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

export type WorkspaceType = 'personal' | 'group';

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

export interface GroupActivityEvent {
  id: string;
  group_id: string;
  actor_id: string;
  actor_name: string;
  kind: string;
  summary: string;
  timestamp: number;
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

export interface FileMoveResult {
  status: 'success' | 'failed';
  source: string;
  destination: string;
  error?: string;
}

export interface FileRenameResult {
  source: string;
  destination: string;
  success: boolean;
  error?: string;
}

export interface ImportResult {
  imported_count: number;
  total_size: number;
  errors: string[];
}

export interface DeleteResult {
  deleted: boolean;
  path: string;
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

let configuredUserId: string | null = null;

function cloudGroupsEnabled(): boolean {
  return isEmulatorMode() && getActiveMode() === 'emulator' && isFirebaseReady();
}

function shouldUseCloudGroups(): boolean {
  return cloudGroupsEnabled() && !!configuredUserId;
}

function requireCloudGroups(): void {
  if (shouldUseCloudGroups()) return;
  if (isEmulatorMode()) {
    throw new Error(
      'Group cloud collaboration is unavailable. Ensure local Firebase emulators are running and you are signed in with a non-guest account.'
    );
  }
  throw new Error('Group cloud collaboration is available only with local Firebase emulators.');
}

/**
 * Bind all workspace commands to the authenticated AuraOS account UID.
 * The UID is sent explicitly; display names are never used for authorization.
 */
export function configureWorkspaceUser(userId: string | null): void {
  configuredUserId = userId && userId.trim() ? userId.trim() : null;
  groupCloud.configureGroupCloudUser(configuredUserId);
}

function withUser<T extends Record<string, unknown>>(args: T): T & { userId?: string } {
  return configuredUserId ? { ...args, userId: configuredUserId } : args;
}

function handleInvokeError(error: unknown, context: string): Error {
  const err = new Error(`${context}: ${error instanceof Error ? error.message : String(error)}`);
  if (error && typeof error === 'object' && 'code' in error) {
    (err as any).code = String((error as Record<string, unknown>).code);
  }
  return err;
}

// ============================================================================
// Workspace Commands
// ============================================================================

export async function listWorkspaces(): Promise<Workspace[]> {
  try {
    const local = await invoke<Workspace[]>('ws_list_workspaces', withUser({})).catch(() => [] as Workspace[]);
    const personal = local.filter((ws) => ws.workspace_type === 'personal');
    if (shouldUseCloudGroups()) {
      const cloud = await groupCloud.listCloudGroups();
      return [...personal, ...cloud];
    }
    if (isEmulatorMode() && configuredUserId) {
      // Emulator mode requested but cloud unavailable - fail closed for group visibility.
      requireCloudGroups();
    }
    return personal;
  } catch (error) {
    throw handleInvokeError(error, 'Failed to list workspaces');
  }
}

export async function getWorkspace(workspaceId: string): Promise<Workspace> {
  try {
    if (shouldUseCloudGroups()) {
      const groups = await groupCloud.listCloudGroups();
      const found = groups.find((g) => g.id === workspaceId);
      if (found) return found;
    }
    return await invoke<Workspace>('ws_get_workspace', withUser({ workspaceId }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to get workspace: ${workspaceId}`);
  }
}

export async function createGroupWorkspace(name: string, description?: string): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    return await groupCloud.createCloudGroup(name, description);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to create group workspace');
  }
}

export async function getGroupWorkspace(workspaceId: string): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    return await groupCloud.getCloudGroup(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, `Failed to get group workspace: ${workspaceId}`);
  }
}

export async function listGroupMembers(workspaceId: string): Promise<GroupMember[]> {
  requireCloudGroups();
  try {
    return await groupCloud.listCloudMembers(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, `Failed to list group members: ${workspaceId}`);
  }
}

export async function getGroupActivity(workspaceId: string): Promise<GroupActivityEvent[]> {
  requireCloudGroups();
  try {
    return await groupCloud.getCloudActivity(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, `Failed to load group activity: ${workspaceId}`);
  }
}

export async function renameGroup(workspaceId: string, name: string): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    return await groupCloud.renameCloudGroup(workspaceId, name);
  } catch (error) {
    throw handleInvokeError(error, `Failed to rename group: ${workspaceId}`);
  }
}

export async function getGroupSettings(workspaceId: string): Promise<GroupSettings> {
  try {
    const group = await getGroupWorkspace(workspaceId);
    return group.settings;
  } catch (error) {
    throw handleInvokeError(error, `Failed to get group settings: ${workspaceId}`);
  }
}

export async function updateGroupSettings(workspaceId: string, settings: GroupSettings): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    return await groupCloud.updateCloudSettings(workspaceId, settings);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to update group settings');
  }
}

export async function deleteGroup(workspaceId: string, confirm: boolean): Promise<void> {
  if (!confirm) throw new Error('Deletion not confirmed');
  requireCloudGroups();
  try {
    return await groupCloud.deleteCloudGroup(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to delete group');
  }
}

// ============================================================================
// Group Membership Commands
// ============================================================================

/**
 * Wire-compatible helper kept for existing callers. Pass the invitee's AuraOS
 * user ID, not an email address or display name.
 */
export async function inviteMember(workspaceId: string, inviteeName: string, role: GroupRoleValue): Promise<GroupInvitation> {
  return inviteMemberById(workspaceId, inviteeName, role);
}

export async function inviteMemberById(workspaceId: string, inviteeId: string, role: GroupRoleValue): Promise<GroupInvitation> {
  requireCloudGroups();
  try {
    return await groupCloud.inviteCloudMember(workspaceId, inviteeId.trim(), role);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to create invitation');
  }
}

export async function acceptInvitation(invitationId: string): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    return await groupCloud.acceptCloudInvitation(invitationId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to accept invitation');
  }
}

export async function rejectInvitation(invitationId: string): Promise<void> {
  requireCloudGroups();
  try {
    return await groupCloud.rejectCloudInvitation(invitationId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to reject invitation');
  }
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  requireCloudGroups();
  try {
    return await groupCloud.revokeCloudInvitation(invitationId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to revoke invitation');
  }
}

export async function listInvitations(): Promise<GroupInvitation[]> {
  requireCloudGroups();
  try {
    return await groupCloud.listMyInvitations();
  } catch (error) {
    throw handleInvokeError(error, 'Failed to list invitations');
  }
}

export async function listGroupInvitations(workspaceId: string): Promise<GroupInvitation[]> {
  requireCloudGroups();
  try {
    return await groupCloud.listCloudInvitations(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, `Failed to list group invitations: ${workspaceId}`);
  }
}

export async function listJoinRequests(workspaceId: string): Promise<JoinRequest[]> {
  requireCloudGroups();
  try {
    return await groupCloud.listJoinRequests(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, `Failed to list join requests: ${workspaceId}`);
  }
}

export async function requestToJoinGroup(workspaceId: string): Promise<{ requestId: string }> {
  requireCloudGroups();
  try {
    return await groupCloud.requestToJoinGroup(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to request to join group');
  }
}

export async function resolveJoinRequest(requestId: string, approve: boolean): Promise<{ status: 'approved' | 'denied'; invitationId?: string }> {
  requireCloudGroups();
  try {
    return await groupCloud.resolveJoinRequest(requestId, approve);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to resolve join request');
  }
}

export async function removeMember(workspaceId: string, targetUserId: string): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    await groupCloud.removeCloudMember(workspaceId, targetUserId);
    return await groupCloud.getCloudGroup(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to remove member');
  }
}

export async function changeMemberRole(workspaceId: string, targetUserId: string, newRole: GroupRoleValue): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    await groupCloud.changeCloudMemberRole(workspaceId, targetUserId, newRole);
    return await groupCloud.getCloudGroup(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to change member role');
  }
}

export async function leaveGroup(workspaceId: string): Promise<void> {
  requireCloudGroups();
  try {
    return await groupCloud.leaveCloudGroup(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to leave group');
  }
}

export async function transferOwnership(workspaceId: string, newOwnerId: string): Promise<GroupWorkspace> {
  requireCloudGroups();
  try {
    await groupCloud.transferCloudOwnership(workspaceId, newOwnerId);
    return await groupCloud.getCloudGroup(workspaceId);
  } catch (error) {
    throw handleInvokeError(error, 'Failed to transfer ownership');
  }
}

// ============================================================================
// Workspace File Operations
// ============================================================================

export function isLikelyCloudGroupWorkspace(workspaceId: string): boolean {
  return shouldUseCloudGroups() && !workspaceId.startsWith('personal-');
}

export async function readWorkspaceDir(
  workspaceId: string,
  path: string,
  offset?: number,
  limit?: number
): Promise<ReadDirResult> {
  try {
    if (isLikelyCloudGroupWorkspace(workspaceId)) {
      return await groupCloud.listCloudFiles(workspaceId, path);
    }
    return await invoke<ReadDirResult>('ws_read_dir', withUser({ workspaceId, path, offset, limit }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to read workspace directory: ${path}`);
  }
}

export async function importToWorkspace(
  workspaceId: string,
  paths: string[]
): Promise<ImportResult> {
  try {
    return await invoke<ImportResult>('ws_import_to_workspace', withUser({ workspaceId, paths }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to import to workspace');
  }
}

/** Imports from another AuraOS workspace with the source workspace explicitly authorized. */
export async function importFromWorkspace(
  sourceWorkspaceId: string,
  destinationWorkspaceId: string,
  paths: string[]
): Promise<ImportResult> {
  try {
    return await invoke<ImportResult>(
      'ws_import_to_workspace',
      withUser({ workspaceId: destinationWorkspaceId, paths, sourceWorkspaceId })
    );
  } catch (error) {
    throw handleInvokeError(error, 'Failed to import between workspaces');
  }
}

export async function createWorkspaceFolder(
  workspaceId: string,
  path: string,
  name: string
): Promise<FileEntry> {
  try {
    if (isLikelyCloudGroupWorkspace(workspaceId)) {
      await groupCloud.createCloudFolder(workspaceId, path, name);
      const fullPath = path ? `${path}/${name}` : name;
      return {
        name,
        path: fullPath,
        is_dir: true,
        is_file: false,
        is_symlink: false,
        size: 0,
        modified: Math.floor(Date.now() / 1000),
        extension: null,
      };
    }
    return await invoke<FileEntry>('ws_create_folder', withUser({ workspaceId, path, name }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to create folder: ${name}`);
  }
}

export async function deleteWorkspaceItem(
  workspaceId: string,
  path: string
): Promise<DeleteResult> {
  try {
    if (isLikelyCloudGroupWorkspace(workspaceId)) {
      await groupCloud.deleteCloudFile(workspaceId, path);
      return { deleted: true, path };
    }
    return await invoke<DeleteResult>('ws_delete_workspace_item', withUser({ workspaceId, path }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to delete workspace item: ${path}`);
  }
}

export async function moveWorkspaceFile(
  workspaceId: string,
  source: string,
  destination: string
): Promise<FileMoveResult> {
  try {
    if (isLikelyCloudGroupWorkspace(workspaceId)) {
      await groupCloud.moveCloudFile(workspaceId, source, destination);
      return { status: 'success', source, destination };
    }
    return await invoke<FileMoveResult>('ws_move_file', withUser({ workspaceId, source, destination }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to move file: ${source} -> ${destination}`);
  }
}

export async function renameWorkspaceFile(
  workspaceId: string,
  path: string,
  newName: string
): Promise<FileRenameResult> {
  try {
    if (isLikelyCloudGroupWorkspace(workspaceId)) {
      await groupCloud.renameCloudFile(workspaceId, path, newName);
      const parts = path.split('/').filter(Boolean);
      parts[parts.length - 1] = newName;
      return { source: path, destination: parts.join('/'), success: true };
    }
    return await invoke<FileRenameResult>('ws_rename_file', withUser({ workspaceId, path, newName }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to rename file: ${path}`);
  }
}

export type { UploadHandle, UploadResult } from './groupCloud.ts';
export { uploadCloudFile, ensureCloudFolderPath, cancelCloudUpload } from './groupCloud.ts';
