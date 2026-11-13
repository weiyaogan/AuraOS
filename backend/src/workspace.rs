use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::command;
use uuid::Uuid;

// For random token generation
use rand::RngCore;

// ============================================================================
// Workspace Types and Data Models
// ============================================================================

/// Workspace type: Personal (private) or Group (shared)
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum WorkspaceType {
    Personal,
    Group,
}

/// Workspace metadata
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub workspace_type: WorkspaceType,
    pub description: Option<String>,
    pub created_at: u64,
    pub updated_at: u64,
    pub owner_id: String,    // User ID who owns this workspace
    pub member_count: usize, // For group workspaces
}

/// Group role definitions
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum GroupRole {
    Owner,
    Admin,
    Member,
    // Viewer role reserved for future use
}

/// Group membership
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct GroupMember {
    pub user_id: String,
    pub user_name: String,
    pub role: GroupRole,
    pub joined_at: u64,
    pub invited_by: String,
}

/// Group workspace metadata
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct GroupWorkspace {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub owner_id: String,
    pub owner_name: String,
    pub members: Vec<GroupMember>,
    pub created_at: u64,
    pub updated_at: u64,
    pub settings: GroupSettings,
}

/// Group settings
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct GroupSettings {
    pub allow_member_invites: bool, // Members can invite others
    pub require_approval: bool,     // New members need owner/admin approval
    pub default_role: GroupRole,    // Default role for new members
}

/// Invitation to join a group
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct GroupInvitation {
    pub id: String,
    pub group_id: String,
    pub group_name: String,
    pub inviter_id: String,
    pub inviter_name: String,
    pub invitee_id: Option<String>,    // If known (for existing users)
    pub invitee_name: Option<String>,  // Name of invitee (for matching)
    pub invitee_email: Option<String>, // For future email invitations
    pub role: GroupRole,
    pub token: String, // Secure random token
    pub created_at: u64,
    pub expires_at: u64,
    pub status: InvitationStatus,
}

/// Invitation status
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum InvitationStatus {
    Pending,
    Accepted,
    Rejected,
    Revoked,
    Expired,
}

/// Local user identity
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct LocalUser {
    pub id: String,
    pub name: String,
    pub email: Option<String>,
    pub created_at: u64,
}

/// Workspace permission check result
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct PermissionCheck {
    pub allowed: bool,
    pub reason: Option<String>,
    pub required_role: Option<GroupRole>,
    pub user_role: Option<GroupRole>,
}

// ============================================================================
// Storage Paths and Constants
// ============================================================================

const WORKSPACES_DIR: &str = "workspaces";
const PERSONAL_DIR: &str = "personal";
const GROUPS_DIR: &str = "groups";
const GROUPS_INDEX_FILE: &str = "groups_index.json";
const IDENTITY_FILE: &str = "identity/local_user.json";
const INVITATIONS_FILE: &str = "invitations.json";

const INVITATION_EXPIRY_DAYS: u64 = 7;
const INVITATION_TOKEN_BYTES: usize = 32;

// ============================================================================
// Helper Functions
// ============================================================================

fn get_auraos_root() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("Could not determine home directory")?;
    Ok(home.join(".auraos"))
}

fn get_workspaces_root() -> Result<PathBuf, String> {
    Ok(get_auraos_root()?.join(WORKSPACES_DIR))
}

fn get_personal_workspace_root() -> Result<PathBuf, String> {
    let root = get_workspaces_root()?.join(PERSONAL_DIR);
    if !root.exists() {
        fs::create_dir_all(&root)
            .map_err(|e| format!("Failed to create personal workspace: {}", e))?;
    }
    Ok(root)
}

fn get_groups_root() -> Result<PathBuf, String> {
    let root = get_workspaces_root()?.join(GROUPS_DIR);
    if !root.exists() {
        fs::create_dir_all(&root)
            .map_err(|e| format!("Failed to create groups directory: {}", e))?;
    }
    Ok(root)
}

fn get_group_workspace_root(group_id: &str) -> Result<PathBuf, String> {
    let root = get_groups_root()?.join(group_id);
    if !root.exists() {
        fs::create_dir_all(&root)
            .map_err(|e| format!("Failed to create group workspace: {}", e))?;
    }
    Ok(root)
}

fn get_groups_index_path() -> Result<PathBuf, String> {
    Ok(get_groups_root()?.join(GROUPS_INDEX_FILE))
}

fn get_identity_path() -> Result<PathBuf, String> {
    let root = get_auraos_root()?.join("identity");
    if !root.exists() {
        fs::create_dir_all(&root)
            .map_err(|e| format!("Failed to create identity directory: {}", e))?;
    }
    Ok(root.join(IDENTITY_FILE.split('/').last().unwrap()))
}

fn get_invitations_path() -> Result<PathBuf, String> {
    Ok(get_auraos_root()?.join(INVITATIONS_FILE))
}

