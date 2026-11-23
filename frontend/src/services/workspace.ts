import { invoke } from '@tauri-apps/api/core';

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

/**
 * Bind all workspace commands to the authenticated AuraOS account UID.
 * The UID is sent explicitly; display names are never used for authorization.
 */
export function configureWorkspaceUser(userId: string | null): void {
  configuredUserId = userId && userId.trim() ? userId.trim() : null;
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
    return await invoke<Workspace[]>('ws_list_workspaces', withUser({}));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to list workspaces');
  }
}

export async function getWorkspace(workspaceId: string): Promise<Workspace> {
  try {
    return await invoke<Workspace>('ws_get_workspace', withUser({ workspaceId }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to get workspace: ${workspaceId}`);
  }
}

export async function createGroupWorkspace(name: string, description?: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_create_group_workspace', withUser({ name, description }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to create group workspace');
  }
}

export async function getGroupWorkspace(workspaceId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_get_group', withUser({ workspaceId }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to get group workspace: ${workspaceId}`);
  }
}

export async function listGroupMembers(workspaceId: string): Promise<GroupMember[]> {
  try {
    return await invoke<GroupMember[]>('ws_list_members', withUser({ workspaceId }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to list group members: ${workspaceId}`);
  }
}

export async function getGroupActivity(workspaceId: string): Promise<GroupActivityEvent[]> {
  try {
    return await invoke<GroupActivityEvent[]>('ws_get_activity', withUser({ workspaceId }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to load group activity: ${workspaceId}`);
  }
}

export async function renameGroup(workspaceId: string, name: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_rename_group', withUser({ workspaceId, name }));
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
  try {
    return await invoke<GroupWorkspace>('ws_update_group_settings', withUser({ workspaceId, settings }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to update group settings');
  }
}

export async function deleteGroup(workspaceId: string, confirm: boolean): Promise<void> {
  try {
    return await invoke<void>('ws_delete_group', withUser({ workspaceId, confirm }));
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
  try {
    return await invoke<GroupInvitation>('ws_invite_member', withUser({ workspaceId, inviteeName, role }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to create local invitation');
  }
}

export async function inviteMemberById(workspaceId: string, inviteeId: string, role: GroupRoleValue): Promise<GroupInvitation> {
  try {
    return await invoke<GroupInvitation>('ws_invite_member', withUser({ workspaceId, inviteeId, role }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to create local invitation');
  }
}

export async function acceptInvitation(invitationId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_accept_invitation', withUser({ invitationId }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to accept invitation');
  }
}

export async function rejectInvitation(invitationId: string): Promise<void> {
  try {
    return await invoke<void>('ws_reject_invitation', withUser({ invitationId }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to reject invitation');
  }
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  try {
    return await invoke<void>('ws_revoke_invitation', withUser({ invitationId }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to revoke invitation');
  }
}

export async function listInvitations(): Promise<GroupInvitation[]> {
  try {
    return await invoke<GroupInvitation[]>('ws_list_invitations', withUser({}));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to list invitations');
  }
}

export async function listGroupInvitations(workspaceId: string): Promise<GroupInvitation[]> {
  try {
    return await invoke<GroupInvitation[]>('ws_list_invitations', withUser({ workspaceId }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to list group invitations: ${workspaceId}`);
  }
}

export async function removeMember(workspaceId: string, targetUserId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_remove_member', withUser({ workspaceId, targetUserId }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to remove member');
  }
}

export async function changeMemberRole(workspaceId: string, targetUserId: string, newRole: GroupRoleValue): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_change_member_role', withUser({ workspaceId, targetUserId, newRole }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to change member role');
  }
}

export async function leaveGroup(workspaceId: string): Promise<void> {
  try {
    return await invoke<void>('ws_leave_group', withUser({ workspaceId }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to leave group');
  }
}

export async function transferOwnership(workspaceId: string, newOwnerId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_transfer_ownership', withUser({ workspaceId, newOwnerId }));
  } catch (error) {
    throw handleInvokeError(error, 'Failed to transfer ownership');
  }
}

// ============================================================================
// Workspace File Operations
// ============================================================================

export async function readWorkspaceDir(
  workspaceId: string,
  path: string,
  offset?: number,
  limit?: number
): Promise<ReadDirResult> {
  try {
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
    return await invoke<FileRenameResult>('ws_rename_file', withUser({ workspaceId, path, newName }));
  } catch (error) {
    throw handleInvokeError(error, `Failed to rename file: ${path}`);
  }
}
