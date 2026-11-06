use serde::Serialize;
use std::process::Command;
use sysinfo::{Disks, System};

#[derive(Debug, Clone, Serialize, Default)]
pub struct SystemInfo {
    pub os: OsInfo,
    pub processor: ProcessorInfo,
    pub memory: MemoryInfo,
    pub graphics: GraphicsInfo,
    pub storage: Vec<StorageInfo>,
    pub display: DisplayInfo,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct OsInfo {
    pub name: Option<String>,
    pub version: Option<String>,
    pub edition: Option<String>,
    pub architecture: Option<String>,
    pub kernel_version: Option<String>,
    pub hostname: Option<String>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct ProcessorInfo {
    pub manufacturer: Option<String>,
    pub model: Option<String>,
    pub physical_cores: Option<u32>,
    pub logical_cores: Option<u32>,
    pub frequency_hz: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct MemoryInfo {
    pub total_bytes: Option<u64>,
    pub available_bytes: Option<u64>,
    pub used_bytes: Option<u64>,
    pub usage_percent: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct GraphicsInfo {
    pub name: Option<String>,
    pub manufacturer: Option<String>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct StorageInfo {
    pub name: String,
    pub mount_point: String,
    pub total_bytes: Option<u64>,
    pub available_bytes: Option<u64>,
    pub used_bytes: Option<u64>,
    pub usage_percent: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct DisplayInfo {
    pub resolution: Option<String>,
    pub connected_displays: Option<u32>,
}

/// Collect the current hardware and software information for the Computer page.
///
/// Detection is performed through the cross-platform `sysinfo` library supplemented
/// with platform-specific commands. Fields that cannot be detected on a given
/// platform are left as `None` so callers can render graceful unavailable states.
pub fn collect_system_info() -> SystemInfo {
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

    let mut disks = Disks::new();
    disks.refresh_list();

    let mut storage = Vec::new();
    for disk in disks.list() {
        let name = disk.name().to_string_lossy().to_string();
        let mount_point = disk.mount_point().to_string_lossy().to_string();
        let total_bytes = disk.total_space();
        let available_bytes = disk.available_space();
        let used_bytes = total_bytes.saturating_sub(available_bytes);

        storage.push(StorageInfo {
            name,
            mount_point,
            total_bytes: Some(total_bytes),
            available_bytes: Some(available_bytes),
            used_bytes: Some(used_bytes),
            usage_percent: usage_percent(used_bytes, total_bytes),
        });
    }

    // Collect enhanced CPU info (platform-specific)
    let (cpu_manufacturer, cpu_model) = collect_cpu_info(&cpus, global_cpu);

    // Collect GPU info (platform-specific)
    let (gpu_name, gpu_manufacturer) = collect_gpu_info();

    // Collect display info (platform-specific)
    let (resolution, connected_displays) = collect_display_info();

    // Collect OS edition (platform-specific)
    let os_edition = collect_os_edition();

    SystemInfo {
        os: OsInfo {
            name: System::name(),
            version: System::os_version(),
            edition: os_edition,
            architecture: System::cpu_arch(),
            kernel_version: System::kernel_version(),
            hostname: System::host_name(),
        },
        processor: ProcessorInfo {
            manufacturer: cpu_manufacturer,
            model: cpu_model,
            physical_cores: physical_cores.map(|cores| cores as u32),
            logical_cores: Some(logical_cores),
            frequency_hz: Some(global_cpu.frequency()),
        },
        memory: MemoryInfo {
            total_bytes: Some(total_memory),
            available_bytes: Some(available_memory),
            used_bytes: Some(used_memory),
            usage_percent: Some(memory_usage_percent.unwrap_or_default()),
        },
        graphics: GraphicsInfo {
            name: gpu_name,
            manufacturer: gpu_manufacturer,
        },
        display: DisplayInfo {
            resolution,
            connected_displays,
        },
        storage,
    }
}

// ========== Platform-specific CPU detection ==========

#[cfg(target_os = "linux")]
fn collect_cpu_info(_cpus: &[sysinfo::Cpu], global_cpu: &sysinfo::Cpu) -> (Option<String>, Option<String>) {
    // Try to get better CPU info from /proc/cpuinfo
    if let Ok(output) = Command::new("cat").arg("/proc/cpuinfo").output() {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            let mut vendor_id = None;
            let mut model_name = None;
            let mut cpu_mhz = None;

            for line in content.lines() {
                if let Some((key, value)) = line.split_once(':') {
                    let key = key.trim();
                    let value = value.trim();
                    match key {
                        "vendor_id" if vendor_id.is_none() => vendor_id = Some(value.to_string()),
                        "model name" if model_name.is_none() => model_name = Some(value.to_string()),
                        "cpu MHz" if cpu_mhz.is_none() => cpu_mhz = Some(value.to_string()),
                        _ => {}
                    }
                }
            }

            // Prefer model_name from /proc/cpuinfo, fallback to sysinfo
            let manufacturer = vendor_id.or_else(|| Some(global_cpu.vendor_id().to_string()));
            let model = model_name.or_else(|| Some(global_cpu.brand().to_string()));
            return (manufacturer, model);
        }
    }

    // Fallback to sysinfo
    (
        Some(global_cpu.vendor_id().to_string()),
        Some(global_cpu.brand().to_string()),
    )
}

#[cfg(target_os = "windows")]
fn collect_cpu_info(cpus: &[sysinfo::Cpu], global_cpu: &sysinfo::Cpu) -> (Option<String>, Option<String>) {
    // On Windows, try WMI for better CPU info
    if let Ok((manufacturer, model)) = get_windows_cpu_info() {
        return (Some(manufacturer), Some(model));
    }
    // Fallback to sysinfo
    (
        Some(global_cpu.vendor_id().to_string()),
        Some(global_cpu.brand().to_string()),
    )
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_cpu_info(cpus: &[sysinfo::Cpu], global_cpu: &sysinfo::Cpu) -> (Option<String>, Option<String>) {
    (
        Some(global_cpu.vendor_id().to_string()),
        Some(global_cpu.brand().to_string()),
    )
}

// ========== Platform-specific GPU detection ==========

#[cfg(target_os = "linux")]
fn collect_gpu_info() -> (Option<String>, Option<String>) {
    // Use lspci to detect GPUs
    if let Ok(output) = Command::new("lspci").args(["-nn"]).output() {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            for line in content.lines() {
                let line_lower = line.to_lowercase();
                if line_lower.contains("vga") || line_lower.contains("3d") || line_lower.contains("display") {
                    // Parse: "00:02.0 VGA compatible controller [0300]: Intel Corporation Core Processor Integrated Graphics Controller [8086:0046] (rev 18)"
                    if let Some(colon_pos) = line.find(':') {
                        let after_colon = &line[colon_pos + 1..].trim();
                        // Extract manufacturer and model
                        if let Some(bracket_pos) = after_colon.rfind('[') {
                            let before_bracket = &after_colon[..bracket_pos].trim();
                            // Try to split manufacturer from model
                            let parts: Vec<&str> = before_bracket.splitn(2, ' ').collect();
                            if parts.len() >= 2 {
                                return (Some(parts[1].to_string()), Some(parts[0].to_string()));
                            } else if parts.len() == 1 {
                                return (Some(parts[0].to_string()), None);
                            }
                        }
                        return (Some(after_colon.to_string()), None);
                    }
                }
            }
        }
    }
    (None, None)
}

#[cfg(target_os = "windows")]
fn collect_gpu_info() -> (Option<String>, Option<String>) {
    get_windows_gpu_info()
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_gpu_info() -> (Option<String>, Option<String>) {
    (None, None)
}

// ========== Platform-specific Display detection ==========

#[cfg(target_os = "linux")]
fn collect_display_info() -> (Option<String>, Option<u32>) {
    // Try xrandr first (X11)
    if let Ok(output) = Command::new("xrandr").output() {
        if output.status.success() {
            let content = String::from_utf8_lossy(&output.stdout);
            let mut resolution = None;
            let mut connected_count = 0;

            for line in content.lines() {
                let line = line.trim();
                if line.contains(" connected ") {
                    connected_count += 1;
                    // Look for current resolution (marked with *)
                    if line.contains('*') {
                        let parts: Vec<&str> = line.split_whitespace().collect();
                        if !parts.is_empty() {
                            resolution = Some(parts[0].to_string());
                        }
                    } else if resolution.is_none() {
                        // First connected display's preferred resolution
                        let parts: Vec<&str> = line.split_whitespace().collect();
                        if parts.len() >= 2 {
                            // Resolution is typically the first part after the display name
                            let _display_name = parts[0];
                            let rest = &parts[1..];
                            for part in rest {
                                if part.contains('x') && part.chars().next().map_or(false, |c| c.is_ascii_digit()) {
                                    resolution = Some(part.to_string());
                                    break;
                                }
                            }
                        }
                    }
                }
            }

            if connected_count > 0 {
                return (resolution, Some(connected_count));
            }
        }
    }

    // Fallback: try to read from /sys/class/drm for Wayland
    if let Ok(entries) = std::fs::read_dir("/sys/class/drm") {
        let mut connected_count = 0;
        let mut resolution = None;

        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("card") && !name.contains('-') {
                // This is a GPU, not a connector
                continue;
            }
            if name.starts_with("card") && name.contains('-') {
                // This is a connector
                let status_path = entry.path().join("status");
                if let Ok(status) = std::fs::read_to_string(status_path) {
                    if status.trim() == "connected" {
                        connected_count += 1;
                        // Try to read current mode
                        let modes_path = entry.path().join("modes");
                        if let Ok(modes) = std::fs::read_to_string(modes_path) {
                            if resolution.is_none() {
                                resolution = modes.lines().next().map(|s| s.trim().to_string());
                            }
                        }
                    }
                }
            }
        }

        if connected_count > 0 {
            return (resolution, Some(connected_count));
        }
    }

    (None, None)
}

#[cfg(target_os = "windows")]
fn collect_display_info() -> (Option<String>, Option<u32>) {
    get_windows_display_info()
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_display_info() -> (Option<String>, Option<u32>) {
    (None, None)
}

// ========== Platform-specific OS Edition detection ==========

#[cfg(target_os = "linux")]
fn collect_os_edition() -> Option<String> {
    // Try long_os_version first for more detailed info
    if let Some(long_version) = System::long_os_version() {
        return Some(long_version);
    }
    // Fallback to distribution_id + os_version
    let distro = System::distribution_id();
    let version = System::os_version();
    if !distro.is_empty() {
        return Some(format!("{} {}", distro, version.unwrap_or_default()).trim().to_string());
    }
    version
}

#[cfg(target_os = "windows")]
fn collect_os_edition() -> Option<String> {
    get_windows_os_edition()
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_os_edition() -> Option<String> {
    System::os_version()
}

// ========== Helper functions ==========

/// Percentage of `used` bytes relative to `total` bytes.
fn usage_percent(used: u64, total: u64) -> Option<f64> {
    if total == 0 {
        return None;
    }
    Some((used as f64 / total as f64) * 100.0)
}

// ========== Windows-specific implementations ==========

#[cfg(target_os = "windows")]
fn get_windows_cpu_info() -> Result<(String, String), Box<dyn std::error::Error>> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::*;
    use windows_sys::Win32::System::Com::*;
    use windows_sys::Win32::System::Ole::*;
    use windows_sys::Win32::System::Variant::*;
    use windows_sys::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(std::ptr::null_mut(), COINIT_MULTITHREADED);
        if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
            return Err("Failed to initialize COM".into());
        }

        let hr = CoInitializeSecurity(
            std::ptr::null_mut(),
            -1,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
            std::ptr::null_mut(),
        );
        if hr < 0 {
            CoUninitialize();
            return Err("Failed to initialize security".into());
        }

        let mut locator: *mut IWbemLocator = std::ptr::null_mut();
        let hr = CoCreateInstance(
            &CLSID_WbemLocator,
            std::ptr::null_mut(),
            CLSCTX_INPROC_SERVER,
            &IID_IWbemLocator,
            &mut locator as *mut *mut _ as *mut _,
        );
        if hr < 0 {
            CoUninitialize();
            return Err("Failed to create WbemLocator".into());
        }

        let mut services: *mut IWbemServices = std::ptr::null_mut();
        let namespace = OsStr::new("ROOT\\CIMV2").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let hr = (*locator).ConnectServer(
            windows_sys::core::PCWSTR(namespace.as_ptr()),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            0,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut services,
        );
        if hr < 0 {
            (*locator).Release();
            CoUninitialize();
            return Err("Failed to connect to WMI".into());
        }

        let hr = CoSetProxyBlanket(
            services as *mut _,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
        );
        if hr < 0 {
            (*services).Release();
            (*locator).Release();
            CoUninitialize();
            return Err("Failed to set proxy blanket".into());
        }

        let query = OsStr::new("SELECT Name, Manufacturer FROM Win32_Processor").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut enumerator: *mut IEnumWbemClassObject = std::ptr::null_mut();
        let hr = (*services).ExecQuery(
            windows_sys::core::PCWSTR(OsStr::new("WQL").encode_wide().chain(Some(0)).collect::<Vec<_>>().as_ptr()),
            windows_sys::core::PCWSTR(query.as_ptr()),
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            std::ptr::null_mut(),
            &mut enumerator,
        );
        if hr < 0 {
            (*services).Release();
            (*locator).Release();
            CoUninitialize();
            return Err("Failed to execute WMI query".into());
        }

        let mut cpu_name = String::new();
        let mut cpu_manufacturer = String::new();

        loop {
            let mut object: *mut IWbemClassObject = std::ptr::null_mut();
            let mut returned: u32 = 0;
            let hr = (*enumerator).Next(WBEM_INFINITE, 1, &mut object, &mut returned);
            if hr < 0 || returned == 0 {
                break;
            }

            let mut name_var = VARIANT::default();
            let name_prop = OsStr::new("Name").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let hr = (*object).Get(windows_sys::core::PCWSTR(name_prop.as_ptr()), 0, &mut name_var, std::ptr::null_mut(), std::ptr::null_mut());
            if hr >= 0 {
                let name = variant_to_string(&name_var);
                cpu_name = name;
            }

            let mut manuf_var = VARIANT::default();
            let manuf_prop = OsStr::new("Manufacturer").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let hr = (*object).Get(windows_sys::core::PCWSTR(manuf_prop.as_ptr()), 0, &mut manuf_var, std::ptr::null_mut(), std::ptr::null_mut());
            if hr >= 0 {
                let manuf = variant_to_string(&manuf_var);
                cpu_manufacturer = manuf;
            }

            (*object).Release();
        }

        (*enumerator).Release();
        (*services).Release();
        (*locator).Release();
        CoUninitialize();

        if cpu_name.is_empty() {
            return Err("No CPU info found".into());
        }

        Ok((cpu_manufacturer, cpu_name))
    }
}

#[cfg(target_os = "windows")]
fn variant_to_string(variant: &VARIANT) -> String {
    use windows_sys::Win32::System::Variant::{VariantChangeType, VT_BSTR};
    unsafe {
        let mut result = VARIANT::default();
        let hr = VariantChangeType(&mut result, variant, 0, VT_BSTR);
        if hr < 0 {
            return String::new();
        }
        let bstr = *result.Anonymous.Anonymous.bstrVal;
        if bstr.is_null() {
            return String::new();
        }
        let len = (*(bstr as *mut u32).sub(1)) as usize / 2;
        let slice = std::slice::from_raw_parts(bstr as *const u16, len);
        String::from_utf16_lossy(slice)
    }
}

#[cfg(target_os = "windows")]
fn get_windows_gpu_info() -> (Option<String>, Option<String>) {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::*;
    use windows_sys::Win32::System::Com::*;
    use windows_sys::Win32::System::Ole::*;
    use windows_sys::Win32::System::Variant::*;
    use windows_sys::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(std::ptr::null_mut(), COINIT_MULTITHREADED);
        if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
            return (None, None);
        }

        let hr = CoInitializeSecurity(
            std::ptr::null_mut(),
            -1,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
            std::ptr::null_mut(),
        );
        if hr < 0 {
            CoUninitialize();
            return (None, None);
        }

        let mut locator: *mut IWbemLocator = std::ptr::null_mut();
        let hr = CoCreateInstance(
            &CLSID_WbemLocator,
            std::ptr::null_mut(),
            CLSCTX_INPROC_SERVER,
            &IID_IWbemLocator,
            &mut locator as *mut *mut _ as *mut _,
        );
        if hr < 0 {
            CoUninitialize();
            return (None, None);
        }

        let mut services: *mut IWbemServices = std::ptr::null_mut();
        let namespace = OsStr::new("ROOT\\CIMV2").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let hr = (*locator).ConnectServer(
            windows_sys::core::PCWSTR(namespace.as_ptr()),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            0,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut services,
        );
        if hr < 0 {
            (*locator).Release();
            CoUninitialize();
            return (None, None);
        }

        let hr = CoSetProxyBlanket(
            services as *mut _,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
        );
        if hr < 0 {
            (*services).Release();
            (*locator).Release();
            CoUninitialize();
            return (None, None);
        }

        let query = OsStr::new("SELECT Name, AdapterRAM, DriverVersion FROM Win32_VideoController").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut enumerator: *mut IEnumWbemClassObject = std::ptr::null_mut();
        let hr = (*services).ExecQuery(
            windows_sys::core::PCWSTR(OsStr::new("WQL").encode_wide().chain(Some(0)).collect::<Vec<_>>().as_ptr()),
            windows_sys::core::PCWSTR(query.as_ptr()),
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            std::ptr::null_mut(),
            &mut enumerator,
        );
        if hr < 0 {
            (*services).Release();
            (*locator).Release();
            CoUninitialize();
            return (None, None);
        }

        let mut gpu_name = None;
        let mut gpu_manufacturer = None;

        loop {
            let mut object: *mut IWbemClassObject = std::ptr::null_mut();
            let mut returned: u32 = 0;
            let hr = (*enumerator).Next(WBEM_INFINITE, 1, &mut object, &mut returned);
            if hr < 0 || returned == 0 {
                break;
            }

            let mut name_var = VARIANT::default();
            let name_prop = OsStr::new("Name").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let hr = (*object).Get(windows_sys::core::PCWSTR(name_prop.as_ptr()), 0, &mut name_var, std::ptr::null_mut(), std::ptr::null_mut());
            if hr >= 0 {
                let name = variant_to_string(&name_var);
                if !name.is_empty() && gpu_name.is_none() {
                    // Try to extract manufacturer from name
                    let parts: Vec<&str> = name.splitn(2, ' ').collect();
                    if parts.len() >= 2 {
                        gpu_manufacturer = Some(parts[0].to_string());
                        gpu_name = Some(parts[1].to_string());
                    } else {
                        gpu_name = Some(name);
                    }
                }
            }

            (*object).Release();
        }

        (*enumerator).Release();
        (*services).Release();
        (*locator).Release();
        CoUninitialize();

        (gpu_name, gpu_manufacturer)
    }
}

#[cfg(target_os = "windows")]
fn get_windows_display_info() -> (Option<String>, Option<u32>) {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::*;
    use windows_sys::Win32::System::Com::*;
    use windows_sys::Win32::System::Ole::*;
    use windows_sys::Win32::System::Variant::*;
    use windows_sys::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(std::ptr::null_mut(), COINIT_MULTITHREADED);
        if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
            return (None, None);
        }

        let hr = CoInitializeSecurity(
            std::ptr::null_mut(),
            -1,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
            std::ptr::null_mut(),
        );
        if hr < 0 {
            CoUninitialize();
            return (None, None);
        }

        let mut locator: *mut IWbemLocator = std::ptr::null_mut();
        let hr = CoCreateInstance(
            &CLSID_WbemLocator,
            std::ptr::null_mut(),
            CLSCTX_INPROC_SERVER,
            &IID_IWbemLocator,
            &mut locator as *mut *mut _ as *mut _,
        );
        if hr < 0 {
            CoUninitialize();
            return (None, None);
        }

        let mut services: *mut IWbemServices = std::ptr::null_mut();
        let namespace = OsStr::new("ROOT\\CIMV2").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let hr = (*locator).ConnectServer(
            windows_sys::core::PCWSTR(namespace.as_ptr()),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            0,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut services,
        );
        if hr < 0 {
            (*locator).Release();
            CoUninitialize();
            return (None, None);
        }

        let hr = CoSetProxyBlanket(
            services as *mut _,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
        );
        if hr < 0 {
            (*services).Release();
            (*locator).Release();
            CoUninitialize();
            return (None, None);
        }

        let query = OsStr::new("SELECT ScreenWidth, ScreenHeight FROM WmiMonitorBasicDisplayParams").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut enumerator: *mut IEnumWbemClassObject = std::ptr::null_mut();
        let hr = (*services).ExecQuery(
            windows_sys::core::PCWSTR(OsStr::new("WQL").encode_wide().chain(Some(0)).collect::<Vec<_>>().as_ptr()),
            windows_sys::core::PCWSTR(query.as_ptr()),
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            std::ptr::null_mut(),
            &mut enumerator,
        );
        if hr < 0 {
            // Try alternative query
            let query2 = OsStr::new("SELECT CurrentHorizontalResolution, CurrentVerticalResolution FROM Win32_VideoController").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let hr = (*services).ExecQuery(
                windows_sys::core::PCWSTR(OsStr::new("WQL").encode_wide().chain(Some(0)).collect::<Vec<_>>().as_ptr()),
                windows_sys::core::PCWSTR(query2.as_ptr()),
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                std::ptr::null_mut(),
                &mut enumerator,
            );
            if hr < 0 {
                (*services).Release();
                (*locator).Release();
                CoUninitialize();
                return (None, None);
            }
        }

        let mut resolution = None;
        let mut display_count = 0;

        loop {
            let mut object: *mut IWbemClassObject = std::ptr::null_mut();
            let mut returned: u32 = 0;
            let hr = (*enumerator).Next(WBEM_INFINITE, 1, &mut object, &mut returned);
            if hr < 0 || returned == 0 {
                break;
            }
            display_count += 1;

            let mut width_var = VARIANT::default();
            let width_prop = OsStr::new("CurrentHorizontalResolution").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let mut height_var = VARIANT::default();
            let height_prop = OsStr::new("CurrentVerticalResolution").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let hr = (*object).Get(windows_sys::core::PCWSTR(width_prop.as_ptr()), 0, &mut width_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr2 = (*object).Get(windows_sys::core::PCWSTR(height_prop.as_ptr()), 0, &mut height_var, std::ptr::null_mut(), std::ptr::null_mut());
            if hr >= 0 && hr2 >= 0 {
                let width = variant_to_u32(&width_var);
                let height = variant_to_u32(&height_var);
                if width > 0 && height > 0 && resolution.is_none() {
                    resolution = Some(format!("{}x{}", width, height));
                }
            }

            (*object).Release();
        }

        (*enumerator).Release();
        (*services).Release();
        (*locator).Release();
        CoUninitialize();

        if display_count > 0 {
            (resolution, Some(display_count))
        } else {
            (None, None)
        }
    }
}

#[cfg(target_os = "windows")]
fn variant_to_u32(variant: &VARIANT) -> u32 {
    use windows_sys::Win32::System::Variant::{VariantChangeType, VT_UI4};
    unsafe {
        let mut result = VARIANT::default();
        let hr = VariantChangeType(&mut result, variant, 0, VT_UI4);
        if hr < 0 {
            return 0;
        }
        *result.Anonymous.Anonymous.lVal
    }
}

#[cfg(target_os = "windows")]
fn get_windows_os_edition() -> Option<String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::*;
    use windows_sys::Win32::System::Com::*;
    use windows_sys::Win32::System::Ole::*;
    use windows_sys::Win32::System::Variant::*;
    use windows_sys::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(std::ptr::null_mut(), COINIT_MULTITHREADED);
        if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
            return System::os_version();
        }

        let hr = CoInitializeSecurity(
            std::ptr::null_mut(),
            -1,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
            std::ptr::null_mut(),
        );
        if hr < 0 {
            CoUninitialize();
            return System::os_version();
        }

        let mut locator: *mut IWbemLocator = std::ptr::null_mut();
        let hr = CoCreateInstance(
            &CLSID_WbemLocator,
            std::ptr::null_mut(),
            CLSCTX_INPROC_SERVER,
            &IID_IWbemLocator,
            &mut locator as *mut *mut _ as *mut _,
        );
        if hr < 0 {
            CoUninitialize();
            return System::os_version();
        }

        let mut services: *mut IWbemServices = std::ptr::null_mut();
        let namespace = OsStr::new("ROOT\\CIMV2").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let hr = (*locator).ConnectServer(
            windows_sys::core::PCWSTR(namespace.as_ptr()),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            0,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            &mut services,
        );
        if hr < 0 {
            (*locator).Release();
            CoUninitialize();
            return System::os_version();
        }

        let hr = CoSetProxyBlanket(
            services as *mut _,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            std::ptr::null_mut(),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            std::ptr::null_mut(),
            EOAC_NONE,
        );
        if hr < 0 {
            (*services).Release();
            (*locator).Release();
            CoUninitialize();
            return System::os_version();
        }

        let query = OsStr::new("SELECT Caption, Version, BuildNumber FROM Win32_OperatingSystem").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut enumerator: *mut IEnumWbemClassObject = std::ptr::null_mut();
        let hr = (*services).ExecQuery(
            windows_sys::core::PCWSTR(OsStr::new("WQL").encode_wide().chain(Some(0)).collect::<Vec<_>>().as_ptr()),
            windows_sys::core::PCWSTR(query.as_ptr()),
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            std::ptr::null_mut(),
            &mut enumerator,
        );
        if hr < 0 {
            (*services).Release();
            (*locator).Release();
            CoUninitialize();
            return System::os_version();
        }

        let mut edition = None;

        loop {
            let mut object: *mut IWbemClassObject = std::ptr::null_mut();
            let mut returned: u32 = 0;
            let hr = (*enumerator).Next(WBEM_INFINITE, 1, &mut object, &mut returned);
            if hr < 0 || returned == 0 {
                break;
            }

            let mut caption_var = VARIANT::default();
            let caption_prop = OsStr::new("Caption").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let mut version_var = VARIANT::default();
            let version_prop = OsStr::new("Version").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let mut build_var = VARIANT::default();
            let build_prop = OsStr::new("BuildNumber").encode_wide().chain(Some(0)).collect::<Vec<_>>();

            let hr1 = (*object).Get(windows_sys::core::PCWSTR(caption_prop.as_ptr()), 0, &mut caption_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr2 = (*object).Get(windows_sys::core::PCWSTR(version_prop.as_ptr()), 0, &mut version_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr3 = (*object).Get(windows_sys::core::PCWSTR(build_prop.as_ptr()), 0, &mut build_var, std::ptr::null_mut(), std::ptr::null_mut());

            if hr1 >= 0 && hr2 >= 0 && hr3 >= 0 {
                let caption = variant_to_string(&caption_var);
                let version = variant_to_string(&version_var);
                let build = variant_to_string(&build_var);
                edition = Some(format!("{} {} (Build {})", caption, version, build).trim().to_string());
            }

            (*object).Release();
        }

        (*enumerator).Release();
        (*services).Release();
        (*locator).Release();
        CoUninitialize();

        edition.or_else(|| System::os_version())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn usage_percent_handles_zero_total_memory() {
        assert_eq!(usage_percent(0, 0), None);
        assert_eq!(usage_percent(32, 0), None);
    }

    #[test]
    fn usage_percent_calculates_memory_pressure() {
        assert!((usage_percent(32, 1024).unwrap() - 3.125).abs() < f64::EPSILON);
        assert_eq!(usage_percent(0, 1024), Some(0.0));
    }
}