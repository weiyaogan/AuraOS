//! Computer Control Engine
//!
//! Provides a unified gateway for AI-requested computer operations.
//! All operations go through this module for validation, permission checking,
//! execution, and activity logging.

use crate::applications::{find_by_name, launch_by_id, ApplicationSummary};
use crate::calculator::launch as launch_calculator;
use crate::filesystem::{
    delete_file_internal, get_file_metadata_internal, path_exists_internal,
    read_directory_internal, write_file_internal,
};
use crate::system_info::collect_system_info;

use chrono;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

// Windows-specific imports for UI Automation
#[cfg(target_os = "windows")]
use windows::core::{Interface, BSTR, HRESULT, PCWSTR, PWSTR};
#[cfg(target_os = "windows")]
use windows::Win32::Foundation::FILETIME;
#[cfg(target_os = "windows")]
use windows::Win32::Foundation::{CloseHandle, HWND, RECT, VARIANT_FALSE};
#[cfg(target_os = "windows")]
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
};
#[cfg(target_os = "windows")]
use windows::Win32::System::ProcessStatus::GetModuleFileNameExW;
#[cfg(target_os = "windows")]
use windows::Win32::System::Threading::{
    GetProcessTimes, OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_FORMAT,
    PROCESS_QUERY_LIMITED_INFORMATION,
};
#[cfg(target_os = "windows")]
use windows::Win32::System::Variant::{VARENUM, VARIANT, VT_ARRAY, VT_BOOL, VT_BSTR, VT_I4, VT_R8};
#[cfg(target_os = "windows")]
use windows::Win32::UI::Accessibility::{
    CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationTreeWalker, UIA_PROPERTY_ID,
};
#[cfg(target_os = "windows")]
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetShellWindow, GetWindow, GetWindowLongPtrW, GetWindowRect,
    GetWindowTextW, GetWindowThreadProcessId, IsWindow, IsWindowVisible, GWL_EXSTYLE, GW_CHILD,
    GW_HWNDNEXT, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW,
};

// ============================================================================
// Tool Definitions
// ============================================================================

/// Risk classification for tools
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    ReadOnly,
    LowRisk,
    Sensitive,
}

/// Tool argument schema
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolSchema {
    pub r#type: String,
    pub properties: HashMap<String, PropertySchema>,
    pub required: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub additional_properties: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PropertySchema {
    pub r#type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enum_values: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub items: Option<Box<PropertySchema>>,
}

/// Complete tool definition
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolDefinition {
    pub id: String,
    pub name: String,
    pub description: String,
    pub input_schema: ToolSchema,
    pub risk_level: RiskLevel,
    pub supported_platforms: Vec<String>,
    pub requires_approval: bool,
}

/// Tool execution result
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolResult {
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub requires_approval: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub approval_id: Option<String>,
}

/// Activity log entry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityEntry {
    pub id: String,
    pub timestamp: u64,
    pub tool_id: String,
    pub tool_name: String,
    pub arguments: serde_json::Value,
    pub result: ToolResult,
    pub duration_ms: u64,
    pub user_id: Option<String>,
    pub session_id: String,
}

// ============================================================================
// Tool Registry
// ============================================================================

static TOOL_REGISTRY: OnceLock<HashMap<String, ToolDefinition>> = OnceLock::new();

