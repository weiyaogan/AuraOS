use serde::{Deserialize, Serialize};
#[cfg(not(target_os = "windows"))]
use std::process::Command;
#[cfg(target_os = "linux")]
use sysinfo::Disks;
use sysinfo::System;

#[cfg(target_os = "windows")]
use windows::core::{BSTR, PCWSTR};
#[cfg(target_os = "windows")]
use windows::Win32::Foundation::*;
#[cfg(target_os = "windows")]
use windows::Win32::System::Com::*;
#[cfg(target_os = "windows")]
use windows::Win32::System::Rpc::*;
#[cfg(target_os = "windows")]
use windows::Win32::System::Variant::*;
#[cfg(target_os = "windows")]
use windows::Win32::System::Wmi::*;

// ============================================================================
// Data Structures
// ============================================================================

/// Status of a data collection operation.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum CollectionStatus {
    Available,
    Partial,
    Unavailable,
}

impl Default for CollectionStatus {
    fn default() -> Self {
        CollectionStatus::Unavailable
    }
}

/// Complete system information for the Computer page.
///
/// Field names use `#[serde(rename_all = "camelCase")]` so the JSON contract
/// matches the TypeScript `SystemInformation` interface in the frontend.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SystemInfo {
    pub cpu: CpuInfo,
    pub gpus: Vec<GpuInfo>,
    pub displays: Vec<DisplayInfo>,
    pub operating_system: OsInfo,
    pub storage: Vec<StorageInfo>,
    pub memory: MemoryInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub name: Option<String>,
    pub manufacturer: Option<String>,
    pub physical_cores: Option<u32>,
    pub logical_processors: Option<u32>,
    pub max_clock_speed_mhz: Option<u64>,
    pub current_clock_speed_mhz: Option<u64>,
    pub status: CollectionStatus,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub name: String,
    pub manufacturer: Option<String>,
    pub dedicated_memory_bytes: Option<u64>,
    pub driver_version: Option<String>,
    pub driver_date: Option<String>,
    pub resolution: Option<String>,
    pub status: CollectionStatus,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct DisplayInfo {
    pub name: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub refresh_rate_hz: Option<u32>,
    pub orientation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct OsInfo {
    pub name: Option<String>,
    pub version: Option<String>,
    pub build: Option<String>,
    pub architecture: Option<String>,
    pub install_date: Option<String>,
    pub last_boot_time: Option<String>,
    pub kernel_version: Option<String>,
    pub hostname: Option<String>,
    pub status: CollectionStatus,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    pub drive: String,
    pub volume_name: Option<String>,
    pub file_system: Option<String>,
    pub total_bytes: Option<u64>,
    pub used_bytes: Option<u64>,
    pub free_bytes: Option<u64>,
    pub status: CollectionStatus,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInfo {
    pub total_bytes: Option<u64>,
    pub available_bytes: Option<u64>,
    pub used_bytes: Option<u64>,
    pub usage_percent: Option<f64>,
}

// ============================================================================
// COM Management (Windows only)
// ============================================================================

/// RAII wrapper for COM initialization on the current thread.
///
/// Only calls `CoUninitialize` if we were the ones who initialized COM.
/// If `CoInitializeEx` returns `RPC_E_CHANGED_MODE`, COM was already
/// initialized (possibly by another collector) and we must not uninitialize it.
#[cfg(target_os = "windows")]
struct ComContext {
    initialized_by_us: bool,
}

#[cfg(target_os = "windows")]
impl ComContext {
    fn new() -> Result<Self, u32> {
        let hr = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        if hr.0 < 0 {
            let code = hr.0 as u32;
            if code == RPC_E_CHANGED_MODE.0 as u32 {
                // COM already initialized (possibly with different threading model).
                // We can still use WMI but must not call CoUninitialize.
                Ok(Self {
                    initialized_by_us: false,
                })
            } else {
                Err(code)
            }
        } else {
            Ok(Self {
                initialized_by_us: true,
            })
        }
    }
}

#[cfg(target_os = "windows")]
impl Drop for ComContext {
    fn drop(&mut self) {
        if self.initialized_by_us {
            unsafe { CoUninitialize() };
        }
    }
}

// ============================================================================
// Variant Conversion Helpers (Windows only)
// ============================================================================

/// Convert a VARIANT to a String. Handles VT_BSTR, VT_EMPTY, VT_NULL.
#[cfg(target_os = "windows")]
fn variant_to_string(variant: &VARIANT) -> String {
    use windows::Win32::System::Variant::*;
    unsafe {
        let vt = variant.Anonymous.Anonymous.vt;
        if vt.0 == VT_BSTR.0 {
            let bstr = &variant.Anonymous.Anonymous.Anonymous.bstrVal;
            let ptr = bstr.as_ptr();
            let len = bstr.len();
            if ptr.is_null() || len == 0 {
                return String::new();
            }
            let utf16 = std::slice::from_raw_parts(ptr, len);
            String::from_utf16_lossy(utf16)
        } else if vt.0 == VT_EMPTY.0 || vt.0 == VT_NULL.0 {
            String::new()
        } else {
            String::new()
        }
    }
}

/// Extract a u32 from a VARIANT, trying all common numeric types.
#[cfg(target_os = "windows")]
fn variant_to_u32(variant: &VARIANT) -> u32 {
    use windows::Win32::System::Variant::*;
    unsafe {
        let vt = variant.Anonymous.Anonymous.vt;
        if vt.0 == VT_I4.0 {
            variant.Anonymous.Anonymous.Anonymous.lVal as u32
        } else if vt.0 == VT_UI4.0 {
            variant.Anonymous.Anonymous.Anonymous.ulVal
        } else if vt.0 == VT_I8.0 {
            let val = variant.Anonymous.Anonymous.Anonymous.llVal;
            if val < 0 {
                return 0;
            }
            val as u32
        } else if vt.0 == VT_UI8.0 {
            variant.Anonymous.Anonymous.Anonymous.ullVal as u32
        } else if vt.0 == VT_R4.0 {
            variant.Anonymous.Anonymous.Anonymous.fltVal as u32
        } else if vt.0 == VT_R8.0 {
            variant.Anonymous.Anonymous.Anonymous.dblVal as u32
        } else if vt.0 == VT_UI1.0 {
            variant.Anonymous.Anonymous.Anonymous.bVal as u32
        } else if vt.0 == VT_I2.0 {
            variant.Anonymous.Anonymous.Anonymous.iVal as u32
        } else if vt.0 == VT_UI2.0 {
            variant.Anonymous.Anonymous.Anonymous.uiVal as u32
        } else {
            0
        }
    }
}

/// Extract a u64 from a VARIANT, trying all common numeric types.
/// Negative i64 values are clamped to 0 to avoid huge unsigned conversions.
#[cfg(target_os = "windows")]
fn variant_to_u64(variant: &VARIANT) -> u64 {
    use windows::Win32::System::Variant::*;
    unsafe {
        let vt = variant.Anonymous.Anonymous.vt;
        if vt.0 == VT_I4.0 {
            variant.Anonymous.Anonymous.Anonymous.lVal as u64
        } else if vt.0 == VT_UI4.0 {
            variant.Anonymous.Anonymous.Anonymous.ulVal as u64
        } else if vt.0 == VT_I8.0 {
            let val = variant.Anonymous.Anonymous.Anonymous.llVal;
            if val < 0 {
                return 0;
            }
            val as u64
        } else if vt.0 == VT_UI8.0 {
            variant.Anonymous.Anonymous.Anonymous.ullVal
        } else if vt.0 == VT_R4.0 {
            variant.Anonymous.Anonymous.Anonymous.fltVal as u64
        } else if vt.0 == VT_R8.0 {
            variant.Anonymous.Anonymous.Anonymous.dblVal as u64
        } else if vt.0 == VT_UI1.0 {
            variant.Anonymous.Anonymous.Anonymous.bVal as u64
        } else if vt.0 == VT_I2.0 {
            variant.Anonymous.Anonymous.Anonymous.iVal as u64
        } else if vt.0 == VT_UI2.0 {
            variant.Anonymous.Anonymous.Anonymous.uiVal as u64
        } else {
            0
        }
    }
}

/// Extract an i64 from a VARIANT, trying all common numeric types.
#[cfg(target_os = "windows")]
fn variant_to_i64(variant: &VARIANT) -> i64 {
    use windows::Win32::System::Variant::*;
    unsafe {
        let vt = variant.Anonymous.Anonymous.vt;
        if vt.0 == VT_I4.0 {
            variant.Anonymous.Anonymous.Anonymous.lVal as i64
        } else if vt.0 == VT_UI4.0 {
            variant.Anonymous.Anonymous.Anonymous.ulVal as i64
        } else if vt.0 == VT_I8.0 {
            variant.Anonymous.Anonymous.Anonymous.llVal
        } else if vt.0 == VT_UI8.0 {
            variant.Anonymous.Anonymous.Anonymous.ullVal as i64
        } else if vt.0 == VT_R4.0 {
            variant.Anonymous.Anonymous.Anonymous.fltVal as i64
        } else if vt.0 == VT_R8.0 {
            variant.Anonymous.Anonymous.Anonymous.dblVal as i64
        } else if vt.0 == VT_UI1.0 {
            variant.Anonymous.Anonymous.Anonymous.bVal as i64
        } else if vt.0 == VT_I2.0 {
            variant.Anonymous.Anonymous.Anonymous.iVal as i64
        } else if vt.0 == VT_UI2.0 {
            variant.Anonymous.Anonymous.Anonymous.uiVal as i64
        } else {
            0
        }
    }
}

/// Extract a bool from a VARIANT (VT_BOOL).
#[cfg(target_os = "windows")]
fn variant_to_bool(variant: &VARIANT) -> bool {
    use windows::Win32::System::Variant::*;
    unsafe {
        let vt = variant.Anonymous.Anonymous.vt;
        if vt.0 == VT_BOOL.0 {
            variant.Anonymous.Anonymous.Anonymous.boolVal.0 != 0
        } else {
            false
        }
    }
}

// ============================================================================
// WMI Date/Time Helper (Windows only)
// ============================================================================

/// Convert a WMI datetime string (e.g. "20240115123000.000000-420")
/// to a human-readable string (e.g. "2024-01-15 12:30:00").
#[cfg(target_os = "windows")]
fn wmi_date_to_string(wmi_date: &str) -> String {
    if wmi_date.len() < 14 {
        return wmi_date.to_string();
    }
    let year = &wmi_date[0..4];
    let month = &wmi_date[4..6];
    let day = &wmi_date[6..8];
    let hour = &wmi_date[8..10];
    let minute = &wmi_date[10..12];
    let second = &wmi_date[12..14];
    format!("{year}-{month}-{day} {hour}:{minute}:{second}")
}

// ============================================================================
// Main Collection Entry Point
// ============================================================================

pub fn collect_system_info() -> SystemInfo {
    #[cfg(target_os = "linux")]
    {
        collect_system_info_linux()
    }
    #[cfg(target_os = "windows")]
    {
        collect_system_info_windows()
    }
    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        SystemInfo {
            cpu: CpuInfo::default(),
            gpus: Vec::new(),
            displays: Vec::new(),
            operating_system: OsInfo::default(),
            storage: Vec::new(),
            memory: MemoryInfo::default(),
        }
    }
}

// ============================================================================
// Helper: percentage
// ============================================================================

/// Percentage of `used` bytes relative to `total` bytes.
fn usage_percent(used: u64, total: u64) -> Option<f64> {
    if total == 0 {
        return None;
    }
    Some((used as f64 / total as f64) * 100.0)
}

// ============================================================================
// Linux Implementations
// ============================================================================

#[cfg(target_os = "linux")]
fn collect_system_info_linux() -> SystemInfo {
    let mut system = System::new();
    system.refresh_all();

    let cpus = system.cpus();
    let global_cpu = system.global_cpu_info();
    let physical_cores = system.physical_core_count();
    let logical_cores = cpus.len() as u32;
    let total_memory = system.total_memory();
    let available_memory = system.available_memory();
    let used_memory = system.used_memory();
    let memory_usage_percent = usage_percent(used_memory, total_memory);

    // ---- CPU ----
    let (vendor_id, model_name) = parse_proc_cpuinfo();
    let manufacturer = vendor_id.map(normalize_cpu_vendor);
    let (current_freq_mhz, max_freq_mhz) = read_cpu_frequency_linux();
    let model = model_name.or_else(|| Some(global_cpu.brand().to_string()));
    let cpu_name_set = model.as_ref().map_or(false, |m| !m.is_empty());

    let cpu = CpuInfo {
        name: model,
        manufacturer,
        physical_cores: physical_cores.map(|c| c as u32),
        logical_processors: Some(logical_cores),
        max_clock_speed_mhz: max_freq_mhz,
        current_clock_speed_mhz: current_freq_mhz,
        status: if cpu_name_set {
            CollectionStatus::Available
        } else {
            CollectionStatus::Unavailable
        },
        error: None,
    };

    // ---- GPU ----
    let gpus = collect_linux_gpus();

    // ---- Display ----
    let displays = collect_linux_displays();

    // ---- OS ----
    let operating_system = collect_linux_os(&mut system);

    // ---- Storage ----
    let storage = collect_linux_storage();

    // ---- Memory ----
    let memory = MemoryInfo {
        total_bytes: Some(total_memory),
        available_bytes: Some(available_memory),
        used_bytes: Some(used_memory),
        usage_percent: Some(memory_usage_percent.unwrap_or_default()),
    };

    SystemInfo {
        cpu,
        gpus,
        displays,
        operating_system,
        storage,
        memory,
    }
}

#[cfg(target_os = "linux")]
fn parse_proc_cpuinfo() -> (Option<String>, Option<String>) {
    if let Ok(output) = Command::new("cat").arg("/proc/cpuinfo").output() {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            let mut vendor_id = None;
            let mut model_name = None;
            for line in content.lines() {
                if let Some((key, value)) = line.split_once(':') {
                    let key = key.trim();
                    let value = value.trim();
                    match key {
                        "vendor_id" if vendor_id.is_none() => vendor_id = Some(value.to_string()),
                        "model name" if model_name.is_none() => {
                            model_name = Some(value.to_string())
                        }
                        _ => {}
                    }
                }
            }
            return (vendor_id, model_name);
        }
    }
    (None, None)
}