fn current_timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn generate_secure_token() -> String {
    let mut bytes = vec![0u8; INVITATION_TOKEN_BYTES];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

fn load_json<T: for<'de> Deserialize<'de>>(path: &Path) -> Result<T, String> {
    let content = fs::read_to_string(path).map_err(|e| format!("Failed to read file: {}", e))?;
    serde_json::from_str(&content).map_err(|e| format!("Failed to parse JSON: {}", e))
}

fn save_json<T: Serialize>(path: &Path, data: &T) -> Result<(), String> {
    let content = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Failed to serialize JSON: {}", e))?;
    fs::write(path, content).map_err(|e| format!("Failed to write file: {}", e))
}

// ============================================================================
// Local User Identity
// ============================================================================

fn get_or_create_local_user() -> Result<LocalUser, String> {
    let path = get_identity_path()?;
    if path.exists() {
        load_json(&path)
    } else {
        let user = LocalUser {
            id: Uuid::new_v4().to_string(),
            name: "User".to_string(),
            email: None,
            created_at: current_timestamp(),
        };
        save_json(&path, &user)?;
        Ok(user)
    }
}

fn update_local_user(user: &LocalUser) -> Result<(), String> {
    let path = get_identity_path()?;
    save_json(&path, user)
}

// ============================================================================
// Groups Index
// ============================================================================

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
struct GroupsIndex {
    groups: HashMap<String, GroupWorkspace>,
}

fn load_groups_index() -> Result<GroupsIndex, String> {
    let path = get_groups_index_path()?;
    if path.exists() {
        load_json(&path)
    } else {
        Ok(GroupsIndex::default())
    }
}

fn save_groups_index(index: &GroupsIndex) -> Result<(), String> {
    let path = get_groups_index_path()?;
    save_json(&path, index)
}

// ============================================================================
// Invitations Storage
// ============================================================================

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
struct InvitationsStore {
    invitations: HashMap<String, GroupInvitation>,
}

fn load_invitations() -> Result<InvitationsStore, String> {
    let path = get_invitations_path()?;
    if path.exists() {
        load_json(&path)
    } else {
        Ok(InvitationsStore::default())
    }
}

fn save_invitations(store: &InvitationsStore) -> Result<(), String> {
    let path = get_invitations_path()?;
    save_json(&path, store)
}

// ============================================================================
// Permission System
// ============================================================================

/// Check if a user has a specific role or higher in a group
fn role_allows(user_role: &GroupRole, required_role: &GroupRole) -> bool {
    match (user_role, required_role) {
        (GroupRole::Owner, _) => true,
        (GroupRole::Admin, GroupRole::Admin | GroupRole::Member) => true,
        (GroupRole::Member, GroupRole::Member) => true,
        _ => false,
    }
}

/// Check if user can manage group (owner or admin)
fn can_manage_group(user_role: &GroupRole) -> bool {
    matches!(user_role, GroupRole::Owner | GroupRole::Admin)
}

/// Check if user can manage members (owner or admin)
fn can_manage_members(user_role: &GroupRole) -> bool {
    matches!(user_role, GroupRole::Owner | GroupRole::Admin)
}

/// Check if user can change roles (owner only for owner/admin changes)
fn can_change_role(actor_role: &GroupRole, target_role: &GroupRole, new_role: &GroupRole) -> bool {
    match (actor_role, target_role, new_role) {
        // Owner can do anything
        (GroupRole::Owner, _, _) => true,
        // Admin can only promote/demote members to Member or Admin
        (GroupRole::Admin, GroupRole::Member, GroupRole::Member) => true,
        (GroupRole::Admin, GroupRole::Member, GroupRole::Admin) => true,
        _ => false,
    }
}

/// Get user's role in a group
fn get_user_role(group: &GroupWorkspace, user_id: &str) -> Option<GroupRole> {
    group
        .members
        .iter()
        .find(|m| m.user_id == user_id)
        .map(|m| m.role.clone())
}

/// Check workspace access permission
fn check_workspace_permission(
    group: &GroupWorkspace,
    user_id: &str,
    required_role: GroupRole,
) -> PermissionCheck {
    let user_role = get_user_role(group, user_id);

    let allowed = user_role
        .as_ref()
        .map(|r| role_allows(r, &required_role))
        .unwrap_or(false);

    PermissionCheck {
        allowed,
        reason: if allowed {
            None
        } else {
            Some("Insufficient permissions".to_string())
        },
        required_role: Some(required_role),
        user_role,
    }
}

// ============================================================================
// Workspace Commands
// ============================================================================

#[command]
pub async fn ws_list_workspaces() -> Result<Vec<Workspace>, String> {
    let user = get_or_create_local_user()?;
    let mut workspaces = Vec::new();

    // Personal workspace
    let personal_root = get_personal_workspace_root()?;
    workspaces.push(Workspace {
        id: "personal".to_string(),
        name: "Personal".to_string(),
        workspace_type: WorkspaceType::Personal,
        description: Some("Your private workspace".to_string()),
        created_at: fs::metadata(&personal_root)
            .ok()
            .and_then(|m| m.created().ok())
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or_else(current_timestamp),
        updated_at: current_timestamp(),
        owner_id: user.id.clone(),
        member_count: 1,
    });

    // Group workspaces
    let index = load_groups_index()?;
    for group in index.groups.values() {
        // Only show groups where user is a member
        if group.members.iter().any(|m| m.user_id == user.id) {
            workspaces.push(Workspace {
                id: group.id.clone(),
                name: group.name.clone(),
                workspace_type: WorkspaceType::Group,
                description: group.description.clone(),
                created_at: group.created_at,
                updated_at: group.updated_at,
                owner_id: group.owner_id.clone(),
                member_count: group.members.len(),
            });
        }
    }

    Ok(workspaces)
}

#[command]
pub async fn ws_get_workspace(workspace_id: String) -> Result<Workspace, String> {
    let user = get_or_create_local_user()?;

    if workspace_id == "personal" {
        let personal_root = get_personal_workspace_root()?;
        return Ok(Workspace {
            id: "personal".to_string(),
            name: "Personal".to_string(),
            workspace_type: WorkspaceType::Personal,
            description: Some("Your private workspace".to_string()),
            created_at: fs::metadata(&personal_root)
                .ok()
                .and_then(|m| m.created().ok())
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or_else(current_timestamp),
            updated_at: current_timestamp(),
            owner_id: user.id.clone(),
            member_count: 1,
        });
    }

    let index = load_groups_index()?;
    let group = index
        .groups
        .get(&workspace_id)
        .ok_or("Group workspace not found")?;

    if !group.members.iter().any(|m| m.user_id == user.id) {
        return Err("Access denied: not a member of this group".to_string());
    }

    Ok(Workspace {
        id: group.id.clone(),
        name: group.name.clone(),
        workspace_type: WorkspaceType::Group,
        description: group.description.clone(),
        created_at: group.created_at,
        updated_at: group.updated_at,
        owner_id: group.owner_id.clone(),
        member_count: group.members.len(),
    })
}

#[command]
pub async fn ws_create_group_workspace(
    name: String,
    description: Option<String>,
) -> Result<GroupWorkspace, String> {
    let user = get_or_create_local_user()?;

    if name.trim().is_empty() {
        return Err("Group name cannot be empty".to_string());
    }

    let group_id = Uuid::new_v4().to_string();
    let now = current_timestamp();

    let group = GroupWorkspace {
        id: group_id.clone(),
        name: name.trim().to_string(),
        description: description
            .map(|d| d.trim().to_string())
            .filter(|d| !d.is_empty()),
        owner_id: user.id.clone(),
        owner_name: user.name.clone(),
        members: vec![GroupMember {
            user_id: user.id.clone(),
            user_name: user.name.clone(),
            role: GroupRole::Owner,
            joined_at: now,
            invited_by: user.id.clone(),
        }],
        created_at: now,
        updated_at: now,
        settings: GroupSettings {
            allow_member_invites: true,
            require_approval: false,
            default_role: GroupRole::Member,
        },
    };

    // Create group workspace directory
    get_group_workspace_root(&group_id)?;

    // Save to index
    let mut index = load_groups_index()?;
    index.groups.insert(group_id.clone(), group.clone());
    save_groups_index(&index)?;

    // Record activity
    // TODO: integrate with activity history

    Ok(group)
}

#[command]
pub async fn ws_get_group(workspace_id: String) -> Result<GroupWorkspace, String> {
    let user = get_or_create_local_user()?;
    let index = load_groups_index()?;

    let group = index
        .groups
        .get(&workspace_id)
        .ok_or("Group workspace not found")?;

    if !group.members.iter().any(|m| m.user_id == user.id) {
        return Err("Access denied: not a member of this group".to_string());
    }

    Ok(group.clone())
}

#[command]
pub async fn ws_update_group_settings(
    workspace_id: String,
    settings: GroupSettings,
) -> Result<GroupWorkspace, String> {
    let user = get_or_create_local_user()?;
    let mut index = load_groups_index()?;
    let group_id = workspace_id.clone();

    {
        let group = index
            .groups
            .get_mut(&group_id)
            .ok_or("Group workspace not found")?;

        // Check permission - only owner can change settings
        let check = check_workspace_permission(group, &user.id, GroupRole::Owner);
        if !check.allowed {
            return Err(check
                .reason
                .unwrap_or("Only the owner can change group settings".to_string()));
        }

        group.settings = settings;
        group.updated_at = current_timestamp();
    }

    save_groups_index(&index)?;

    // Return updated group
    let index = load_groups_index()?;
    Ok(index.groups.get(&group_id).unwrap().clone())
}

#[command]
pub async fn ws_delete_group(workspace_id: String, confirm: bool) -> Result<(), String> {
    let user = get_or_create_local_user()?;

    if !confirm {
        return Err("Deletion requires explicit confirmation".to_string());
    }

    let mut index = load_groups_index()?;
    let group = index
        .groups
        .get(&workspace_id)
        .ok_or("Group workspace not found")?;

    // Only owner can delete
    if group.owner_id != user.id {
        return Err("Only the group owner can delete the group".to_string());
    }

    // Remove group workspace directory
    let group_root = get_groups_root()?.join(&workspace_id);
    if group_root.exists() {
        fs::remove_dir_all(&group_root)
            .map_err(|e| format!("Failed to remove group workspace: {}", e))?;
    }

    // Remove from index
    index.groups.remove(&workspace_id);
    save_groups_index(&index)?;

    // Remove pending invitations for this group
    let mut invitations = load_invitations()?;
    invitations
        .invitations
        .retain(|_, inv| inv.group_id != workspace_id);
    save_invitations(&invitations)?;

    Ok(())
}

// ============================================================================
// Group Membership Commands
// ============================================================================

#[command]
pub async fn ws_invite_member(
    workspace_id: String,
    invitee_name: String,
    role: GroupRole,
) -> Result<GroupInvitation, String> {
    let user = get_or_create_local_user()?;
    let mut index = load_groups_index()?;

    let group = index
        .groups
        .get_mut(&workspace_id)
        .ok_or("Group workspace not found")?;

    // Check permission
    let check = check_workspace_permission(group, &user.id, GroupRole::Admin);
    if !check.allowed {
        return Err(check
            .reason
            .unwrap_or("Only admins and owners can invite members".to_string()));
    }

    // Check if user is already a member
    if group.members.iter().any(|m| m.user_name == invitee_name) {
        return Err("User is already a member of this group".to_string());
    }

    // Check if there's already a pending invitation
    let invitations = load_invitations()?;
    if invitations.invitations.values().any(|inv| {
        inv.group_id == workspace_id
            && inv.invitee_name.as_ref() == Some(&invitee_name)
            && inv.status == InvitationStatus::Pending
    }) {
        return Err("A pending invitation already exists for this user".to_string());
    }

    let invitation = GroupInvitation {
        id: Uuid::new_v4().to_string(),
        group_id: workspace_id.clone(),
        group_name: group.name.clone(),
        inviter_id: user.id.clone(),
        inviter_name: user.name.clone(),
        invitee_id: None, // Would be resolved if user exists
        invitee_name: Some(invitee_name.clone()),
        invitee_email: None,
        role: role.clone(),
        token: generate_secure_token(),
        created_at: current_timestamp(),
        expires_at: current_timestamp() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60,
        status: InvitationStatus::Pending,
    };

    // Save invitation
    let mut store = load_invitations()?;
    store
        .invitations
        .insert(invitation.id.clone(), invitation.clone());
    save_invitations(&store)?;

    // TODO: Send notification to invitee (if they exist locally)
    // For now, invitation is stored locally and can be accepted if the user runs the same app

    Ok(invitation)
}

#[command]
pub async fn ws_accept_invitation(invitation_id: String) -> Result<GroupWorkspace, String> {
    let user = get_or_create_local_user()?;
    let mut invitations = load_invitations()?;

    let invitation = invitations
        .invitations
        .get_mut(&invitation_id)
        .ok_or("Invitation not found")?;

    if invitation.status != InvitationStatus::Pending {
        return Err(format!(
            "Invitation is no longer valid: {:?}",
            invitation.status
        ));
    }

    if invitation.expires_at < current_timestamp() {
        invitation.status = InvitationStatus::Expired;
        save_invitations(&invitations)?;
        return Err("Invitation has expired".to_string());
    }

    // Add user to group
    let mut index = load_groups_index()?;
    let group_id = invitation.group_id.clone();
    let role = invitation.role.clone();
    let inviter_id = invitation.inviter_id.clone();

    {
        let group = index
            .groups
            .get_mut(&group_id)
            .ok_or("Group workspace not found")?;

        // Check if already a member
        if group.members.iter().any(|m| m.user_id == user.id) {
            invitation.status = InvitationStatus::Accepted;
            save_invitations(&invitations)?;
            return Ok(group.clone());
        }

        group.members.push(GroupMember {
            user_id: user.id.clone(),
            user_name: user.name.clone(),
            role: role.clone(),
            joined_at: current_timestamp(),
            invited_by: inviter_id.clone(),
        });
        group.updated_at = current_timestamp();
    }

    invitation.status = InvitationStatus::Accepted;
    invitation.invitee_id = Some(user.id.clone());

    save_invitations(&invitations)?;
    save_groups_index(&index)?;

    // Return updated group
    let index = load_groups_index()?;
    Ok(index.groups.get(&group_id).unwrap().clone())
}

#[command]
pub async fn ws_reject_invitation(invitation_id: String) -> Result<(), String> {
    let user = get_or_create_local_user()?;
    let mut invitations = load_invitations()?;

    let invitation = invitations
        .invitations
        .get_mut(&invitation_id)
        .ok_or("Invitation not found")?;

    if invitation.status != InvitationStatus::Pending {
        return Err("Invitation is no longer valid".to_string());
    }

    // Verify the invitation is for this user (by name matching)
    if invitation.invitee_name.as_ref() != Some(&user.name) {
        return Err("This invitation is not for you".to_string());
    }

    invitation.status = InvitationStatus::Rejected;
    save_invitations(&invitations)?;

    Ok(())
}

#[command]
pub async fn ws_revoke_invitation(invitation_id: String) -> Result<(), String> {
    let user = get_or_create_local_user()?;
    let mut invitations = load_invitations()?;

    let invitation = invitations
        .invitations
        .get_mut(&invitation_id)
        .ok_or("Invitation not found")?;

    // Only inviter or group admin/owner can revoke
    let index = load_groups_index()?;
    let group = index
        .groups
        .get(&invitation.group_id)
        .ok_or("Group workspace not found")?;

    let is_inviter = invitation.inviter_id == user.id;
    let user_role = get_user_role(group, &user.id);
    let can_revoke = is_inviter
        || user_role
            .as_ref()
            .map(|r| can_manage_group(r))
            .unwrap_or(false);

    if !can_revoke {
        return Err("Only the inviter or group admins/owner can revoke invitations".to_string());
    }

    if invitation.status != InvitationStatus::Pending {
        return Err("Invitation is no longer pending".to_string());
    }

    invitation.status = InvitationStatus::Revoked;
    save_invitations(&invitations)?;

    Ok(())
}

#[command]
pub async fn ws_list_invitations() -> Result<Vec<GroupInvitation>, String> {
    let user = get_or_create_local_user()?;
    let invitations = load_invitations()?;

    let mut result = Vec::new();
    for inv in invitations.invitations.values() {
        // Show invitations sent by user or received by user (by name match)
        if inv.inviter_id == user.id || inv.invitee_name.as_ref() == Some(&user.name) {
            // Don't expose token in list view
            let mut inv_clone = inv.clone();
            inv_clone.token = String::new(); // Hide token
            result.push(inv_clone);
        }
    }

    // Sort by created_at descending
    result.sort_by(|a, b| b.created_at.cmp(&a.created_at));

    Ok(result)
}

#[command]
pub async fn ws_remove_member(
    workspace_id: String,
    target_user_id: String,
) -> Result<GroupWorkspace, String> {
    let user = get_or_create_local_user()?;
    let mut index = load_groups_index()?;

    let group = index
        .groups
        .get_mut(&workspace_id)
        .ok_or("Group workspace not found")?;

    // Check permission - owner or admin can remove members
    let check = check_workspace_permission(group, &user.id, GroupRole::Admin);
    if !check.allowed {
        return Err(check
            .reason
            .unwrap_or("Only admins and owners can remove members".to_string()));
    }

    // Cannot remove owner
    if target_user_id == group.owner_id {
        return Err("Cannot remove the group owner".to_string());
    }

    // Cannot remove self unless leaving
    if target_user_id == user.id {
        return Err("Use 'leave group' instead".to_string());
    }

    // Check actor has higher role than target
    let actor_role = get_user_role(group, &user.id).unwrap_or(GroupRole::Member);
    let target_member = group
        .members
        .iter()
        .find(|m| m.user_id == target_user_id)
        .ok_or("Member not found")?;

    if !can_change_role(&actor_role, &target_member.role, &target_member.role) {
        return Err("Cannot remove a member with equal or higher role".to_string());
    }

    let group_id = workspace_id.clone();
    let target_id = target_user_id.clone();

    {
        let group = index
            .groups
            .get_mut(&group_id)
            .ok_or("Group workspace not found")?;

        group.members.retain(|m| m.user_id != target_id);
        group.updated_at = current_timestamp();
    }

    save_groups_index(&index)?;

    // Return updated group
    let index = load_groups_index()?;
    Ok(index.groups.get(&group_id).unwrap().clone())
}

#[command]
pub async fn ws_change_member_role(
    workspace_id: String,
    target_user_id: String,
    new_role: GroupRole,
) -> Result<GroupWorkspace, String> {
    let user = get_or_create_local_user()?;
    let mut index = load_groups_index()?;

    let group = index
        .groups
        .get_mut(&workspace_id)
        .ok_or("Group workspace not found")?;

    // Check permission - only owner can change roles
    if group.owner_id != user.id {
        return Err("Only the group owner can change member roles".to_string());
    }

    // Cannot change owner's role
    if target_user_id == group.owner_id {
        return Err("Cannot change the owner's role".to_string());
    }

    let group_id = workspace_id.clone();
    let target_id = target_user_id.clone();

    {
        let group = index
            .groups
            .get_mut(&group_id)
            .ok_or("Group workspace not found")?;

        let target_index = group
            .members
            .iter()
            .position(|m| m.user_id == target_id)
            .ok_or("Member not found")?;

        let target_member = group.members[target_index].clone();
        let actor_role = GroupRole::Owner; // We already checked owner

        if !can_change_role(&actor_role, &target_member.role, &new_role) {
            return Err("Cannot assign this role".to_string());
        }

        group.members[target_index].role = new_role;
        group.updated_at = current_timestamp();
    }

    save_groups_index(&index)?;

    // Return updated group
    let index = load_groups_index()?;
    Ok(index.groups.get(&group_id).unwrap().clone())
}

#[command]
pub async fn ws_leave_group(workspace_id: String) -> Result<(), String> {
    let user = get_or_create_local_user()?;
    let mut index = load_groups_index()?;
    let group_id = workspace_id.clone();
    let user_id = user.id.clone();

    {
        let group = index
            .groups
            .get_mut(&group_id)
            .ok_or("Group workspace not found")?;

        // Owner cannot leave without transferring ownership or deleting
        if group.owner_id == user_id {
            return Err(
                "Owner cannot leave the group. Transfer ownership or delete the group instead."
                    .to_string(),
            );
        }

        let was_member = group.members.iter().any(|m| m.user_id == user_id);
        if !was_member {
            return Err("You are not a member of this group".to_string());
        }

        group.members.retain(|m| m.user_id != user_id);
        group.updated_at = current_timestamp();
    }

    save_groups_index(&index)?;
    Ok(())
}

#[command]
pub async fn ws_transfer_ownership(
    workspace_id: String,
    new_owner_id: String,
) -> Result<GroupWorkspace, String> {
    let user = get_or_create_local_user()?;
    let mut index = load_groups_index()?;
    let group_id = workspace_id.clone();
    let user_id = user.id.clone();

    {
        let group = index
            .groups
            .get_mut(&group_id)
            .ok_or("Group workspace not found")?;

        // Only current owner can transfer
        if group.owner_id != user_id {
            return Err("Only the current owner can transfer ownership".to_string());
        }

        // New owner must be a member
        let member_index = group
            .members
            .iter()
            .position(|m| m.user_id == new_owner_id)
            .ok_or("New owner must be a current member of the group".to_string())?;

        // Swap roles
        group.members[member_index].role = GroupRole::Owner;
        group.owner_id = new_owner_id.clone();
        group.owner_name = group.members[member_index].user_name.clone();

        // Former owner becomes admin
        let former_owner_index = group
            .members
            .iter()
            .position(|m| m.user_id == user_id)
            .ok_or("Former owner not found in members".to_string())?;
        group.members[former_owner_index].role = GroupRole::Admin;

        group.updated_at = current_timestamp();
    }

    save_groups_index(&index)?;

    // Return updated group
    let index = load_groups_index()?;
    Ok(index.groups.get(&group_id).unwrap().clone())
}

// ============================================================================
// Workspace File Operations
// ============================================================================

fn get_workspace_root(workspace_id: &str) -> Result<PathBuf, String> {
    if workspace_id == "personal" {
        get_personal_workspace_root()
    } else {
        get_group_workspace_root(workspace_id)
    }
}

#[command]
pub async fn ws_read_dir(
    workspace_id: String,
    path: String,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<crate::filesystem::ReadDirResult, String> {
    let user = get_or_create_local_user()?;

    // Verify workspace access
    if workspace_id != "personal" {
        let index = load_groups_index()?;
        let group = index
            .groups
            .get(&workspace_id)
            .ok_or("Group workspace not found")?;

        if !group.members.iter().any(|m| m.user_id == user.id) {
            return Err("Access denied: not a member of this workspace".to_string());
        }
    }

    let workspace_root = get_workspace_root(&workspace_id)?;
    let relative_path = path.trim_start_matches('/');

    // Use existing filesystem read_dir logic
    internal::read_dir_impl(workspace_root, relative_path, offset, limit)
}

#[command]
pub async fn ws_import_to_workspace(
    workspace_id: String,
    paths: Vec<String>,
) -> Result<crate::filesystem::ImportResult, String> {
    let user = get_or_create_local_user()?;

    // Verify workspace access
    if workspace_id != "personal" {
        let index = load_groups_index()?;
        let group = index
            .groups
            .get(&workspace_id)
            .ok_or("Group workspace not found")?;

        if !group.members.iter().any(|m| m.user_id == user.id) {
            return Err("Access denied: not a member of this workspace".to_string());
        }

        // Check if user has at least Member role (can add files)
        let check = check_workspace_permission(group, &user.id, GroupRole::Member);
        if !check.allowed {
            return Err(check
                .reason
                .unwrap_or("Insufficient permissions to add files".to_string()));
        }
    }

    let workspace_root = get_workspace_root(&workspace_id)?;

    // Use existing import logic
    internal::import_to_workspace_impl(&get_home_root()?, &workspace_root, paths)
}

#[command]
pub async fn ws_delete_workspace_item(
    workspace_id: String,
    path: String,
) -> Result<crate::filesystem::DeleteResult, String> {
    let user = get_or_create_local_user()?;

    // Verify workspace access
    if workspace_id != "personal" {
        let index = load_groups_index()?;
        let group = index
            .groups
            .get(&workspace_id)
            .ok_or("Group workspace not found")?;

        if !group.members.iter().any(|m| m.user_id == user.id) {
            return Err("Access denied: not a member of this workspace".to_string());
        }

        // Check if user has at least Member role (can delete files)
        let check = check_workspace_permission(group, &user.id, GroupRole::Member);
        if !check.allowed {
            return Err(check
                .reason
                .unwrap_or("Insufficient permissions to delete files".to_string()));
        }
    }

    let workspace_root = get_workspace_root(&workspace_id)?;

    // Use existing delete logic
    internal::delete_workspace_item_impl(&workspace_root, &path)
}

#[command]
pub async fn ws_move_file(
    workspace_id: String,
    source: String,
    destination: String,
) -> Result<crate::filesystem::FileMoveResult, String> {
    let user = get_or_create_local_user()?;

    // Verify workspace access
    if workspace_id != "personal" {
        let index = load_groups_index()?;
        let group = index
            .groups
            .get(&workspace_id)
            .ok_or("Group workspace not found")?;

        if !group.members.iter().any(|m| m.user_id == user.id) {
            return Err("Access denied: not a member of this workspace".to_string());
        }

        let check = check_workspace_permission(group, &user.id, GroupRole::Member);
        if !check.allowed {
            return Err(check
                .reason
                .unwrap_or("Insufficient permissions".to_string()));
        }
    }

    let workspace_root = get_workspace_root(&workspace_id)?;

    // Use existing move logic
    internal::move_file_impl(&workspace_root, &source, &destination).await
}

#[command]
pub async fn ws_rename_file(
    workspace_id: String,
    path: String,
    new_name: String,
) -> Result<crate::filesystem::FileRenameResult, String> {
    let user = get_or_create_local_user()?;

    // Verify workspace access
    if workspace_id != "personal" {
        let index = load_groups_index()?;
        let group = index
            .groups
            .get(&workspace_id)
            .ok_or("Group workspace not found")?;

        if !group.members.iter().any(|m| m.user_id == user.id) {
            return Err("Access denied: not a member of this workspace".to_string());
        }

        let check = check_workspace_permission(group, &user.id, GroupRole::Member);
        if !check.allowed {
            return Err(check
                .reason
                .unwrap_or("Insufficient permissions".to_string()));
        }
    }

    let workspace_root = get_workspace_root(&workspace_id)?;

    // Use existing rename logic
    internal::rename_file_impl(&workspace_root, &path, &new_name)
}

// ============================================================================
// Helper functions for filesystem module
// ============================================================================

fn get_home_root() -> Result<PathBuf, String> {
    dirs::home_dir().ok_or("Could not determine home directory".to_string())
}

// Re-export filesystem types for use in commands
pub use crate::filesystem::{
    DeleteResult, FileMoveResult, FileRenameResult, ImportResult, ReadDirResult,
};

// Internal implementations that workspace commands can call
pub mod internal {
    use super::*;
    use std::collections::HashSet;
    use std::fs;
    use std::path::Path;

    pub fn read_dir_impl(
        workspace_root: PathBuf,
        relative_path: &str,
        offset: Option<usize>,
        limit: Option<usize>,
    ) -> Result<ReadDirResult, String> {
        // Reuse existing read_dir logic from filesystem module
        let full_path = if relative_path.is_empty() || relative_path == "." {
            workspace_root.clone()
        } else {
            workspace_root.join(relative_path)
        };

        // Validate path is within workspace
        let workspace_canonical = fs::canonicalize(&workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;
        let target_canonical = fs::canonicalize(&full_path)
            .map_err(|e| format!("Path does not exist or cannot be accessed: {}", e))?;

        if !target_canonical.starts_with(&workspace_canonical) {
            return Err("Access denied: path resolves outside workspace".to_string());
        }

        // Read directory entries
        let entries =
            fs::read_dir(&full_path).map_err(|e| format!("Failed to read directory: {}", e))?;

        let mut results = Vec::new();
        let mut errors = Vec::new();
        let mut count = 0;
        let offset = offset.unwrap_or(0);
        let limit = limit.unwrap_or(2000);

        for entry in entries {
            if count >= offset + limit {
                break;
            }

            let entry = match entry {
                Ok(e) => e,
                Err(e) => {
                    errors.push(format!("Failed to read entry: {}", e));
                    continue;
                }
            };

            if count >= offset {
                let metadata = entry.metadata().map_err(|e| e.to_string())?;
                let modified = metadata
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_secs());

                results.push(crate::filesystem::FileEntry {
                    name: entry.file_name().to_string_lossy().to_string(),
                    path: entry
                        .path()
                        .strip_prefix(&workspace_root)
                        .unwrap_or(&entry.path())
                        .to_string_lossy()
                        .to_string(),
                    is_dir: metadata.is_dir(),
                    is_file: metadata.is_file(),
                    is_symlink: metadata.file_type().is_symlink(),
                    size: metadata.len(),
                    modified,
                    extension: entry
                        .path()
                        .extension()
                        .and_then(|s| s.to_str())
                        .map(|s| s.to_string()),
                });
            }
            count += 1;
        }

        let total_count = fs::read_dir(&full_path).map(|d| d.count()).unwrap_or(0);
        let truncated = count > offset + limit;

        Ok(ReadDirResult {
            entries: results,
            truncated,
            total_count,
            errors,
        })
    }

    pub fn import_to_workspace_impl(
        home: &Path,
        workspace_root: &Path,
        paths: Vec<String>,
    ) -> Result<ImportResult, String> {
        // Reuse existing import logic
        let home_canonical =
            fs::canonicalize(home).map_err(|e| format!("Failed to canonicalize home: {}", e))?;

        fs::create_dir_all(workspace_root)
            .map_err(|e| format!("Failed to create workspace: {}", e))?;

        let workspace_canonical = fs::canonicalize(workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;

        let mut imported_count = 0;
        let mut total_size: u64 = 0;
        let mut errors = Vec::new();

        for path in paths {
            let requested = path.trim();
            if requested.is_empty() {
                continue;
            }

            let (original, canonical) = match resolve_path_within_base(home, requested) {
                Ok(r) => r,
                Err(e) => {
                    errors.push(format!("{}: {}", requested, e));
                    continue;
                }
            };

            if !canonical.exists() {
                errors.push(format!("{}: does not exist", requested));
                continue;
            }

            // Prevent copying workspace into itself
            if canonical.starts_with(&workspace_canonical) {
                errors.push(format!("{}: cannot copy workspace into itself", requested));
                continue;
            }

            if canonical.is_dir() && workspace_canonical.starts_with(&canonical) {
                errors.push(format!(
                    "{}: cannot copy a parent folder of the workspace",
                    requested
                ));
                continue;
            }

            let name = original
                .file_name()
                .and_then(|s| s.to_str())
                .ok_or_else(|| format!("{}: invalid filename", requested))?;

            // Validate filename
            validate_filename(name)?;

            let final_dst = unique_workspace_destination(workspace_root, name);

            let mut visited = HashSet::new();
            match copy_to_workspace_recursive(
                &canonical,
                &final_dst,
                &home_canonical,
                Some(&workspace_canonical),
                &mut visited,
                0,
            ) {
                Ok(size) => {
                    imported_count += 1;
                    total_size = total_size.saturating_add(size);
                }
                Err(e) => {
                    errors.push(format!("{}: {}", requested, e));
                }
            }
        }

        Ok(ImportResult {
            imported_count,
            total_size,
            errors,
        })
    }

    pub fn delete_workspace_item_impl(
        workspace_root: &Path,
        path: &str,
    ) -> Result<DeleteResult, String> {
        let target = workspace_root.join(path);

        // Validate target is within workspace
        let workspace_canonical = fs::canonicalize(workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;
        let target_canonical =
            fs::canonicalize(&target).map_err(|e| format!("Path does not exist: {}", e))?;

        if !target_canonical.starts_with(&workspace_canonical) {
            return Err("Access denied: path resolves outside workspace".to_string());
        }

        // Cannot delete workspace root
        if target_canonical == workspace_canonical {
            return Err("Cannot delete workspace root".to_string());
        }

        if target_canonical.is_dir() {
            fs::remove_dir_all(&target)
                .map_err(|e| format!("Failed to delete directory: {}", e))?;
        } else {
            fs::remove_file(&target).map_err(|e| format!("Failed to delete file: {}", e))?;
        }

        Ok(DeleteResult {
            deleted: true,
            path: path.to_string(),
        })
    }

    pub async fn move_file_impl(
        workspace_root: &Path,
        source: &str,
        destination: &str,
    ) -> Result<FileMoveResult, String> {
        let src = workspace_root.join(source);
        let dst = workspace_root.join(destination);

        let workspace_canonical = fs::canonicalize(workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;

        let src_canonical =
            fs::canonicalize(&src).map_err(|e| format!("Source does not exist: {}", e))?;
        let dst_canonical = fs::canonicalize(dst.parent().unwrap_or(workspace_root))
            .map_err(|e| format!("Destination parent does not exist: {}", e))?;

        if !src_canonical.starts_with(&workspace_canonical)
            || !dst_canonical.starts_with(&workspace_canonical)
        {
            return Err("Access denied: path resolves outside workspace".to_string());
        }

        if dst.exists() {
            return Err("Destination already exists".to_string());
        }

        // Use safe move
        crate::filesystem::safe_ops::safe_move(&src, &dst)
            .await
            .map_err(|e| format!("Failed to move: {}", e))?;

        Ok(FileMoveResult::Success {
            source: source.to_string(),
            destination: destination.to_string(),
        })
    }

    pub fn rename_file_impl(
        workspace_root: &Path,
        path: &str,
        new_name: &str,
    ) -> Result<FileRenameResult, String> {
        validate_filename(new_name)?;

        let src = workspace_root.join(path);
        let dst = src.parent().unwrap_or(workspace_root).join(new_name);

        let workspace_canonical = fs::canonicalize(workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;

        let src_canonical =
            fs::canonicalize(&src).map_err(|e| format!("Source does not exist: {}", e))?;
        let dst_parent_canonical = fs::canonicalize(dst.parent().unwrap_or(workspace_root))
            .map_err(|e| format!("Destination parent does not exist: {}", e))?;

        if !src_canonical.starts_with(&workspace_canonical)
            || !dst_parent_canonical.starts_with(&workspace_canonical)
        {
            return Err("Access denied: path resolves outside workspace".to_string());
        }

        if dst.exists() {
            return Err("A file or directory with that name already exists".to_string());
        }

        fs::rename(&src, &dst).map_err(|e| format!("Failed to rename: {}", e))?;

        Ok(FileRenameResult {
            source: path.to_string(),
            destination: new_name.to_string(),
            success: true,
            error: None,
        })
    }

    // Reuse existing helpers from filesystem module
    fn resolve_path_within_base(
        base: &Path,
        requested: &str,
    ) -> Result<(PathBuf, PathBuf), String> {
        crate::filesystem::resolve_path_within_base(base, requested)
    }

    fn unique_workspace_destination(workspace_root: &Path, name: &str) -> PathBuf {
        crate::filesystem::unique_workspace_destination(workspace_root, name)
    }

    fn copy_to_workspace_recursive(
        src: &Path,
        dst: &Path,
        home_canonical: &Path,
        workspace_canonical: Option<&Path>,
        visited: &mut HashSet<PathBuf>,
        current_depth: usize,
    ) -> Result<u64, String> {
        crate::filesystem::copy_to_workspace_recursive(
            src,
            dst,
            home_canonical,
            workspace_canonical,
            visited,
            current_depth,
        )
    }

    fn validate_filename(name: &str) -> Result<(), String> {
        crate::filesystem::validate_filename(name)
    }
}