fn init_tool_registry() -> HashMap<String, ToolDefinition> {
    let mut registry = HashMap::new();

    // ---- READ ONLY TOOLS ----

    registry.insert(
        "applications.list".to_string(),
        ToolDefinition {
            id: "applications.list".to_string(),
            name: "List Installed Applications".to_string(),
            description:
                "Retrieve the list of installed applications from the AuraOS application catalogue"
                    .to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: HashMap::new(),
                required: vec![],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::ReadOnly,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: false,
        },
    );

    registry.insert(
        "system.info".to_string(),
        ToolDefinition {
            id: "system.info".to_string(),
            name: "Get System Information".to_string(),
            description: "Retrieve current system information (CPU, memory, storage, OS, GPU)"
                .to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: HashMap::new(),
                required: vec![],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::ReadOnly,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: false,
        },
    );

    registry.insert(
        "files.read_dir".to_string(),
        ToolDefinition {
            id: "files.read_dir".to_string(),
            name: "Read Directory".to_string(),
            description: "List files and folders in a directory path".to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: {
                    let mut props = HashMap::new();
                    props.insert(
                        "path".to_string(),
                        PropertySchema {
                            r#type: "string".to_string(),
                            description: Some("Directory path to read".to_string()),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props.insert(
                        "limit".to_string(),
                        PropertySchema {
                            r#type: "number".to_string(),
                            description: Some("Maximum entries to return (default 50)".to_string()),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props
                },
                required: vec!["path".to_string()],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::ReadOnly,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: false,
        },
    );

    registry.insert(
        "files.stat".to_string(),
        ToolDefinition {
            id: "files.stat".to_string(),
            name: "Get File Metadata".to_string(),
            description: "Get metadata for a file or folder path".to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: {
                    let mut props = HashMap::new();
                    props.insert(
                        "path".to_string(),
                        PropertySchema {
                            r#type: "string".to_string(),
                            description: Some("File or folder path".to_string()),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props
                },
                required: vec!["path".to_string()],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::ReadOnly,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: false,
        },
    );

    registry.insert(
        "files.exists".to_string(),
        ToolDefinition {
            id: "files.exists".to_string(),
            name: "Check Path Exists".to_string(),
            description: "Check if a file or folder path exists".to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: {
                    let mut props = HashMap::new();
                    props.insert(
                        "path".to_string(),
                        PropertySchema {
                            r#type: "string".to_string(),
                            description: Some("Path to check".to_string()),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props
                },
                required: vec!["path".to_string()],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::ReadOnly,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: false,
        },
    );

    registry.insert("desktop.list_windows".to_string(), ToolDefinition {
        id: "desktop.list_windows".to_string(),
        name: "List Inspectable Windows".to_string(),
        description: "Enumerate visible top-level windows eligible for UI Automation inspection. Returns minimal metadata for user selection.".to_string(),
        input_schema: ToolSchema {
            r#type: "object".to_string(),
            properties: HashMap::new(),
            required: vec![],
            additional_properties: Some(false),
        },
        risk_level: RiskLevel::ReadOnly,
        supported_platforms: vec!["windows".to_string()],
        requires_approval: false,
    });

    registry.insert("desktop.inspect_window".to_string(), ToolDefinition {
        id: "desktop.inspect_window".to_string(),
        name: "Inspect Specific Window".to_string(),
        description: "Inspect a specific window using Windows UI Automation with explicit target validation. Requires window identity from desktop.list_windows.".to_string(),
        input_schema: ToolSchema {
            r#type: "object".to_string(),
            properties: {
                let mut props = HashMap::new();
                props.insert("hwnd".to_string(), PropertySchema {
                    r#type: "number".to_string(),
                    description: Some("Window handle (HWND) from list_windows".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("process_id".to_string(), PropertySchema {
                    r#type: "number".to_string(),
                    description: Some("Process ID for validation".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("process_creation_time".to_string(), PropertySchema {
                    r#type: "string".to_string(),
                    description: Some("Process creation time (ISO 8601) for HWND recycling detection".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("executable_path".to_string(), PropertySchema {
                    r#type: "string".to_string(),
                    description: Some("Executable path for validation".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("max_depth".to_string(), PropertySchema {
                    r#type: "number".to_string(),
                    description: Some("Maximum tree depth to traverse (default 8)".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("max_elements".to_string(), PropertySchema {
                    r#type: "number".to_string(),
                    description: Some("Maximum elements to return (default 200)".to_string()),
                    enum_values: None,
                    items: None,
                });
                props
            },
            required: vec!["hwnd".to_string(), "process_id".to_string(), "process_creation_time".to_string(), "executable_path".to_string()],
            additional_properties: Some(false),
        },
        risk_level: RiskLevel::ReadOnly,
        supported_platforms: vec!["windows".to_string()],
        requires_approval: false,
    });

    // Keep the old tool for backward compatibility but mark as deprecated
    registry.insert("desktop.inspect_active_window".to_string(), ToolDefinition {
        id: "desktop.inspect_active_window".to_string(),
        name: "Inspect Active Window (Deprecated)".to_string(),
        description: "DEPRECATED: Inspects the foreground window without target validation. Use desktop.list_windows + desktop.inspect_window instead.".to_string(),
        input_schema: ToolSchema {
            r#type: "object".to_string(),
            properties: {
                let mut props = HashMap::new();
                props.insert("max_depth".to_string(), PropertySchema {
                    r#type: "number".to_string(),
                    description: Some("Maximum tree depth to traverse (default 8)".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("max_elements".to_string(), PropertySchema {
                    r#type: "number".to_string(),
                    description: Some("Maximum elements to return (default 200)".to_string()),
                    enum_values: None,
                    items: None,
                });
                props
            },
            required: vec![],
            additional_properties: Some(false),
        },
        risk_level: RiskLevel::ReadOnly,
        supported_platforms: vec!["windows".to_string()],
        requires_approval: false,
    });

    // ---- LOW RISK TOOLS ----

    registry.insert(
        "applications.launch".to_string(),
        ToolDefinition {
            id: "applications.launch".to_string(),
            name: "Launch Application".to_string(),
            description: "Launch an installed application by its identifier".to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: {
                    let mut props = HashMap::new();
                    props.insert(
                        "app_id".to_string(),
                        PropertySchema {
                            r#type: "string".to_string(),
                            description: Some(
                                "Application identifier from the catalogue".to_string(),
                            ),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props
                },
                required: vec!["app_id".to_string()],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::LowRisk,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: false,
        },
    );

    registry.insert(
        "calculator.launch".to_string(),
        ToolDefinition {
            id: "calculator.launch".to_string(),
            name: "Launch Calculator".to_string(),
            description: "Launch the built-in system calculator".to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: HashMap::new(),
                required: vec![],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::LowRisk,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: false,
        },
    );

    // ---- SENSITIVE TOOLS ----

    registry.insert(
        "files.write".to_string(),
        ToolDefinition {
            id: "files.write".to_string(),
            name: "Write File".to_string(),
            description: "Write content to a file (creates or overwrites)".to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: {
                    let mut props = HashMap::new();
                    props.insert(
                        "path".to_string(),
                        PropertySchema {
                            r#type: "string".to_string(),
                            description: Some("File path to write".to_string()),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props.insert(
                        "content".to_string(),
                        PropertySchema {
                            r#type: "string".to_string(),
                            description: Some("Content to write".to_string()),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props
                },
                required: vec!["path".to_string(), "content".to_string()],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::Sensitive,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: true,
        },
    );

    registry.insert(
        "files.delete".to_string(),
        ToolDefinition {
            id: "files.delete".to_string(),
            name: "Delete File or Folder".to_string(),
            description: "Permanently delete a file or folder".to_string(),
            input_schema: ToolSchema {
                r#type: "object".to_string(),
                properties: {
                    let mut props = HashMap::new();
                    props.insert(
                        "path".to_string(),
                        PropertySchema {
                            r#type: "string".to_string(),
                            description: Some("Path to delete".to_string()),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props.insert(
                        "recursive".to_string(),
                        PropertySchema {
                            r#type: "boolean".to_string(),
                            description: Some(
                                "Recursively delete folders (default false)".to_string(),
                            ),
                            enum_values: None,
                            items: None,
                        },
                    );
                    props
                },
                required: vec!["path".to_string()],
                additional_properties: Some(false),
            },
            risk_level: RiskLevel::Sensitive,
            supported_platforms: vec!["windows".to_string(), "linux".to_string()],
            requires_approval: true,
        },
    );

    registry.insert("terminal.execute".to_string(), ToolDefinition {
        id: "terminal.execute".to_string(),
        name: "Execute Terminal Command".to_string(),
        description: "Execute a shell command in a terminal session (requires Tauri context - not available in internal gateway)".to_string(),
        input_schema: ToolSchema {
            r#type: "object".to_string(),
            properties: {
                let mut props = HashMap::new();
                props.insert("command".to_string(), PropertySchema {
                    r#type: "string".to_string(),
                    description: Some("Command to execute".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("session_id".to_string(), PropertySchema {
                    r#type: "string".to_string(),
                    description: Some("Existing session ID (optional)".to_string()),
                    enum_values: None,
                    items: None,
                });
                props.insert("timeout_ms".to_string(), PropertySchema {
                    r#type: "number".to_string(),
                    description: Some("Timeout in milliseconds (default 30000)".to_string()),
                    enum_values: None,
                    items: None,
                });
                props
            },
            required: vec!["command".to_string()],
            additional_properties: Some(false),
        },
        risk_level: RiskLevel::Sensitive,
        supported_platforms: vec!["windows".to_string(), "linux".to_string()],
        requires_approval: true,
    });

    registry
}

pub fn get_tool_registry() -> &'static HashMap<String, ToolDefinition> {
    TOOL_REGISTRY.get_or_init(init_tool_registry)
}

pub fn get_tool(tool_id: &str) -> Option<&'static ToolDefinition> {
    get_tool_registry().get(tool_id)
}

pub fn list_tools() -> Vec<ToolDefinition> {
    get_tool_registry().values().cloned().collect()
}

// ============================================================================
// Activity Logging
// ============================================================================

static ACTIVITY_LOG: OnceLock<Arc<Mutex<Vec<ActivityEntry>>>> = OnceLock::new();

fn activity_log() -> &'static Arc<Mutex<Vec<ActivityEntry>>> {
    ACTIVITY_LOG.get_or_init(|| Arc::new(Mutex::new(Vec::new())))
}

pub fn log_activity(
    tool_id: &str,
    tool_name: &str,
    arguments: serde_json::Value,
    result: &ToolResult,
    duration_ms: u64,
    user_id: Option<String>,
    session_id: &str,
) {
    let entry = ActivityEntry {
        id: Uuid::new_v4().to_string(),
        timestamp: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_secs(),
        tool_id: tool_id.to_string(),
        tool_name: tool_name.to_string(),
        arguments,
        result: result.clone(),
        duration_ms,
        user_id,
        session_id: session_id.to_string(),
    };

    if let Ok(mut log) = activity_log().lock() {
        log.push(entry);
        if log.len() > 1000 {
            let excess = log.len() - 1000;
            log.drain(0..excess);
        }
    }
}

pub fn get_activity_log(limit: Option<usize>) -> Vec<ActivityEntry> {
    if let Ok(log) = activity_log().lock() {
        let limit = limit.unwrap_or(100);
        log.iter().rev().take(limit).cloned().collect()
    } else {
        Vec::new()
    }
}

// ============================================================================
// Permission Management
// ============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApprovalRequest {
    pub id: String,
    pub tool_id: String,
    pub tool_name: String,
    pub arguments: serde_json::Value,
    pub requested_at: u64,
    pub expires_at: u64,
    pub status: ApprovalStatus,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ApprovalStatus {
    Pending,
    Approved,
    Denied,
    Expired,
}

static APPROVAL_STORE: OnceLock<Arc<Mutex<HashMap<String, ApprovalRequest>>>> = OnceLock::new();

fn approval_store() -> &'static Arc<Mutex<HashMap<String, ApprovalRequest>>> {
    APPROVAL_STORE.get_or_init(|| Arc::new(Mutex::new(HashMap::new())))
}

pub fn request_approval(tool_id: &str, arguments: serde_json::Value) -> ApprovalRequest {
    let tool = get_tool(tool_id).cloned();
    let tool_name = tool
        .as_ref()
        .map(|t| t.name.clone())
        .unwrap_or_else(|| tool_id.to_string());

    let now = current_timestamp();
    let request = ApprovalRequest {
        id: Uuid::new_v4().to_string(),
        tool_id: tool_id.to_string(),
        tool_name,
        arguments,
        requested_at: now,
        expires_at: now + 60,
        status: ApprovalStatus::Pending,
    };

    if let Ok(mut store) = approval_store().lock() {
        store.insert(request.id.clone(), request.clone());
    }

    request
}

pub fn check_approval(approval_id: &str) -> Option<ApprovalRequest> {
    if let Ok(store) = approval_store().lock() {
        store.get(approval_id).cloned()
    } else {
        None
    }
}

pub fn approve(approval_id: &str) -> bool {
    if let Ok(mut store) = approval_store().lock() {
        if let Some(req) = store.get_mut(approval_id) {
            if req.status == ApprovalStatus::Pending && req.expires_at > current_timestamp() {
                req.status = ApprovalStatus::Approved;
                return true;
            }
        }
    }
    false
}

pub fn deny(approval_id: &str) -> bool {
    if let Ok(mut store) = approval_store().lock() {
        if let Some(req) = store.get_mut(approval_id) {
            if req.status == ApprovalStatus::Pending {
                req.status = ApprovalStatus::Denied;
                return true;
            }
        }
    }
    false
}

fn current_timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs()
}

// ============================================================================
// Computer Control Gateway
// ============================================================================

/// Main entry point for executing a tool through the gateway
#[cfg(target_os = "windows")]
pub async fn execute_tool(
    tool_id: &str,
    arguments: serde_json::Value,
    user_id: Option<String>,
    session_id: String,
    approval_id: Option<String>,
) -> ToolResult {
    let start = std::time::Instant::now();

    // 1. Look up tool
    let tool = match get_tool(tool_id) {
        Some(t) => t,
        None => {
            let result = ToolResult {
                success: false,
                data: None,
                error: Some(format!("Unknown tool: {}", tool_id)),
                requires_approval: None,
                approval_id: None,
            };
            log_activity(
                tool_id,
                tool_id,
                arguments,
                &result,
                0,
                user_id,
                &session_id,
            );
            return result;
        }
    };

    // 2. Validate arguments against schema
    if let Err(e) = validate_arguments(&tool.input_schema, &arguments) {
        let result = ToolResult {
            success: false,
            data: None,
            error: Some(format!("Argument validation failed: {}", e)),
            requires_approval: None,
            approval_id: None,
        };
        log_activity(
            tool_id,
            &tool.name,
            arguments,
            &result,
            0,
            user_id,
            &session_id,
        );
        return result;
    }

    // 3. Check platform support
    #[cfg(target_os = "windows")]
    let platform = "windows";
    #[cfg(target_os = "linux")]
    let platform = "linux";

    if !tool.supported_platforms.contains(&platform.to_string()) {
        let result = ToolResult {
            success: false,
            data: None,
            error: Some(format!(
                "Tool '{}' not supported on {}",
                tool.name, platform
            )),
            requires_approval: None,
            approval_id: None,
        };
        log_activity(
            tool_id,
            &tool.name,
            arguments,
            &result,
            start.elapsed().as_millis() as u64,
            user_id,
            &session_id,
        );
        return result;
    }

    // 4. Handle approval for sensitive tools
    if tool.risk_level == RiskLevel::Sensitive {
        let approval = match approval_id {
            Some(id) => check_approval(&id),
            None => None,
        };

        match approval {
            Some(approval) if approval.status == ApprovalStatus::Approved => {
                // Approved - proceed
            }
            Some(approval) if approval.status == ApprovalStatus::Denied => {
                let result = ToolResult {
                    success: false,
                    data: None,
                    error: Some("Action denied by user".to_string()),
                    requires_approval: Some(true),
                    approval_id: Some(approval.id),
                };
                log_activity(
                    tool_id,
                    &tool.name,
                    arguments,
                    &result,
                    start.elapsed().as_millis() as u64,
                    user_id,
                    &session_id,
                );
                return result;
            }
            Some(approval) if approval.status == ApprovalStatus::Expired => {
                let result = ToolResult {
                    success: false,
                    data: None,
                    error: Some("Approval expired".to_string()),
                    requires_approval: Some(true),
                    approval_id: Some(approval.id),
                };
                log_activity(
                    tool_id,
                    &tool.name,
                    arguments,
                    &result,
                    start.elapsed().as_millis() as u64,
                    user_id,
                    &session_id,
                );
                return result;
            }
            None => {
                let approval_req = request_approval(tool_id, arguments.clone());
                let result = ToolResult {
                    success: false,
                    data: None,
                    error: Some("This action requires explicit approval".to_string()),
                    requires_approval: Some(true),
                    approval_id: Some(approval_req.id),
                };
                log_activity(
                    tool_id,
                    &tool.name,
                    arguments,
                    &result,
                    start.elapsed().as_millis() as u64,
                    user_id,
                    &session_id,
                );
                return result;
            }
            Some(_) => {
                // Should not happen - all statuses handled above
                let result = ToolResult {
                    success: false,
                    data: None,
                    error: Some("Invalid approval state".to_string()),
                    requires_approval: Some(true),
                    approval_id: None,
                };
                log_activity(
                    tool_id,
                    &tool.name,
                    arguments,
                    &result,
                    start.elapsed().as_millis() as u64,
                    user_id,
                    &session_id,
                );
                return result;
            }
        }
    }

    // 5. Execute the tool
    let result =
        execute_tool_internal(tool_id, &tool.name, arguments.clone(), user_id.clone()).await;

    // 6. Log activity
    let duration = start.elapsed().as_millis() as u64;
    log_activity(
        tool_id,
        &tool.name,
        arguments,
        &result,
        duration,
        user_id,
        &session_id,
    );

    result
}

#[cfg(target_os = "windows")]
async fn execute_tool_internal(
    tool_id: &str,
    tool_name: &str,
    arguments: serde_json::Value,
    user_id: Option<String>,
) -> ToolResult {
    match tool_id {
        // ---- READ ONLY ----
        "applications.list" => match crate::applications::get_all_applications() {
            Ok(apps) => ToolResult {
                success: true,
                data: Some(serde_json::json!({ "applications": apps, "count": apps.len() })),
                error: None,
                requires_approval: None,
                approval_id: None,
            },
            Err(e) => ToolResult {
                success: false,
                data: None,
                error: Some(e),
                requires_approval: None,
                approval_id: None,
            },
        },
        "system.info" => {
            let info = collect_system_info();
            ToolResult {
                success: true,
                data: Some(serde_json::to_value(info).unwrap()),
                error: None,
                requires_approval: None,
                approval_id: None,
            }
        }
        "files.read_dir" => {
            let path = arguments
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or(".");
            let limit = arguments
                .get("limit")
                .and_then(|v| v.as_u64())
                .unwrap_or(50) as usize;
            match read_directory_internal(path, limit) {
                Ok(entries) => ToolResult {
                    success: true,
                    data: Some(
                        serde_json::json!({ "path": path, "entries": entries, "count": entries.len() }),
                    ),
                    error: None,
                    requires_approval: None,
                    approval_id: None,
                },
                Err(e) => ToolResult {
                    success: false,
                    data: None,
                    error: Some(e.to_string()),
                    requires_approval: None,
                    approval_id: None,
                },
            }
        }
        "files.stat" => {
            let path = arguments
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or(".");
            match get_file_metadata_internal(path) {
                Ok(meta) => ToolResult {
                    success: true,
                    data: Some(serde_json::to_value(meta).unwrap()),
                    error: None,
                    requires_approval: None,
                    approval_id: None,
                },
                Err(e) => ToolResult {
                    success: false,
                    data: None,
                    error: Some(e.to_string()),
                    requires_approval: None,
                    approval_id: None,
                },
            }
        }
        "files.exists" => {
            let path = arguments
                .get("path")
                .and_then(|v| v.as_str())
                .unwrap_or(".");
            let exists = path_exists_internal(path).await;
            ToolResult {
                success: true,
                data: Some(serde_json::json!({ "path": path, "exists": exists })),
                error: None,
                requires_approval: None,
                approval_id: None,
            }
        }
        #[cfg(target_os = "windows")]
        "desktop.list_windows" => list_inspectable_windows().await,
        #[cfg(not(target_os = "windows"))]
        "desktop.list_windows" => ToolResult {
            success: false,
            data: None,
            error: Some("desktop.list_windows is not supported on this platform".to_string()),
            requires_approval: None,
            approval_id: None,
        },
        #[cfg(target_os = "windows")]
        "desktop.inspect_window" => {
            let hwnd = arguments.get("hwnd").and_then(|v| v.as_u64()).unwrap_or(0) as isize;
            let process_id = arguments
                .get("process_id")
                .and_then(|v| v.as_u64())
                .unwrap_or(0) as u32;
            let process_creation_time = arguments
                .get("process_creation_time")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let executable_path = arguments
                .get("executable_path")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let max_depth = arguments
                .get("max_depth")
                .and_then(|v| v.as_u64())
                .unwrap_or(8) as usize;
            let max_elements = arguments
                .get("max_elements")
                .and_then(|v| v.as_u64())
                .unwrap_or(200) as usize;
            inspect_window(
                hwnd,
                process_id,
                process_creation_time,
                executable_path,
                max_depth,
                max_elements,
            )
            .await
        }
        #[cfg(not(target_os = "windows"))]
        "desktop.inspect_window" => ToolResult {
            success: false,
            data: None,
            error: Some("desktop.inspect_window is not supported on this platform".to_string()),
            requires_approval: None,
            approval_id: None,
        },
        #[cfg(target_os = "windows")]
        "desktop.inspect_active_window" => {
            let max_depth = arguments
                .get("max_depth")
                .and_then(|v| v.as_u64())
                .unwrap_or(8) as usize;
            let max_elements = arguments
                .get("max_elements")
                .and_then(|v| v.as_u64())
                .unwrap_or(200) as usize;
            inspect_active_window(max_depth, max_elements).await
        }
        #[cfg(not(target_os = "windows"))]
        "desktop.inspect_active_window" => ToolResult {
            success: false,
            data: None,
            error: Some(
                "desktop.inspect_active_window is not supported on this platform".to_string(),
            ),
            requires_approval: None,
            approval_id: None,
        },

        // ---- LOW RISK ----
        "applications.launch" => {
            let app_id = arguments
                .get("app_id")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if app_id.is_empty() {
                return ToolResult {
                    success: false,
                    data: None,
                    error: Some("Application ID is required".to_string()),
                    requires_approval: None,
                    approval_id: None,
                };
            }
            let result = launch_by_id(app_id);
            let success = matches!(result, crate::applications::LaunchResponse::Launched { .. });
            let data = serde_json::to_value(&result).unwrap();
            let error = match &result {
                crate::applications::LaunchResponse::LaunchFailed { message, .. } => {
                    Some(message.clone())
                }
                crate::applications::LaunchResponse::NotFound { message, .. } => {
                    Some(message.clone())
                }
                crate::applications::LaunchResponse::Ambiguous { message, .. } => {
                    Some(message.clone())
                }
                crate::applications::LaunchResponse::DiscoveryFailed { message } => {
                    Some(message.clone())
                }
                _ => None,
            };
            ToolResult {
                success,
                data: Some(data),
                error,
                requires_approval: None,
                approval_id: None,
            }
        }
        "calculator.launch" => match launch_calculator() {
            Ok(msg) => ToolResult {
                success: true,
                data: Some(serde_json::json!({ "message": msg })),
                error: None,
                requires_approval: None,
                approval_id: None,
            },
            Err(e) => ToolResult {
                success: false,
                data: None,
                error: Some(e),
                requires_approval: None,
                approval_id: None,
            },
        },

        // ---- SENSITIVE ----
        "files.write" => {
            let path = arguments.get("path").and_then(|v| v.as_str()).unwrap_or("");
            let content = arguments
                .get("content")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if path.is_empty() {
                return ToolResult {
                    success: false,
                    data: None,
                    error: Some("Path is required".to_string()),
                    requires_approval: None,
                    approval_id: None,
                };
            }
            match write_file_internal(path, content) {
                Ok(_) => ToolResult {
                    success: true,
                    data: Some(serde_json::json!({ "path": path })),
                    error: None,
                    requires_approval: None,
                    approval_id: None,
                },
                Err(e) => ToolResult {
                    success: false,
                    data: None,
                    error: Some(e.to_string()),
                    requires_approval: None,
                    approval_id: None,
                },
            }
        }
        "files.delete" => {
            let path = arguments.get("path").and_then(|v| v.as_str()).unwrap_or("");
            let recursive = arguments
                .get("recursive")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            if path.is_empty() {
                return ToolResult {
                    success: false,
                    data: None,
                    error: Some("Path is required".to_string()),
                    requires_approval: None,
                    approval_id: None,
                };
            }
            match delete_file_internal(path, recursive) {
                Ok(_) => ToolResult {
                    success: true,
                    data: Some(serde_json::json!({ "path": path })),
                    error: None,
                    requires_approval: None,
                    approval_id: None,
                },
                Err(e) => ToolResult {
                    success: false,
                    data: None,
                    error: Some(e.to_string()),
                    requires_approval: None,
                    approval_id: None,
                },
            }
        }
        "terminal.execute" => {
            let _command = arguments
                .get("command")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let _timeout_ms = arguments
                .get("timeout_ms")
                .and_then(|v| v.as_u64())
                .unwrap_or(30000) as u32;

            // For now, return a message indicating this needs Tauri context
            ToolResult {
                success: false,
                data: None,
                error: Some(
                    "Terminal execute requires Tauri context. Use frontend integration."
                        .to_string(),
                ),
                requires_approval: None,
                approval_id: None,
            }
        }

        _ => ToolResult {
            success: false,
            data: None,
            error: Some(format!("Tool '{}' not implemented", tool_id)),
            requires_approval: None,
            approval_id: None,
        },
    }
}

// ============================================================================
// Argument Validation
// ============================================================================

fn validate_arguments(schema: &ToolSchema, args: &serde_json::Value) -> Result<(), String> {
    if schema.r#type != "object" {
        return Err("Schema must be an object".to_string());
    }

    let args_obj = args.as_object().ok_or("Arguments must be an object")?;

    for required in &schema.required {
        if !args_obj.contains_key(required) {
            return Err(format!("Missing required argument: {}", required));
        }
    }

    if schema.additional_properties == Some(false) {
        for key in args_obj.keys() {
            if !schema.properties.contains_key(key) {
                return Err(format!("Unexpected argument: {}", key));
            }
        }
    }

    for (key, value) in args_obj {
        if let Some(prop_schema) = schema.properties.get(key) {
            validate_property(prop_schema, value, key)?;
        }
    }

    Ok(())
}

fn validate_property(
    schema: &PropertySchema,
    value: &serde_json::Value,
    path: &str,
) -> Result<(), String> {
    match schema.r#type.as_str() {
        "string" => {
            if !value.is_string() {
                return Err(format!("{} must be a string", path));
            }
            if let Some(enum_values) = &schema.enum_values {
                let val = value.as_str().unwrap();
                if !enum_values.contains(&val.to_string()) {
                    return Err(format!(
                        "{} must be one of: {}",
                        path,
                        enum_values.join(", ")
                    ));
                }
            }
        }
        "number" => {
            if !value.is_number() {
                return Err(format!("{} must be a number", path));
            }
        }
        "boolean" => {
            if !value.is_boolean() {
                return Err(format!("{} must be a boolean", path));
            }
        }
        "object" => {
            if !value.is_object() {
                return Err(format!("{} must be an object", path));
            }
        }
        "array" => {
            if !value.is_array() {
                return Err(format!("{} must be an array", path));
            }
            if let Some(items_schema) = &schema.items {
                if let Some(arr) = value.as_array() {
                    for (i, item) in arr.iter().enumerate() {
                        validate_property(items_schema, item, &format!("{}[{}]", path, i))?;
                    }
                }
            }
        }
        _ => {
            return Err(format!("Unknown type: {}", schema.r#type));
        }
    }
    Ok(())
}

// ============================================================================
// Windows UI Automation - Desktop Inspection
// ============================================================================

#[cfg(target_os = "windows")]
async fn inspect_active_window(_max_depth: usize, _max_elements: usize) -> ToolResult {
    // DEPRECATED: This tool is disabled. Use desktop.list_windows + desktop.inspect_window instead.
    // The old behavior inspected the foreground window without explicit user selection,
    // which violated privacy by allowing silent inspection of any active window.
    ToolResult {
        success: false,
        data: None,
        error: Some("Deprecated: desktop.inspect_active_window is disabled. Use desktop.list_windows to select a window, then desktop.inspect_window with explicit target identity.".to_string()),
        requires_approval: None,
        approval_id: None,
    }
}

// ============================================================================
// Window Enumeration and Targeted Inspection
// ============================================================================

#[cfg(target_os = "windows")]
async fn list_inspectable_windows() -> ToolResult {
    eprintln!("[list_windows] Starting window enumeration");
    let (tx, rx) = std::sync::mpsc::channel();

    std::thread::spawn(move || {
        eprintln!("[list_windows] Worker thread started");
        let result = list_inspectable_windows_impl();
        eprintln!("[list_windows] Worker thread completed, sending result");
        let _ = tx.send(result);
    });

    eprintln!("[list_windows] Waiting for worker thread (5s timeout)");
    match rx.recv_timeout(std::time::Duration::from_secs(5)) {
        Ok(result) => {
            eprintln!("[list_windows] Received result: success={}", result.success);
            result
        }
        Err(e) => {
            eprintln!("[list_windows] Channel receive error: {:?}", e);
            ToolResult {
                success: false,
                data: None,
                error: Some(format!("Window enumeration channel error: {:?}", e)),
                requires_approval: None,
                approval_id: None,
            }
        }
    }
}

#[cfg(target_os = "windows")]
fn list_inspectable_windows_impl() -> ToolResult {
    unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        if hr.0 != 0 {
            let is_rpc_changed = hr.0 == -2147417850i32;
            if !is_rpc_changed {
                return ToolResult {
                    success: false,
                    data: None,
                    error: Some(format!("Failed to initialize COM: HRESULT({:#x})", hr.0)),
                    requires_approval: None,
                    approval_id: None,
                };
            }
        }

        let _com_guard = ComUninitializeGuard;

        let shell_window = GetShellWindow();
        let mut hwnd = match GetWindow(shell_window, GW_HWNDNEXT) {
            Ok(h) => h,
            Err(e) => {
                eprintln!("[list_windows] GetWindow(GW_HWNDNEXT) failed: {:?}", e);
                return ToolResult {
                    success: true,
                    data: Some(serde_json::json!({ "windows": [], "count": 0 })),
                    error: None,
                    requires_approval: None,
                    approval_id: None,
                };
            }
        };
        let mut windows = Vec::new();
        let mut enumerated = 0;
        let mut skipped = 0;

        while !hwnd.0.is_null() {
            if IsWindowVisible(hwnd).into() {
                let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                let is_tool_window = (ex_style & WS_EX_TOOLWINDOW.0 as isize) != 0;
                let is_app_window = (ex_style & WS_EX_APPWINDOW.0 as isize) != 0;

                // Include if it's an app window or a visible top-level window without WS_EX_TOOLWINDOW
                let child_result = GetWindow(hwnd, GW_CHILD);
                let has_no_children = match child_result {
                    Ok(child) => child.0.is_null(),
                    Err(_) => true,
                };
                if is_app_window || (!is_tool_window && has_no_children) {
                    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                        get_window_info_detailed(hwnd)
                    })) {
                        Ok(window_info) => {
                            windows.push(window_info);
                            enumerated += 1;
                        }
                        Err(e) => {
                            eprintln!("[list_windows] get_window_info_detailed panicked for hwnd={:?}: {:?}", hwnd.0, e);
                            skipped += 1;
                        }
                    }
                }
            }
            hwnd = match GetWindow(hwnd, GW_HWNDNEXT) {
                Ok(h) => h,
                Err(e) => {
                    eprintln!("[list_windows] GetWindow(GW_HWNDNEXT) failed: {:?}", e);
                    break;
                }
            };
        }

        eprintln!(
            "[list_windows] Enumeration complete: enumerated={}, skipped={}, total={}",
            enumerated,
            skipped,
            enumerated + skipped
        );

        ToolResult {
            success: true,
            data: Some(serde_json::json!({
                "windows": windows,
                "count": windows.len(),
            })),
            error: None,
            requires_approval: None,
            approval_id: None,
        }
    }
}

#[cfg(target_os = "windows")]
async fn inspect_window(
    hwnd: isize,
    expected_pid: u32,
    expected_creation_time: &str,
    expected_exe_path: &str,
    max_depth: usize,
    max_elements: usize,
) -> ToolResult {
    let (tx, rx) = std::sync::mpsc::channel();

    let expected_creation_time = expected_creation_time.to_string();
    let expected_exe_path = expected_exe_path.to_string();

    std::thread::spawn(move || {
        let result = inspect_window_impl(
            hwnd,
            expected_pid,
            expected_creation_time,
            expected_exe_path,
            max_depth,
            max_elements,
        );
        let _ = tx.send(result);
    });

    match rx.recv_timeout(std::time::Duration::from_secs(15)) {
        Ok(result) => result,
        Err(_) => ToolResult {
            success: false,
            data: None,
            error: Some("UI Automation inspection timed out".to_string()),
            requires_approval: None,
            approval_id: None,
        },
    }
}

#[cfg(target_os = "windows")]
fn inspect_window_impl(
    hwnd: isize,
    expected_pid: u32,
    expected_creation_time: String,
    expected_exe_path: String,
    max_depth: usize,
    max_elements: usize,
) -> ToolResult {
    unsafe {
        let hwnd = HWND(hwnd as *mut _);

        // Validate HWND is still a window
        if !IsWindow(Some(hwnd)).as_bool() {
            return ToolResult {
                success: false,
                data: None,
                error: Some("Target window no longer exists (HWND invalid)".to_string()),
                requires_approval: None,
                approval_id: None,
            };
        }

        // Initialize COM
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        if hr.0 != 0 {
            let is_rpc_changed = hr.0 == -2147417850i32;
            if !is_rpc_changed {
                return ToolResult {
                    success: false,
                    data: None,
                    error: Some(format!("Failed to initialize COM: HRESULT({:#x})", hr.0)),
                    requires_approval: None,
                    approval_id: None,
                };
            }
        }

        let _com_guard = ComUninitializeGuard;

        // Re-validate window identity before inspection
        let validation = validate_window_identity(
            hwnd,
            expected_pid,
            &expected_creation_time,
            &expected_exe_path,
        );
        if let Err(e) = validation {
            return ToolResult {
                success: false,
                data: None,
                error: Some(e),
                requires_approval: None,
                approval_id: None,
            };
        }

        // Create UI Automation instance
        let automation: IUIAutomation =
            match CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER) {
                Ok(auto) => auto,
                Err(e) => {
                    return ToolResult {
                        success: false,
                        data: None,
                        error: Some(format!("Failed to create UI Automation instance: {:?}", e)),
                        requires_approval: None,
                        approval_id: None,
                    };
                }
            };

        // Get window info
        let window_info = get_window_info_detailed(hwnd);

        // Get UI Automation element for the window
        let element = match automation.ElementFromHandle(hwnd) {
            Ok(elem) => elem,
            Err(e) => {
                return ToolResult {
                    success: false,
                    data: None,
                    error: Some(format!("Failed to get UI Automation element: {:?}", e)),
                    requires_approval: None,
                    approval_id: None,
                };
            }
        };

        // Get tree walker for Control View (not Raw View)
        let walker = match automation.ControlViewWalker() {
            Ok(w) => w,
            Err(e) => {
                return ToolResult {
                    success: false,
                    data: None,
                    error: Some(format!("Failed to get Control View tree walker: {:?}", e)),
                    requires_approval: None,
                    approval_id: None,
                };
            }
        };

        // Build UI tree with truncation tracking
        let mut elements = Vec::new();
        let mut truncated = false;
        let mut max_depth_reached = 0;
        build_ui_tree_with_limits(
            &automation,
            &walker,
            &element,
            0,
            max_depth,
            max_elements,
            &mut elements,
            &mut truncated,
            &mut max_depth_reached,
        );

        // Get process info for the window
        let process_info = get_process_info(hwnd);

        ToolResult {
            success: true,
            data: Some(serde_json::json!({
                "window": window_info,
                "process": process_info,
                "ui_tree": elements,
                "element_count": elements.len(),
                "max_depth_reached": max_depth_reached,
                "truncated": truncated,
                "truncation_reason": if truncated {
                    if elements.len() >= max_elements {
                        serde_json::Value::String("element_limit_reached".to_string())
                    } else {
                        serde_json::Value::String("depth_limit_reached".to_string())
                    }
                } else {
                    serde_json::Value::Null
                },
            })),
            error: None,
            requires_approval: None,
            approval_id: None,
        }
    }
}

// Validate window identity to detect HWND recycling
#[cfg(target_os = "windows")]
unsafe fn validate_window_identity(
    hwnd: HWND,
    expected_pid: u32,
    expected_creation_time: &str,
    expected_exe_path: &str,
) -> Result<(), String> {
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));

    if pid != expected_pid {
        return Err(format!(
            "Window PID mismatch: expected {}, got {}",
            expected_pid, pid
        ));
    }

    if pid == 0 {
        return Err("Could not get process ID".to_string());
    }

    let process_handle_result = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    let process_handle = match process_handle_result {
        Ok(h) => h,
        Err(_) => return Err("Could not open process for validation".to_string()),
    };

    // Get process creation time
    let mut creation_time = FILETIME::default();
    let mut exit_time = FILETIME::default();
    let mut kernel_time = FILETIME::default();
    let mut user_time = FILETIME::default();

    if GetProcessTimes(
        process_handle,
        &mut creation_time,
        &mut exit_time,
        &mut kernel_time,
        &mut user_time,
    )
    .is_ok()
    {
        let creation_ft =
            (creation_time.dwHighDateTime as u64) << 32 | creation_time.dwLowDateTime as u64;
        // Convert to ISO 8601 (FILETIME is 100-ns intervals since Jan 1, 1601)
        let unix_epoch = 116444736000000000u64; // 100-ns intervals from 1601 to 1970
        let creation_unix = if creation_ft > unix_epoch {
            (creation_ft - unix_epoch) / 10_000_000
        } else {
            0
        };
        let creation_iso = if creation_unix > 0 {
            chrono::DateTime::from_timestamp(creation_unix as i64, 0)
                .map(|dt| dt.to_rfc3339())
                .unwrap_or_default()
        } else {
            String::new()
        };

        if !expected_creation_time.is_empty() && creation_iso != expected_creation_time {
            let _ = CloseHandle(process_handle);
            return Err(format!(
                "Process creation time mismatch: expected {}, got {}",
                expected_creation_time, creation_iso
            ));
        }
    }

    // Get executable path
    let mut exe_path: [u16; 1024] = [0; 1024];
    let len = GetModuleFileNameExW(Some(process_handle), None, &mut exe_path);
    let _ = CloseHandle(process_handle);

    let path_str = if len > 0 {
        String::from_utf16_lossy(&exe_path[..len as usize])
    } else {
        String::new()
    };

    if !expected_exe_path.is_empty() && !path_str.eq_ignore_ascii_case(expected_exe_path) {
        return Err(format!(
            "Executable path mismatch: expected {}, got {}",
            expected_exe_path, path_str
        ));
    }

    Ok(())
}

// Enhanced window info with process creation time
#[cfg(target_os = "windows")]
unsafe fn get_window_info_detailed(hwnd: HWND) -> serde_json::Value {
    let mut title: [u16; 512] = [0; 512];
    let len = GetWindowTextW(hwnd, &mut title);
    let title_str = if len > 0 {
        String::from_utf16_lossy(&title[..len as usize])
    } else {
        "Unknown".to_string()
    };

    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));

    let mut rect = RECT::default();
    let _ = GetWindowRect(hwnd, &mut rect);

    // Get process creation time and executable path
    let mut process_creation_time = String::new();
    let mut executable_path = String::new();
    if pid != 0 {
        if let Ok(process_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut creation_time = FILETIME::default();
            let mut exit_time = FILETIME::default();
            let mut kernel_time = FILETIME::default();
            let mut user_time = FILETIME::default();

            if GetProcessTimes(
                process_handle,
                &mut creation_time,
                &mut exit_time,
                &mut kernel_time,
                &mut user_time,
            )
            .is_ok()
            {
                let creation_ft = (creation_time.dwHighDateTime as u64) << 32
                    | creation_time.dwLowDateTime as u64;
                let unix_epoch = 116444736000000000u64;
                let creation_unix = if creation_ft > unix_epoch {
                    (creation_ft - unix_epoch) / 10_000_000
                } else {
                    0
                };
                if creation_unix > 0 {
                    process_creation_time =
                        chrono::DateTime::from_timestamp(creation_unix as i64, 0)
                            .map(|dt| dt.to_rfc3339())
                            .unwrap_or_default();
                }
            }

            // Get executable path using QueryFullProcessImageNameW (requires only PROCESS_QUERY_LIMITED_INFORMATION)
            let mut exe_path: [u16; 1024] = [0; 1024];
            let mut len: u32 = 1024;
            let query_result = QueryFullProcessImageNameW(
                process_handle,
                PROCESS_NAME_FORMAT(0),
                PWSTR(exe_path.as_mut_ptr()),
                &mut len,
            );
            if query_result.is_ok() {
                executable_path = String::from_utf16_lossy(&exe_path[..len as usize]);
            } else {
                // Fallback to GetModuleFileNameExW if QueryFullProcessImageNameW fails
                let mut exe_path_fallback: [u16; 1024] = [0; 1024];
                let len = GetModuleFileNameExW(Some(process_handle), None, &mut exe_path_fallback);
                if len > 0 {
                    executable_path = String::from_utf16_lossy(&exe_path_fallback[..len as usize]);
                }
            }

            let _ = CloseHandle(process_handle);
        }
    }

    serde_json::json!({
        "title": title_str,
        "handle": hwnd.0 as u64,
        "process_id": pid,
        "process_creation_time": process_creation_time,
        "executable_path": executable_path,
        "rect": {
            "left": rect.left,
            "top": rect.top,
            "right": rect.right,
            "bottom": rect.bottom,
            "width": rect.right - rect.left,
            "height": rect.bottom - rect.top,
        }
    })
}

// IsWindow is imported from windows::Win32::UI::WindowsAndMessaging

// Build UI tree with truncation tracking and privacy protection
// Structure-only mode: does NOT fetch Name, HelpText, Value, or any content-bearing properties
// Returns only structural properties: control_type, automation_id, class_name, enabled, offscreen, is_password, bounding_rect, depth, supported_patterns
#[cfg(target_os = "windows")]
unsafe fn build_ui_tree_with_limits(
    automation: &IUIAutomation,
    walker: &IUIAutomationTreeWalker,
    element: &IUIAutomationElement,
    depth: usize,
    max_depth: usize,
    max_elements: usize,
    elements: &mut Vec<serde_json::Value>,
    truncated: &mut bool,
    max_depth_reached: &mut usize,
) {
    if depth > max_depth || elements.len() >= max_elements {
        *truncated = true;
        return;
    }

    *max_depth_reached = (*max_depth_reached).max(depth);

    let mut props = serde_json::Map::new();

    // Control Type (structural - safe)
    if let Ok(ctrl_type) = get_property_int(element, 30003) {
        props.insert(
            "control_type".to_string(),
            serde_json::Value::String(control_type_to_string(ctrl_type)),
        );
    }

    // Automation ID (structural identifier - safe)
    if let Ok(auto_id) = get_property_string(element, 30011) {
        if !auto_id.is_empty() {
            props.insert(
                "automation_id".to_string(),
                serde_json::Value::String(auto_id),
            );
        }
    }

    // Class Name (structural - safe)
    if let Ok(class) = get_property_string(element, 30012) {
        if !class.is_empty() {
            props.insert("class_name".to_string(), serde_json::Value::String(class));
        }
    }

    // Is Enabled (structural state - safe)
    if let Ok(enabled) = get_property_bool(element, 30010) {
        props.insert("enabled".to_string(), serde_json::Value::Bool(enabled));
    }

    // Is Offscreen (structural state - safe)
    if let Ok(offscreen) = get_property_bool(element, 30017) {
        props.insert("offscreen".to_string(), serde_json::Value::Bool(offscreen));
    }

    // Is Password (privacy signal - safe to expose as boolean flag)
    if let Ok(is_pwd) = get_property_bool(element, 30018) {
        if is_pwd {
            props.insert("is_password".to_string(), serde_json::Value::Bool(true));
        }
    }

    // Bounding Rectangle (geometry - safe)
    if let Ok(rect) = get_property_rect(element, 30007) {
        props.insert(
            "bounding_rect".to_string(),
            serde_json::json!({
                "left": rect.left,
                "top": rect.top,
                "right": rect.right,
                "bottom": rect.bottom,
                "width": rect.right - rect.left,
                "height": rect.bottom - rect.top,
            }),
        );
    }

    // Depth (structural - safe)
    props.insert("depth".to_string(), serde_json::Value::Number(depth.into()));

    // NOTE: Intentionally OMITTED in structure-only mode:
    // - Name (30005): Can contain user content on Text, ListItem, TreeItem, DataItem, etc.
    // - HelpText (30013): Can contain user content
    // - Value (30045): Contains user-entered text
    // - LegacyIAccessibleValue (30020): Contains user-entered text
    // - ItemStatus (30027): Can contain content
    // - TextPattern/TextRange content: Never fetched

    elements.push(serde_json::Value::Object(props));

    // Traverse children
    if depth < max_depth && elements.len() < max_elements {
        let first_child = walker.GetFirstChildElement(element);
        if let Ok(child) = first_child {
            build_ui_tree_with_limits(
                automation,
                walker,
                &child,
                depth + 1,
                max_depth,
                max_elements,
                elements,
                truncated,
                max_depth_reached,
            );

            // Get siblings
            let mut sibling = walker.GetNextSiblingElement(&child);
            while let Ok(sib) = sibling {
                if elements.len() >= max_elements {
                    *truncated = true;
                    break;
                }
                build_ui_tree_with_limits(
                    automation,
                    walker,
                    &sib,
                    depth + 1,
                    max_depth,
                    max_elements,
                    elements,
                    truncated,
                    max_depth_reached,
                );
                sibling = walker.GetNextSiblingElement(&sib);
            }
        }
    }
}

// RAII guard for CoUninitialize
#[cfg(target_os = "windows")]
struct ComUninitializeGuard;

#[cfg(target_os = "windows")]
impl Drop for ComUninitializeGuard {
    fn drop(&mut self) {
        unsafe {
            CoUninitialize();
        }
    }
}

#[cfg(target_os = "windows")]
unsafe fn get_window_info(hwnd: HWND) -> serde_json::Value {
    let mut title: [u16; 512] = [0; 512];
    let len = GetWindowTextW(hwnd, &mut title);
    let title_str = if len > 0 {
        String::from_utf16_lossy(&title[..len as usize])
    } else {
        "Unknown".to_string()
    };

    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));

    let mut rect = RECT::default();
    let _ = GetWindowRect(hwnd, &mut rect);

    serde_json::json!({
        "title": title_str,
        "handle": hwnd.0 as u64,
        "process_id": pid,
        "rect": {
            "left": rect.left,
            "top": rect.top,
            "right": rect.right,
            "bottom": rect.bottom,
            "width": rect.right - rect.left,
            "height": rect.bottom - rect.top,
        }
    })
}

#[cfg(target_os = "windows")]
unsafe fn get_process_info(hwnd: HWND) -> serde_json::Value {
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));

    if pid == 0 {
        return serde_json::json!({ "error": "Could not get process ID" });
    }

    let process_handle_result = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
    let process_handle = match process_handle_result {
        Ok(h) => h,
        Err(_) => {
            return serde_json::json!({ "error": "Could not open process" });
        }
    };

    let mut exe_path: [u16; 1024] = [0; 1024];
    let len = GetModuleFileNameExW(Some(process_handle), None, &mut exe_path);
    let _ = CloseHandle(process_handle);

    let path_str = if len > 0 {
        String::from_utf16_lossy(&exe_path[..len as usize])
    } else {
        "Unknown".to_string()
    };

    serde_json::json!({
        "process_id": pid,
        "executable_path": path_str,
    })
}

// Helper functions for UI Automation property access

#[cfg(target_os = "windows")]
unsafe fn get_property_string(
    element: &IUIAutomationElement,
    property_id: i32,
) -> Result<String, windows::core::Error> {
    let variant_result = element.GetCurrentPropertyValue(UIA_PROPERTY_ID(property_id));
    let variant = match variant_result {
        Ok(v) => v,
        Err(e) => return Err(e),
    };
    if variant.Anonymous.Anonymous.vt == VARENUM(VT_BSTR.0) {
        // BSTR is wrapped in ManuallyDrop, clone it
        let bstr = variant.Anonymous.Anonymous.Anonymous.bstrVal.clone();
        Ok(bstr.to_string())
    } else {
        Ok(String::new())
    }
}

#[cfg(target_os = "windows")]
unsafe fn get_property_int(
    element: &IUIAutomationElement,
    property_id: i32,
) -> Result<i32, windows::core::Error> {
    let variant_result = element.GetCurrentPropertyValue(UIA_PROPERTY_ID(property_id));
    let variant = match variant_result {
        Ok(v) => v,
        Err(e) => return Err(e),
    };
    if variant.Anonymous.Anonymous.vt == VARENUM(VT_I4.0) {
        Ok(variant.Anonymous.Anonymous.Anonymous.lVal)
    } else {
        Ok(0)
    }
}

#[cfg(target_os = "windows")]
unsafe fn get_property_bool(
    element: &IUIAutomationElement,
    property_id: i32,
) -> Result<bool, windows::core::Error> {
    let variant_result = element.GetCurrentPropertyValue(UIA_PROPERTY_ID(property_id));
    let variant = match variant_result {
        Ok(v) => v,
        Err(e) => return Err(e),
    };
    if variant.Anonymous.Anonymous.vt == VARENUM(VT_BOOL.0) {
        Ok(variant.Anonymous.Anonymous.Anonymous.boolVal != VARIANT_FALSE)
    } else {
        Ok(false)
    }
}

#[cfg(target_os = "windows")]
unsafe fn get_property_rect(
    element: &IUIAutomationElement,
    property_id: i32,
) -> Result<RECT, windows::core::Error> {
    let variant_result = element.GetCurrentPropertyValue(UIA_PROPERTY_ID(property_id));
    let variant = match variant_result {
        Ok(v) => v,
        Err(e) => return Err(e),
    };
    if variant.Anonymous.Anonymous.vt == VARENUM((VT_ARRAY.0 | VT_R8.0)) {
        let sa = variant.Anonymous.Anonymous.Anonymous.parray;
        if !sa.is_null() {
            let data = (*sa).pvData as *const f64;
            let len = (*sa).rgsabound[0].cElements as usize;
            if len >= 4 {
                let rect = RECT {
                    left: *data.offset(0) as i32,
                    top: *data.offset(1) as i32,
                    right: *data.offset(2) as i32,
                    bottom: *data.offset(3) as i32,
                };
                return Ok(rect);
            }
        }
    }
    Ok(RECT::default())
}

// The old build_ui_tree function has been removed.
// The deprecated desktop.inspect_active_window tool is disabled and returns an error.
// Use build_ui_tree_with_limits for the new desktop.inspect_window tool.

#[cfg(target_os = "windows")]
fn control_type_to_string(ctrl_type: i32) -> String {
    match ctrl_type {
        50000 => "Window".to_string(),
        50001 => "Button".to_string(),
        50002 => "Calendar".to_string(),
        50003 => "CheckBox".to_string(),
        50004 => "ComboBox".to_string(),
        50005 => "Edit".to_string(),
        50006 => "Hyperlink".to_string(),
        50007 => "Image".to_string(),
        50008 => "ListItem".to_string(),
        50009 => "List".to_string(),
        50010 => "Menu".to_string(),
        50011 => "MenuBar".to_string(),
        50012 => "MenuItem".to_string(),
        50013 => "ProgressBar".to_string(),
        50014 => "RadioButton".to_string(),
        50015 => "ScrollBar".to_string(),
        50016 => "Slider".to_string(),
        50017 => "Spinner".to_string(),
        50018 => "StatusBar".to_string(),
        50019 => "Tab".to_string(),
        50020 => "TabItem".to_string(),
        50021 => "Text".to_string(),
        50022 => "ToolBar".to_string(),
        50023 => "ToolTip".to_string(),
        50024 => "Tree".to_string(),
        50025 => "TreeItem".to_string(),
        50026 => "Custom".to_string(),
        50027 => "Group".to_string(),
        50028 => "Thumb".to_string(),
        50029 => "DataGrid".to_string(),
        50030 => "DataItem".to_string(),
        50031 => "Document".to_string(),
        50032 => "SplitButton".to_string(),
        50033 => "Window".to_string(),
        50034 => "Pane".to_string(),
        50035 => "Header".to_string(),
        50036 => "HeaderItem".to_string(),
        50037 => "Table".to_string(),
        50038 => "TitleBar".to_string(),
        50039 => "Separator".to_string(),
        _ => format!("Unknown({})", ctrl_type),
    }
}

#[cfg(not(target_os = "windows"))]
async fn inspect_active_window(max_depth: usize, max_elements: usize) -> ToolResult {
    ToolResult {
        success: false,
        data: None,
        error: Some("Desktop inspection is only available on Windows".to_string()),
        requires_approval: None,
        approval_id: None,
    }
}

// ============================================================================
// Tauri Commands
// ============================================================================

/// Tauri command for executing a computer control tool.
/// Available on all platforms; Windows-only tools return an error on Linux.
#[tauri::command(async)]
pub async fn computer_control_execute_tool(
    tool_id: String,
    arguments: serde_json::Value,
    user_id: Option<String>,
    session_id: String,
    approval_id: Option<String>,
) -> ToolResult {
    eprintln!("[computer_control_execute_tool] ENTRY: tool_id={}", tool_id);

    #[cfg(target_os = "windows")]
    {
        let result = execute_tool(&tool_id, arguments, user_id, session_id, approval_id).await;
        eprintln!(
            "[computer_control_execute_tool] EXIT: tool_id={}, success={}",
            tool_id, result.success
        );
        result
    }

    #[cfg(not(target_os = "windows"))]
    {
        eprintln!(
            "[computer_control_execute_tool] tool_id={} not supported on this platform",
            tool_id
        );
        ToolResult {
            success: false,
            data: None,
            error: Some(format!(
                "Tool '{}' is not supported on this platform",
                tool_id
            )),
            requires_approval: None,
            approval_id: None,
        }
    }
}

#[tauri::command(async)]
pub async fn computer_control_get_tool_registry() -> Vec<ToolDefinition> {
    list_tools()
}

#[tauri::command(async)]
pub async fn computer_control_request_approval(
    tool_id: String,
    arguments: serde_json::Value,
) -> ApprovalRequest {
    request_approval(&tool_id, arguments)
}

#[tauri::command(async)]
pub async fn computer_control_approve(approval_id: String) -> bool {
    approve(&approval_id)
}

#[tauri::command(async)]
pub async fn computer_control_deny(approval_id: String) -> bool {
    deny(&approval_id)
}

#[tauri::command(async)]
pub async fn computer_control_get_approval(approval_id: String) -> Option<ApprovalRequest> {
    check_approval(&approval_id)
}

#[tauri::command(async)]
pub async fn computer_control_get_activity_log(limit: Option<usize>) -> Vec<ActivityEntry> {
    get_activity_log(limit)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_tool_registry_initialization() {
        let registry = get_tool_registry();
        assert!(!registry.is_empty());
        assert!(registry.contains_key("applications.list"));
        assert!(registry.contains_key("system.info"));
        assert!(registry.contains_key("desktop.inspect_active_window"));
        assert!(registry.contains_key("applications.launch"));
    }

    #[test]
    fn test_risk_levels() {
        let registry = get_tool_registry();
        let read_only = registry.get("applications.list").unwrap();
        assert_eq!(read_only.risk_level, RiskLevel::ReadOnly);

        let low_risk = registry.get("applications.launch").unwrap();
        assert_eq!(low_risk.risk_level, RiskLevel::LowRisk);

        let sensitive = registry.get("files.delete").unwrap();
        assert_eq!(sensitive.risk_level, RiskLevel::Sensitive);
    }

    #[test]
    fn test_argument_validation() {
        let schema = ToolSchema {
            r#type: "object".to_string(),
            properties: {
                let mut props = HashMap::new();
                props.insert(
                    "path".to_string(),
                    PropertySchema {
                        r#type: "string".to_string(),
                        description: None,
                        enum_values: None,
                        items: None,
                    },
                );
                props
            },
            required: vec!["path".to_string()],
            additional_properties: Some(false),
        };

        let valid = serde_json::json!({ "path": "/home/user" });
        assert!(validate_arguments(&schema, &valid).is_ok());

        let invalid = serde_json::json!({});
        assert!(validate_arguments(&schema, &invalid).is_err());

        let unexpected = serde_json::json!({ "path": "/home", "extra": "value" });
        assert!(validate_arguments(&schema, &unexpected).is_err());
    }
}