#[cfg(target_os = "linux")]
fn normalize_cpu_vendor(vendor: String) -> String {
    match vendor.as_str() {
        "GenuineIntel" => "Intel".to_string(),
        "AuthenticAMD" => "AMD".to_string(),
        "CentaurHauls" => "VIA".to_string(),
        "Shanghai Zhaoxin" => "Zhaoxin".to_string(),
        _ => vendor,
    }
}

#[cfg(target_os = "linux")]
fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    let base_path = "/sys/devices/system/cpu/cpu0/cpufreq/";
    let current_freq = read_freq_file(base_path, "scaling_cur_freq")
        .or_else(|| read_freq_file(base_path, "cpuinfo_cur_freq"))
        .map(|khz| khz / 1000);
    let max_freq = read_freq_file(base_path, "cpuinfo_max_freq")
        .or_else(|| read_freq_file(base_path, "scaling_max_freq"))
        .map(|khz| khz / 1000);
    (current_freq, max_freq)
}

#[cfg(target_os = "linux")]
fn read_freq_file(base_path: &str, file_name: &str) -> Option<u64> {
    let path = std::path::Path::new(base_path).join(file_name);
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| s.trim().parse::<u64>().ok())
}

#[cfg(target_os = "linux")]
fn collect_linux_gpus() -> Vec<GpuInfo> {
    let mut adapters = Vec::new();
    if let Ok(output) = Command::new("lspci").args(["-nn"]).output() {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            for line in content.lines() {
                let line_lower = line.to_lowercase();
                if line_lower.contains("vga")
                    || line_lower.contains("3d")
                    || line_lower.contains("display")
                {
                    if let Some(adapter) = parse_lspci_line(line) {
                        adapters.push(adapter);
                    }
                }
            }
        }
    }
    adapters
}

