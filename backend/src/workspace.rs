use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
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
    pub owner_id: String,
    pub member_count: usize,
}

/// Group role definitions
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum GroupRole {
    Owner,
    Admin,
    Member,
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
    pub allow_member_invites: bool,
    pub require_approval: bool,
    pub default_role: GroupRole,
}

/// Invitation to join a group.
///
/// `invitee_id` is the stable AuraOS account UID. Display names are never used
/// for authorization. `invitee_email` is retained only for older on-disk data;
/// AuraOS does not send email or external notifications for invitations.
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct GroupInvitation {
    pub id: String,
    pub group_id: String,
    pub group_name: String,
    pub inviter_id: String,
    pub inviter_name: String,
    pub invitee_id: Option<String>,
    pub invitee_name: Option<String>,
    pub invitee_email: Option<String>,
    pub role: GroupRole,
    pub token: String,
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

/// A persisted, group-scoped audit event.
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct GroupActivityEvent {
    pub id: String,
    pub group_id: String,
    pub actor_id: String,
    pub actor_name: String,
    pub kind: String,
    pub summary: String,
    pub timestamp: u64,
}

/// Local user identity. For authenticated accounts `id` is the frontend UID.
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
const ACTIVITY_DIR: &str = "group_activity";
const ACCOUNTS_DIR: &str = "accounts";
const MAX_ACTIVITY_EVENTS: usize = 500;

const INVITATION_EXPIRY_DAYS: u64 = 7;
const INVITATION_TOKEN_BYTES: usize = 32;
const MAX_USER_ID_BYTES: usize = 128;

/// An explicit, request-scoped identity. `root` isolates group data per AuraOS
/// account; `auraos_root` is shared only for uid-indexed invitations and audit
/// events. Display names are used for labels, never for authorization.
#[derive(Clone, Debug)]
struct UserContext {
    user_id: String,
    display_name: String,
    auraos_root: PathBuf,
    root: PathBuf,
}

// ============================================================================
// Helper Functions
// ============================================================================

fn get_auraos_root() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("Could not determine home directory")?;
    Ok(home.join(".auraos"))
}

fn validate_user_id(user_id: &str) -> Result<(), String> {
    if user_id.trim().is_empty() {
        return Err("AuraOS user ID cannot be empty".to_string());
    }
    if user_id.len() > MAX_USER_ID_BYTES {
        return Err("AuraOS user ID is too long".to_string());
    }
    if user_id.chars().any(|c| c.is_control()) {
        return Err("AuraOS user ID contains invalid characters".to_string());
    }
    Ok(())
}

/// Encode an arbitrary account UID into a safe, stable directory component.
fn safe_user_dir(user_id: &str) -> Result<String, String> {
    validate_user_id(user_id)?;
    Ok(base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(user_id.as_bytes()))
}

fn resolve_user_context(user_id: Option<String>) -> Result<UserContext, String> {
    let auraos_root = get_auraos_root()?;
    let (id, root) = match user_id {
        Some(uid) => {
            let uid = uid.trim().to_string();
            let dir = safe_user_dir(&uid)?;
            (uid, auraos_root.join(ACCOUNTS_DIR).join(dir))
        }
        None => {
            // Backward compatibility for callers that have not supplied an
            // authenticated UID yet. New group UI calls always supply one.
            let user = get_or_create_legacy_user(&auraos_root)?;
            (user.id, auraos_root.clone())
        }
    };

    fs::create_dir_all(&root)
        .map_err(|e| format!("Failed to create user workspace root: {}", e))?;

    let ctx = UserContext {
        user_id: id,
        display_name: String::new(),
        auraos_root,
        root,
    };
    let identity = get_or_create_local_user_in(&ctx)?;
    Ok(UserContext {
        display_name: identity.name,
        ..ctx
    })
}

fn get_workspaces_root_for(ctx: &UserContext) -> Result<PathBuf, String> {
    let root = ctx.root.join(WORKSPACES_DIR);
    fs::create_dir_all(&root)
        .map_err(|e| format!("Failed to create workspaces directory: {}", e))?;
    Ok(root)
}

fn get_personal_workspace_root_for(ctx: &UserContext) -> Result<PathBuf, String> {
    let root = get_workspaces_root_for(ctx)?.join(PERSONAL_DIR);
    fs::create_dir_all(&root).map_err(|e| format!("Failed to create personal workspace: {}", e))?;
    Ok(root)
}

fn get_groups_root_for(ctx: &UserContext) -> Result<PathBuf, String> {
    let root = get_workspaces_root_for(ctx)?.join(GROUPS_DIR);
    fs::create_dir_all(&root).map_err(|e| format!("Failed to create groups directory: {}", e))?;
    Ok(root)
}

fn validate_group_id(group_id: &str) -> Result<(), String> {
    if Uuid::parse_str(group_id).is_ok() {
        Ok(())
    } else {
        Err("Invalid group workspace id".to_string())
    }
}

fn get_group_workspace_root_for(ctx: &UserContext, group_id: &str) -> Result<PathBuf, String> {
    validate_group_id(group_id)?;
    let root = get_groups_root_for(ctx)?.join(group_id);
    fs::create_dir_all(&root).map_err(|e| format!("Failed to create group workspace: {}", e))?;
    Ok(root)
}

fn get_groups_index_path_for(ctx: &UserContext) -> Result<PathBuf, String> {
    Ok(get_groups_root_for(ctx)?.join(GROUPS_INDEX_FILE))
}

fn get_invitations_path_for(ctx: &UserContext) -> Result<PathBuf, String> {
    Ok(ctx.auraos_root.join(INVITATIONS_FILE))
}

fn get_activity_path_for(ctx: &UserContext, group_id: &str) -> Result<PathBuf, String> {
    validate_group_id(group_id)?;
    Ok(ctx
        .auraos_root
        .join(ACTIVITY_DIR)
        .join(format!("{group_id}.json")))
}

fn get_identity_path_in(ctx: &UserContext) -> Result<PathBuf, String> {
    let root = ctx.root.join("identity");
    fs::create_dir_all(&root).map_err(|e| format!("Failed to create identity directory: {}", e))?;
    Ok(root.join("local_user.json"))
}

fn get_legacy_identity_path(root: &Path) -> Result<PathBuf, String> {
    let dir = root.join("identity");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create identity directory: {}", e))?;
    Ok(dir.join("local_user.json"))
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
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create data directory: {}", e))?;
    }
    let content = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Failed to serialize JSON: {}", e))?;
    fs::write(path, content).map_err(|e| format!("Failed to write file: {}", e))
}

fn path_is_inside_auraos_workspace_tree(path: &Path, auraos_root: &Path) -> bool {
    let Ok(relative) = path.strip_prefix(auraos_root) else {
        return false;
    };
    let parts: Vec<String> = relative
        .components()
        .map(|component| component.as_os_str().to_string_lossy().to_string())
        .collect();

    parts.windows(3).any(|window| {
        window[0] == WORKSPACES_DIR && (window[1] == GROUPS_DIR || window[1] == PERSONAL_DIR)
    })
}

// ============================================================================
// Local User Identity
// ============================================================================

