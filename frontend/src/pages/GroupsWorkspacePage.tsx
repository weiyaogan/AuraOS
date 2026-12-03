import { PageTransition } from '../components/PageTransition';
import {
  Users, FolderOpen, File, ChevronRight,
  Plus, X, Edit2, Trash2, RefreshCw, AlertCircle,
  Mail, UserPlus, UserMinus, Shield, Settings, Activity,
  CheckCircle2, Clock, FolderPlus, Upload, Inbox, WifiOff, AlertTriangle
} from 'lucide-react';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Tooltip, DisabledButton } from '../components/Tooltip';
import {
  configureWorkspaceUser, listWorkspaces, createGroupWorkspace,
  getGroupWorkspace, listGroupMembers, readWorkspaceDir,
  listGroupInvitations, getGroupActivity, renameGroup, deleteGroup,
  inviteMemberById, acceptInvitation, rejectInvitation, revokeInvitation,
  removeMember, changeMemberRole, leaveGroup, transferOwnership,
  updateGroupSettings, createWorkspaceFolder, deleteWorkspaceItem,
  renameWorkspaceFile, listInvitations, listJoinRequests, requestToJoinGroup, resolveJoinRequest,
  uploadCloudFile,
  Workspace, GroupWorkspace, GroupMember, GroupSettings, GroupRoleValue,
  GroupInvitation, GroupActivityEvent, FileEntry, JoinRequest, UploadHandle
} from '../services/workspace';
import { useCurrentUser } from '../context/AuthContext';

type GroupTab = 'overview' | 'files' | 'members' | 'invitations' | 'settings' | 'activity';

interface GroupWorkspacePageState {
  selectedGroupId: string | null;
  activeTab: GroupTab;
  groups: Workspace[];
  isLoadingGroups: boolean;
  error: string | null;
  success: string | null;
  isOffline: boolean;
  cacheStale: boolean;
}

interface GroupDetailState {
  group: GroupWorkspace | null;
  members: GroupMember[];
  settings: GroupSettings | null;
  files: FileEntry[];
  invitations: GroupInvitation[];
  myInvitations: GroupInvitation[];
  joinRequests: JoinRequest[];
  activity: GroupActivityEvent[];
  isLoading: boolean;
}

type InviteForm = { inviteeId: string; role: GroupRoleValue };

function emptyGroupDetail(): GroupDetailState {
  return {
    group: null,
    members: [],
    settings: null,
    files: [],
    invitations: [],
    myInvitations: [],
    joinRequests: [],
    activity: [],
    isLoading: false,
  };
}

function getRoleBadgeColor(role: GroupRoleValue): string {
  switch (role) {
    case 'owner': return 'bg-[#bdbd5f] text-white';
    case 'admin': return 'bg-[#496957] text-white';
    case 'member': return 'bg-[#7d8d82] text-white';
  }
}