#[cfg(target_os = "linux")]
fn parse_lspci_line(line: &str) -> Option<GpuInfo> {
    let bracket_pos = line.find(']')?;
    let after_bracket = &line[bracket_pos + 1..].trim();
    let description = if after_bracket.starts_with(':') {
        &after_bracket[1..].trim()
    } else {
        after_bracket
    };
    let parts: Vec<&str> = description.splitn(2, ' ').collect();
    if parts.len() >= 2 {
        let manufacturer = parts[0].to_string();
        let mut name = parts[1].to_string();
        if let Some(bracket_idx) = name.rfind(" [") {
            let after_bracket = &name[bracket_idx + 2..];
            if after_bracket.contains(':')
                && after_bracket.starts_with(|c: char| c.is_ascii_hexdigit())
            {
                name = name[..bracket_idx].trim().to_string();
            }
        }
        if let Some(rev_idx) = name.rfind(" (rev ") {
            name = name[..rev_idx].trim().to_string();
        }
        Some(GpuInfo {
            name,
            manufacturer: Some(manufacturer),
            dedicated_memory_bytes: None,
            driver_version: None,
            driver_date: None,
            resolution: None,
            status: CollectionStatus::Available,
            error: None,
        })
    } else if parts.len() == 1 {
        let mut name = parts[0].to_string();
        if let Some(bracket_idx) = name.rfind(" [") {
            let after_bracket = &name[bracket_idx + 2..];
            if after_bracket.contains(':')
                && after_bracket.starts_with(|c: char| c.is_ascii_hexdigit())
            {
                name = name[..bracket_idx].trim().to_string();
            }
        }
        if let Some(rev_idx) = name.rfind(" (rev ") {
            name = name[..rev_idx].trim().to_string();
        }
        Some(GpuInfo {
            name,
            manufacturer: None,
            dedicated_memory_bytes: None,
            driver_version: None,
            driver_date: None,
            resolution: None,
            status: CollectionStatus::Available,
            error: None,
        })
    } else {
        None
    }
}

#[cfg(target_os = "linux")]
fn collect_linux_displays() -> Vec<DisplayInfo> {
    let mut displays = Vec::new();

    // Try xrandr first (X11)
    if let Ok(output) = Command::new("xrandr").output() {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            for line in content.lines() {
                let line = line.trim();
                if line.contains(" connected ") {
                    let parts: Vec<&str> = line.split_whitespace().collect();
                    if parts.is_empty() {
                        continue;
                    }
                    let name = Some(parts[0].to_string());
                    let mut width = None;
                    let mut height = None;
                    let mut refresh = None;

                    // Look for current resolution (marked with *)
                    for part in &parts {
                        if part.contains('x')
                            && part.chars().next().map_or(false, |c| c.is_ascii_digit())
                        {
                            let dims: Vec<&str> = part.split('x').collect();
                            if dims.len() == 2 {
                                if let Ok(w) = dims[0].parse::<u32>() {
                                    width = Some(w);
                                }
                                if let Ok(h) = dims[1].parse::<u32>() {
                                    height = Some(h);
                                }
                                break;
                            }
                        }
                    }

                    // Look for refresh rate (e.g., "60.00*")
                    for part in &parts {
                        if part.contains('.') && part.contains('*') {
                            let rate_str = part.trim_end_matches('*');
                            if let Ok(rate) = rate_str.parse::<f64>() {
                                refresh = Some(rate as u32);
                                break;
                            }
                        }
                    }

                    displays.push(DisplayInfo {
                        name,
                        width,
                        height,
                        refresh_rate_hz: refresh,
                        orientation: None,
                    });
                }
            }
        }
    }

    if displays.is_empty() {
        // Fallback: /sys/class/drm for Wayland
        if let Ok(entries) = std::fs::read_dir("/sys/class/drm") {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name.starts_with("card") && name.contains('-') {
                    let status_path = entry.path().join("status");
                    if let Ok(status) = std::fs::read_to_string(status_path) {
                        if status.trim() == "connected" {
                            let mut width = None;
                            let mut height = None;
                            if let Ok(modes) = std::fs::read_to_string(entry.path().join("modes")) {
                                if let Some(first_mode) = modes.lines().next() {
                                    let dims: Vec<&str> = first_mode.trim().split('x').collect();
                                    if dims.len() == 2 {
                                        width = dims[0].parse::<u32>().ok();
                                        height = dims[1].parse::<u32>().ok();
                                    }
                                }
                            }
                            displays.push(DisplayInfo {
                                name: Some(name),
                                width,
                                height,
                                refresh_rate_hz: None,
                                orientation: None,
                            });
                        }
                    }
                }
            }
        }
    }

    displays
}

#[cfg(target_os = "linux")]
fn collect_linux_os(_system: &mut System) -> OsInfo {
    let name = System::name();
    let version = System::os_version();
    let distribution_id = System::distribution_id();
    let long_version = System::long_os_version();

    let edition = if let Some(long_ver) = long_version {
        Some(long_ver)
    } else if !distribution_id.is_empty() {
        let ver = version.as_ref().map(|s| s.as_str()).unwrap_or_default();
        Some(format!("{} {}", distribution_id, ver).trim().to_string())
    } else {
        version.clone()
    };

    let version_str = version.as_ref().map(|s| s.as_str()).unwrap_or_default();

    let (clean_name, clean_version, _clean_edition) = if distribution_id == "linuxmint" {
        ("Linux Mint".to_string(), version_str.to_string(), None)
    } else if distribution_id == "ubuntu" {
        ("Ubuntu".to_string(), version_str.to_string(), None)
    } else if distribution_id == "debian" {
        ("Debian".to_string(), version_str.to_string(), None)
    } else if distribution_id == "fedora" {
        ("Fedora Linux".to_string(), version_str.to_string(), None)
    } else if distribution_id == "arch" || distribution_id == "archarm" {
        ("Arch Linux".to_string(), version_str.to_string(), None)
    } else if !distribution_id.is_empty() && distribution_id != "linux" {
        (
            capitalize_first(&distribution_id),
            version_str.to_string(),
            None,
        )
    } else {
        (
            name.unwrap_or_else(|| "Linux".to_string()),
            version_str.to_string(),
            edition,
        )
    };

    OsInfo {
        name: Some(clean_name),
        version: Some(clean_version),
        build: None,
        architecture: System::cpu_arch(),
        install_date: None,
        last_boot_time: None,
        kernel_version: System::kernel_version(),
        hostname: System::host_name(),
        status: CollectionStatus::Available,
        error: None,
    }
}

#[cfg(target_os = "linux")]
fn capitalize_first(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        None => String::new(),
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
    }
}

#[cfg(target_os = "linux")]
fn collect_linux_storage() -> Vec<StorageInfo> {
    let mut result = Vec::new();

    if let Ok(output) = Command::new("lsblk")
        .args([
            "-J",
            "-o",
            "NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT,MODEL,TRAN,ROTA",
        ])
        .output()
    {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            if let Ok(parsed) = parse_lsblk_json_for_storage(&content) {
                result.extend(parsed);
            }
        }
    }

    if result.is_empty() {
        // Fallback to sysinfo Disks
        let mut disks = Disks::new();
        disks.refresh_list();
        for disk in disks.list() {
            let name = disk.name().to_string_lossy().to_string();
            if name.starts_with("/dev/loop") {
                continue;
            }
            let total_bytes = disk.total_space();
            let available_bytes = disk.available_space();
            let used_bytes = total_bytes.saturating_sub(available_bytes);
            if total_bytes == 0 {
                continue;
            }
            result.push(StorageInfo {
                drive: name,
                volume_name: None,
                file_system: Some(disk.file_system().to_string_lossy().to_string()),
                total_bytes: Some(total_bytes),
                used_bytes: Some(used_bytes),
                free_bytes: Some(available_bytes),
                status: CollectionStatus::Available,
                error: None,
            });
        }
    }

    result
}

