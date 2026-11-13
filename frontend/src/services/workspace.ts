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

export interface GroupRole {
  Owner: 'owner';
  Admin: 'admin';
  Member: 'member';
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

export interface InvitationStatus {
  Pending: 'pending';
  Accepted: 'accepted';
  Rejected: 'rejected';
  Revoked: 'revoked';
  Expired: 'expired';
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
    return await invoke<Workspace[]>('ws_list_workspaces');
  } catch (error) {
    throw handleInvokeError(error, 'Failed to list workspaces');
  }
}

export async function getWorkspace(workspaceId: string): Promise<Workspace> {
  try {
    return await invoke<Workspace>('ws_get_workspace', { workspace_id: workspaceId });
  } catch (error) {
    throw handleInvokeError(error, `Failed to get workspace: ${workspaceId}`);
  }
}

export async function createGroupWorkspace(name: string, description?: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_create_group_workspace', { name, description });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to create group workspace');
  }
}

export async function getGroupWorkspace(workspaceId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_get_group', { workspace_id: workspaceId });
  } catch (error) {
    throw handleInvokeError(error, `Failed to get group workspace: ${workspaceId}`);
  }
}

export async function updateGroupSettings(workspaceId: string, settings: GroupSettings): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_update_group_settings', { workspace_id: workspaceId, settings });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to update group settings');
  }
}

export async function deleteGroup(workspaceId: string, confirm: boolean): Promise<void> {
  try {
    return await invoke<void>('ws_delete_group', { workspace_id: workspaceId, confirm });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to delete group');
  }
}

// ============================================================================
// Group Membership Commands
// ============================================================================

export async function inviteMember(workspaceId: string, inviteeName: string, role: GroupRoleValue): Promise<GroupInvitation> {
  try {
    return await invoke<GroupInvitation>('ws_invite_member', { workspace_id: workspaceId, invitee_name: inviteeName, role });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to invite member');
  }
}

export async function acceptInvitation(invitationId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_accept_invitation', { invitation_id: invitationId });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to accept invitation');
  }
}

export async function rejectInvitation(invitationId: string): Promise<void> {
  try {
    return await invoke<void>('ws_reject_invitation', { invitation_id: invitationId });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to reject invitation');
  }
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  try {
    return await invoke<void>('ws_revoke_invitation', { invitation_id: invitationId });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to revoke invitation');
  }
}

export async function listInvitations(): Promise<GroupInvitation[]> {
  try {
    return await invoke<GroupInvitation[]>('ws_list_invitations');
  } catch (error) {
    throw handleInvokeError(error, 'Failed to list invitations');
  }
}

export async function removeMember(workspaceId: string, targetUserId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_remove_member', { workspace_id: workspaceId, target_user_id: targetUserId });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to remove member');
  }
}

export async function changeMemberRole(workspaceId: string, targetUserId: string, newRole: GroupRoleValue): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_change_member_role', { workspace_id: workspaceId, target_user_id: targetUserId, new_role: newRole });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to change member role');
  }
}

export async function leaveGroup(workspaceId: string): Promise<void> {
  try {
    return await invoke<void>('ws_leave_group', { workspace_id: workspaceId });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to leave group');
  }
}

export async function transferOwnership(workspaceId: string, newOwnerId: string): Promise<GroupWorkspace> {
  try {
    return await invoke<GroupWorkspace>('ws_transfer_ownership', { workspace_id: workspaceId, new_owner_id: newOwnerId });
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
    return await invoke<ReadDirResult>('ws_read_dir', { workspace_id: workspaceId, path, offset, limit });
  } catch (error) {
    throw handleInvokeError(error, `Failed to read workspace directory: ${path}`);
  }
}

export async function importToWorkspace(
  workspaceId: string,
  paths: string[]
): Promise<ImportResult> {
  try {
    return await invoke<ImportResult>('ws_import_to_workspace', { workspace_id: workspaceId, paths });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to import to workspace');
  }
}

export async function deleteWorkspaceItem(
  workspaceId: string,
  path: string
): Promise<DeleteResult> {
  try {
    return await invoke<DeleteResult>('ws_delete_workspace_item', { workspace_id: workspaceId, path });
  } catch (error) {
    throw handleInvokeError(error, 'Failed to delete workspace item');
  }
}

export async function moveWorkspaceFile(
  workspaceId: string,
  source: string,
  destination: string
): Promise<FileMoveResult> {
  try {
    return await invoke<FileMoveResult>('ws_move_file', { workspace_id: workspaceId, source, destination });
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
    return await invoke<FileRenameResult>('ws_rename_file', { workspace_id: workspaceId, path, new_name: newName });
  } catch (error) {
    throw handleInvokeError(error, `Failed to rename file: ${path}`);
  }
}