function formatRole(role: GroupRoleValue): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function formatActivityKind(kind: string): string {
  return kind
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function GroupsWorkspacePage() {
  const user = useCurrentUser();
  const userId = user?.uid ?? null;
  const userIdRef = useRef<string | null>(null);

  const [state, setState] = useState<GroupWorkspacePageState>({
    selectedGroupId: null,
    activeTab: 'overview',
    groups: [],
    isLoadingGroups: true,
    error: null,
    success: null,
    isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
    cacheStale: false,
  });

  const [detailState, setDetailState] = useState<GroupDetailState>(emptyGroupDetail);
  const [uploads, setUploads] = useState<Array<{ id: string; name: string; progress: number; status: 'uploading' | 'done' | 'error' | 'cancelled' | 'duplicate'; error?: string; handle?: UploadHandle }>>([]);

  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [createGroupForm, setCreateGroupForm] = useState({ name: '', description: '' });
  const [showInviteMember, setShowInviteMember] = useState(false);
  const [inviteForm, setInviteForm] = useState<InviteForm>({ inviteeId: '', role: 'member' });
  const [renameGroupState, setRenameGroupState] = useState<{ isOpen: boolean; group: Workspace | null; newName: string }>({
    isOpen: false,
    group: null,
    newName: '',
  });
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; group: Workspace | null }>({
    isOpen: false,
    group: null,
  });
  const [editSettings, setEditSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState<GroupSettings>({
    allow_member_invites: true,
    require_approval: true,
    default_role: 'member',
    allow_member_requests: false,
  });

  const currentGroup = state.groups.find(group => group.id === state.selectedGroupId);
  const currentUserRole = detailState.members.find(member => member.user_id === userId)?.role;
  const isOwner = currentUserRole === 'owner';
  const canWrite = Boolean(currentUserRole);

  const notifySuccess = useCallback((message: string) => {
    setState(prev => ({ ...prev, success: message, error: null }));
    window.setTimeout(() => setState(prev => ({ ...prev, success: null })), 3500);
  }, []);

  const notifyError = useCallback((message: string) => {
    setState(prev => ({ ...prev, error: message, success: null }));
  }, []);

  const loadGroups = useCallback(async (options?: { selectFirst?: boolean }) => {
    if (!userId) {
      setState(prev => ({ ...prev, groups: [], isLoadingGroups: false }));
      return;
    }
    setState(prev => ({ ...prev, isLoadingGroups: true, error: null }));
    try {
      const groups = (await listWorkspaces()).filter(group => group.workspace_type === 'group');
      if (userIdRef.current !== userId) return;

      setState(prev => {
        const selectedStillExists = groups.some(group => group.id === prev.selectedGroupId);
        let selectedGroupId = prev.selectedGroupId;
        if (!selectedStillExists) {
          selectedGroupId = options?.selectFirst === false ? null : groups[0]?.id ?? null;
        }
        return { ...prev, groups, selectedGroupId, isLoadingGroups: false };
      });
    } catch (err) {
      if (userIdRef.current !== userId) return;
      setState(prev => ({
        ...prev,
        error: errorMessage(err, 'Failed to load groups'),
        isLoadingGroups: false,
      }));
    }
  }, [userId]);

  const loadMyInbox = useCallback(async () => {
    if (!userId) return;
    try {
      const invitations = await listInvitations();
      if (userIdRef.current !== userId) return;
      setDetailState(prev => ({ ...prev, myInvitations: invitations }));
    } catch (err) {
      if (userIdRef.current === userId) notifyError(errorMessage(err, 'Failed to load invitations'));
    }
  }, [userId, notifyError]);

  const loadGroupDetails = useCallback(async (groupId: string) => {
    if (!userId) return;
    setDetailState(prev => ({ ...prev, isLoading: true }));
    try {
      const [group, members, directory, invitations, myInvitations, joinRequests, activity] = await Promise.all([
        getGroupWorkspace(groupId),
        listGroupMembers(groupId),
        readWorkspaceDir(groupId, '', 0, 500),
        listGroupInvitations(groupId),
        listInvitations().catch(() => []),
        listJoinRequests(groupId).catch(() => []),
        getGroupActivity(groupId),
      ]);
      if (userIdRef.current !== userId) return;

      setDetailState({
        group,
        members,
        settings: group.settings,
        files: directory.entries,
        invitations,
        myInvitations,
        joinRequests,
        activity,
        isLoading: false,
      });
      setSettingsForm(group.settings);
      setState(prev => ({ ...prev, cacheStale: false }));
    } catch (err) {
      if (userIdRef.current !== userId) return;
      setDetailState(prev => ({ ...prev, isLoading: false }));
      const msg = errorMessage(err, 'Failed to load group details');
      const stale = /stale|cache|offline/i.test(msg);
      setState(prev => ({ ...prev, cacheStale: prev.cacheStale || stale }));
      notifyError(msg);
    }
  }, [userId, notifyError]);

  // Bind every workspace command to the authenticated account, clear stale
  // selection on account changes, and reload groups for the new account.
  useEffect(() => {
    userIdRef.current = userId;
    configureWorkspaceUser(userId);
    setState(prev => ({
      ...prev,
      groups: [],
      selectedGroupId: null,
      activeTab: 'overview',
      isLoadingGroups: Boolean(userId),
      error: null,
      success: null,
    }));
    setDetailState(emptyGroupDetail());
    setShowCreateGroup(false);
    setShowInviteMember(false);
    setRenameGroupState({ isOpen: false, group: null, newName: '' });
    setDeleteConfirm({ isOpen: false, group: null });
    setEditSettings(false);

    if (userId) {
      void loadGroups({ selectFirst: false });
      void loadMyInbox();
    } else {
      notifyError('Sign in to manage group workspaces.');
    }
  }, [userId, loadGroups, loadMyInbox, notifyError]);

  useEffect(() => {
    if (!state.selectedGroupId) {
      setDetailState(prev => ({ ...emptyGroupDetail(), myInvitations: prev.myInvitations }));
      return;
    }
    void loadGroupDetails(state.selectedGroupId);
  }, [state.selectedGroupId, loadGroupDetails]);

  useEffect(() => {
    const update = () => setState(prev => ({ ...prev, isOffline: !navigator.onLine }));
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const handleSelectGroup = useCallback((groupId: string) => {
    setState(prev => ({
      ...prev,
      selectedGroupId: groupId,
      activeTab: 'overview',
      error: null,
    }));
    setEditSettings(false);
  }, []);

  const handleCreateGroup = useCallback(async () => {
    const name = createGroupForm.name.trim();
    if (!name || !userId) return;
    try {
      const group = await createGroupWorkspace(name, createGroupForm.description.trim() || undefined);
      await loadGroups({ selectFirst: false });
      setState(prev => ({ ...prev, selectedGroupId: group.id, activeTab: 'overview' }));
      setShowCreateGroup(false);
      setCreateGroupForm({ name: '', description: '' });
      notifySuccess(`Created group "${group.name}"`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to create group'));
    }
  }, [createGroupForm, userId, loadGroups, notifyError, notifySuccess]);

  const handleRenameGroup = useCallback(async () => {
    const group = renameGroupState.group;
    const name = renameGroupState.newName.trim();
    if (!group || !name || !userId) return;
    try {
      await renameGroup(group.id, name);
      setState(prev => ({
        ...prev,
        groups: prev.groups.map(item => item.id === group.id ? { ...item, name } : item),
      }));
      setRenameGroupState({ isOpen: false, group: null, newName: '' });
      await loadGroupDetails(group.id);
      notifySuccess(`Renamed to "${name}"`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to rename group'));
    }
  }, [renameGroupState, userId, loadGroupDetails, notifyError, notifySuccess]);

  const clearSelectedGroup = useCallback(() => {
    setState(prev => ({ ...prev, selectedGroupId: null, activeTab: 'overview' }));
    setDetailState(emptyGroupDetail());
    setEditSettings(false);
  }, []);

  const handleDeleteGroup = useCallback(async () => {
    const group = deleteConfirm.group;
    if (!group || !userId) return;
    try {
      await deleteGroup(group.id, true);
      setDeleteConfirm({ isOpen: false, group: null });
      clearSelectedGroup();
      await loadGroups({ selectFirst: false });
      notifySuccess(`Deleted group "${group.name}"`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to delete group'));
    }
  }, [deleteConfirm, userId, clearSelectedGroup, loadGroups, notifyError, notifySuccess]);

  const handleInviteMember = useCallback(async () => {
    const groupId = state.selectedGroupId;
    const inviteeId = inviteForm.inviteeId.trim();
    if (!groupId || !inviteeId || !userId) return;
    try {
      await inviteMemberById(groupId, inviteeId, inviteForm.role);
      setShowInviteMember(false);
      setInviteForm({ inviteeId: '', role: 'member' });
      await loadGroupDetails(groupId);
      notifySuccess(`Invitation sent to AuraOS user ${inviteeId}`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to create invitation'));
    }
  }, [state.selectedGroupId, inviteForm, userId, loadGroupDetails, notifyError, notifySuccess]);

  const handleRemoveMember = useCallback(async (memberId: string) => {
    const groupId = state.selectedGroupId;
    if (!groupId || memberId === userId) return;
    if (!window.confirm('Remove this member from the group?')) return;
    try {
      await removeMember(groupId, memberId);
      await Promise.all([loadGroupDetails(groupId), loadGroups({ selectFirst: false })]);
      notifySuccess('Member removed');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to remove member'));
    }
  }, [state.selectedGroupId, userId, loadGroupDetails, loadGroups, notifyError, notifySuccess]);

  const handleChangeRole = useCallback(async (memberId: string, newRole: GroupRoleValue) => {
    const groupId = state.selectedGroupId;
    if (!groupId || memberId === userId || newRole === 'owner') return;
    try {
      await changeMemberRole(groupId, memberId, newRole);
      await loadGroupDetails(groupId);
      notifySuccess(`Role changed to ${formatRole(newRole)}`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to change role'));
    }
  }, [state.selectedGroupId, userId, loadGroupDetails, notifyError, notifySuccess]);

  const handleUpdateSettings = useCallback(async () => {
    const groupId = state.selectedGroupId;
    if (!groupId || !isOwner) return;
    try {
      await updateGroupSettings(groupId, settingsForm);
      setEditSettings(false);
      await loadGroupDetails(groupId);
      notifySuccess('Settings updated');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to update settings'));
    }
  }, [state.selectedGroupId, isOwner, settingsForm, loadGroupDetails, notifyError, notifySuccess]);

  const handleAcceptInvitation = useCallback(async (invitationId: string) => {
    try {
      await acceptInvitation(invitationId);
      await loadGroups();
      await loadMyInbox();
      notifySuccess('Invitation accepted');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to accept invitation'));
    }
  }, [loadGroups, loadMyInbox, notifyError, notifySuccess]);

  const handleRejectInvitation = useCallback(async (invitationId: string) => {
    try {
      await rejectInvitation(invitationId);
      await loadMyInbox();
      if (state.selectedGroupId) await loadGroupDetails(state.selectedGroupId);
      notifySuccess('Invitation rejected');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to reject invitation'));
    }
  }, [state.selectedGroupId, loadGroupDetails, loadMyInbox, notifyError, notifySuccess]);

  const handleRevokeInvitation = useCallback(async (invitationId: string) => {
    if (!window.confirm('Revoke this invitation?')) return;
    const groupId = state.selectedGroupId;
    try {
      await revokeInvitation(invitationId);
      if (groupId) await loadGroupDetails(groupId);
      notifySuccess('Invitation revoked');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to revoke invitation'));
    }
  }, [state.selectedGroupId, loadGroupDetails, notifyError, notifySuccess]);

  const handleLeaveGroup = useCallback(async () => {
    const groupId = state.selectedGroupId;
    if (!groupId || isOwner || !userId) return;
    if (!window.confirm('Leave this group? You will lose access to its files.')) return;
    try {
      await leaveGroup(groupId);
      clearSelectedGroup();
      await loadGroups({ selectFirst: false });
      notifySuccess('Left group');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to leave group'));
    }
  }, [state.selectedGroupId, isOwner, userId, clearSelectedGroup, loadGroups, notifyError, notifySuccess]);

  const handleTransferOwnership = useCallback(async (newOwnerId: string) => {
    const groupId = state.selectedGroupId;
    if (!groupId || !isOwner) return;
    if (!window.confirm('Transfer ownership to this member? You will become an admin.')) return;
    try {
      await transferOwnership(groupId, newOwnerId);
      setState(prev => ({ ...prev, activeTab: 'overview' }));
      await Promise.all([loadGroupDetails(groupId), loadGroups({ selectFirst: false })]);
      notifySuccess('Ownership transferred');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to transfer ownership'));
    }
  }, [state.selectedGroupId, isOwner, loadGroupDetails, loadGroups, notifyError, notifySuccess]);

  const handleCreateFolder = useCallback(async () => {
    const groupId = state.selectedGroupId;
    if (!groupId || !canWrite) return;
    const name = window.prompt('New folder name');
    if (!name || !name.trim()) return;
    try {
      await createWorkspaceFolder(groupId, '', name.trim());
      await loadGroupDetails(groupId);
      notifySuccess(`Created folder "${name.trim()}"`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to create folder'));
    }
  }, [state.selectedGroupId, canWrite, loadGroupDetails, notifyError, notifySuccess]);

  const handleRenameFile = useCallback(async (file: FileEntry) => {
    const groupId = state.selectedGroupId;
    if (!groupId || !canWrite) return;
    const newName = window.prompt('New name', file.name);
    if (!newName || !newName.trim() || newName.trim() === file.name) return;
    try {
      const result = await renameWorkspaceFile(groupId, file.path, newName.trim());
      if (!result.success) throw new Error(result.error || 'Rename failed');
      await loadGroupDetails(groupId);
      notifySuccess(`Renamed to "${newName.trim()}"`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to rename item'));
    }
  }, [state.selectedGroupId, canWrite, loadGroupDetails, notifyError, notifySuccess]);

  const handleDeleteFile = useCallback(async (file: FileEntry) => {
    const groupId = state.selectedGroupId;
    if (!groupId || !canWrite) return;
    if (!window.confirm(`Delete "${file.name}"? This cannot be undone.`)) return;
    try {
      await deleteWorkspaceItem(groupId, file.path);
      await loadGroupDetails(groupId);
      notifySuccess(`Deleted "${file.name}"`);
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to delete item'));
    }
  }, [state.selectedGroupId, canWrite, loadGroupDetails, notifyError, notifySuccess]);

  const handleUploadFiles = useCallback(async (fileList: FileList | null) => {
    const groupId = state.selectedGroupId;
    if (!groupId || !canWrite || !fileList || fileList.length === 0) return;
    for (const file of Array.from(fileList)) {
      const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const handle = uploadCloudFile(groupId, file, '', (progress) => {
        setUploads(prev => prev.map(u => u.id === uploadId ? { ...u, progress } : u));
      });
      setUploads(prev => [{ id: uploadId, name: file.name, progress: 0, status: 'uploading', handle }, ...prev]);
      handle.promise.then((result) => {
        setUploads(prev => prev.map(u => u.id === uploadId ? { ...u, progress: 100, status: result.duplicate ? 'duplicate' : 'done' } : u));
        void loadGroupDetails(groupId);
      }).catch((err) => {
        const msg = errorMessage(err, 'Upload failed');
        const cancelled = /cancel/i.test(msg);
        setUploads(prev => prev.map(u => u.id === uploadId ? { ...u, status: cancelled ? 'cancelled' : 'error', error: cancelled ? undefined : msg } : u));
      });
    }
  }, [state.selectedGroupId, canWrite, loadGroupDetails]);

  const handleCancelUpload = useCallback((uploadId: string) => {
    setUploads(prev => {
      const target = prev.find(u => u.id === uploadId);
      target?.handle?.cancel();
      return prev.map(u => u.id === uploadId ? { ...u, status: 'cancelled' } : u);
    });
  }, []);

  const handleResolveJoinRequest = useCallback(async (requestId: string, approve: boolean) => {
    const groupId = state.selectedGroupId;
    if (!groupId) return;
    try {
      await resolveJoinRequest(requestId, approve);
      await loadGroupDetails(groupId);
      notifySuccess(approve ? 'Join request approved and invitation created' : 'Join request denied');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to resolve join request'));
    }
  }, [state.selectedGroupId, loadGroupDetails, notifyError, notifySuccess]);

  const handleRequestToJoin = useCallback(async () => {
    const groupId = window.prompt('Enter the Group ID to request to join:');
    if (!groupId?.trim()) return;
    try {
      await requestToJoinGroup(groupId.trim());
      notifySuccess('Join request submitted. An owner or admin can approve it if requests are enabled.');
    } catch (err) {
      notifyError(errorMessage(err, 'Failed to request to join'));
    }
  }, [notifyError, notifySuccess]);

  const visibleInvitations = detailState.invitations.filter(invitation =>
    invitation.group_id === state.selectedGroupId &&
    (invitation.invitee_id === userId || invitation.inviter_id === userId)
  );
  const pendingInbox = detailState.myInvitations.filter(invitation =>
    invitation.invitee_id === userId && invitation.status === 'pending'
  );

  const tabs: {
    id: GroupTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    ownerOnly?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'files', label: 'Files', icon: FolderOpen },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'invitations', label: 'Invitations', icon: Mail },
    { id: 'activity', label: 'Activity', icon: Clock },
    { id: 'settings', label: 'Settings', icon: Settings, ownerOnly: true },
  ];

  const filteredTabs = tabs.filter(tab => !tab.ownerOnly || isOwner);

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        <div className="flex items-center justify-between px-4 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold text-[#2e4037]">Group Workspace</h2>
                {state.isOffline && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#b45454]/10 text-[#b45454] text-[10px] font-medium">
                    <WifiOff className="w-3 h-3" /> Offline
                  </span>
                )}
                {state.cacheStale && !state.isOffline && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#bdbd5f]/15 text-[#8a7a2a] text-[10px] font-medium">
                    <AlertTriangle className="w-3 h-3" /> Stale cache
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#829087]">
                {currentGroup ? `${currentGroup.name} — ${currentGroup.member_count} members` : 'No group selected'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {currentGroup && !isOwner && currentUserRole && (
              <Tooltip content="Leave group" position="top">
                <button
                  type="button"
                  onClick={handleLeaveGroup}
                  className="p-2 rounded-lg text-[#b45454] hover:text-white hover:bg-[#b45454] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b45454]/60 focus-visible:ring-offset-2"
                  aria-label="Leave group"
                >
                  <UserMinus className="w-5 h-5" aria-hidden="true" />
                </button>
              </Tooltip>
            )}
            <Tooltip content="Request to join a group by ID" position="top">
              <button
                type="button"
                onClick={handleRequestToJoin}
                className="px-3 py-1.5 bg-white border border-[#d7dfd6] text-[#496957] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Join Group</span>
              </button>
            </Tooltip>
            <Tooltip content="Create Group" position="top">
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create Group</span>
              </button>
            </Tooltip>
          </div>
        </div>

        {(state.error || state.success) && (
          <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 animate-slide-in">
            {state.error && (
              <div className="bg-white border border-[#b45454]/40 rounded-xl p-4 shadow-lg max-w-md flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0 mt-0.5" aria-hidden="true" />
                <div className="flex-1">
                  <p className="text-[13px] text-[#2e4037] font-medium">Error</p>
                  <p className="text-[12px] text-[#7d8d82] mt-1">{state.error}</p>
                </div>
                <button
                  onClick={() => setState(prev => ({ ...prev, error: null }))}
                  className="p-1 text-[#7d8d82] hover:text-[#b45454] transition-colors"
                  aria-label="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {state.success && (
              <div className="bg-white border border-[#496957]/40 rounded-xl p-4 shadow-lg max-w-md flex items-start gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#496957] flex-shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-[12px] text-[#385244]">{state.success}</p>
                <button
                  onClick={() => setState(prev => ({ ...prev, success: null }))}
                  className="p-1 text-[#7d8d82] hover:text-[#496957] transition-colors"
                  aria-label="Dismiss success"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex-1 flex overflow-hidden">
          <div className="w-72 bg-white border-r border-[#d7dfd6] flex flex-col flex-shrink-0">
            <div className="px-3 py-2.5 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between flex-shrink-0">
              <span className="text-[12px] font-semibold text-[#2e4037] uppercase tracking-wider">GROUPS</span>
              <span className="px-2 py-0.5 bg-[#496957]/10 text-[10px] font-medium text-[#496957] rounded">
                {state.groups.length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
              {state.isLoadingGroups ? (
                <div className="flex items-center justify-center h-full">
                  <RefreshCw className="w-6 h-6 text-[#496957] animate-spin" aria-hidden="true" />
                </div>
              ) : state.groups.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full px-4 text-center text-[#829087]">
                  <div className="w-16 h-16 rounded-2xl bg-[#e0dfa0]/20 flex items-center justify-center mb-4">
                    <Users className="w-8 h-8 text-[#bdbd5f]" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-medium text-[#7d8d82] mb-2">No Groups Yet</p>
                  <p className="text-xs text-[#829087] mb-4 max-w-xs">
                    {userId ? 'Create a group or accept an invitation from your inbox.' : 'Sign in to use group workspaces.'}
                  </p>
                  <button
                    onClick={() => setShowCreateGroup(true)}
                    disabled={!userId}
                    className="px-4 py-2 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors disabled:opacity-50"
                  >
                    Create Group
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  {state.groups.map(group => (
                    <button
                      key={group.id}
                      onClick={() => handleSelectGroup(group.id)}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg transition-colors text-left ${
                        state.selectedGroupId === group.id
                          ? 'bg-[#496957]/10 text-[#496957]'
                          : 'hover:bg-[#f5f6f2] text-[#2e4037]'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0">
                        <Users className="w-5 h-5 text-[#496957]" aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{group.name}</p>
                        <p className="text-[11px] text-[#829087]">{group.member_count} members</p>
                      </div>
                      {state.selectedGroupId === group.id && (
                        <ChevronRight className="w-4 h-4 text-[#496957]" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {currentGroup ? (
            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex items-center h-10 bg-[#f5f6f2] border-b border-[#d7dfd6] px-3 overflow-x-auto flex-shrink-0">
                {filteredTabs.map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setState(prev => ({ ...prev, activeTab: tab.id }))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${
                      state.activeTab === tab.id
                        ? 'bg-white border-b-2 border-[#496957] text-[#496957]'
                        : 'text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5]'
                    }`}
                  >
                    <tab.icon className="w-4 h-4" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-hidden">
                {state.activeTab === 'overview' && (
                  <GroupOverview
                    group={currentGroup}
                    members={detailState.members}
                    fileCount={detailState.files.length}
                    currentUserRole={currentUserRole}
                    isLoading={detailState.isLoading}
                    onBrowseFiles={() => setState(prev => ({ ...prev, activeTab: 'files' }))}
                    onInviteMember={() => setShowInviteMember(true)}
                    onSettings={() => setState(prev => ({ ...prev, activeTab: 'settings' }))}
                    onRename={() => setRenameGroupState({
                      isOpen: true,
                      group: currentGroup,
                      newName: currentGroup.name,
                    })}
                    onDelete={() => setDeleteConfirm({ isOpen: true, group: currentGroup })}
                  />
                )}
                {state.activeTab === 'files' && (
                  <GroupFiles
                    groupId={currentGroup.id}
                    files={detailState.files}
                    isLoading={detailState.isLoading}
                    currentUserRole={currentUserRole}
                    onRefresh={() => loadGroupDetails(currentGroup.id)}
                    onCreateFolder={handleCreateFolder}
                    onRenameFile={handleRenameFile}
                    onDeleteFile={handleDeleteFile}
                    onUpload={handleUploadFiles}
                    uploads={uploads}
                    onCancelUpload={handleCancelUpload}
                    isOffline={state.isOffline}
                  />
                )}
                {state.activeTab === 'members' && (
                  <GroupMembers
                    members={detailState.members}
                    currentUserId={userId}
                    currentUserRole={currentUserRole}
                    isLoading={detailState.isLoading}
                    onRemoveMember={handleRemoveMember}
                    onChangeRole={handleChangeRole}
                    onTransferOwnership={handleTransferOwnership}
                  />
                )}
                {state.activeTab === 'invitations' && (
                  <GroupInvitations
                    invitations={visibleInvitations}
                    myInvitations={detailState.myInvitations}
                    joinRequests={detailState.joinRequests}
                    currentUserId={userId}
                    currentUserRole={currentUserRole}
                    isLoading={detailState.isLoading}
                    onInviteMember={() => setShowInviteMember(true)}
                    onAcceptInvitation={handleAcceptInvitation}
                    onRejectInvitation={handleRejectInvitation}
                    onRevokeInvitation={handleRevokeInvitation}
                    onResolveJoinRequest={handleResolveJoinRequest}
                  />
                )}
                {state.activeTab === 'activity' && (
                  <GroupActivity activity={detailState.activity} isLoading={detailState.isLoading} />
                )}
                {state.activeTab === 'settings' && isOwner && (
                  <GroupSettingsPanel
                    settings={detailState.settings}
                    settingsForm={settingsForm}
                    setSettingsForm={setSettingsForm}
                    isEditing={editSettings}
                    setIsEditing={setEditSettings}
                    onSave={handleUpdateSettings}
                    isLoading={detailState.isLoading}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto bg-[#f2f4ef] p-6">
              <div className="max-w-2xl mx-auto">
                <div className="flex flex-col items-center justify-center py-6">
                  <div className="w-16 h-16 rounded-2xl bg-[#e0dfa0]/20 flex items-center justify-center mb-4">
                    <Users className="w-8 h-8 text-[#bdbd5f]" aria-hidden="true" />
                  </div>
                  <p className="text-lg font-medium text-[#7d8d82] mb-2">Select a Group</p>
                  <p className="text-sm text-[#829087] max-w-xs text-center">
                    Choose a group from the sidebar or create a new one to get started
                  </p>
                </div>

                <section className="bg-white border border-[#d7dfd6] rounded-xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <Inbox className="w-4 h-4 text-[#496957]" />
                    <h3 className="text-sm font-semibold text-[#2e4037]">My Invitation Inbox</h3>
                  </div>
                  <p className="text-[11px] text-[#829087] mb-3">
                    Emulator-backed global inbox. No email is sent.
                  </p>
                  {pendingInbox.length === 0 ? (
                    <p className="text-xs text-[#829087]">No pending invitations for your account.</p>
                  ) : (
                    <div className="space-y-2">
                      {pendingInbox.map(invitation => (
                        <div
                          key={invitation.id}
                          className="border border-[#d7dfd6] rounded-lg p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#2e4037] truncate">
                              {invitation.group_name || invitation.group_id}
                            </p>
                            <p className="text-[11px] text-[#829087]">
                              Invited as {formatRole(invitation.role)} · Group ID: {invitation.group_id}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <button
                              onClick={() => handleAcceptInvitation(invitation.id)}
                              className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b]"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => handleRejectInvitation(invitation.id)}
                              className="px-3 py-1.5 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2]"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>

        {showCreateGroup && (
          <CreateGroupModal
            isOpen={showCreateGroup}
            onClose={() => setShowCreateGroup(false)}
            form={createGroupForm}
            setForm={setCreateGroupForm}
            onSubmit={handleCreateGroup}
          />
        )}
        {showInviteMember && (
          <InviteMemberModal
            isOpen={showInviteMember}
            onClose={() => setShowInviteMember(false)}
            form={inviteForm}
            setForm={setInviteForm}
            onSubmit={handleInviteMember}
          />
        )}
        {renameGroupState.isOpen && renameGroupState.group && (
          <RenameGroupModal
            isOpen={renameGroupState.isOpen}
            onClose={() => setRenameGroupState({ isOpen: false, group: null, newName: '' })}
            group={renameGroupState.group}
            newName={renameGroupState.newName}
            setNewName={(value: string) => setRenameGroupState(prev => ({ ...prev, newName: value }))}
            onSubmit={handleRenameGroup}
          />
        )}
        {deleteConfirm.isOpen && deleteConfirm.group && (
          <DeleteGroupModal
            isOpen={deleteConfirm.isOpen}
            onClose={() => setDeleteConfirm({ isOpen: false, group: null })}
            group={deleteConfirm.group}
            onSubmit={handleDeleteGroup}
          />
        )}
      </div>
    </PageTransition>
  );
}

function GroupOverview({
  group,
  members,
  fileCount,
  currentUserRole,
  isLoading,
  onBrowseFiles,
  onInviteMember,
  onSettings,
  onRename,
  onDelete,
}: {
  group: Workspace;
  members: GroupMember[];
  fileCount: number;
  currentUserRole: GroupRoleValue | undefined;
  isLoading: boolean;
  onBrowseFiles: () => void;
  onInviteMember: () => void;
  onSettings: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const owner = members.find(member => member.role === 'owner');
  const admins = members.filter(member => member.role === 'admin');
  const regularMembers = members.filter(member => member.role === 'member');
  const isOwner = currentUserRole === 'owner';
  const isAdmin = isOwner || currentUserRole === 'admin';

  if (isLoading) {
    return <div className="flex items-center justify-center h-full"><RefreshCw className="w-6 h-6 text-[#496957] animate-spin" /></div>;
  }

  return (
    <div className="p-6 overflow-y-auto">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <h3 className="text-xl font-semibold text-[#2e4037]">{group.name}</h3>
            <p className="text-[#7d8d82] mt-1">{group.description || 'No description'}</p>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Tooltip content="Rename group" position="top">
                <button onClick={onRename} className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors" aria-label="Rename group">
                  <Edit2 className="w-5 h-5" />
                </button>
              </Tooltip>
            )}
            {isOwner && (
              <Tooltip content="Delete group" position="top">
                <button onClick={onDelete} className="p-2 rounded-lg text-[#b45454] hover:text-white hover:bg-[#b45454] transition-colors" aria-label="Delete group">
                  <Trash2 className="w-5 h-5" />
                </button>
              </Tooltip>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <StatCard label="Total Members" value={members.length} icon={<Users className="w-5 h-5" />} />
          <StatCard label="Admins" value={admins.length + (owner ? 1 : 0)} icon={<Shield className="w-5 h-5" />} />
          <StatCard label="Files" value={fileCount} icon={<FolderOpen className="w-5 h-5" />} />
        </div>

        <div className="space-y-4">
          {owner && <MemberRow member={owner} />}
          {admins.map(admin => <MemberRow key={admin.user_id} member={admin} />)}
          {regularMembers.slice(0, 3).map(member => <MemberRow key={member.user_id} member={member} />)}
          {regularMembers.length > 3 && (
            <div className="text-center text-[#7d8d82] text-sm py-2">
              +{regularMembers.length - 3} more members
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 pt-4 border-t border-[#d7dfd6]">
          <button
            onClick={onBrowseFiles}
            className="px-4 py-2 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-2"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Browse Files</span>
          </button>
          {isAdmin ? (
            <button
              onClick={onInviteMember}
              className="px-4 py-2 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>Invite Member</span>
            </button>
          ) : (
            <DisabledButton
              title="Only owners and admins can create invitations"
              className="px-4 py-2 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>Invite Member</span>
            </DisabledButton>
          )}
          {isOwner ? (
            <button
              onClick={onSettings}
              className="px-4 py-2 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors flex items-center gap-2"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
          ) : (
            <DisabledButton
              title="Only the group owner can change settings"
              className="px-4 py-2 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium flex items-center gap-2"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </DisabledButton>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl p-4">
      <div className="flex items-center justify-between">
        <span className="text-2xl font-bold text-[#2e4037]">{value}</span>
        <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center text-[#496957]">
          {icon}
        </div>
      </div>
      <p className="text-[11px] text-[#829087] mt-2">{label}</p>
    </div>
  );
}

function MemberRow({ member }: { member: GroupMember }) {
  return (
    <div className="flex items-center gap-3 p-3 bg-white border border-[#d7dfd6] rounded-lg">
      <div className="w-8 h-8 rounded-full bg-[#496957]/10 flex items-center justify-center text-[#496957] font-medium text-sm">
        {member.user_name.charAt(0).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-[#2e4037] truncate">{member.user_name}</p>
        <p className="text-[11px] text-[#829087]">{member.user_id}</p>
      </div>
      <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${getRoleBadgeColor(member.role)}`}>
        {formatRole(member.role)}
      </span>
    </div>
  );
}

function GroupFiles({
  groupId: _groupId,
  files,
  isLoading,
  currentUserRole,
  onRefresh,
  onCreateFolder,
  onRenameFile,
  onDeleteFile,
  onUpload,
  uploads,
  onCancelUpload,
  isOffline,
}: {
  groupId: string;
  files: FileEntry[];
  isLoading: boolean;
  currentUserRole: GroupRoleValue | undefined;
  onRefresh: () => void;
  onCreateFolder: () => void;
  onRenameFile: (file: FileEntry) => void;
  onDeleteFile: (file: FileEntry) => void;
  onUpload: (files: FileList | null) => void;
  uploads: Array<{ id: string; name: string; progress: number; status: 'uploading' | 'done' | 'error' | 'cancelled' | 'duplicate'; error?: string; handle?: UploadHandle }>;
  onCancelUpload: (id: string) => void;
  isOffline: boolean;
}) {
  const canWrite = Boolean(currentUserRole) && !isOffline;
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  if (isLoading) {
    return <div className="flex items-center justify-center h-full"><RefreshCw className="w-6 h-6 text-[#496957] animate-spin" /></div>;
  }

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-[#d7dfd6] bg-white flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[#2e4037]">Shared Files</h3>
          <p className="text-[11px] text-[#829087]">Emulator-backed storage. 50 MiB per file, 1 GiB per group.</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => { onUpload(e.target.files); e.target.value = ''; }}
          />
          <button onClick={onRefresh} className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors" aria-label="Refresh files">
            <RefreshCw className="w-4 h-4" />
          </button>
          {canWrite ? (
            <>
              <Tooltip content="Upload files (max 50 MiB each)" position="top">
                <button onClick={() => fileInputRef.current?.click()} className="px-3 py-1.5 bg-white border border-[#d7dfd6] text-[#496957] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors flex items-center gap-1.5">
                  <Upload className="w-4 h-4" />
                  <span>Upload</span>
                </button>
              </Tooltip>
              <Tooltip content="Create a new folder" position="top">
                <button onClick={onCreateFolder} className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-1.5">
                  <FolderPlus className="w-4 h-4" />
                  <span>New Folder</span>
                </button>
              </Tooltip>
            </>
          ) : (
            <DisabledButton
              title={isOffline ? 'Offline: group files are read-only' : 'You do not have permission to add files'}
              className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium flex items-center gap-1.5"
            >
              <FolderPlus className="w-4 h-4" />
              <span>New Folder</span>
            </DisabledButton>
          )}
        </div>
      </div>
      {uploads.length > 0 && (
        <div className="px-4 py-3 border-b border-[#d7dfd6] bg-[#f8faf7] space-y-2">
          {uploads.slice(0, 5).map((u) => (
            <div key={u.id} className="flex items-center gap-3 text-xs">
              <span className="flex-1 truncate text-[#2e4037]">{u.name}</span>
              {u.status === 'uploading' && (
                <>
                  <div className="w-32 h-1.5 bg-[#d7dfd6] rounded-full overflow-hidden"><div className="h-full bg-[#496957]" style={{ width: `${u.progress}%` }} /></div>
                  <span className="text-[#829087] w-10">{u.progress}%</span>
                  <button onClick={() => onCancelUpload(u.id)} className="text-[#b45454] hover:underline">Cancel</button>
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
      <div className="flex-1 overflow-y-auto p-4">
        {files.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-[#829087]">
            <FolderOpen className="w-12 h-12 text-[#d7dfd6] mb-4" />
            <p className="text-sm font-medium text-[#7d8d82]">No files in this group yet</p>
            <p className="text-xs text-[#829087] mt-1">{canWrite ? 'Upload files or create a folder to get started' : 'Files shared with this group will appear here'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {files.map(file => (
              <FileCard
                key={file.path}
                file={file}
                canWrite={canWrite}
                onRename={() => onRenameFile(file)}
                onDelete={() => onDeleteFile(file)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function FileCard({
  file,
  canWrite,
  onRename,
  onDelete,
}: {
  file: FileEntry;
  canWrite: boolean;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl p-3 hover:border-[#496957]/50 transition-colors">
      <div className="w-12 h-12 rounded-lg bg-[#496957]/10 flex items-center justify-center mx-auto mb-2">
        {file.is_dir ? (
          <FolderOpen className="w-6 h-6 text-[#496957]" />
        ) : (
          <File className="w-6 h-6 text-[#496957]" />
        )}
      </div>
      <p className="text-sm font-medium text-[#2e4037] truncate text-center" title={file.name}>{file.name}</p>
      <p className="text-[11px] text-[#829087] text-center mt-1">
        {file.is_dir ? 'Folder' : 'File'}
      </p>
      {canWrite && (
        <div className="flex items-center justify-center gap-1 mt-2">
          <Tooltip content="Rename item" position="top">
            <button onClick={onRename} className="p-1.5 rounded text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors" aria-label="Rename item">
              <Edit2 className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip content="Delete item" position="top">
            <button onClick={onDelete} className="p-1.5 rounded text-[#b45454] hover:text-white hover:bg-[#b45454] transition-colors" aria-label="Delete item">
              <Trash2 className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      )}
    </div>
  );
}

function GroupMembers({
  members,
  currentUserId,
  currentUserRole,
  isLoading,
  onRemoveMember,
  onChangeRole,
  onTransferOwnership,
}: {
  members: GroupMember[];
  currentUserId: string | null;
  currentUserRole: GroupRoleValue | undefined;
  isLoading: boolean;
  onRemoveMember: (memberId: string) => void;
  onChangeRole: (memberId: string, role: GroupRoleValue) => void;
  onTransferOwnership: (newOwnerId: string) => void;
}) {
  const isOwner = currentUserRole === 'owner';
  const isAdmin = isOwner || currentUserRole === 'admin';

  if (isLoading) {
    return <div className="flex items-center justify-center h-full"><RefreshCw className="w-6 h-6 text-[#496957] animate-spin" /></div>;
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      <div className="space-y-3">
        {members.map(member => (
          <MemberCard
            key={member.user_id}
            member={member}
            isCurrentUser={member.user_id === currentUserId}
            isOwner={isOwner}
            isAdmin={isAdmin}
            onRemove={onRemoveMember}
            onChangeRole={onChangeRole}
            onTransferOwnership={onTransferOwnership}
          />
        ))}
      </div>
    </div>
  );
}

function MemberCard({
  member,
  isCurrentUser,
  isOwner,
  isAdmin,
  onRemove,
  onChangeRole,
  onTransferOwnership,
}: {
  member: GroupMember;
  isCurrentUser: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  onRemove: (memberId: string) => void;
  onChangeRole: (memberId: string, role: GroupRoleValue) => void;
  onTransferOwnership: (newOwnerId: string) => void;
}) {
  const canManageRole = isOwner && !isCurrentUser && member.role !== 'owner';
  const canRemove = isAdmin && !isCurrentUser && (isOwner || member.role === 'member');
  const canTransfer = isOwner && !isCurrentUser && member.role !== 'owner';

  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl p-4">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-[#496957]/10 flex items-center justify-center text-[#496957] font-medium text-lg">
          {member.user_name.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-[#2e4037] truncate">{member.user_name}</p>
            {isCurrentUser && <span className="px-2 py-0.5 bg-[#e0dfa0]/20 text-[10px] font-medium text-[#bdbd5f] rounded">You</span>}
          </div>
          <p className="text-[11px] text-[#829087]">{member.user_id}</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={member.role}
            onChange={(event) => {
              if (canManageRole) onChangeRole(member.user_id, event.target.value as GroupRoleValue);
            }}
            disabled={!canManageRole}
            className="px-2 py-1 text-sm border border-[#d7dfd6] rounded-lg bg-white text-[#2e4037] focus:outline-none focus:border-[#496957] disabled:opacity-60"
            aria-label={`Role for ${member.user_name}`}
          >
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
          {canRemove ? (
            <Tooltip content="Remove member" position="top">
              <button onClick={() => onRemove(member.user_id)} className="p-2 rounded-lg text-[#b45454] hover:text-white hover:bg-[#b45454] transition-colors" aria-label="Remove member">
                <UserMinus className="w-4 h-4" />
              </button>
            </Tooltip>
          ) : (
            <DisabledButton
              title={isCurrentUser ? 'Use Leave group to remove yourself' : 'You cannot remove this member'}
              className="p-2 rounded-lg text-[#b45454]"
            >
              <UserMinus className="w-4 h-4" />
            </DisabledButton>
          )}
          {canTransfer && (
            <Tooltip content="Transfer ownership" position="top">
              <button onClick={() => onTransferOwnership(member.user_id)} className="p-2 rounded-lg text-[#bdbd5f] hover:text-white hover:bg-[#bdbd5f] transition-colors" aria-label="Transfer ownership">
                <Shield className="w-4 h-4" />
              </button>
            </Tooltip>
          )}
        </div>
      </div>
    </div>
  );
}

function GroupInvitations({
  invitations,
  myInvitations,
  joinRequests,
  currentUserId,
  currentUserRole,
  isLoading,
  onInviteMember,
  onAcceptInvitation,
  onRejectInvitation,
  onRevokeInvitation,
  onResolveJoinRequest,
}: {
  invitations: GroupInvitation[];
  myInvitations: GroupInvitation[];
  joinRequests: JoinRequest[];
  currentUserId: string | null;
  currentUserRole: GroupRoleValue | undefined;
  isLoading: boolean;
  onInviteMember: () => void;
  onAcceptInvitation: (id: string) => void;
  onRejectInvitation: (id: string) => void;
  onRevokeInvitation: (id: string) => void;
  onResolveJoinRequest: (id: string, approve: boolean) => void;
}) {
  const isAdmin = currentUserRole === 'owner' || currentUserRole === 'admin';
  const pendingInbox = myInvitations.filter(i => i.invitee_id === currentUserId && i.status === 'pending');
  const pendingJoinRequests = joinRequests.filter(r => r.status === 'pending');

  if (isLoading) {
    return <div className="flex items-center justify-center h-full"><RefreshCw className="w-6 h-6 text-[#496957] animate-spin" /></div>;
  }

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-[#d7dfd6] bg-white flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-[#2e4037]">Invitations &amp; Requests</h3>
          <p className="text-[11px] text-[#829087]">Emulator-backed global inbox. No email is sent.</p>
        </div>
        {isAdmin ? (
          <button onClick={onInviteMember} className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-1.5">
            <UserPlus className="w-4 h-4" />
            <span>Invite Member</span>
          </button>
        ) : (
          <DisabledButton
            title="Only owners and admins can invite directly; members can request to join"
            className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            <span>Invite Member</span>
          </DisabledButton>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <section>
          <div className="flex items-center gap-2 mb-3">
            <Inbox className="w-4 h-4 text-[#496957]" />
            <h4 className="text-sm font-semibold text-[#2e4037]">My Invitation Inbox</h4>
          </div>
          {pendingInbox.length === 0 ? (
            <p className="text-xs text-[#829087]">No pending invitations for your account.</p>
          ) : (
            <div className="space-y-2">
              {pendingInbox.map(invitation => (
                <div key={invitation.id} className="bg-white border border-[#d7dfd6] rounded-xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#2e4037] truncate">{invitation.group_name || invitation.group_id}</p>
                    <p className="text-[11px] text-[#829087]">Invited as {formatRole(invitation.role)} · {new Date(invitation.created_at * 1000).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => onAcceptInvitation(invitation.id)} className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors">Accept</button>
                    <button onClick={() => onRejectInvitation(invitation.id)} className="px-3 py-1.5 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors">Reject</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {isAdmin && (
          <section>
            <div className="flex items-center gap-2 mb-3">
              <UserPlus className="w-4 h-4 text-[#496957]" />
              <h4 className="text-sm font-semibold text-[#2e4037]">Join Requests</h4>
            </div>
            {pendingJoinRequests.length === 0 ? (
              <p className="text-xs text-[#829087]">No pending join requests.</p>
            ) : (
              <div className="space-y-2">
                {pendingJoinRequests.map(req => (
                  <div key={req.id} className="bg-white border border-[#d7dfd6] rounded-xl p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#2e4037] truncate">{req.requester_name || req.requester_uid}</p>
                      <p className="text-[11px] text-[#829087]">Requested {new Date(req.created_at * 1000).toLocaleDateString()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => onResolveJoinRequest(req.id, true)} className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors">Approve</button>
                      <button onClick={() => onResolveJoinRequest(req.id, false)} className="px-3 py-1.5 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors">Deny</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <section>
          <div className="flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-[#496957]" />
            <h4 className="text-sm font-semibold text-[#2e4037]">Group Invitations</h4>
          </div>
          {invitations.length === 0 ? (
            <p className="text-xs text-[#829087]">No invitations for this group.</p>
          ) : (
            <div className="space-y-3">
              {invitations.map(invitation => {
                const isRecipient = invitation.invitee_id === currentUserId;
                const canRevoke = isAdmin || invitation.inviter_id === currentUserId;
                const subject = invitation.invitee_id || invitation.invitee_name || 'Unknown user';
                return (
                  <div key={invitation.id} className="bg-white border border-[#d7dfd6] rounded-xl p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-[#e0dfa0]/20 flex items-center justify-center text-[#bdbd5f] font-medium text-lg">
                          {subject.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#2e4037] truncate">{subject}</p>
                          <p className="text-[11px] text-[#829087]">
                            {isRecipient ? 'Invited you' : 'Sent by you'} · {formatRole(invitation.role)} · {new Date(invitation.created_at * 1000).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {invitation.status === 'pending' && isRecipient && (
                          <>
                            <button onClick={() => onAcceptInvitation(invitation.id)} className="px-3 py-1.5 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors">Accept</button>
                            <button onClick={() => onRejectInvitation(invitation.id)} className="px-3 py-1.5 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors">Reject</button>
                          </>
                        )}
                        {invitation.status === 'pending' && canRevoke && (
                          <button onClick={() => onRevokeInvitation(invitation.id)} className="p-2 rounded-lg text-[#b45454] hover:text-white hover:bg-[#b45454] transition-colors" aria-label="Revoke invitation" title="Revoke invitation">
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        {invitation.status !== 'pending' && (
                          <span className={`px-3 py-1.5 rounded-lg text-sm font-medium ${invitation.status === 'accepted' ? 'bg-[#496957]/10 text-[#496957]' : 'bg-[#b45454]/10 text-[#b45454]'}`}>
                            {invitation.status.charAt(0).toUpperCase() + invitation.status.slice(1)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function GroupActivity({ activity, isLoading }: { activity: GroupActivityEvent[]; isLoading: boolean }) {
  if (isLoading) {
    return <div className="flex items-center justify-center h-full"><RefreshCw className="w-6 h-6 text-[#496957] animate-spin" /></div>;
  }

  return (
    <div className="h-full overflow-y-auto p-4">
      {activity.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full text-center text-[#829087]">
          <Activity className="w-12 h-12 text-[#d7dfd6] mb-4" />
          <p className="text-sm font-medium text-[#7d8d82]">No activity yet</p>
          <p className="text-xs text-[#829087] mt-1">Group actions and file changes will appear here</p>
        </div>
      ) : (
        <div className="space-y-3">
          {activity.map(event => (
            <div key={event.id} className="bg-white border border-[#d7dfd6] rounded-xl p-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-[#496957]/10 flex items-center justify-center text-[#496957] flex-shrink-0">
                  <Activity className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#2e4037]">{formatActivityKind(event.kind)}</p>
                  <p className="text-[11px] text-[#829087] mt-1">{event.summary}</p>
                  <p className="text-[10px] text-[#829087] mt-2">
                    {event.actor_name} · {new Date(event.timestamp * 1000).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GroupSettingsPanel({
  settings,
  settingsForm,
  setSettingsForm,
  isEditing,
  setIsEditing,
  onSave,
  isLoading,
}: {
  settings: GroupSettings | null;
  settingsForm: GroupSettings;
  setSettingsForm: React.Dispatch<React.SetStateAction<GroupSettings>>;
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  onSave: () => void;
  isLoading: boolean;
}) {
  if (isLoading) {
    return <div className="flex items-center justify-center h-full"><RefreshCw className="w-6 h-6 text-[#496957] animate-spin" /></div>;
  }

  if (!isEditing) {
    return (
      <div className="h-full overflow-y-auto p-6">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-[#2e4037]">Group Settings</h3>
            <button onClick={() => setIsEditing(true)} className="px-4 py-2 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors">
              Edit Settings
            </button>
          </div>
          <div className="space-y-4">
            <SettingRow label="Allow Admin Invites" value={settings?.allow_member_invites ? 'Enabled' : 'Disabled'} />
            <SettingRow label="Require Approval" value={settings?.require_approval ? 'Enabled' : 'Disabled'} />
            <SettingRow label="Default Role" value={formatRole(settings?.default_role || 'member')} />
            <SettingRow label="Allow Member Requests" value={settings?.allow_member_requests ? 'Enabled' : 'Disabled'} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-[#2e4037]">Edit Settings</h3>
          <button onClick={() => setIsEditing(false)} className="px-4 py-2 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors">
            Cancel
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#2e4037] mb-2">Allow Admin Invites</label>
            <select value={settingsForm.allow_member_invites ? 'true' : 'false'} onChange={(e) => setSettingsForm(prev => ({ ...prev, allow_member_invites: e.target.value === 'true' }))} className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957]">
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2e4037] mb-2">Require Approval</label>
            <select value={settingsForm.require_approval ? 'true' : 'false'} onChange={(e) => setSettingsForm(prev => ({ ...prev, require_approval: e.target.value === 'true' }))} className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957]">
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2e4037] mb-2">Default Role</label>
            <select value={settingsForm.default_role} onChange={(e) => setSettingsForm(prev => ({ ...prev, default_role: e.target.value as GroupRoleValue }))} className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957]">
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-[#2e4037] mb-2">Allow Member Requests</label>
            <select value={settingsForm.allow_member_requests ? 'true' : 'false'} onChange={(e) => setSettingsForm(prev => ({ ...prev, allow_member_requests: e.target.value === 'true' }))} className="w-full px-3 py-2 border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957]">
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-4 border-t border-[#d7dfd6]">
          <button onClick={() => setIsEditing(false)} className="px-4 py-2 border border-[#d7dfd6] text-[#2e4037] rounded-lg text-sm font-medium hover:bg-[#f5f6f2] transition-colors">
            Cancel
          </button>
          <button onClick={onSave} className="px-4 py-2 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors">
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

function SettingRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-[#2e4037]">{label}</span>
        <span className="px-3 py-1 bg-[#f5f6f2] rounded-lg text-sm font-medium text-[#496957]">{value}</span>
      </div>
    </div>
  );
}

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: { name: string; description: string };
  setForm: React.Dispatch<React.SetStateAction<{ name: string; description: string }>>;
  onSubmit: () => void;
}

function CreateGroupModal({ isOpen, onClose, form, setForm, onSubmit }: CreateGroupModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="create-group-title">
      <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl animate-fade-in">
        <h3 id="create-group-title" className="text-lg font-semibold text-[#2e4037] mb-4">Create Group</h3>
        <div className="space-y-4">
          <input type="text" value={form.name} onChange={(e) => setForm(prev => ({ ...prev, name: e.target.value }))} placeholder="Group name" className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20" autoFocus />
          <textarea value={form.description} onChange={(e) => setForm(prev => ({ ...prev, description: e.target.value }))} placeholder="Description (optional)" rows={3} className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20 resize-none" />
        </div>
        <div className="flex items-center justify-end gap-2 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors">Cancel</button>
          <button onClick={onSubmit} className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors">Create</button>
        </div>
      </div>
    </div>
  );
}

interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: InviteForm;
  setForm: React.Dispatch<React.SetStateAction<InviteForm>>;
  onSubmit: () => void;
}

function InviteMemberModal({ isOpen, onClose, form, setForm, onSubmit }: InviteMemberModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="invite-member-title">
      <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl animate-fade-in">
        <h3 id="invite-member-title" className="text-lg font-semibold text-[#2e4037] mb-2">Invite Member</h3>
        <p className="text-[11px] text-[#829087] mb-4">
          Invites a member by their AuraOS ID. No email is sent; the invitation appears in their global invitation inbox.
        </p>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#2e4037] mb-1">Member's AuraOS ID</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={form.inviteeId}
                onChange={(e) => setForm(prev => ({ ...prev, inviteeId: e.target.value.trim() }))}
                placeholder="Enter their AuraOS user ID"
                className="flex-1 px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                autoFocus
              />
              <Tooltip content="The recipient can find their AuraOS ID in Settings > Account > My AuraOS ID" position="top">
                <button
                  type="button"
                  className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors"
                  aria-label="Where to find AuraOS ID"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                </button>
              </Tooltip>
            </div>
            <p className="text-[11px] text-[#829087] mt-1">The recipient can find their ID in Settings &gt; Account &gt; My AuraOS ID</p>
          </div>
          <select value={form.role} onChange={(e) => setForm(prev => ({ ...prev, role: e.target.value as GroupRoleValue }))} className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20">
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <div className="flex items-center justify-end gap-2 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors">Cancel</button>
          <button onClick={onSubmit} className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors">Send invitation</button>
        </div>
      </div>
    </div>
  );
}

interface RenameGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Workspace;
  newName: string;
  setNewName: (value: string) => void;
  onSubmit: () => void;
}

function RenameGroupModal({ isOpen, onClose, newName, setNewName, onSubmit }: RenameGroupModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="rename-group-title">
      <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl animate-fade-in">
        <h3 id="rename-group-title" className="text-lg font-semibold text-[#2e4037] mb-4">Rename Group</h3>
        <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20" autoFocus />
        <div className="flex items-center justify-end gap-2 mt-6">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors">Cancel</button>
          <button onClick={onSubmit} className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors">Rename</button>
        </div>
      </div>
    </div>
  );
}

interface DeleteGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Workspace;
  onSubmit: () => void;
}

function DeleteGroupModal({ isOpen, onClose, group, onSubmit }: DeleteGroupModalProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="delete-group-title">
      <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl animate-fade-in">
        <h3 id="delete-group-title" className="text-lg font-semibold text-[#2e4037] mb-2">Delete Group</h3>
        <p className="text-[#7d8d82] mb-4">
          Are you sure you want to delete <strong>{group.name}</strong>? This permanently removes the group's cloud metadata, memberships, invitations, and stored files in the local emulator environment.
        </p>
        <div className="flex items-center justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] transition-colors">Cancel</button>
          <button onClick={onSubmit} className="px-4 py-2 text-sm font-medium text-white bg-[#ef4444] rounded-lg hover:bg-[#dc2626] transition-colors">Delete</button>
        </div>
      </div>
    </div>
  );
}