#[cfg(target_os = "linux")]
fn parse_lsblk_json_for_storage(
    json_str: &str,
) -> Result<Vec<StorageInfo>, Box<dyn std::error::Error>> {
    use serde_json::Value;

    let value: Value = serde_json::from_str(json_str)?;
    let blockdevices = value["blockdevices"]
        .as_array()
        .ok_or("No blockdevices array")?;

    let mut disks = Vec::new();

    for device in blockdevices {
        let dtype = device["type"].as_str().unwrap_or("");
        if dtype != "disk" {
            continue;
        }
        let name = device["name"].as_str().unwrap_or("").to_string();
        if name.starts_with("loop") {
            continue;
        }
        let size_str = device["size"].as_str().unwrap_or("0B");
        let total_bytes = parse_size_to_bytes(size_str);
        if total_bytes == 0 {
            continue;
        }

        let model = device["model"]
            .as_str()
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(String::from);

        // Sum up partition sizes for used/free
        let mut total_part_size: u64 = 0;
        let mut total_part_available: u64 = 0;
        let mut has_partition_data = false;
        let mut file_system = None;

        if let Some(children) = device["children"].as_array() {
            for child in children {
                if child["type"].as_str() == Some("part") {
                    let part_size_str = child["size"].as_str().unwrap_or("0B");
                    let part_total = parse_size_to_bytes(part_size_str);
                    total_part_size += part_total;

                    let part_fstype = child["fstype"]
                        .as_str()
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                        .map(String::from);
                    if file_system.is_none() {
                        file_system = part_fstype;
                    }

                    let part_mountpoint = child["mountpoint"]
                        .as_str()
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty());

                    if let Some(mount) = &part_mountpoint {
                        if let Some((avail, used)) = get_disk_usage(mount) {
                            total_part_available += avail;
                            total_part_size = total_part_size.max(used + avail);
                            has_partition_data = true;
                        }
                    }
                }
            }
        }

        let (used_bytes, free_bytes) = if has_partition_data {
            let used = total_part_size.saturating_sub(total_part_available);
            (Some(used), Some(total_part_available))
        } else {
            (None, None)
        };

        disks.push(StorageInfo {
            drive: format!("/dev/{}", name),
            volume_name: model,
            file_system,
            total_bytes: Some(total_bytes),
            used_bytes,
            free_bytes,
            status: CollectionStatus::Available,
            error: None,
        });
    }

    Ok(disks)
}

fn parse_size_to_bytes(size_str: &str) -> u64 {
    let size_str = size_str.trim();
    if size_str.is_empty() || size_str == "0B" || size_str == "0" {
        return 0;
    }

    // Find where the numeric part ends (digits, decimal point, minus sign)
    let num_end = size_str
        .chars()
        .position(|c| !c.is_ascii_digit() && c != '.' && c != '-')
        .unwrap_or(size_str.len());
    let num_part = &size_str[..num_end];
    let unit_part = &size_str[num_end..];

    let number: f64 = num_part.parse().unwrap_or(0.0);
    if number < 0.0 {
        return 0;
    }
    let multiplier = match unit_part.to_uppercase().as_str() {
        "" | "B" => 1.0,
        "K" | "KB" => 1_000.0,
        "KI" | "KIB" => 1_024.0,
        "M" | "MB" => 1_000_000.0,
        "MI" | "MIB" => 1_048_576.0,
        "G" | "GB" => 1_000_000_000.0,
        "GI" | "GIB" => 1_073_741_824.0,
        "T" | "TB" => 1_000_000_000_000.0,
        "TI" | "TIB" => 1_099_511_627_776.0,
        _ => 0.0,
    };
    (number * multiplier) as u64
}

#[cfg(target_os = "linux")]
fn get_disk_usage(mount_point: &str) -> Option<(u64, u64)> {
    if let Ok(output) = Command::new("df")
        .args(["--output=avail,used", "-B1", mount_point])
        .output()
    {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            let lines: Vec<&str> = content.lines().collect();
            if lines.len() >= 2 {
                let parts: Vec<&str> = lines[1].split_whitespace().collect();
                if parts.len() >= 2 {
                    let available = parts[0].parse::<u64>().ok()?;
                    let used = parts[1].parse::<u64>().ok()?;
                    return Some((available, used));
                }
            }
        }
    }
    None
}

// ============================================================================
// Windows Implementations
// ============================================================================

#[cfg(target_os = "windows")]
fn collect_system_info_windows() -> SystemInfo {
    let cpu = collect_windows_cpu();
    let gpus = collect_windows_gpus();
    let displays = collect_windows_displays();
    let operating_system = collect_windows_os();
    let storage = collect_windows_storage();

    let mut system = System::new();
    system.refresh_memory();
    let memory = MemoryInfo {
        total_bytes: Some(system.total_memory()),
        available_bytes: Some(system.available_memory()),
        used_bytes: Some(system.used_memory()),
        usage_percent: Some(
            usage_percent(system.used_memory(), system.total_memory()).unwrap_or_default(),
        ),
    };

    SystemInfo {
        cpu,
        gpus,
        displays,
        operating_system,
        storage,
        memory,
    }
}

// ----- CPU -----

#[cfg(target_os = "windows")]
fn collect_windows_cpu() -> CpuInfo {
    let _com = match ComContext::new() {
        Ok(c) => c,
        Err(code) => {
            return CpuInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeEx failed: 0x{:08X}", code)),
                ..Default::default()
            };
        }
    };

    let hr = unsafe {
        CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        )
    };
    if let Err(e) = hr {
        let code = e.code().0 as u32;
        if code != RPC_E_TOO_LATE.0 as u32 {
            return CpuInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeSecurity failed: 0x{:08X}", code)),
                ..Default::default()
            };
        }
        // RPC_E_TOO_LATE means COM security was already initialized (e.g. by the Tauri
        // runtime or another collector), which is fine - we can still use WMI.
    }

    let locator: IWbemLocator = match unsafe {
        CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        )
    } {
        Ok(l) => l,
        Err(e) => {
            return CpuInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoCreateInstance WbemLocator failed: {:?}", e)),
                ..Default::default()
            };
        }
    };

    let services: IWbemServices = match unsafe {
        // ConnectServer is unsafe because it takes raw pointers and BSTR
        // parameters. All arguments here are owned BSTR values with valid
        // lifetimes for the duration of the call, and None for the context
        // pointer means no additional context is needed.
        locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        )
    } {
        Ok(s) => s,
        Err(e) => {
            return CpuInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("ConnectServer failed: {:?}", e)),
                ..Default::default()
            };
        }
    };

    let _ = unsafe {
        CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        )
    };

    let query = BSTR::from(
        "SELECT Name, Manufacturer, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed, CurrentClockSpeed FROM Win32_Processor",
    );
    let enumerator: IEnumWbemClassObject = match unsafe {
        services.ExecQuery(
            &BSTR::from("WQL"),
            &query,
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None::<&IWbemContext>,
        )
    } {
        Ok(e) => e,
        Err(e) => {
            return CpuInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("ExecQuery failed: {:?}", e)),
                ..Default::default()
            };
        }
    };

    let mut cpu_name = String::new();
    let mut cpu_manufacturer = String::new();
    let mut physical_cores: Option<u32> = None;
    let mut logical_processors: Option<u32> = None;
    let mut max_clock_speed_mhz: Option<u64> = None;
    let mut current_clock_speed_mhz: Option<u64> = None;

    let mut returned: u32 = 0;
    loop {
        let mut objects: [Option<IWbemClassObject>; 1] = [None];
        let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
        if hr.0 < 0 || returned == 0 {
            break;
        }

        if let Some(object) = objects[0].as_mut() {
            // Name
            let mut name_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
            if hr.is_ok() {
                let name = variant_to_string(&name_var);
                if !name.is_empty() && cpu_name.is_empty() {
                    cpu_name = name;
                }
            }

            // Manufacturer
            let mut manuf_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
            if hr.is_ok() {
                let manufacturer = variant_to_string(&manuf_var);
                if !manufacturer.is_empty() && cpu_manufacturer.is_empty() {
                    cpu_manufacturer = manufacturer;
                }
            }

            // NumberOfCores
            let mut cores_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("NumberOfCores"), 0, &mut cores_var, None, None) };
            if hr.is_ok() && physical_cores.is_none() {
                let cores = variant_to_u32(&cores_var);
                if cores > 0 {
                    physical_cores = Some(cores);
                }
            }

            // NumberOfLogicalProcessors
            let mut logical_var: VARIANT = VARIANT::default();
            let hr = unsafe {
                object.Get(
                    &BSTR::from("NumberOfLogicalProcessors"),
                    0,
                    &mut logical_var,
                    None,
                    None,
                )
            };
            if hr.is_ok() && logical_processors.is_none() {
                let logical = variant_to_u32(&logical_var);
                if logical > 0 {
                    logical_processors = Some(logical);
                }
            }

            // MaxClockSpeed
            let mut max_freq_var: VARIANT = VARIANT::default();
            let hr = unsafe {
                object.Get(
                    &BSTR::from("MaxClockSpeed"),
                    0,
                    &mut max_freq_var,
                    None,
                    None,
                )
            };
            if hr.is_ok() && max_clock_speed_mhz.is_none() {
                let freq = variant_to_u32(&max_freq_var);
                if freq > 0 {
                    max_clock_speed_mhz = Some(freq as u64);
                }
            }

            // CurrentClockSpeed
            let mut curr_freq_var: VARIANT = VARIANT::default();
            let hr = unsafe {
                object.Get(
                    &BSTR::from("CurrentClockSpeed"),
                    0,
                    &mut curr_freq_var,
                    None,
                    None,
                )
            };
            if hr.is_ok() && current_clock_speed_mhz.is_none() {
                let freq = variant_to_u32(&curr_freq_var);
                if freq > 0 {
                    current_clock_speed_mhz = Some(freq as u64);
                }
            }
        }
    }

    // Clean up COM objects before CoUninitialize
    drop(enumerator);
    drop(services);
    drop(locator);

    let has_name = !cpu_name.is_empty();
    let status = if has_name {
        CollectionStatus::Available
    } else {
        CollectionStatus::Unavailable
    };

    CpuInfo {
        name: if cpu_name.is_empty() {
            None
        } else {
            Some(cpu_name)
        },
        manufacturer: if cpu_manufacturer.is_empty() {
            None
        } else {
            Some(cpu_manufacturer)
        },
        physical_cores,
        logical_processors,
        max_clock_speed_mhz,
        current_clock_speed_mhz,
        status,
        error: if !has_name {
            Some("No CPU information found via WMI".to_string())
        } else {
            None
        },
    }
}