fn get_or_create_legacy_user(auraos_root: &Path) -> Result<LocalUser, String> {
    let path = get_legacy_identity_path(auraos_root)?;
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

fn get_or_create_local_user_in(ctx: &UserContext) -> Result<LocalUser, String> {
    let path = get_identity_path_in(ctx)?;
    if path.exists() {
        let user: LocalUser = load_json(&path)?;
        if user.id != ctx.user_id {
            return Err("Local identity does not match the authenticated account".to_string());
        }
        Ok(user)
    } else {
        let user = LocalUser {
            id: ctx.user_id.clone(),
            name: "AuraOS User".to_string(),
            email: None,
            created_at: current_timestamp(),
        };
        save_json(&path, &user)?;
        Ok(user)
    }
}

// ============================================================================
// Groups Index
// ============================================================================

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
struct GroupsIndex {
    groups: HashMap<String, GroupWorkspace>,
}

fn load_groups_index_for(ctx: &UserContext) -> Result<GroupsIndex, String> {
    let path = get_groups_index_path_for(ctx)?;
    if path.exists() {
        load_json(&path)
    } else {
        Ok(GroupsIndex::default())
    }
}

fn save_groups_index_for(ctx: &UserContext, index: &GroupsIndex) -> Result<(), String> {
    let path = get_groups_index_path_for(ctx)?;
    save_json(&path, index)
}

// ============================================================================
// Invitations Storage (uid-indexed, local only)
// ============================================================================

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
struct InvitationsStore {
    invitations: HashMap<String, GroupInvitation>,
}

fn load_invitations_for(ctx: &UserContext) -> Result<InvitationsStore, String> {
    let path = get_invitations_path_for(ctx)?;
    if path.exists() {
        load_json(&path)
    } else {
        Ok(InvitationsStore::default())
    }
}

fn save_invitations_for(ctx: &UserContext, store: &InvitationsStore) -> Result<(), String> {
    let path = get_invitations_path_for(ctx)?;
    save_json(&path, store)
}

// ============================================================================
// Group Activity Storage
// ============================================================================

#[derive(Serialize, Deserialize, Debug, Clone, Default)]
struct ActivityStore {
    events: Vec<GroupActivityEvent>,
}

fn load_activity_for(ctx: &UserContext, group_id: &str) -> Result<ActivityStore, String> {
    let path = get_activity_path_for(ctx, group_id)?;
    if path.exists() {
        load_json(&path)
    } else {
        Ok(ActivityStore::default())
    }
}

fn record_activity_for(
    ctx: &UserContext,
    group_id: &str,
    kind: &str,
    summary: impl Into<String>,
) -> Result<(), String> {
    let mut store = load_activity_for(ctx, group_id)?;
    store.events.push(GroupActivityEvent {
        id: Uuid::new_v4().to_string(),
        group_id: group_id.to_string(),
        actor_id: ctx.user_id.clone(),
        actor_name: ctx.display_name.clone(),
        kind: kind.to_string(),
        summary: summary.into(),
        timestamp: current_timestamp(),
    });
    store.events.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    store.events.truncate(MAX_ACTIVITY_EVENTS);
    let path = get_activity_path_for(ctx, group_id)?;
    save_json(&path, &store)
}

fn get_activity_for(
    ctx: &UserContext,
    workspace_id: &str,
) -> Result<Vec<GroupActivityEvent>, String> {
    let _group = get_group_for(ctx, workspace_id)?;
    let store = load_activity_for(ctx, workspace_id)?;
    let mut events = store.events;
    events.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    Ok(events.into_iter().take(MAX_ACTIVITY_EVENTS).collect())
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

fn can_manage_group(user_role: &GroupRole) -> bool {
    matches!(user_role, GroupRole::Owner | GroupRole::Admin)
}

fn can_change_role(actor_role: &GroupRole, target_role: &GroupRole, new_role: &GroupRole) -> bool {
    match (actor_role, target_role, new_role) {
        (GroupRole::Owner, _, GroupRole::Owner) => false,
        (GroupRole::Owner, _, _) => true,
        (GroupRole::Admin, GroupRole::Member, GroupRole::Member) => true,
        (GroupRole::Admin, GroupRole::Member, GroupRole::Admin) => true,
        _ => false,
    }
}

fn validate_ownership_transfer(
    group: &GroupWorkspace,
    user_id: &str,
    new_owner_id: &str,
) -> Result<usize, String> {
    if group.owner_id != user_id {
        return Err("Only the current owner can transfer ownership".to_string());
    }
    if new_owner_id == user_id {
        return Err("You are already the owner of this group".to_string());
    }

    group
        .members
        .iter()
        .position(|m| m.user_id == new_owner_id)
        .ok_or_else(|| "New owner must be a current member of the group".to_string())
}

fn validate_group_settings(settings: &GroupSettings) -> Result<(), String> {
    if settings.default_role == GroupRole::Owner {
        return Err("Owner cannot be assigned as a default role".to_string());
    }
    Ok(())
}

fn get_user_role(group: &GroupWorkspace, user_id: &str) -> Option<GroupRole> {
    group
        .members
        .iter()
        .find(|m| m.user_id == user_id)
        .map(|m| m.role.clone())
}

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

/// All account-local copies of group metadata currently present on this device.
fn account_contexts(ctx: &UserContext) -> Result<Vec<UserContext>, String> {
    let mut contexts = Vec::new();

    let legacy_identity_path = ctx.auraos_root.join(IDENTITY_FILE);
    if legacy_identity_path.exists() {
        if let Ok(user) = load_json::<LocalUser>(&legacy_identity_path) {
            contexts.push(UserContext {
                user_id: user.id,
                display_name: user.name,
                auraos_root: ctx.auraos_root.clone(),
                root: ctx.auraos_root.clone(),
            });
        }
    }

    let accounts_root = ctx.auraos_root.join(ACCOUNTS_DIR);
    if accounts_root.exists() {
        let entries = fs::read_dir(&accounts_root)
            .map_err(|e| format!("Failed to read account workspaces: {}", e))?;
        for entry in entries {
            let entry = entry.map_err(|e| format!("Failed to read account workspace: {}", e))?;
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let identity_path = path.join(IDENTITY_FILE);
            if !identity_path.exists() {
                continue;
            }
            if let Ok(user) = load_json::<LocalUser>(&identity_path) {
                contexts.push(UserContext {
                    user_id: user.id,
                    display_name: user.name,
                    auraos_root: ctx.auraos_root.clone(),
                    root: path,
                });
            }
        }
    }

    if !contexts
        .iter()
        .any(|candidate| candidate.root == ctx.root && candidate.user_id == ctx.user_id)
    {
        contexts.push(ctx.clone());
    }

    Ok(contexts)
}

fn group_copies_for(
    ctx: &UserContext,
    group_id: &str,
) -> Result<Vec<(UserContext, GroupsIndex, GroupWorkspace)>, String> {
    let mut copies = Vec::new();
    for account in account_contexts(ctx)? {
        let index = match load_groups_index_for(&account) {
            Ok(index) => index,
            Err(_) => continue,
        };
        if let Some(group) = index.groups.get(group_id).cloned() {
            copies.push((account, index, group));
        }
    }
    Ok(copies)
}

/// Prefer the owner's copy; otherwise use the most recently updated replica.
fn authoritative_group_for(ctx: &UserContext, group_id: &str) -> Result<GroupWorkspace, String> {
    let mut best: Option<(bool, u64, GroupWorkspace)> = None;
    for (account, _, group) in group_copies_for(ctx, group_id)? {
        let owner_copy = group.owner_id == account.user_id;
        let better = best
            .as_ref()
            .map(|(best_owner, best_updated, _)| {
                (owner_copy, group.updated_at) > (*best_owner, *best_updated)
            })
            .unwrap_or(true);
        if better {
            best = Some((owner_copy, group.updated_at, group));
        }
    }
    best.map(|(_, _, group)| group)
        .ok_or_else(|| "Group workspace not found".to_string())
}

fn get_group_for(ctx: &UserContext, workspace_id: &str) -> Result<GroupWorkspace, String> {
    let group = authoritative_group_for(ctx, workspace_id)?;

    if !group.members.iter().any(|m| m.user_id == ctx.user_id) {
        return Err("Access denied: not a member of this group".to_string());
    }
    Ok(group)
}

fn require_group_role(
    ctx: &UserContext,
    workspace_id: &str,
    required: GroupRole,
) -> Result<GroupWorkspace, String> {
    let group = get_group_for(ctx, workspace_id)?;
    let check = check_workspace_permission(&group, &ctx.user_id, required);
    if !check.allowed {
        return Err(check
            .reason
            .unwrap_or("Insufficient permissions".to_string()));
    }
    Ok(group)
}

// ============================================================================
// Workspace Commands
// ============================================================================

fn list_workspaces_for(ctx: &UserContext) -> Result<Vec<Workspace>, String> {
    let mut workspaces = Vec::new();

    let personal_root = get_personal_workspace_root_for(ctx)?;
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
        owner_id: ctx.user_id.clone(),
        member_count: 1,
    });

    let index = load_groups_index_for(ctx)?;
    for group in index.groups.values() {
        if group.members.iter().any(|m| m.user_id == ctx.user_id) {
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
pub async fn ws_list_workspaces(user_id: Option<String>) -> Result<Vec<Workspace>, String> {
    let ctx = resolve_user_context(user_id)?;
    list_workspaces_for(&ctx)
}

fn get_workspace_for(ctx: &UserContext, workspace_id: &str) -> Result<Workspace, String> {
    if workspace_id == "personal" {
        let personal_root = get_personal_workspace_root_for(ctx)?;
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
            owner_id: ctx.user_id.clone(),
            member_count: 1,
        });
    }

    let group = get_group_for(ctx, workspace_id)?;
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
pub async fn ws_get_workspace(
    user_id: Option<String>,
    workspace_id: String,
) -> Result<Workspace, String> {
    let ctx = resolve_user_context(user_id)?;
    get_workspace_for(&ctx, &workspace_id)
}

fn create_group_for(
    ctx: &UserContext,
    name: &str,
    description: Option<String>,
) -> Result<GroupWorkspace, String> {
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
        owner_id: ctx.user_id.clone(),
        owner_name: ctx.display_name.clone(),
        members: vec![GroupMember {
            user_id: ctx.user_id.clone(),
            user_name: ctx.display_name.clone(),
            role: GroupRole::Owner,
            joined_at: now,
            invited_by: ctx.user_id.clone(),
        }],
        created_at: now,
        updated_at: now,
        settings: GroupSettings {
            allow_member_invites: true,
            require_approval: false,
            default_role: GroupRole::Member,
        },
    };

    get_group_workspace_root_for(ctx, &group_id)?;
    let mut index = load_groups_index_for(ctx)?;
    index.groups.insert(group_id.clone(), group.clone());
    save_groups_index_for(ctx, &index)?;
    record_activity_for(
        ctx,
        &group_id,
        "group_created",
        format!("Created group \"{}\"", group.name),
    )?;

    Ok(group)
}

#[command]
pub async fn ws_create_group_workspace(
    user_id: Option<String>,
    name: String,
    description: Option<String>,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    create_group_for(&ctx, &name, description)
}

#[command]
pub async fn ws_get_group(
    user_id: Option<String>,
    workspace_id: String,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    get_group_for(&ctx, &workspace_id)
}

#[command]
pub async fn ws_list_members(
    user_id: Option<String>,
    workspace_id: String,
) -> Result<Vec<GroupMember>, String> {
    let ctx = resolve_user_context(user_id)?;
    let group = get_group_for(&ctx, &workspace_id)?;
    Ok(group.members)
}

#[command]
pub async fn ws_get_activity(
    user_id: Option<String>,
    workspace_id: String,
) -> Result<Vec<GroupActivityEvent>, String> {
    let ctx = resolve_user_context(user_id)?;
    get_activity_for(&ctx, &workspace_id)
}

fn rename_group_for(
    ctx: &UserContext,
    workspace_id: &str,
    name: &str,
) -> Result<GroupWorkspace, String> {
    if name.trim().is_empty() {
        return Err("Group name cannot be empty".to_string());
    }
    let authoritative = authoritative_group_for(ctx, workspace_id)?;
    let check = check_workspace_permission(&authoritative, &ctx.user_id, GroupRole::Admin);
    if !check.allowed {
        return Err(check
            .reason
            .unwrap_or("Only owners and admins can rename a group".to_string()));
    }

    let old_name = authoritative.name.clone();
    let new_name = name.trim().to_string();
    let updated_at = current_timestamp();
    let mut updated = None;
    for (account, mut index, _) in group_copies_for(ctx, workspace_id)? {
        if let Some(group) = index.groups.get_mut(workspace_id) {
            group.name = new_name.clone();
            group.updated_at = updated_at;
            if account.user_id == authoritative.owner_id {
                updated = Some(group.clone());
            }
        }
        save_groups_index_for(&account, &index)?;
    }
    let updated = updated.ok_or("Group workspace not found")?;
    record_activity_for(
        ctx,
        workspace_id,
        "group_renamed",
        format!("Renamed group \"{old_name}\" to \"{new_name}\""),
    )?;
    Ok(updated)
}

#[command]
pub async fn ws_rename_group(
    user_id: Option<String>,
    workspace_id: String,
    name: String,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    rename_group_for(&ctx, &workspace_id, &name)
}

fn update_group_settings_for(
    ctx: &UserContext,
    workspace_id: &str,
    settings: GroupSettings,
) -> Result<GroupWorkspace, String> {
    validate_group_settings(&settings)?;
    let authoritative = authoritative_group_for(ctx, workspace_id)?;
    let check = check_workspace_permission(&authoritative, &ctx.user_id, GroupRole::Owner);
    if !check.allowed {
        return Err("Only the owner can change group settings".to_string());
    }

    let updated_at = current_timestamp();
    let mut updated = None;
    for (account, mut index, _) in group_copies_for(ctx, workspace_id)? {
        if let Some(group) = index.groups.get_mut(workspace_id) {
            group.settings = settings.clone();
            group.updated_at = updated_at;
            if account.user_id == authoritative.owner_id {
                updated = Some(group.clone());
            }
        }
        save_groups_index_for(&account, &index)?;
    }
    let updated = updated.ok_or("Group workspace not found")?;
    record_activity_for(
        ctx,
        workspace_id,
        "settings_updated",
        "Updated group settings",
    )?;
    Ok(updated)
}

#[command]
pub async fn ws_update_group_settings(
    user_id: Option<String>,
    workspace_id: String,
    settings: GroupSettings,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    update_group_settings_for(&ctx, &workspace_id, settings)
}

fn delete_group_for(ctx: &UserContext, workspace_id: &str, confirm: bool) -> Result<(), String> {
    if !confirm {
        return Err("Deletion requires explicit confirmation".to_string());
    }

    let group = authoritative_group_for(ctx, workspace_id)?;
    if group.owner_id != ctx.user_id {
        return Err("Only the group owner can delete the group".to_string());
    }
    let group_name = group.name.clone();

    for (account, mut index, _) in group_copies_for(ctx, workspace_id)? {
        let group_root = get_group_workspace_root_for(&account, workspace_id)?;
        if group_root.exists() {
            fs::remove_dir_all(&group_root)
                .map_err(|e| format!("Failed to remove group workspace: {}", e))?;
        }
        index.groups.remove(workspace_id);
        save_groups_index_for(&account, &index)?;
    }

    let mut invitations = load_invitations_for(ctx)?;
    invitations
        .invitations
        .retain(|_, inv| inv.group_id != workspace_id);
    save_invitations_for(ctx, &invitations)?;

    let activity_path = get_activity_path_for(ctx, workspace_id)?;
    if activity_path.exists() {
        let _ = fs::remove_file(&activity_path);
    }

    record_activity_for(
        ctx,
        workspace_id,
        "group_deleted",
        format!("Deleted group \"{group_name}\""),
    )?;
    Ok(())
}

#[command]
pub async fn ws_delete_group(
    user_id: Option<String>,
    workspace_id: String,
    confirm: bool,
) -> Result<(), String> {
    let ctx = resolve_user_context(user_id)?;
    delete_group_for(&ctx, &workspace_id, confirm)
}

// ============================================================================
// Group Membership Commands
// ============================================================================

fn invite_member_for(
    ctx: &UserContext,
    workspace_id: &str,
    invitee_id: &str,
    role: GroupRole,
) -> Result<GroupInvitation, String> {
    validate_user_id(invitee_id)?;
    if role == GroupRole::Owner {
        return Err("Owner role cannot be assigned through an invitation".to_string());
    }
    if invitee_id == ctx.user_id {
        return Err("You are already a member of this group".to_string());
    }

    let group = authoritative_group_for(ctx, workspace_id)?;
    let actor_role =
        get_user_role(&group, &ctx.user_id).ok_or("Access denied: not a member of this group")?;
    if !can_manage_group(&actor_role) {
        return Err("Only owners and admins can invite members".to_string());
    }
    if actor_role != GroupRole::Owner && !group.settings.allow_member_invites {
        return Err("Group settings do not allow admins to invite members".to_string());
    }
    if group.members.iter().any(|m| m.user_id == invitee_id) {
        return Err("User is already a member of this group".to_string());
    }

    let mut invitations = load_invitations_for(ctx)?;
    if invitations.invitations.values().any(|inv| {
        inv.group_id == workspace_id
            && inv.invitee_id.as_deref() == Some(invitee_id)
            && inv.status == InvitationStatus::Pending
    }) {
        return Err("A pending local invitation already exists for this user".to_string());
    }

    let now = current_timestamp();
    let invitation = GroupInvitation {
        id: Uuid::new_v4().to_string(),
        group_id: workspace_id.to_string(),
        group_name: group.name.clone(),
        inviter_id: ctx.user_id.clone(),
        inviter_name: ctx.display_name.clone(),
        invitee_id: Some(invitee_id.to_string()),
        invitee_name: None,
        invitee_email: None,
        role: role.clone(),
        token: generate_secure_token(),
        created_at: now,
        expires_at: now + INVITATION_EXPIRY_DAYS * 24 * 60 * 60,
        status: InvitationStatus::Pending,
    };

    invitations
        .invitations
        .insert(invitation.id.clone(), invitation.clone());
    save_invitations_for(ctx, &invitations)?;
    record_activity_for(
        ctx,
        workspace_id,
        "invitation_created",
        format!("Created a local {role:?} invitation for account {invitee_id}"),
    )?;

    Ok(invitation)
}

#[command]
#[allow(clippy::too_many_arguments)]
pub async fn ws_invite_member(
    user_id: Option<String>,
    workspace_id: String,
    invitee_id: Option<String>,
    invitee_name: Option<String>,
    role: GroupRole,
) -> Result<GroupInvitation, String> {
    let ctx = resolve_user_context(user_id)?;
    // `invitee_name` is a wire-compatible legacy alias. Its value is treated
    // strictly as an account UID, never as a display name for authorization.
    let invitee = invitee_id
        .or(invitee_name)
        .ok_or("Invitee AuraOS user ID is required")?;
    invite_member_for(&ctx, &workspace_id, &invitee, role)
}

fn require_invitation_for(
    ctx: &UserContext,
    invitation_id: &str,
) -> Result<GroupInvitation, String> {
    let store = load_invitations_for(ctx)?;
    let invitation = store
        .invitations
        .get(invitation_id)
        .cloned()
        .ok_or("Invitation not found")?;
    if invitation.invitee_id.as_deref() != Some(ctx.user_id.as_str()) {
        return Err("This invitation is not for your AuraOS account".to_string());
    }
    if invitation.status != InvitationStatus::Pending {
        return Err(format!(
            "Invitation is no longer valid: {:?}",
            invitation.status
        ));
    }
    if invitation.expires_at < current_timestamp() {
        let mut store = load_invitations_for(ctx)?;
        if let Some(inv) = store.invitations.get_mut(invitation_id) {
            inv.status = InvitationStatus::Expired;
        }
        save_invitations_for(ctx, &store)?;
        return Err("Invitation has expired".to_string());
    }
    if invitation.role == GroupRole::Owner {
        return Err("Owner role cannot be assigned through an invitation".to_string());
    }
    Ok(invitation)
}

fn accept_invitation_for(ctx: &UserContext, invitation_id: &str) -> Result<GroupWorkspace, String> {
    let invitation = require_invitation_for(ctx, invitation_id)?;
    let joined_at = current_timestamp();
    let mut shared_group = authoritative_group_for(ctx, &invitation.group_id)?;

    // Add the invitee to the authoritative snapshot first. Group metadata is
    // account-scoped, so every existing replica must then receive the same
    // membership change; otherwise the owner's copy stays stale and denies the
    // new member even after they accept.
    if let Some(member) = shared_group
        .members
        .iter_mut()
        .find(|m| m.user_id == ctx.user_id)
    {
        member.role = invitation.role.clone();
    } else {
        shared_group.members.push(GroupMember {
            user_id: ctx.user_id.clone(),
            user_name: ctx.display_name.clone(),
            role: invitation.role.clone(),
            joined_at,
            invited_by: invitation.inviter_id.clone(),
        });
    }
    shared_group.updated_at = joined_at;

    for (account, mut index, _) in group_copies_for(ctx, &invitation.group_id)? {
        let Some(group) = index.groups.get_mut(&invitation.group_id) else {
            continue;
        };
        if let Some(member) = group.members.iter_mut().find(|m| m.user_id == ctx.user_id) {
            member.role = invitation.role.clone();
        } else {
            group.members.push(GroupMember {
                user_id: ctx.user_id.clone(),
                user_name: ctx.display_name.clone(),
                role: invitation.role.clone(),
                joined_at,
                invited_by: invitation.inviter_id.clone(),
            });
        }
        group.updated_at = joined_at;
        save_groups_index_for(&account, &index)?;
    }

    // Ensure the invitee has their own usable copy even when no replica was
    // discovered (for example, a first-time account in a fresh test root).
    get_group_workspace_root_for(ctx, &invitation.group_id)?;
    let mut own_index = load_groups_index_for(ctx)?;
    own_index
        .groups
        .insert(invitation.group_id.clone(), shared_group.clone());
    save_groups_index_for(ctx, &own_index)?;

    let result = shared_group;

    let mut store = load_invitations_for(ctx)?;
    if let Some(inv) = store.invitations.get_mut(invitation_id) {
        inv.status = InvitationStatus::Accepted;
        inv.invitee_id = Some(ctx.user_id.clone());
    }
    save_invitations_for(ctx, &store)?;
    record_activity_for(
        ctx,
        &invitation.group_id,
        "invitation_accepted",
        format!("Accepted local invitation to \"{}\"", invitation.group_name),
    )?;
    Ok(result)
}

#[command]
pub async fn ws_accept_invitation(
    user_id: Option<String>,
    invitation_id: String,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    accept_invitation_for(&ctx, &invitation_id)
}

fn reject_invitation_for(ctx: &UserContext, invitation_id: &str) -> Result<(), String> {
    let invitation = require_invitation_for(ctx, invitation_id)?;
    let mut store = load_invitations_for(ctx)?;
    if let Some(inv) = store.invitations.get_mut(invitation_id) {
        inv.status = InvitationStatus::Rejected;
    }
    save_invitations_for(ctx, &store)?;
    record_activity_for(
        ctx,
        &invitation.group_id,
        "invitation_rejected",
        format!("Rejected local invitation to \"{}\"", invitation.group_name),
    )?;
    Ok(())
}

#[command]
pub async fn ws_reject_invitation(
    user_id: Option<String>,
    invitation_id: String,
) -> Result<(), String> {
    let ctx = resolve_user_context(user_id)?;
    reject_invitation_for(&ctx, &invitation_id)
}

fn revoke_invitation_for(ctx: &UserContext, invitation_id: &str) -> Result<(), String> {
    let mut store = load_invitations_for(ctx)?;
    let invitation = store
        .invitations
        .get(invitation_id)
        .cloned()
        .ok_or("Invitation not found")?;
    if invitation.status != InvitationStatus::Pending {
        return Err("Invitation is no longer pending".to_string());
    }

    let index = load_groups_index_for(ctx)?;
    let user_role = index
        .groups
        .get(&invitation.group_id)
        .and_then(|group| get_user_role(group, &ctx.user_id));
    let can_revoke = invitation.inviter_id == ctx.user_id
        || user_role.as_ref().map(can_manage_group).unwrap_or(false);
    if !can_revoke {
        return Err("Only the inviter or group admins/owner can revoke invitations".to_string());
    }

    if let Some(inv) = store.invitations.get_mut(invitation_id) {
        inv.status = InvitationStatus::Revoked;
    }
    save_invitations_for(ctx, &store)?;
    record_activity_for(
        ctx,
        &invitation.group_id,
        "invitation_revoked",
        format!(
            "Revoked local invitation for account {:?}",
            invitation.invitee_id
        ),
    )?;
    Ok(())
}

#[command]
pub async fn ws_revoke_invitation(
    user_id: Option<String>,
    invitation_id: String,
) -> Result<(), String> {
    let ctx = resolve_user_context(user_id)?;
    revoke_invitation_for(&ctx, &invitation_id)
}

fn list_invitations_for(
    ctx: &UserContext,
    workspace_id: Option<&str>,
) -> Result<Vec<GroupInvitation>, String> {
    let store = load_invitations_for(ctx)?;
    let mut result = Vec::new();
    for inv in store.invitations.values() {
        let is_recipient = inv.invitee_id.as_deref() == Some(ctx.user_id.as_str());
        let is_sender = inv.inviter_id == ctx.user_id;
        if !is_recipient && !is_sender {
            continue;
        }
        if let Some(expected) = workspace_id {
            if inv.group_id != expected {
                continue;
            }
        }
        let mut clone = inv.clone();
        clone.token = String::new();
        result.push(clone);
    }
    result.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(result)
}

#[command]
pub async fn ws_list_invitations(
    user_id: Option<String>,
    workspace_id: Option<String>,
) -> Result<Vec<GroupInvitation>, String> {
    let ctx = resolve_user_context(user_id)?;
    list_invitations_for(&ctx, workspace_id.as_deref())
}

fn remove_member_for(
    ctx: &UserContext,
    workspace_id: &str,
    target_user_id: &str,
) -> Result<GroupWorkspace, String> {
    let group = require_group_role(ctx, workspace_id, GroupRole::Admin)?;
    if target_user_id == group.owner_id {
        return Err("Cannot remove the group owner".to_string());
    }
    if target_user_id == ctx.user_id {
        return Err("Use 'leave group' instead".to_string());
    }

    let actor_role =
        get_user_role(&group, &ctx.user_id).ok_or("Access denied: not a member of this group")?;
    let target = group
        .members
        .iter()
        .find(|m| m.user_id == target_user_id)
        .ok_or("Member not found")?;
    if !can_change_role(&actor_role, &target.role, &target.role) {
        return Err("Cannot remove a member with equal or higher role".to_string());
    }
    let target_name = target.user_name.clone();
    let updated_at = current_timestamp();

    let mut updated = group.clone();
    for (account, mut index, _) in group_copies_for(ctx, workspace_id)? {
        if let Some(group) = index.groups.get_mut(workspace_id) {
            group.members.retain(|m| m.user_id != target_user_id);
            group.updated_at = updated_at;
            if account.user_id == group.owner_id {
                updated = group.clone();
            }
        }
        save_groups_index_for(&account, &index)?;
    }
    record_activity_for(
        ctx,
        workspace_id,
        "member_removed",
        format!("Removed {target_name} from the group"),
    )?;
    Ok(updated)
}

#[command]
pub async fn ws_remove_member(
    user_id: Option<String>,
    workspace_id: String,
    target_user_id: String,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    remove_member_for(&ctx, &workspace_id, &target_user_id)
}

fn change_member_role_for(
    ctx: &UserContext,
    workspace_id: &str,
    target_user_id: &str,
    new_role: GroupRole,
) -> Result<GroupWorkspace, String> {
    if new_role == GroupRole::Owner {
        return Err("Use transfer ownership to change the group owner".to_string());
    }
    let group = require_group_role(ctx, workspace_id, GroupRole::Owner)?;
    if target_user_id == group.owner_id {
        return Err("Cannot change the owner's role".to_string());
    }
    if target_user_id == ctx.user_id {
        return Err("Use transfer ownership to change your own role".to_string());
    }

    let target = group
        .members
        .iter()
        .find(|m| m.user_id == target_user_id)
        .cloned()
        .ok_or("Member not found")?;
    if !can_change_role(&GroupRole::Owner, &target.role, &new_role) {
        return Err("Cannot assign this role".to_string());
    }

    let updated_at = current_timestamp();
    let mut updated = group.clone();
    for (account, mut index, _) in group_copies_for(ctx, workspace_id)? {
        if let Some(group) = index.groups.get_mut(workspace_id) {
            if let Some(member) = group
                .members
                .iter_mut()
                .find(|m| m.user_id == target_user_id)
            {
                member.role = new_role.clone();
            }
            group.updated_at = updated_at;
            if account.user_id == group.owner_id {
                updated = group.clone();
            }
        }
        save_groups_index_for(&account, &index)?;
    }
    record_activity_for(
        ctx,
        workspace_id,
        "member_role_changed",
        format!("Changed {target:?} role to {new_role:?}"),
    )?;
    Ok(updated)
}

#[command]
pub async fn ws_change_member_role(
    user_id: Option<String>,
    workspace_id: String,
    target_user_id: String,
    new_role: GroupRole,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    change_member_role_for(&ctx, &workspace_id, &target_user_id, new_role)
}

fn leave_group_for(ctx: &UserContext, workspace_id: &str) -> Result<(), String> {
    let group = get_group_for(ctx, workspace_id)?;
    if group.owner_id == ctx.user_id {
        return Err(
            "Owner cannot leave the group. Transfer ownership or delete the group instead."
                .to_string(),
        );
    }

    let updated_at = current_timestamp();
    for (account, mut index, _) in group_copies_for(ctx, workspace_id)? {
        if let Some(group) = index.groups.get_mut(workspace_id) {
            group.members.retain(|m| m.user_id != ctx.user_id);
            group.updated_at = updated_at;
        }
        save_groups_index_for(&account, &index)?;
    }
    record_activity_for(ctx, workspace_id, "member_left", "Left the group")?;
    Ok(())
}

#[command]
pub async fn ws_leave_group(user_id: Option<String>, workspace_id: String) -> Result<(), String> {
    let ctx = resolve_user_context(user_id)?;
    leave_group_for(&ctx, &workspace_id)
}

fn transfer_ownership_for(
    ctx: &UserContext,
    workspace_id: &str,
    new_owner_id: &str,
) -> Result<GroupWorkspace, String> {
    let group = get_group_for(ctx, workspace_id)?;
    let member_index = validate_ownership_transfer(&group, &ctx.user_id, new_owner_id)?;
    let new_owner_name = group.members[member_index].user_name.clone();
    let updated_at = current_timestamp();

    let mut updated = group.clone();
    for (account, mut index, _) in group_copies_for(ctx, workspace_id)? {
        if let Some(group) = index.groups.get_mut(workspace_id) {
            for member in group.members.iter_mut() {
                if member.user_id == new_owner_id {
                    member.role = GroupRole::Owner;
                    member.user_name = new_owner_name.clone();
                } else if member.role == GroupRole::Owner {
                    member.role = GroupRole::Admin;
                }
            }
            group.owner_id = new_owner_id.to_string();
            group.owner_name = new_owner_name.clone();
            group.updated_at = updated_at;
            if account.user_id == new_owner_id {
                updated = group.clone();
            }
        }
        save_groups_index_for(&account, &index)?;
    }
    record_activity_for(
        ctx,
        workspace_id,
        "ownership_transferred",
        format!("Transferred ownership to {new_owner_name}"),
    )?;
    Ok(updated)
}

#[command]
pub async fn ws_transfer_ownership(
    user_id: Option<String>,
    workspace_id: String,
    new_owner_id: String,
) -> Result<GroupWorkspace, String> {
    let ctx = resolve_user_context(user_id)?;
    transfer_ownership_for(&ctx, &workspace_id, &new_owner_id)
}

// ============================================================================
// Workspace File Operations
// ============================================================================

fn get_workspace_root_for(ctx: &UserContext, workspace_id: &str) -> Result<PathBuf, String> {
    if workspace_id == "personal" {
        get_personal_workspace_root_for(ctx)
    } else {
        get_group_workspace_root_for(ctx, workspace_id)
    }
}

fn check_file_permission(ctx: &UserContext, workspace_id: &str) -> Result<GroupWorkspace, String> {
    if workspace_id == "personal" {
        return Ok(GroupWorkspace {
            id: "personal".to_string(),
            name: "Personal".to_string(),
            description: None,
            owner_id: ctx.user_id.clone(),
            owner_name: ctx.display_name.clone(),
            members: Vec::new(),
            created_at: 0,
            updated_at: 0,
            settings: GroupSettings {
                allow_member_invites: false,
                require_approval: false,
                default_role: GroupRole::Member,
            },
        });
    }
    require_group_role(ctx, workspace_id, GroupRole::Member)
}

fn validate_import_sources(
    ctx: &UserContext,
    home_root: &Path,
    workspace_root: &Path,
    paths: &[String],
    source_workspace_id: Option<&str>,
) -> Result<(), String> {
    let auraos_root = fs::canonicalize(&ctx.auraos_root)
        .map_err(|e| format!("Failed to canonicalize AuraOS root: {}", e))?;
    let allowed_root = match source_workspace_id {
        Some(id) => {
            check_file_permission(ctx, id)?;
            Some(
                fs::canonicalize(get_workspace_root_for(ctx, id)?)
                    .map_err(|e| format!("Failed to canonicalize source workspace: {}", e))?,
            )
        }
        None => None,
    };
    let _ = workspace_root;

    for requested in paths {
        let (_, resolved) = match internal::resolve_path_within_base(home_root, requested) {
            Ok(value) => value,
            Err(_) => continue,
        };
        if !resolved.exists() {
            continue;
        }
        let canonical = match fs::canonicalize(&resolved) {
            Ok(value) => value,
            Err(_) => continue,
        };

        if let Some(allowed) = &allowed_root {
            if canonical.starts_with(allowed) {
                continue;
            }
            if path_is_inside_auraos_workspace_tree(&canonical, &auraos_root) {
                return Err(format!(
                    "{requested}: source belongs to a different AuraOS workspace"
                ));
            }
            return Err(format!(
                "{requested}: source is not inside the authorized workspace"
            ));
        }

        if path_is_inside_auraos_workspace_tree(&canonical, &auraos_root) {
            return Err(format!(
                "{requested}: importing AuraOS workspace files requires an explicit source workspace id"
            ));
        }
    }
    Ok(())
}

fn get_home_root() -> Result<PathBuf, String> {
    dirs::home_dir().ok_or("Could not determine home directory".to_string())
}

fn import_to_workspace_for(
    ctx: &UserContext,
    workspace_id: &str,
    paths: Vec<String>,
    source_workspace_id: Option<&str>,
    home_root: &Path,
) -> Result<crate::filesystem::ImportResult, String> {
    check_file_permission(ctx, workspace_id)?;
    let workspace_root = get_workspace_root_for(ctx, workspace_id)?;
    validate_import_sources(ctx, home_root, &workspace_root, &paths, source_workspace_id)?;

    let result = internal::import_to_workspace_impl(home_root, &workspace_root, paths)?;
    if result.imported_count > 0 && workspace_id != "personal" {
        record_activity_for(
            ctx,
            workspace_id,
            "files_imported",
            format!(
                "Imported {} item(s) ({} bytes)",
                result.imported_count, result.total_size
            ),
        )?;
    }
    Ok(result)
}

#[command]
pub async fn ws_read_dir(
    user_id: Option<String>,
    workspace_id: String,
    path: String,
    offset: Option<usize>,
    limit: Option<usize>,
) -> Result<crate::filesystem::ReadDirResult, String> {
    let ctx = resolve_user_context(user_id)?;
    check_file_permission(&ctx, &workspace_id)?;
    let workspace_root = get_workspace_root_for(&ctx, &workspace_id)?;
    let relative_path = path.trim_start_matches('/');
    internal::read_dir_impl(workspace_root, relative_path, offset, limit)
}

#[command]
pub async fn ws_import_to_workspace(
    user_id: Option<String>,
    workspace_id: String,
    paths: Vec<String>,
    source_workspace_id: Option<String>,
) -> Result<crate::filesystem::ImportResult, String> {
    let ctx = resolve_user_context(user_id)?;
    let home = get_home_root()?;
    import_to_workspace_for(
        &ctx,
        &workspace_id,
        paths,
        source_workspace_id.as_deref(),
        &home,
    )
}

#[command]
pub async fn ws_create_folder(
    user_id: Option<String>,
    workspace_id: String,
    path: String,
    name: String,
) -> Result<crate::filesystem::FileEntry, String> {
    let ctx = resolve_user_context(user_id)?;
    check_file_permission(&ctx, &workspace_id)?;
    let workspace_root = get_workspace_root_for(&ctx, &workspace_id)?;
    let result = internal::create_folder_impl(workspace_root.clone(), &path, &name)?;
    if workspace_id != "personal" {
        record_activity_for(
            &ctx,
            &workspace_id,
            "folder_created",
            format!("Created folder \"{}\"", result.name),
        )?;
    }
    Ok(result)
}

#[command]
pub async fn ws_delete_workspace_item(
    user_id: Option<String>,
    workspace_id: String,
    path: String,
) -> Result<crate::filesystem::DeleteResult, String> {
    let ctx = resolve_user_context(user_id)?;
    check_file_permission(&ctx, &workspace_id)?;
    let workspace_root = get_workspace_root_for(&ctx, &workspace_id)?;
    let result = internal::delete_workspace_item_impl(&workspace_root, &path)?;
    if workspace_id != "personal" {
        record_activity_for(
            &ctx,
            &workspace_id,
            "file_deleted",
            format!("Deleted \"{}\"", result.path),
        )?;
    }
    Ok(result)
}

#[command]
pub async fn ws_move_file(
    user_id: Option<String>,
    workspace_id: String,
    source: String,
    destination: String,
) -> Result<crate::filesystem::FileMoveResult, String> {
    let ctx = resolve_user_context(user_id)?;
    check_file_permission(&ctx, &workspace_id)?;
    let workspace_root = get_workspace_root_for(&ctx, &workspace_id)?;
    let result = internal::move_file_impl(&workspace_root, &source, &destination).await?;
    if workspace_id != "personal" {
        record_activity_for(
            &ctx,
            &workspace_id,
            "file_moved",
            format!("Moved \"{source}\" to \"{destination}\""),
        )?;
    }
    Ok(result)
}

#[command]
pub async fn ws_rename_file(
    user_id: Option<String>,
    workspace_id: String,
    path: String,
    new_name: String,
) -> Result<crate::filesystem::FileRenameResult, String> {
    let ctx = resolve_user_context(user_id)?;
    check_file_permission(&ctx, &workspace_id)?;
    let workspace_root = get_workspace_root_for(&ctx, &workspace_id)?;
    let result = internal::rename_file_impl(&workspace_root, &path, &new_name)?;
    if workspace_id != "personal" && result.success {
        record_activity_for(
            &ctx,
            &workspace_id,
            "file_renamed",
            format!("Renamed \"{path}\" to \"{new_name}\""),
        )?;
    }
    Ok(result)
}

// Re-export filesystem types for use in commands
pub use crate::filesystem::{
    DeleteResult, FileMoveResult, FileRenameResult, ImportResult, ReadDirResult,
};

// Internal implementations that workspace commands can call
pub mod internal {
    use super::*;
    use std::collections::HashSet;

    pub fn read_dir_impl(
        workspace_root: PathBuf,
        relative_path: &str,
        offset: Option<usize>,
        limit: Option<usize>,
    ) -> Result<ReadDirResult, String> {
        let full_path = if relative_path.is_empty() || relative_path == "." {
            workspace_root.clone()
        } else {
            workspace_root.join(relative_path)
        };

        let workspace_canonical = fs::canonicalize(&workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;
        let target_canonical = fs::canonicalize(&full_path)
            .map_err(|e| format!("Path does not exist or cannot be accessed: {}", e))?;

        if !target_canonical.starts_with(&workspace_canonical) {
            return Err("Access denied: path resolves outside workspace".to_string());
        }

        let entries: Vec<_> = fs::read_dir(&full_path)
            .map_err(|e| format!("Failed to read directory: {}", e))?
            .collect();
        let total_count = entries.len();

        let mut results = Vec::new();
        let mut errors = Vec::new();
        let offset = offset.unwrap_or(0);
        let limit = limit.unwrap_or(2000).min(2000);

        for (index, entry) in entries.into_iter().enumerate() {
            if index < offset {
                continue;
            }
            if results.len() >= limit {
                break;
            }

            let entry = match entry {
                Ok(entry) => entry,
                Err(error) => {
                    errors.push(format!("Failed to read entry: {}", error));
                    continue;
                }
            };
            let metadata = match entry.metadata() {
                Ok(metadata) => metadata,
                Err(error) => {
                    errors.push(format!(
                        "Failed to read metadata for '{}': {}",
                        entry.file_name().to_string_lossy(),
                        error
                    ));
                    continue;
                }
            };
            let modified = metadata
                .modified()
                .ok()
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .map(|duration| duration.as_millis() as u64);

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
                    .and_then(|extension| extension.to_str())
                    .map(|extension| extension.to_string()),
            });
        }

        let truncated = total_count.saturating_sub(offset) > limit;

        Ok(ReadDirResult {
            entries: results,
            truncated,
            total_count,
            errors,
        })
    }

    pub fn create_folder_impl(
        workspace_root: PathBuf,
        path: &str,
        name: &str,
    ) -> Result<crate::filesystem::FileEntry, String> {
        validate_filename(name)?;
        let parent = if path.trim().is_empty() || path.trim() == "." {
            workspace_root.clone()
        } else {
            workspace_root.join(path.trim_start_matches('/'))
        };

        let workspace_canonical = fs::canonicalize(&workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;
        let parent_canonical =
            fs::canonicalize(&parent).map_err(|e| format!("Folder path does not exist: {}", e))?;
        if !parent_canonical.starts_with(&workspace_canonical) {
            return Err("Access denied: path resolves outside workspace".to_string());
        }

        let destination = parent_canonical.join(name);
        if destination.exists() {
            return Err("A file or folder with that name already exists".to_string());
        }
        fs::create_dir(&destination).map_err(|e| format!("Failed to create folder: {}", e))?;
        let metadata = fs::metadata(&destination)
            .map_err(|e| format!("Failed to read folder metadata: {}", e))?;
        let relative = destination
            .strip_prefix(&workspace_canonical)
            .unwrap_or(&destination)
            .to_string_lossy()
            .to_string();

        Ok(crate::filesystem::FileEntry {
            name: name.to_string(),
            path: relative,
            is_dir: true,
            is_file: false,
            is_symlink: false,
            size: metadata.len(),
            modified: metadata
                .modified()
                .ok()
                .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
                .map(|duration| duration.as_millis() as u64),
            extension: None,
        })
    }

    pub fn import_to_workspace_impl(
        home: &Path,
        workspace_root: &Path,
        paths: Vec<String>,
    ) -> Result<ImportResult, String> {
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

        let workspace_canonical = fs::canonicalize(workspace_root)
            .map_err(|e| format!("Failed to canonicalize workspace: {}", e))?;
        let target_canonical =
            fs::canonicalize(&target).map_err(|e| format!("Path does not exist: {}", e))?;

        if !target_canonical.starts_with(&workspace_canonical) {
            return Err("Access denied: path resolves outside workspace".to_string());
        }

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

    pub fn resolve_path_within_base(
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

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn test_ctx(root: &Path, user_id: &str) -> UserContext {
        let dir = root
            .join(ACCOUNTS_DIR)
            .join(safe_user_dir(user_id).unwrap());
        fs::create_dir_all(&dir).unwrap();
        let ctx = UserContext {
            user_id: user_id.to_string(),
            display_name: user_id.to_string(),
            auraos_root: root.to_path_buf(),
            root: dir,
        };
        get_or_create_local_user_in(&ctx).unwrap();
        ctx
    }

    fn add_member(ctx: &UserContext, group_id: &str, user_id: &str, role: GroupRole) {
        let invitation = invite_member_for(ctx, group_id, user_id, role).unwrap();
        let invitee_ctx = test_ctx(&ctx.auraos_root, user_id);
        accept_invitation_for(&invitee_ctx, &invitation.id).unwrap();
    }

    #[test]
    fn read_dir_impl_reports_truncation_and_millisecond_timestamps() {
        let root =
            std::env::temp_dir().join(format!("auraos_workspace_read_dir_test_{}", Uuid::new_v4()));
        fs::create_dir_all(&root).unwrap();
        for index in 0..3 {
            fs::write(root.join(format!("file-{index}.txt")), b"content").unwrap();
        }

        let result = internal::read_dir_impl(root.clone(), ".", Some(0), Some(2)).unwrap();

        assert_eq!(result.entries.len(), 2);
        assert_eq!(result.total_count, 3);
        assert!(
            result.truncated,
            "a partial listing must be marked truncated"
        );
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_millis() as u64;
        for entry in &result.entries {
            let modified = entry
                .modified
                .expect("modified timestamp should be present");
            assert!(
                modified > 1_000_000_000_000 && modified <= now_ms + 60_000,
                "modified timestamp must be milliseconds, got {modified}"
            );
        }

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rejects_path_like_group_ids_and_user_ids() {
        assert!(validate_group_id("../outside").is_err());
        assert!(validate_group_id("..\\outside").is_err());
        assert!(validate_group_id("personal").is_err());
        assert!(validate_group_id("550e8400-e29b-41d4-a716-446655440000").is_ok());

        assert!(validate_user_id("").is_err());
        assert!(validate_user_id("../other-account").is_ok()); // encoded, not used as a path
        assert!(safe_user_dir("../other-account").unwrap().contains("..") == false);
        assert!(validate_user_id("line\nbreak").is_err());
        assert!(validate_user_id(&"x".repeat(129)).is_err());
    }

    fn sample_group() -> GroupWorkspace {
        let member = |id: &str, name: &str, role: GroupRole| GroupMember {
            user_id: id.to_string(),
            user_name: name.to_string(),
            role,
            joined_at: 1,
            invited_by: "owner".to_string(),
        };

        GroupWorkspace {
            id: "550e8400-e29b-41d4-a716-446655440000".to_string(),
            name: "Test Group".to_string(),
            description: None,
            owner_id: "owner".to_string(),
            owner_name: "Owner".to_string(),
            members: vec![
                member("owner", "Owner", GroupRole::Owner),
                member("admin", "Admin", GroupRole::Admin),
                member("member", "Member", GroupRole::Member),
            ],
            created_at: 1,
            updated_at: 1,
            settings: GroupSettings {
                allow_member_invites: false,
                require_approval: true,
                default_role: GroupRole::Member,
            },
        }
    }

    #[test]
    fn role_helpers_allow_approved_paths_and_reject_denied_paths() {
        assert!(role_allows(&GroupRole::Owner, &GroupRole::Admin));
        assert!(role_allows(&GroupRole::Admin, &GroupRole::Member));
        assert!(role_allows(&GroupRole::Member, &GroupRole::Member));
        assert!(!role_allows(&GroupRole::Member, &GroupRole::Admin));
        assert!(!role_allows(&GroupRole::Admin, &GroupRole::Owner));

        assert!(can_manage_group(&GroupRole::Owner));
        assert!(can_manage_group(&GroupRole::Admin));
        assert!(!can_manage_group(&GroupRole::Member));

        assert!(can_change_role(
            &GroupRole::Owner,
            &GroupRole::Admin,
            &GroupRole::Member
        ));
        assert!(can_change_role(
            &GroupRole::Admin,
            &GroupRole::Member,
            &GroupRole::Admin
        ));
        assert!(!can_change_role(
            &GroupRole::Admin,
            &GroupRole::Admin,
            &GroupRole::Member
        ));
        assert!(!can_change_role(
            &GroupRole::Owner,
            &GroupRole::Admin,
            &GroupRole::Owner
        ));

        let group = sample_group();
        assert!(check_workspace_permission(&group, "admin", GroupRole::Admin).allowed);
        assert!(!check_workspace_permission(&group, "member", GroupRole::Admin).allowed);
        assert!(!check_workspace_permission(&group, "outsider", GroupRole::Member).allowed);
    }

    #[test]
    fn ownership_transfer_validation_allows_owner_and_rejects_invalid_transfers() {
        let group = sample_group();
        assert_eq!(
            validate_ownership_transfer(&group, "owner", "admin").unwrap(),
            1
        );
        assert_eq!(
            validate_ownership_transfer(&group, "owner", "member").unwrap(),
            2
        );
        assert!(validate_ownership_transfer(&group, "admin", "member").is_err());
        assert!(validate_ownership_transfer(&group, "owner", "owner").is_err());
        assert!(validate_ownership_transfer(&group, "owner", "outsider").is_err());
    }

    #[test]
    fn rename_records_activity_and_denies_members() {
        let temp = tempfile::tempdir().unwrap();
        let owner = test_ctx(temp.path(), "owner-a");
        let group = create_group_for(&owner, "Team", None).unwrap();
        add_member(&owner, &group.id, "admin-a", GroupRole::Admin);
        add_member(&owner, &group.id, "member-a", GroupRole::Member);

        let admin = test_ctx(temp.path(), "admin-a");
        let renamed = rename_group_for(&admin, &group.id, "Renamed by admin").unwrap();
        assert_eq!(renamed.name, "Renamed by admin");

        let member = test_ctx(temp.path(), "member-a");
        let denied = rename_group_for(&member, &group.id, "Should fail");
        assert!(denied.is_err(), "members must not rename groups");

        let activity = get_activity_for(&owner, &group.id).unwrap();
        assert!(
            activity.iter().any(|event| event.kind == "group_renamed"),
            "rename must be persisted in group activity"
        );
    }

    #[test]
    fn settings_are_owner_only_and_activity_is_member_only() {
        let temp = tempfile::tempdir().unwrap();
        let owner = test_ctx(temp.path(), "owner-b");
        let group = create_group_for(&owner, "Settings", None).unwrap();
        add_member(&owner, &group.id, "admin-b", GroupRole::Admin);
        add_member(&owner, &group.id, "member-b", GroupRole::Member);

        let settings = GroupSettings {
            allow_member_invites: false,
            require_approval: true,
            default_role: GroupRole::Admin,
        };
        let admin = test_ctx(temp.path(), "admin-b");
        assert!(update_group_settings_for(&admin, &group.id, settings.clone()).is_err());

        let updated = update_group_settings_for(&owner, &group.id, settings).unwrap();
        assert!(!updated.settings.allow_member_invites);

        let bad_settings = GroupSettings {
            default_role: GroupRole::Owner,
            ..settings_for_test()
        };
        assert!(update_group_settings_for(&owner, &group.id, bad_settings).is_err());

        let outsider = test_ctx(temp.path(), "outsider-b");
        assert!(get_activity_for(&outsider, &group.id).is_err());
        let member = test_ctx(temp.path(), "member-b");
        let events = get_activity_for(&member, &group.id).unwrap();
        assert!(
            events.iter().any(|event| event.kind == "settings_updated"),
            "settings changes must be audited"
        );
    }

    fn settings_for_test() -> GroupSettings {
        GroupSettings {
            allow_member_invites: true,
            require_approval: false,
            default_role: GroupRole::Member,
        }
    }

    #[test]
    fn owner_cannot_leave_but_non_owner_can() {
        let temp = tempfile::tempdir().unwrap();
        let owner = test_ctx(temp.path(), "owner-c");
        let group = create_group_for(&owner, "Leave", None).unwrap();
        add_member(&owner, &group.id, "admin-c", GroupRole::Admin);

        assert!(leave_group_for(&owner, &group.id).is_err());
        let admin = test_ctx(temp.path(), "admin-c");
        leave_group_for(&admin, &group.id).unwrap();

        let members = list_workspaces_for(&admin)
            .unwrap()
            .into_iter()
            .find(|workspace| workspace.id == group.id);
        assert!(
            members.is_none(),
            "leaving must remove the group from the user's list"
        );
        let events = get_activity_for(&owner, &group.id).unwrap();
        assert!(events.iter().any(|event| event.kind == "member_left"));
    }

    #[test]
    fn owner_role_cannot_be_assigned_or_invited() {
        let temp = tempfile::tempdir().unwrap();
        let owner = test_ctx(temp.path(), "owner-d");
        let group = create_group_for(&owner, "Roles", None).unwrap();
        add_member(&owner, &group.id, "member-d", GroupRole::Member);

        assert!(invite_member_for(&owner, &group.id, "new-d", GroupRole::Owner).is_err());
        assert!(change_member_role_for(&owner, &group.id, "member-d", GroupRole::Owner).is_err());
        let changed =
            change_member_role_for(&owner, &group.id, "member-d", GroupRole::Admin).unwrap();
        assert_eq!(get_user_role(&changed, "member-d"), Some(GroupRole::Admin));
    }

    #[test]
    fn membership_and_ownership_changes_propagate_to_account_copies() {
        let temp = tempfile::tempdir().unwrap();
        let owner = test_ctx(temp.path(), "owner-e");
        let group = create_group_for(&owner, "Propagation", None).unwrap();
        add_member(&owner, &group.id, "admin-e", GroupRole::Admin);
        add_member(&owner, &group.id, "member-e", GroupRole::Member);

        let admin = test_ctx(temp.path(), "admin-e");
        let member = test_ctx(temp.path(), "member-e");
        assert!(get_group_for(&admin, &group.id).is_ok());

        change_member_role_for(&owner, &group.id, "member-e", GroupRole::Admin).unwrap();
        let member_group = get_group_for(&member, &group.id).unwrap();
        assert_eq!(
            get_user_role(&member_group, "member-e"),
            Some(GroupRole::Admin)
        );

        remove_member_for(&owner, &group.id, "admin-e").unwrap();
        assert!(get_group_for(&admin, &group.id).is_err());

        transfer_ownership_for(&owner, &group.id, "member-e").unwrap();
        let transferred = get_group_for(&member, &group.id).unwrap();
        assert_eq!(transferred.owner_id, "member-e");
        assert_eq!(
            get_user_role(&transferred, "owner-e"),
            Some(GroupRole::Admin)
        );
    }

    #[test]
    fn cross_group_import_is_denied_without_explicit_authorization() {
        let temp = tempfile::tempdir().unwrap();
        let ctx = test_ctx(temp.path(), "import-user");
        let source_group = create_group_for(&ctx, "Source", None).unwrap();
        let destination_group = create_group_for(&ctx, "Destination", None).unwrap();

        let source_root = get_group_workspace_root_for(&ctx, &source_group.id).unwrap();
        fs::write(source_root.join("notes.txt"), b"hello").unwrap();
        let source_path = source_root.join("notes.txt").to_string_lossy().to_string();

        let denied = import_to_workspace_for(
            &ctx,
            &destination_group.id,
            vec![source_path.clone()],
            None,
            temp.path(),
        );
        assert!(
            denied.is_err(),
            "sources inside the AuraOS group tree must be denied by default"
        );

        let allowed = import_to_workspace_for(
            &ctx,
            &destination_group.id,
            vec![source_path],
            Some(&source_group.id),
            temp.path(),
        )
        .unwrap();
        assert_eq!(allowed.imported_count, 1);
    }

    #[test]
    fn user_a_and_user_b_group_data_are_isolated() {
        let temp = tempfile::tempdir().unwrap();
        let user_a = test_ctx(temp.path(), "user-a");
        let user_b = test_ctx(temp.path(), "user-b");

        let group = create_group_for(&user_a, "Private to A", None).unwrap();
        let group_a = list_workspaces_for(&user_a)
            .unwrap()
            .into_iter()
            .any(|workspace| workspace.id == group.id);
        assert!(group_a);

        let groups_b = list_workspaces_for(&user_b).unwrap();
        assert!(
            !groups_b.iter().any(|workspace| workspace.id == group.id),
            "user B must not see user A's groups"
        );
        assert!(get_group_for(&user_b, &group.id).is_err());
        assert!(get_activity_for(&user_b, &group.id).is_err());

        let invitation =
            invite_member_for(&user_a, &group.id, "user-b", GroupRole::Member).unwrap();
        let visible = list_invitations_for(&user_b, Some(&group.id)).unwrap();
        assert_eq!(visible.len(), 1);
        let other_user = test_ctx(temp.path(), "not-user-b");
        assert!(require_invitation_for(&other_user, &invitation.id).is_err());
        accept_invitation_for(&user_b, &invitation.id).unwrap();
        let accepted = get_group_for(&user_b, &group.id).unwrap();
        assert_eq!(get_user_role(&accepted, "user-b"), Some(GroupRole::Member));
        assert!(list_workspaces_for(&user_b)
            .unwrap()
            .iter()
            .any(|workspace| workspace.id == group.id));
    }
}