// ----- GPU -----

#[cfg(target_os = "windows")]
fn collect_windows_gpus() -> Vec<GpuInfo> {
    let _com = match ComContext::new() {
        Ok(c) => c,
        Err(code) => {
            return vec![GpuInfo {
                name: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeEx failed: 0x{:08X}", code)),
                ..Default::default()
            }];
        }
    };

    let hr = unsafe {
        CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        )
    };
    if let Err(e) = hr {
        let code = e.code().0 as u32;
        if code != RPC_E_TOO_LATE.0 as u32 {
            return vec![GpuInfo {
                name: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeSecurity failed: 0x{:08X}", code)),
                manufacturer: None,
                dedicated_memory_bytes: None,
                driver_version: None,
                driver_date: None,
                resolution: None,
            }];
        }
        // RPC_E_TOO_LATE means COM security was already initialized, which is fine.
    }

    let locator: IWbemLocator = match unsafe {
        CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        )
    } {
        Ok(l) => l,
        Err(e) => {
            return vec![GpuInfo {
                name: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoCreateInstance WbemLocator failed: {:?}", e)),
                manufacturer: None,
                dedicated_memory_bytes: None,
                driver_version: None,
                driver_date: None,
                resolution: None,
            }];
        }
    };

    let services: IWbemServices = match unsafe {
        // ConnectServer is unsafe because it takes raw pointers and BSTR
        // parameters. All arguments here are owned BSTR values with valid
        // lifetimes for the duration of the call, and None for the context
        // pointer means no additional context is needed.
        locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        )
    } {
        Ok(s) => s,
        Err(e) => {
            return vec![GpuInfo {
                name: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("ConnectServer failed: {:?}", e)),
                manufacturer: None,
                dedicated_memory_bytes: None,
                driver_version: None,
                driver_date: None,
                resolution: None,
            }];
        }
    };

    let _ = unsafe {
        CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        )
    };

    let query = BSTR::from(
        "SELECT Name, AdapterCompatibility, AdapterRAM, DriverVersion, DriverDate, CurrentHorizontalResolution, CurrentVerticalResolution FROM Win32_VideoController",
    );
    let enumerator: IEnumWbemClassObject = match unsafe {
        services.ExecQuery(
            &BSTR::from("WQL"),
            &query,
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None::<&IWbemContext>,
        )
    } {
        Ok(e) => e,
        Err(e) => {
            return vec![GpuInfo {
                name: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("ExecQuery failed: {:?}", e)),
                manufacturer: None,
                dedicated_memory_bytes: None,
                driver_version: None,
                driver_date: None,
                resolution: None,
            }];
        }
    };

    let mut adapters = Vec::new();
    let mut returned: u32 = 0;
    loop {
        let mut objects: [Option<IWbemClassObject>; 1] = [None];
        let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
        if hr.0 < 0 || returned == 0 {
            break;
        }

        if let Some(object) = objects[0].as_mut() {
            let mut name_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
            if hr.is_err() {
                continue;
            }
            let name = variant_to_string(&name_var);
            if name.is_empty() {
                continue;
            }

            let mut manufacturer_var: VARIANT = VARIANT::default();
            let hr = unsafe {
                object.Get(
                    &BSTR::from("AdapterCompatibility"),
                    0,
                    &mut manufacturer_var,
                    None,
                    None,
                )
            };
            let manufacturer = if hr.is_ok() {
                let m = variant_to_string(&manufacturer_var);
                if m.is_empty() {
                    None
                } else {
                    Some(m)
                }
            } else {
                None
            };

            let mut ram_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("AdapterRAM"), 0, &mut ram_var, None, None) };
            let dedicated_memory_bytes = if hr.is_ok() {
                let ram = variant_to_u64(&ram_var);
                if ram > 0 {
                    Some(ram)
                } else {
                    None
                }
            } else {
                None
            };

            let mut driver_ver_var: VARIANT = VARIANT::default();
            let hr = unsafe {
                object.Get(
                    &BSTR::from("DriverVersion"),
                    0,
                    &mut driver_ver_var,
                    None,
                    None,
                )
            };
            let driver_version = if hr.is_ok() {
                let dv = variant_to_string(&driver_ver_var);
                if dv.is_empty() {
                    None
                } else {
                    Some(dv)
                }
            } else {
                None
            };

            let mut driver_date_var: VARIANT = VARIANT::default();
            let hr = unsafe {
                object.Get(
                    &BSTR::from("DriverDate"),
                    0,
                    &mut driver_date_var,
                    None,
                    None,
                )
            };
            let driver_date = if hr.is_ok() {
                let dd = variant_to_string(&driver_date_var);
                if dd.is_empty() {
                    None
                } else {
                    Some(wmi_date_to_string(&dd))
                }
            } else {
                None
            };

            let mut width_var: VARIANT = VARIANT::default();
            let mut height_var: VARIANT = VARIANT::default();
            let hr = unsafe {
                object.Get(
                    &BSTR::from("CurrentHorizontalResolution"),
                    0,
                    &mut width_var,
                    None,
                    None,
                )
            };
            let hr2 = unsafe {
                object.Get(
                    &BSTR::from("CurrentVerticalResolution"),
                    0,
                    &mut height_var,
                    None,
                    None,
                )
            };
            let resolution = if hr.is_ok() && hr2.is_ok() {
                let w = variant_to_u32(&width_var);
                let h = variant_to_u32(&height_var);
                if w > 0 && h > 0 {
                    Some(format!("{}x{}", w, h))
                } else {
                    None
                }
            } else {
                None
            };

            adapters.push(GpuInfo {
                name,
                manufacturer,
                dedicated_memory_bytes,
                driver_version,
                driver_date,
                resolution,
                status: CollectionStatus::Available,
                error: None,
            });
        }
    }

    drop(enumerator);
    drop(services);
    drop(locator);

    if adapters.is_empty() {
        vec![GpuInfo {
            name: "No GPU detected".to_string(),
            ..Default::default()
        }]
    } else {
        adapters
    }
}

// ----- Display -----

#[cfg(target_os = "windows")]
fn collect_windows_displays() -> Vec<DisplayInfo> {
    use windows::Win32::Graphics::Gdi::*;

    let mut displays = Vec::new();

    unsafe {
        let mut device_index: u32 = 0;
        loop {
            let mut display_device: DISPLAY_DEVICEW = std::mem::zeroed();
            display_device.cb = std::mem::size_of::<DISPLAY_DEVICEW>() as u32;

            let result = EnumDisplayDevicesW(None, device_index, &mut display_device, 0);

            if !result.as_bool() {
                break;
            }

            // Only include active display devices
            if display_device.StateFlags.contains(DISPLAY_DEVICE_ACTIVE) {
                let name = wide_string_to_string(&display_device.DeviceString);
                let name = if name.is_empty() {
                    wide_string_to_string(&display_device.DeviceName)
                } else {
                    name
                };

                // Get current display settings for this device
                let mut dev_mode: DEVMODEW = std::mem::zeroed();
                dev_mode.dmSize = std::mem::size_of::<DEVMODEW>() as u16;

                let device_name_wide: Vec<u16> =
                    display_device.DeviceName.iter().copied().collect();

                let settings_result = EnumDisplaySettingsW(
                    PCWSTR::from_raw(device_name_wide.as_ptr()),
                    ENUM_CURRENT_SETTINGS,
                    &mut dev_mode,
                );

                let (width, height, refresh_rate, orientation) = if settings_result.as_bool() {
                    (
                        Some(dev_mode.dmPelsWidth),
                        Some(dev_mode.dmPelsHeight),
                        if dev_mode.dmDisplayFrequency > 0 {
                            Some(dev_mode.dmDisplayFrequency)
                        } else {
                            None
                        },
                        Some(orientation_to_string(
                            dev_mode.Anonymous1.Anonymous2.dmDisplayOrientation.0,
                        )),
                    )
                } else {
                    (None, None, None, None)
                };

                displays.push(DisplayInfo {
                    name: if name.is_empty() { None } else { Some(name) },
                    width,
                    height,
                    refresh_rate_hz: refresh_rate,
                    orientation,
                });
            }

            device_index += 1;
        }
    }

    if displays.is_empty() {
        vec![DisplayInfo {
            name: None,
            width: None,
            height: None,
            refresh_rate_hz: None,
            orientation: None,
        }]
    } else {
        displays
    }
}

#[cfg(target_os = "windows")]
fn orientation_to_string(orientation: u32) -> String {
    match orientation {
        0 => "Normal".to_string(),
        1 => "90 degrees".to_string(),
        2 => "180 degrees".to_string(),
        3 => "270 degrees".to_string(),
        _ => format!("Unknown ({})", orientation),
    }
}

#[cfg(target_os = "windows")]
fn wide_string_to_string(wide: &[u16]) -> String {
    let len = wide.iter().position(|&c| c == 0).unwrap_or(wide.len());
    String::from_utf16_lossy(&wide[..len])
}

// ----- Operating System -----

#[cfg(target_os = "windows")]
fn collect_windows_os() -> OsInfo {
    let _com = match ComContext::new() {
        Ok(c) => c,
        Err(code) => {
            return OsInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeEx failed: 0x{:08X}", code)),
                ..Default::default()
            };
        }
    };

    let hr = unsafe {
        CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        )
    };
    if let Err(e) = hr {
        let code = e.code().0 as u32;
        if code != RPC_E_TOO_LATE.0 as u32 {
            return OsInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeSecurity failed: 0x{:08X}", code)),
                ..Default::default()
            };
        }
        // RPC_E_TOO_LATE means COM security was already initialized, which is fine.
    }

    let locator: IWbemLocator = match unsafe {
        CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        )
    } {
        Ok(l) => l,
        Err(e) => {
            return OsInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoCreateInstance WbemLocator failed: {:?}", e)),
                ..Default::default()
            };
        }
    };

    let services: IWbemServices = match unsafe {
        // ConnectServer is unsafe because it takes raw pointers and BSTR
        // parameters. All arguments here are owned BSTR values with valid
        // lifetimes for the duration of the call, and None for the context
        // pointer means no additional context is needed.
        locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        )
    } {
        Ok(s) => s,
        Err(e) => {
            return OsInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("ConnectServer failed: {:?}", e)),
                ..Default::default()
            };
        }
    };

    let _ = unsafe {
        CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        )
    };

    let query = BSTR::from(
        "SELECT Caption, Version, BuildNumber, OSArchitecture, InstallDate, LastBootUpTime FROM Win32_OperatingSystem",
    );
    let enumerator: IEnumWbemClassObject = match unsafe {
        services.ExecQuery(
            &BSTR::from("WQL"),
            &query,
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None::<&IWbemContext>,
        )
    } {
        Ok(e) => e,
        Err(e) => {
            return OsInfo {
                status: CollectionStatus::Unavailable,
                error: Some(format!("ExecQuery failed: {:?}", e)),
                ..Default::default()
            };
        }
    };

    let mut name = None;
    let mut version = None;
    let mut build = None;
    let mut architecture = None;
    let mut install_date = None;
    let mut last_boot_time = None;

    let mut returned: u32 = 0;
    loop {
        let mut objects: [Option<IWbemClassObject>; 1] = [None];
        let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
        if hr.0 < 0 || returned == 0 {
            break;
        }

        if let Some(object) = objects[0].as_mut() {
            // Caption
            let mut caption_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
            if hr.is_ok() {
                let caption = variant_to_string(&caption_var);
                if !caption.is_empty() {
                    name = Some(caption);
                }
            }

            // Version
            let mut version_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
            if hr.is_ok() {
                let ver = variant_to_string(&version_var);
                if !ver.is_empty() {
                    version = Some(ver);
                }
            }

            // BuildNumber
            let mut build_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
            if hr.is_ok() {
                let bld = variant_to_string(&build_var);
                if !bld.is_empty() {
                    build = Some(bld);
                }
            }

            // OSArchitecture
            let mut arch_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("OSArchitecture"), 0, &mut arch_var, None, None) };
            if hr.is_ok() {
                let arch = variant_to_string(&arch_var);
                if !arch.is_empty() {
                    architecture = Some(arch);
                }
            }

            // InstallDate
            let mut install_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("InstallDate"), 0, &mut install_var, None, None) };
            if hr.is_ok() {
                let id = variant_to_string(&install_var);
                if !id.is_empty() {
                    install_date = Some(wmi_date_to_string(&id));
                }
            }

            // LastBootUpTime
            let mut boot_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("LastBootUpTime"), 0, &mut boot_var, None, None) };
            if hr.is_ok() {
                let bt = variant_to_string(&boot_var);
                if !bt.is_empty() {
                    last_boot_time = Some(wmi_date_to_string(&bt));
                }
            }
        }
    }

    drop(enumerator);
    drop(services);
    drop(locator);

    let has_name = name.is_some();
    OsInfo {
        name: name.or_else(|| System::name()),
        version: version.or_else(|| System::os_version()),
        build,
        architecture,
        install_date,
        last_boot_time,
        kernel_version: System::kernel_version(),
        hostname: System::host_name(),
        status: if has_name {
            CollectionStatus::Available
        } else {
            CollectionStatus::Unavailable
        },
        error: if !has_name {
            Some("No OS information found via WMI".to_string())
        } else {
            None
        },
    }
}

// ----- Storage -----

#[cfg(target_os = "windows")]
fn collect_windows_storage() -> Vec<StorageInfo> {
    let _com = match ComContext::new() {
        Ok(c) => c,
        Err(code) => {
            return vec![StorageInfo {
                drive: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeEx failed: 0x{:08X}", code)),
                volume_name: None,
                file_system: None,
                total_bytes: None,
                used_bytes: None,
                free_bytes: None,
            }];
        }
    };

    let hr = unsafe {
        CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        )
    };
    if let Err(e) = hr {
        let code = e.code().0 as u32;
        if code != RPC_E_TOO_LATE.0 as u32 {
            return vec![StorageInfo {
                drive: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoInitializeSecurity failed: 0x{:08X}", code)),
                volume_name: None,
                file_system: None,
                total_bytes: None,
                used_bytes: None,
                free_bytes: None,
            }];
        }
        // RPC_E_TOO_LATE means COM security was already initialized, which is fine.
    }

    let locator: IWbemLocator = match unsafe {
        CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        )
    } {
        Ok(l) => l,
        Err(e) => {
            return vec![StorageInfo {
                drive: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("CoCreateInstance WbemLocator failed: {:?}", e)),
                volume_name: None,
                file_system: None,
                total_bytes: None,
                used_bytes: None,
                free_bytes: None,
            }];
        }
    };

    let services: IWbemServices = match unsafe {
        // ConnectServer is unsafe because it takes raw pointers and BSTR
        // parameters. All arguments here are owned BSTR values with valid
        // lifetimes for the duration of the call, and None for the context
        // pointer means no additional context is needed.
        locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        )
    } {
        Ok(s) => s,
        Err(e) => {
            return vec![StorageInfo {
                drive: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("ConnectServer failed: {:?}", e)),
                volume_name: None,
                file_system: None,
                total_bytes: None,
                used_bytes: None,
                free_bytes: None,
            }];
        }
    };

    let _ = unsafe {
        CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        )
    };

    // Query logical disks with DriveType = 3 (local fixed disk)
    let query = BSTR::from(
        "SELECT DeviceID, VolumeName, FileSystem, Size, FreeSpace FROM Win32_LogicalDisk WHERE DriveType = 3",
    );
    let enumerator: IEnumWbemClassObject = match unsafe {
        services.ExecQuery(
            &BSTR::from("WQL"),
            &query,
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None::<&IWbemContext>,
        )
    } {
        Ok(e) => e,
        Err(e) => {
            return vec![StorageInfo {
                drive: "Unknown".to_string(),
                status: CollectionStatus::Unavailable,
                error: Some(format!("ExecQuery failed: {:?}", e)),
                volume_name: None,
                file_system: None,
                total_bytes: None,
                used_bytes: None,
                free_bytes: None,
            }];
        }
    };

    let mut drives = Vec::new();
    let mut returned: u32 = 0;
    loop {
        let mut objects: [Option<IWbemClassObject>; 1] = [None];
        let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
        if hr.0 < 0 || returned == 0 {
            break;
        }

        if let Some(object) = objects[0].as_mut() {
            // DeviceID
            let mut device_id_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
            let drive = if hr.is_ok() {
                let d = variant_to_string(&device_id_var);
                if d.is_empty() {
                    "Unknown".to_string()
                } else {
                    d
                }
            } else {
                "Unknown".to_string()
            };

            // VolumeName
            let mut volume_var: VARIANT = VARIANT::default();
            let hr =
                unsafe { object.Get(&BSTR::from("VolumeName"), 0, &mut volume_var, None, None) };
            let volume_name = if hr.is_ok() {
                let v = variant_to_string(&volume_var);
                if v.is_empty() {
                    None
                } else {
                    Some(v)
                }
            } else {
                None
            };

            // FileSystem
            let mut fs_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("FileSystem"), 0, &mut fs_var, None, None) };
            let file_system = if hr.is_ok() {
                let f = variant_to_string(&fs_var);
                if f.is_empty() {
                    None
                } else {
                    Some(f)
                }
            } else {
                None
            };

            // Size
            let mut size_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
            let total_bytes = if hr.is_ok() {
                let s = variant_to_u64(&size_var);
                if s > 0 {
                    Some(s)
                } else {
                    None
                }
            } else {
                None
            };

            // FreeSpace
            let mut free_var: VARIANT = VARIANT::default();
            let hr = unsafe { object.Get(&BSTR::from("FreeSpace"), 0, &mut free_var, None, None) };
            let free_bytes = if hr.is_ok() {
                let f = variant_to_u64(&free_var);
                if f > 0 {
                    Some(f)
                } else {
                    None
                }
            } else {
                None
            };

            // Calculate used = total - free
            let used_bytes = match (total_bytes, free_bytes) {
                (Some(t), Some(f)) if f <= t => Some(t - f),
                _ => None,
            };

            drives.push(StorageInfo {
                drive,
                volume_name,
                file_system,
                total_bytes,
                used_bytes,
                free_bytes,
                status: CollectionStatus::Available,
                error: None,
            });
        }
    }

    drop(enumerator);
    drop(services);
    drop(locator);

    if drives.is_empty() {
        vec![StorageInfo {
            drive: "No drives found".to_string(),
            ..Default::default()
        }]
    } else {
        drives
    }
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_usage_percent() {
        assert_eq!(usage_percent(0, 0), None);
        assert_eq!(usage_percent(500, 1000), Some(50.0));
        assert_eq!(usage_percent(1000, 1000), Some(100.0));
        assert_eq!(usage_percent(0, 1000), Some(0.0));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_wmi_date_to_string() {
        assert_eq!(
            wmi_date_to_string("20240115123000.000000-420"),
            "2024-01-15 12:30:00"
        );
        assert_eq!(
            wmi_date_to_string("20241231235959.000000+000"),
            "2024-12-31 23:59:59"
        );
        // Short string returned as-is
        assert_eq!(wmi_date_to_string("short"), "short");
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_orientation_to_string() {
        assert_eq!(orientation_to_string(0), "Normal");
        assert_eq!(orientation_to_string(1), "90 degrees");
        assert_eq!(orientation_to_string(2), "180 degrees");
        assert_eq!(orientation_to_string(3), "270 degrees");
        assert_eq!(orientation_to_string(99), "Unknown (99)");
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_wide_string_to_string() {
        let wide: Vec<u16> = vec![72, 101, 108, 108, 111, 0];
        assert_eq!(wide_string_to_string(&wide), "Hello");
        let wide_no_null: Vec<u16> = vec![87, 111, 114, 108, 100];
        assert_eq!(wide_string_to_string(&wide_no_null), "World");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_parse_proc_cpuinfo() {
        let (vendor, model) = parse_proc_cpuinfo();
        // On a real system these should be Some, but in test env may vary
        // Just verify the function doesn't panic
        let _ = vendor;
        let _ = model;
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_collect_linux_os() {
        let mut system = System::new();
        let os = collect_linux_os(&mut system);
        assert!(os.status == CollectionStatus::Available);
        assert!(os.name.is_some());
        assert!(os.version.is_some());
    }

    #[test]
    fn test_cpu_info_default() {
        let cpu = CpuInfo::default();
        assert_eq!(cpu.status, CollectionStatus::Unavailable);
        assert!(cpu.name.is_none());
        assert!(cpu.error.is_none());
    }

    #[test]
    fn test_os_info_default() {
        let os = OsInfo::default();
        assert_eq!(os.status, CollectionStatus::Unavailable);
        assert!(os.name.is_none());
    }

    #[test]
    fn test_collection_status_serialization() {
        let json = serde_json::to_string(&CollectionStatus::Available).unwrap();
        assert_eq!(json, "\"available\"");
        let json = serde_json::to_string(&CollectionStatus::Partial).unwrap();
        assert_eq!(json, "\"partial\"");
        let json = serde_json::to_string(&CollectionStatus::Unavailable).unwrap();
        assert_eq!(json, "\"unavailable\"");
    }

    #[test]
    fn test_gpu_info_default() {
        let gpu = GpuInfo::default();
        assert_eq!(gpu.name, "");
        assert_eq!(gpu.status, CollectionStatus::Unavailable);
        assert!(gpu.manufacturer.is_none());
        assert!(gpu.dedicated_memory_bytes.is_none());
        assert!(gpu.driver_version.is_none());
        assert!(gpu.driver_date.is_none());
        assert!(gpu.resolution.is_none());
        assert!(gpu.error.is_none());
    }

    #[test]
    fn test_display_info_default() {
        let display = DisplayInfo::default();
        assert!(display.name.is_none());
        assert!(display.width.is_none());
        assert!(display.height.is_none());
        assert!(display.refresh_rate_hz.is_none());
        assert!(display.orientation.is_none());
    }

    #[test]
    fn test_storage_info_default() {
        let storage = StorageInfo::default();
        assert_eq!(storage.drive, "");
        assert_eq!(storage.status, CollectionStatus::Unavailable);
        assert!(storage.volume_name.is_none());
        assert!(storage.file_system.is_none());
        assert!(storage.total_bytes.is_none());
        assert!(storage.used_bytes.is_none());
        assert!(storage.free_bytes.is_none());
        assert!(storage.error.is_none());
    }

    #[test]
    fn test_memory_info_default() {
        let memory = MemoryInfo::default();
        assert!(memory.total_bytes.is_none());
        assert!(memory.available_bytes.is_none());
        assert!(memory.used_bytes.is_none());
        assert!(memory.usage_percent.is_none());
    }

    #[test]
    fn test_usage_percent_large_values() {
        // Test with values near JavaScript safe integer limit (2^53 - 1 ≈ 9 × 10^15)
        let total: u64 = 9_000_000_000_000_000;
        let used: u64 = 4_500_000_000_000_000;
        assert_eq!(usage_percent(used, total), Some(50.0));
    }

    #[test]
    fn test_system_info_serialization_roundtrip() {
        let system_info = SystemInfo {
            cpu: CpuInfo {
                name: Some("Intel Core i7".to_string()),
                manufacturer: Some("Intel".to_string()),
                physical_cores: Some(8),
                logical_processors: Some(16),
                max_clock_speed_mhz: Some(4700),
                current_clock_speed_mhz: Some(3200),
                status: CollectionStatus::Available,
                error: None,
            },
            gpus: vec![GpuInfo {
                name: "NVIDIA RTX 3080".to_string(),
                manufacturer: Some("NVIDIA".to_string()),
                dedicated_memory_bytes: Some(10_737_418_240), // 10 GB
                driver_version: Some("525.85.05".to_string()),
                driver_date: Some("2024-01-15 12:30:00".to_string()),
                resolution: Some("3840x2160".to_string()),
                status: CollectionStatus::Available,
                error: None,
            }],
            displays: vec![DisplayInfo {
                name: Some("Monitor 1".to_string()),
                width: Some(3840),
                height: Some(2160),
                refresh_rate_hz: Some(144),
                orientation: Some("Normal".to_string()),
            }],
            operating_system: OsInfo {
                name: Some("Windows 11 Pro".to_string()),
                version: Some("10.0.22631".to_string()),
                build: Some("22631".to_string()),
                architecture: Some("x64".to_string()),
                install_date: Some("2024-01-15 12:30:00".to_string()),
                last_boot_time: Some("2024-01-20 08:00:00".to_string()),
                kernel_version: Some("10.0.22631".to_string()),
                hostname: Some("DESKTOP-ABC123".to_string()),
                status: CollectionStatus::Available,
                error: None,
            },
            storage: vec![StorageInfo {
                drive: "C:".to_string(),
                volume_name: Some("Windows".to_string()),
                file_system: Some("NTFS".to_string()),
                total_bytes: Some(500_107_862_016),
                used_bytes: Some(200_000_000_000),
                free_bytes: Some(300_107_862_016),
                status: CollectionStatus::Available,
                error: None,
            }],
            memory: MemoryInfo {
                total_bytes: Some(17_179_869_184), // 16 GB
                available_bytes: Some(8_000_000_000),
                used_bytes: Some(9_000_000_000),
                usage_percent: Some(52.4),
            },
        };

        let json = serde_json::to_string(&system_info).unwrap();
        let deserialized: SystemInfo = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.cpu.name, system_info.cpu.name);
        assert_eq!(
            deserialized.cpu.physical_cores,
            system_info.cpu.physical_cores
        );
        assert_eq!(deserialized.gpus.len(), system_info.gpus.len());
        assert_eq!(deserialized.gpus[0].name, system_info.gpus[0].name);
        assert_eq!(
            deserialized.gpus[0].dedicated_memory_bytes,
            system_info.gpus[0].dedicated_memory_bytes
        );
        assert_eq!(deserialized.displays.len(), system_info.displays.len());
        assert_eq!(
            deserialized.displays[0].width,
            system_info.displays[0].width
        );
        assert_eq!(
            deserialized.operating_system.name,
            system_info.operating_system.name
        );
        assert_eq!(deserialized.storage.len(), system_info.storage.len());
        assert_eq!(
            deserialized.storage[0].total_bytes,
            system_info.storage[0].total_bytes
        );
        assert_eq!(
            deserialized.memory.total_bytes,
            system_info.memory.total_bytes
        );
    }

    #[test]
    fn test_parse_size_to_bytes() {
        // No suffix (bytes)
        assert_eq!(parse_size_to_bytes("100"), 100);
        assert_eq!(parse_size_to_bytes("0"), 0);
        assert_eq!(parse_size_to_bytes(""), 0);

        // Single-character suffixes
        assert_eq!(parse_size_to_bytes("1K"), 1_000);
        assert_eq!(parse_size_to_bytes("1M"), 1_000_000);
        assert_eq!(parse_size_to_bytes("1G"), 1_000_000_000);
        assert_eq!(parse_size_to_bytes("1T"), 1_000_000_000_000);

        // Two-character suffixes with B
        assert_eq!(parse_size_to_bytes("1KB"), 1_000);
        assert_eq!(parse_size_to_bytes("1MB"), 1_000_000);
        assert_eq!(parse_size_to_bytes("1GB"), 1_000_000_000);
        assert_eq!(parse_size_to_bytes("1TB"), 1_000_000_000_000);

        // Binary suffixes
        assert_eq!(parse_size_to_bytes("1KiB"), 1_024);
        assert_eq!(parse_size_to_bytes("1MiB"), 1_048_576);
        assert_eq!(parse_size_to_bytes("1GiB"), 1_073_741_824);
        assert_eq!(parse_size_to_bytes("1TiB"), 1_099_511_627_776);

        // Decimal values
        assert_eq!(parse_size_to_bytes("1.5K"), 1_500);
        assert_eq!(parse_size_to_bytes("1.5KB"), 1_500);
        assert_eq!(parse_size_to_bytes("1.5MiB"), 1_572_864);

        // Case insensitivity
        assert_eq!(parse_size_to_bytes("1kb"), 1_000);
        assert_eq!(parse_size_to_bytes("1MB"), 1_000_000);
        assert_eq!(parse_size_to_bytes("1gib"), 1_073_741_824);

        // Invalid input returns 0
        assert_eq!(parse_size_to_bytes("abc"), 0);
        assert_eq!(parse_size_to_bytes("0B"), 0);

        // Negative numbers return 0
        assert_eq!(parse_size_to_bytes("-5MB"), 0);
        assert_eq!(parse_size_to_bytes("-1G"), 0);

        // Malformed decimals return 0
        assert_eq!(parse_size_to_bytes("1.2.3"), 0);

        // Invalid numeric input returns 0
        assert_eq!(parse_size_to_bytes("notanumberKB"), 0);

        // Unknown suffix returns 0 (not 1x multiplier)
        assert_eq!(parse_size_to_bytes("12XYZ"), 0);
        assert_eq!(parse_size_to_bytes("1ZZ"), 0);

        // Overflow: extremely large value saturates at u64::MAX
        let huge: u64 = parse_size_to_bytes("99999999999999999999TB");
        assert!(huge > 0);
        assert!(huge <= u64::MAX);
    }
}
