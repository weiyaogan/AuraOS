use serde::Serialize;
use std::process::Command;
#[cfg(target_os = "linux")]
use sysinfo::Disks;
use sysinfo::System;

#[derive(Debug, Clone, Serialize, Default)]
pub struct SystemInfo {
    pub os: OsInfo,
    pub processor: ProcessorInfo,
    pub memory: MemoryInfo,
    pub graphics: GraphicsInfo,
    pub storage: Vec<PhysicalDiskInfo>,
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
    pub current_frequency_mhz: Option<u64>,
    pub max_frequency_mhz: Option<u64>,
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
    pub adapters: Vec<GpuAdapter>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct GpuAdapter {
    pub name: String,
    pub manufacturer: Option<String>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct PhysicalDiskInfo {
    pub name: String,
    pub total_bytes: Option<u64>,
    pub model: Option<String>,
    pub transport: Option<String>,
    pub partitions: Vec<PartitionInfo>,
    pub disk_type: DiskType,
}

#[derive(Debug, Clone, Serialize, Default, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum DiskType {
    #[default]
    Unknown,
    Hdd,
    Ssd,
    Nvme,
    Removable,
    Optical,
    Virtual,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct PartitionInfo {
    pub name: String,
    pub mount_point: Option<String>,
    pub total_bytes: Option<u64>,
    pub available_bytes: Option<u64>,
    pub used_bytes: Option<u64>,
    pub file_system: Option<String>,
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

    // Collect enhanced CPU info (platform-specific)
    let (cpu_manufacturer, cpu_model, current_freq_mhz, max_freq_mhz) =
        collect_cpu_info(&cpus, global_cpu);

    // Collect GPU info (platform-specific)
    let (gpu_name, gpu_manufacturer, gpu_adapters) = collect_gpu_info();

    // Collect display info (platform-specific)
    let (resolution, connected_displays) = collect_display_info();

    // Collect OS edition (platform-specific)
    let (os_name, os_version, os_edition) = collect_os_info();

    // Collect storage info (platform-specific)
    let storage = collect_storage_info();

    SystemInfo {
        os: OsInfo {
            name: os_name,
            version: os_version,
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
            current_frequency_mhz: current_freq_mhz,
            max_frequency_mhz: max_freq_mhz,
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
            adapters: gpu_adapters,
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
fn collect_cpu_info(
    _cpus: &[sysinfo::Cpu],
    _global_cpu: &sysinfo::Cpu,
) -> (Option<String>, Option<String>, Option<u64>, Option<u64>) {
    // Try to get better CPU info from /proc/cpuinfo
    let (vendor_id, model_name) = if let Ok(output) =
        Command::new("cat").arg("/proc/cpuinfo").output()
    {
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
            (vendor_id, model_name)
        } else {
            (None, None)
        }
    } else {
        (None, None)
    };

    // Normalize manufacturer name
    let manufacturer = vendor_id.map(normalize_cpu_vendor);

    // Try to get frequency from sysfs (more reliable than /proc/cpuinfo)
    let (current_freq_mhz, max_freq_mhz) = read_cpu_frequency_linux();

    // Fallback to sysinfo for model if needed
    let model = model_name.or_else(|| Some(_global_cpu.brand().to_string()));

    (manufacturer, model, current_freq_mhz, max_freq_mhz)
}

#[cfg(target_os = "windows")]
fn collect_cpu_info(
    _cpus: &[sysinfo::Cpu],
    global_cpu: &sysinfo::Cpu,
) -> (Option<String>, Option<String>, Option<u64>, Option<u64>) {
    // On Windows, try WMI for better CPU info
    if let Ok((manufacturer, model, current_freq, max_freq)) = get_windows_cpu_info() {
        return (Some(manufacturer), Some(model), current_freq, max_freq);
    }
    // Fallback to sysinfo
    let manufacturer = Some(normalize_cpu_vendor(global_cpu.vendor_id().to_string()));
    let model = Some(global_cpu.brand().to_string());
    let current_freq = if global_cpu.frequency() > 0 {
        Some(global_cpu.frequency() / 1_000_000)
    } else {
        None
    };
    (manufacturer, model, current_freq, None)
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_cpu_info(
    cpus: &[sysinfo::Cpu],
    global_cpu: &sysinfo::Cpu,
) -> (Option<String>, Option<String>, Option<u64>, Option<u64>) {
    let manufacturer = Some(normalize_cpu_vendor(global_cpu.vendor_id().to_string()));
    let model = Some(global_cpu.brand().to_string());
    let current_freq = if global_cpu.frequency() > 0 {
        Some(global_cpu.frequency() / 1_000_000)
    } else {
        None
    };
    (manufacturer, model, current_freq, None)
}

/// Normalize raw CPU vendor ID strings to human-readable names.
fn normalize_cpu_vendor(vendor: String) -> String {
    match vendor.as_str() {
        "GenuineIntel" => "Intel".to_string(),
        "AuthenticAMD" => "AMD".to_string(),
        "CentaurHauls" => "VIA".to_string(),
        "Shanghai Zhaoxin" => "Zhaoxin".to_string(),
        _ => vendor,
    }
}

/// Read CPU frequency from Linux sysfs.
/// Returns (current_frequency_mhz, max_frequency_mhz).
#[cfg(target_os = "linux")]
fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    // Try to read from the first CPU's cpufreq directory
    let base_path = "/sys/devices/system/cpu/cpu0/cpufreq/";

    let current_freq = read_freq_file(base_path, "scaling_cur_freq")
        .or_else(|| read_freq_file(base_path, "cpuinfo_cur_freq"))
        .map(|khz| khz / 1000); // Convert kHz to MHz

    let max_freq = read_freq_file(base_path, "cpuinfo_max_freq")
        .or_else(|| read_freq_file(base_path, "scaling_max_freq"))
        .map(|khz| khz / 1000); // Convert kHz to MHz

    (current_freq, max_freq)
}

#[cfg(target_os = "linux")]
fn read_freq_file(base_path: &str, file_name: &str) -> Option<u64> {
    let path = std::path::Path::new(base_path).join(file_name);
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| s.trim().parse::<u64>().ok())
}

#[cfg(not(target_os = "linux"))]
fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    (None, None)
}

// ========== Platform-specific GPU detection ==========

#[cfg(target_os = "linux")]
fn collect_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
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

    let (primary_name, primary_manufacturer) = if let Some(first) = adapters.first() {
        (Some(first.name.clone()), first.manufacturer.clone())
    } else {
        (None, None)
    };

    (primary_name, primary_manufacturer, adapters)
}

#[cfg(target_os = "linux")]
fn parse_lspci_line(line: &str) -> Option<GpuAdapter> {
    // Parse: "00:02.0 VGA compatible controller [0300]: Intel Corporation Core Processor Integrated Graphics Controller [8086:0046] (rev 18)"
    // Find the colon after the device class (after the closing bracket)
    let bracket_pos = line.find(']')?;
    let after_bracket = &line[bracket_pos + 1..].trim();

    // The format should be ": Intel Corporation ...", so skip the leading colon if present
    let description = if after_bracket.starts_with(':') {
        &after_bracket[1..].trim()
    } else {
        after_bracket
    };

    // Split manufacturer from model (first word is typically manufacturer)
    let parts: Vec<&str> = description.splitn(2, ' ').collect();
    if parts.len() >= 2 {
        let manufacturer = parts[0].to_string();
        let mut name = parts[1].to_string();

        // Clean up the name: remove PCI vendor/device ID [xxxx:xxxx] and revision (rev xx)
        if let Some(bracket_idx) = name.rfind(" [") {
            // Check if it looks like a PCI ID [xxxx:xxxx]
            let after_bracket = &name[bracket_idx + 2..];
            if after_bracket.contains(':')
                && after_bracket.starts_with(|c: char| c.is_ascii_hexdigit())
            {
                name = name[..bracket_idx].trim().to_string();
            }
        }
        // Remove " (rev xx)" suffix
        if let Some(rev_idx) = name.rfind(" (rev ") {
            name = name[..rev_idx].trim().to_string();
        }

        Some(GpuAdapter {
            name,
            manufacturer: Some(manufacturer),
        })
    } else if parts.len() == 1 {
        let mut name = parts[0].to_string();

        // Clean up the name: remove PCI vendor/device ID [xxxx:xxxx] and revision (rev xx)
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

        Some(GpuAdapter {
            name,
            manufacturer: None,
        })
    } else {
        None
    }
}

#[cfg(target_os = "windows")]
fn collect_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
    get_windows_gpu_info()
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
    (None, None, Vec::new())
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
                            let _display_name = parts[0];
                            let rest = &parts[1..];
                            for part in rest {
                                if part.contains('x')
                                    && part.chars().next().map_or(false, |c| c.is_ascii_digit())
                                {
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

// ========== Platform-specific OS detection ==========

#[cfg(target_os = "linux")]
fn collect_os_info() -> (Option<String>, Option<String>, Option<String>) {
    let name = System::name(); // e.g., "Linux"
    let version = System::os_version(); // e.g., "22.3"
    let distribution_id = System::distribution_id(); // e.g., "linuxmint"
    let long_version = System::long_os_version(); // e.g., "Linux Mint 22.3"

    // Use long_os_version if available as it's more descriptive
    let edition = if let Some(long_ver) = long_version {
        // Extract edition-like info from long version
        // For Linux Mint: "Linux Mint 22.3" -> edition could be the distro name
        Some(long_ver)
    } else if !distribution_id.is_empty() {
        let ver = version.as_ref().map(|s| s.as_str()).unwrap_or_default();
        Some(format!("{} {}", distribution_id, ver).trim().to_string())
    } else {
        version.clone()
    };

    // For display purposes, we want clean separation:
    // name = "Linux" (or distro name)
    // version = version number
    // edition = distro name if different from name, or special edition info

    let version_str = version.as_ref().map(|s| s.as_str()).unwrap_or_default();

    let (clean_name, clean_version, clean_edition) = if distribution_id == "linuxmint" {
        // Linux Mint: name="Linux Mint", version="22.3", edition=None (no special edition)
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
        // Other known distributions
        (
            capitalize_first(&distribution_id),
            version_str.to_string(),
            None,
        )
    } else {
        // Fallback
        (
            name.unwrap_or_else(|| "Linux".to_string()),
            version_str.to_string(),
            edition,
        )
    };

    (Some(clean_name), Some(clean_version), clean_edition)
}

fn capitalize_first(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        None => String::new(),
        Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
    }
}

#[cfg(target_os = "windows")]
fn collect_os_info() -> (Option<String>, Option<String>, Option<String>) {
    get_windows_os_info()
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_os_info() -> (Option<String>, Option<String>, Option<String>) {
    (
        System::name(),
        System::os_version(),
        System::long_os_version(),
    )
}

// ========== Platform-specific Storage detection ==========

#[cfg(target_os = "linux")]
fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
    // Use lsblk JSON output for structured storage information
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
            if let Ok(parsed) = parse_lsblk_json(&content) {
                return parsed;
            }
        }
    }

    // Fallback to sysinfo Disks
    fallback_storage_info()
}

#[cfg(target_os = "linux")]
fn parse_lsblk_json(json_str: &str) -> Result<Vec<PhysicalDiskInfo>, Box<dyn std::error::Error>> {
    use serde_json::Value;

    let value: Value = serde_json::from_str(json_str)?;
    let blockdevices = value["blockdevices"]
        .as_array()
        .ok_or("No blockdevices array")?;

    let mut disks = Vec::new();

    for device in blockdevices {
        let name = device["name"].as_str().unwrap_or("").to_string();
        let dtype = device["type"].as_str().unwrap_or("");

        // Only process physical disks (type == "disk")
        if dtype != "disk" {
            continue;
        }

        // Skip loop devices
        if name.starts_with("loop") {
            continue;
        }

        // Skip zero-size devices (like empty card readers)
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
        let transport = device["tran"]
            .as_str()
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(String::from);
        let rota = device["rota"].as_str().and_then(|s| s.parse::<u8>().ok());

        let disk_type = determine_disk_type(&name, &transport, rota, &model);

        // Find partitions for this disk
        let mut partitions = Vec::new();
        if let Some(children) = device["children"].as_array() {
            for child in children {
                if child["type"].as_str() == Some("part") {
                    let part_name = child["name"].as_str().unwrap_or("").to_string();
                    let part_size_str = child["size"].as_str().unwrap_or("0B");
                    let part_total_bytes = parse_size_to_bytes(part_size_str);
                    let part_fstype = child["fstype"]
                        .as_str()
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                        .map(String::from);
                    let part_mountpoint = child["mountpoint"]
                        .as_str()
                        .map(|s| s.trim())
                        .filter(|s| !s.is_empty())
                        .map(String::from);

                    // Try to get used/available space from the mountpoint
                    let (available_bytes, used_bytes) = if let Some(mount) = &part_mountpoint {
                        get_disk_usage(mount)
                    } else {
                        (None, None)
                    };

                    partitions.push(PartitionInfo {
                        name: part_name,
                        mount_point: part_mountpoint,
                        total_bytes: Some(part_total_bytes),
                        available_bytes,
                        used_bytes,
                        file_system: part_fstype,
                    });
                }
            }
        }

        disks.push(PhysicalDiskInfo {
            name: format!("/dev/{}", name),
            total_bytes: Some(total_bytes),
            model,
            transport,
            partitions,
            disk_type,
        });
    }

    Ok(disks)
}

fn parse_size_to_bytes(size_str: &str) -> u64 {
    let size_str = size_str.trim();
    if size_str.is_empty() || size_str == "0B" || size_str == "0" {
        return 0;
    }

    // Handle lsblk format (e.g., "465.8G", "513M", "1K") and standard format (e.g., "465.8GB", "513MB")
    let (number_part, unit_part) = if size_str.ends_with('B') {
        // Standard format with B suffix: "465.8GB", "513MB", "1KB"
        let num_part = &size_str[..size_str.len() - 1];
        let unit = &size_str[size_str.len() - 1..];
        (num_part, unit)
    } else if size_str.len() >= 2 {
        // lsblk format without B: "465.8G", "513M", "1K"
        let last_char = &size_str[size_str.len() - 1..];
        let num_part = &size_str[..size_str.len() - 1];
        (num_part, last_char)
    } else {
        (size_str, "B")
    };

    let number: f64 = number_part.parse().unwrap_or(0.0);
    let multiplier = match unit_part.to_uppercase().as_str() {
        "K" | "KB" => 1_000.0,
        "KI" | "KIB" => 1_024.0,
        "M" | "MB" => 1_000_000.0,
        "MI" | "MIB" => 1_048_576.0,
        "G" | "GB" => 1_000_000_000.0,
        "GI" | "GIB" => 1_073_741_824.0,
        "T" | "TB" => 1_000_000_000_000.0,
        "TI" | "TIB" => 1_099_511_627_776.0,
        _ => 1.0,
    };

    (number * multiplier) as u64
}

fn determine_disk_type(
    name: &str,
    transport: &Option<String>,
    rota: Option<u8>,
    model: &Option<String>,
) -> DiskType {
    // Check for optical drives first
    if name.starts_with("sr") {
        return DiskType::Optical;
    }

    // Check for NVMe
    if name.starts_with("nvme") {
        return DiskType::Nvme;
    }

    // Check transport type
    if let Some(tran) = transport {
        match tran.to_lowercase().as_str() {
            "usb" => return DiskType::Removable,
            "nvme" => return DiskType::Nvme,
            _ => {}
        }
    }

    // Check rotational flag (1 = HDD, 0 = SSD)
    if let Some(r) = rota {
        if r == 1 {
            return DiskType::Hdd;
        } else {
            return DiskType::Ssd;
        }
    }

    // Try to infer from model name
    if let Some(m) = model {
        let model_lower = m.to_lowercase();
        if model_lower.contains("ssd") || model_lower.contains("solid state") {
            return DiskType::Ssd;
        }
        if model_lower.contains("hdd") || model_lower.contains("hard disk") {
            return DiskType::Hdd;
        }
        if model_lower.contains("nvme") {
            return DiskType::Nvme;
        }
    }

    // Default based on name prefix
    if name.starts_with("sd") {
        DiskType::Unknown // Could be HDD or SSD
    } else if name.starts_with("vd") || name.starts_with("xvd") {
        DiskType::Virtual
    } else {
        DiskType::Unknown
    }
}

fn get_disk_usage(mount_point: &str) -> (Option<u64>, Option<u64>) {
    // Use statvfs to get available space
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
                    let available = parts[0].parse::<u64>().ok();
                    let used = parts[1].parse::<u64>().ok();
                    return (available, used);
                }
            }
        }
    }
    (None, None)
}

#[cfg(target_os = "linux")]
fn fallback_storage_info() -> Vec<PhysicalDiskInfo> {
    let mut disks = Disks::new();
    disks.refresh_list();

    let mut result = Vec::new();
    for disk in disks.list() {
        let name = disk.name().to_string_lossy().to_string();
        let mount_point = disk.mount_point().to_string_lossy().to_string();
        let total_bytes = disk.total_space();
        let available_bytes = disk.available_space();
        let used_bytes = total_bytes.saturating_sub(available_bytes);

        // Skip loop devices
        if name.starts_with("/dev/loop") {
            continue;
        }

        result.push(PhysicalDiskInfo {
            name: name.clone(),
            total_bytes: Some(total_bytes),
            model: None,
            transport: None,
            partitions: vec![PartitionInfo {
                name: name.clone(),
                mount_point: if mount_point.is_empty() {
                    None
                } else {
                    Some(mount_point)
                },
                total_bytes: Some(total_bytes),
                available_bytes: Some(available_bytes),
                used_bytes: Some(used_bytes),
                file_system: Some(disk.file_system().to_string_lossy().to_string()),
            }],
            disk_type: DiskType::Unknown,
        });
    }
    result
}

#[cfg(target_os = "windows")]
fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
    // Windows storage detection using WMI
    get_windows_storage_info()
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
    // Fallback for other platforms
    let mut disks = Disks::new();
    disks.refresh_list();

    let mut result = Vec::new();
    for disk in disks.list() {
        let name = disk.name().to_string_lossy().to_string();
        let mount_point = disk.mount_point().to_string_lossy().to_string();
        let total_bytes = disk.total_space();
        let available_bytes = disk.available_space();
        let used_bytes = total_bytes.saturating_sub(available_bytes);

        result.push(PhysicalDiskInfo {
            name,
            total_bytes: Some(total_bytes),
            model: None,
            transport: None,
            partitions: vec![PartitionInfo {
                name: disk.name().to_string_lossy().to_string(),
                mount_point: if mount_point.is_empty() {
                    None
                } else {
                    Some(mount_point)
                },
                total_bytes: Some(total_bytes),
                available_bytes: Some(available_bytes),
                used_bytes: Some(used_bytes),
                file_system: Some(disk.file_system().to_string_lossy().to_string()),
            }],
            disk_type: DiskType::Unknown,
        });
    }
    result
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
use windows::Win32::System::Variant::VARIANT;
#[cfg(target_os = "windows")]
use windows::Win32::System::Wmi::IWbemServices;

#[cfg(target_os = "windows")]
fn get_windows_cpu_info(
) -> Result<(String, String, Option<u64>, Option<u64>), Box<dyn std::error::Error>> {
    use windows::core::BSTR;
    use windows::Win32::Foundation::*;
    use windows::Win32::System::Com::*;
    use windows::Win32::System::Rpc::*;
    use windows::Win32::System::Variant::*;
    use windows::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        if hr.0 < 0 {
            let code = hr.0 as u32;
            if code != RPC_E_CHANGED_MODE.0 as u32 {
                eprintln!("[AuraOS] WMI CPU: CoInitializeEx failed: 0x{:08X}", code);
                return Err("Failed to initialize COM".into());
            }
        }

        let hr = CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        );
        if let Err(e) = hr {
            let code = e.code().0 as u32;
            eprintln!(
                "[AuraOS] WMI CPU: CoInitializeSecurity failed: 0x{:08X}",
                code
            );
            CoUninitialize();
            return Err("Failed to initialize security".into());
        }

        let locator: IWbemLocator = CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        )
        .map_err(|e| {
            eprintln!(
                "[AuraOS] WMI CPU: CoCreateInstance WbemLocator failed: {:?}",
                e
            );
            "Failed to create WbemLocator".to_string()
        })?;
        let services: IWbemServices = locator
            .ConnectServer(
                &BSTR::from(r"ROOT\CIMV2"),
                &BSTR::from(""),
                &BSTR::from(""),
                &BSTR::from(""),
                0,
                &BSTR::from(""),
                None::<&IWbemContext>,
            )
            .map_err(|e| {
                eprintln!("[AuraOS] WMI CPU: ConnectServer failed: {:?}", e);
                "Failed to connect to WMI".to_string()
            })?;
        let _ = CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        );

        let query = BSTR::from(
            "SELECT Name, Manufacturer, CurrentClockSpeed, MaxClockSpeed FROM Win32_Processor",
        );
        let enumerator: IEnumWbemClassObject = services
            .ExecQuery(
                &BSTR::from("WQL"),
                &query,
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None::<&IWbemContext>,
            )
            .map_err(|e| {
                eprintln!("[AuraOS] WMI CPU: ExecQuery failed: {:?}", e);
                "Failed to execute WMI query".to_string()
            })?;

        let mut cpu_name = String::new();
        let mut cpu_manufacturer = String::new();
        let mut current_freq_mhz = None;
        let mut max_freq_mhz = None;

        let mut returned: u32 = 0;
        loop {
            let mut objects: [Option<IWbemClassObject>; 1] = [None];
            let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
            if hr.is_err() || returned == 0 {
                break;
            }

            if let Some(object) = objects[0].as_mut() {
                let mut name_var: VARIANT = VARIANT::default();
                let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
                if hr.is_ok() {
                    let name = variant_to_string(&name_var);
                    if !name.is_empty() && cpu_name.is_empty() {
                        cpu_name = name;
                    }
                }

                let mut manuf_var: VARIANT = VARIANT::default();
                let hr = unsafe {
                    object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None)
                };
                if hr.is_ok() {
                    let manufacturer = variant_to_string(&manuf_var);
                    if !manufacturer.is_empty() && cpu_manufacturer.is_empty() {
                        cpu_manufacturer = manufacturer;
                    }
                }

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
                if hr.is_ok() && current_freq_mhz.is_none() {
                    let freq = variant_to_u32(&curr_freq_var);
                    if freq > 0 {
                        current_freq_mhz = Some(freq as u64);
                    }
                }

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
                if hr.is_ok() && max_freq_mhz.is_none() {
                    let freq = variant_to_u32(&max_freq_var);
                    if freq > 0 {
                        max_freq_mhz = Some(freq as u64);
                    }
                }
            }
        }

        std::mem::drop(enumerator);
        std::mem::drop(services);
        std::mem::drop(locator);
        CoUninitialize();

        if cpu_name.is_empty() {
            return Err("No CPU info found".into());
        }

        eprintln!(
            "[AuraOS] WMI CPU: name={}, manufacturer={}, current_freq={:?}MHz, max_freq={:?}MHz",
            cpu_name, cpu_manufacturer, current_freq_mhz, max_freq_mhz
        );

        Ok((cpu_manufacturer, cpu_name, current_freq_mhz, max_freq_mhz))
    }
}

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
        } else {
            String::new()
        }
    }
}

#[cfg(target_os = "windows")]
fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
    use windows::core::BSTR;
    use windows::Win32::Foundation::*;
    use windows::Win32::System::Com::*;
    use windows::Win32::System::Rpc::*;
    use windows::Win32::System::Variant::*;
    use windows::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        if hr.0 < 0 {
            let code = hr.0 as u32;
            if code != RPC_E_CHANGED_MODE.0 as u32 {
                eprintln!("[AuraOS] WMI GPU: CoInitializeEx failed: 0x{:08X}", code);
                return (None, None, Vec::new());
            }
        }

        let hr = CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        );
        if let Err(e) = hr {
            let code = e.code().0 as u32;
            eprintln!(
                "[AuraOS] WMI GPU: CoInitializeSecurity failed: 0x{:08X}",
                code
            );
            CoUninitialize();
            return (None, None, Vec::new());
        }

        let locator: IWbemLocator = match CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        ) {
            Ok(locator) => locator,
            Err(e) => {
                eprintln!(
                    "[AuraOS] WMI GPU: CoCreateInstance WbemLocator failed: {:?}",
                    e
                );
                CoUninitialize();
                return (None, None, Vec::new());
            }
        };
        let services: IWbemServices = match locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        ) {
            Ok(services) => services,
            Err(e) => {
                eprintln!("[AuraOS] WMI GPU: ConnectServer failed: {:?}", e);
                unsafe { std::mem::drop(locator) };
                CoUninitialize();
                return (None, None, Vec::new());
            }
        };
        let _ = CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        );

        let query = BSTR::from("SELECT Name, AdapterRAM, DriverVersion FROM Win32_VideoController");
        let enumerator: IEnumWbemClassObject = match unsafe {
            services.ExecQuery(
                &BSTR::from("WQL"),
                &query,
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None::<&IWbemContext>,
            )
        } {
            Ok(enumerator) => enumerator,
            Err(e) => {
                eprintln!("[AuraOS] WMI GPU: ExecQuery failed: {:?}", e);
                unsafe { std::mem::drop(services) };
                unsafe { std::mem::drop(locator) };
                CoUninitialize();
                return (None, None, Vec::new());
            }
        };

        let mut adapters = Vec::new();

        let mut returned: u32 = 0;
        loop {
            let mut objects: [Option<IWbemClassObject>; 1] = [None];
            let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
            if hr.is_err() || returned == 0 {
                break;
            }

            if let Some(object) = objects[0].as_mut() {
                let mut name_var: VARIANT = VARIANT::default();
                let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
                if hr.is_ok() {
                    let name = variant_to_string(&name_var);
                    if !name.is_empty() {
                        // Split on first space to extract manufacturer and model name
                        // e.g. "Intel(R) UHD Graphics 620" -> manufacturer="Intel(R)", name="UHD Graphics 620"
                        let parts: Vec<&str> = name.splitn(2, ' ').collect();
                        let (manufacturer, clean_name) = if parts.len() >= 2 {
                            (Some(parts[0].to_string()), parts[1].to_string())
                        } else {
                            (None, name)
                        };
                        adapters.push(GpuAdapter {
                            name: clean_name,
                            manufacturer,
                        });
                    }
                }
            }
        }

        std::mem::drop(enumerator);
        std::mem::drop(services);
        std::mem::drop(locator);
        CoUninitialize();

        let (primary_name, primary_manufacturer) = if let Some(first) = adapters.first() {
            (Some(first.name.clone()), first.manufacturer.clone())
        } else {
            (None, None)
        };

        eprintln!(
            "[AuraOS] WMI GPU: {} adapters found, primary={:?}, manufacturer={:?}",
            adapters.len(),
            primary_name,
            primary_manufacturer
        );

        (primary_name, primary_manufacturer, adapters)
    }
}

#[cfg(target_os = "windows")]
fn get_windows_display_info() -> (Option<String>, Option<u32>) {
    use windows::core::BSTR;
    use windows::Win32::Foundation::*;
    use windows::Win32::System::Com::*;
    use windows::Win32::System::Rpc::*;
    use windows::Win32::System::Variant::*;
    use windows::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        if hr.0 < 0 {
            let code = hr.0 as u32;
            if code != RPC_E_CHANGED_MODE.0 as u32 {
                eprintln!(
                    "[AuraOS] WMI Display: CoInitializeEx failed: 0x{:08X}",
                    code
                );
                return (None, None);
            }
        }

        let hr = CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        );
        if let Err(e) = hr {
            let code = e.code().0 as u32;
            eprintln!(
                "[AuraOS] WMI Display: CoInitializeSecurity failed: 0x{:08X}",
                code
            );
            CoUninitialize();
            return (None, None);
        }

        let locator: IWbemLocator = match CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        ) {
            Ok(locator) => locator,
            Err(e) => {
                eprintln!(
                    "[AuraOS] WMI Display: CoCreateInstance WbemLocator failed: {:?}",
                    e
                );
                CoUninitialize();
                return (None, None);
            }
        };
        let services: IWbemServices = match locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        ) {
            Ok(services) => services,
            Err(e) => {
                eprintln!("[AuraOS] WMI Display: ConnectServer failed: {:?}", e);
                unsafe { std::mem::drop(locator) };
                CoUninitialize();
                return (None, None);
            }
        };
        let _ = CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        );

        let mut resolution = None;
        let mut display_count = 0;

        let enumerator: Option<IEnumWbemClassObject> = match unsafe {
            services.ExecQuery(
                &BSTR::from("WQL"),
                &BSTR::from("SELECT ScreenWidth, ScreenHeight FROM WmiMonitorBasicDisplayParams"),
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None::<&IWbemContext>,
            )
        } {
            Ok(enumerator) => Some(enumerator),
            Err(e) => {
                eprintln!(
                    "[AuraOS] WMI Display: WmiMonitorBasicDisplayParams query failed: {:?}",
                    e
                );
                // Fall through to Win32_VideoController fallback below
                None
            }
        };
        if let Some(enumerator) = enumerator {
            let mut returned: u32 = 0;
            loop {
                let mut objects: [Option<IWbemClassObject>; 1] = [None];
                let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
                if hr.is_err() || returned == 0 {
                    break;
                }
                display_count += 1;

                if let Some(object) = objects[0].as_mut() {
                    let mut width_var: VARIANT = VARIANT::default();
                    let hr = unsafe {
                        object.Get(
                            &BSTR::from("CurrentHorizontalResolution"),
                            0,
                            &mut width_var,
                            None,
                            None,
                        )
                    };
                    let mut height_var: VARIANT = VARIANT::default();
                    let hr2 = unsafe {
                        object.Get(
                            &BSTR::from("CurrentVerticalResolution"),
                            0,
                            &mut height_var,
                            None,
                            None,
                        )
                    };
                    if hr.is_ok() && hr2.is_ok() {
                        let width = variant_to_u32(&width_var);
                        let height = variant_to_u32(&height_var);
                        if width > 0 && height > 0 && resolution.is_none() {
                            resolution = Some(format!("{}x{}", width, height));
                        }
                    }
                }
            }
            std::mem::drop(enumerator);
        }

        // Fallback to Win32_VideoController if WmiMonitorBasicDisplayParams returned nothing
        if display_count == 0 {
            let enumerator: IEnumWbemClassObject = match unsafe {
                services.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT CurrentHorizontalResolution, CurrentVerticalResolution FROM Win32_VideoController"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>)
            } {
                Ok(enumerator) => enumerator,
                Err(e) => {
                    eprintln!(
                        "[AuraOS] WMI Display: Win32_VideoController query failed: {:?}",
                        e
                    );
                    std::mem::drop(services);
                    std::mem::drop(locator);
                    CoUninitialize();
                    return (None, None);
                }
            };
            let mut returned: u32 = 0;
            loop {
                let mut objects: [Option<IWbemClassObject>; 1] = [None];
                let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
                if hr.is_err() || returned == 0 {
                    break;
                }
                if let Some(object) = objects[0].as_mut() {
                    let mut width_var: VARIANT = VARIANT::default();
                    let hr = unsafe {
                        object.Get(
                            &BSTR::from("CurrentHorizontalResolution"),
                            0,
                            &mut width_var,
                            None,
                            None,
                        )
                    };
                    let mut height_var: VARIANT = VARIANT::default();
                    let hr2 = unsafe {
                        object.Get(
                            &BSTR::from("CurrentVerticalResolution"),
                            0,
                            &mut height_var,
                            None,
                            None,
                        )
                    };
                    if hr.is_ok() && hr2.is_ok() {
                        let width = variant_to_u32(&width_var);
                        let height = variant_to_u32(&height_var);
                        if width > 0 && height > 0 && resolution.is_none() {
                            resolution = Some(format!("{}x{}", width, height));
                        }
                        display_count += 1;
                    }
                }
            }
            std::mem::drop(enumerator);
        }

        std::mem::drop(services);
        std::mem::drop(locator);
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
    // WMI can return numeric properties as various VARIANT types (VT_I4, VT_UI4,
    // VT_R8, VT_UI1, VT_I2, VT_UI2, etc.). Try each in turn to robustly extract
    // a u32 value regardless of the underlying VARIANT type.
    use windows::Win32::System::Variant::*;
    unsafe {
        let vt = variant.Anonymous.Anonymous.vt;
        if vt.0 == VT_I4.0 {
            variant.Anonymous.Anonymous.Anonymous.lVal as u32
        } else if vt.0 == VT_UI4.0 {
            variant.Anonymous.Anonymous.Anonymous.ulVal
        } else if vt.0 == VT_I8.0 {
            variant.Anonymous.Anonymous.Anonymous.llVal as u32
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

#[cfg(target_os = "windows")]
fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
    use windows::core::BSTR;
    use windows::Win32::Foundation::*;
    use windows::Win32::System::Com::*;
    use windows::Win32::System::Rpc::*;
    use windows::Win32::System::Variant::*;
    use windows::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        if hr.0 < 0 {
            let code = hr.0 as u32;
            if code != RPC_E_CHANGED_MODE.0 as u32 {
                eprintln!("[AuraOS] WMI OS: CoInitializeEx failed: 0x{:08X}", code);
                return (System::name(), System::os_version(), System::os_version());
            }
        }

        let hr = CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        );
        if let Err(e) = hr {
            let code = e.code().0 as u32;
            eprintln!(
                "[AuraOS] WMI OS: CoInitializeSecurity failed: 0x{:08X}",
                code
            );
            CoUninitialize();
            return (System::name(), System::os_version(), System::os_version());
        }

        let locator: IWbemLocator = match CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        ) {
            Ok(locator) => locator,
            Err(_) => {
                CoUninitialize();
                return (System::name(), System::os_version(), System::os_version());
            }
        };
        let services: IWbemServices = match locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        ) {
            Ok(services) => services,
            Err(_) => {
                unsafe { std::mem::drop(locator) };
                CoUninitialize();
                return (System::name(), System::os_version(), System::os_version());
            }
        };
        let _ = CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        );

        let query = BSTR::from(
            "SELECT Caption, Version, BuildNumber, OperatingSystemSKU FROM Win32_OperatingSystem",
        );
        let enumerator: IEnumWbemClassObject = match unsafe {
            services.ExecQuery(
                &BSTR::from("WQL"),
                &query,
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None::<&IWbemContext>,
            )
        } {
            Ok(enumerator) => enumerator,
            Err(_) => {
                unsafe { std::mem::drop(services) };
                unsafe { std::mem::drop(locator) };
                CoUninitialize();
                return (System::name(), System::os_version(), System::os_version());
            }
        };

        let mut name = None;
        let mut version = None;
        let mut edition = None;

        let mut returned: u32 = 0;
        loop {
            let mut objects: [Option<IWbemClassObject>; 1] = [None];
            let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
            if hr.is_err() || returned == 0 {
                break;
            }

            if let Some(object) = objects[0].as_mut() {
                let mut caption_var: VARIANT = VARIANT::default();
                let mut version_var: VARIANT = VARIANT::default();
                let mut build_var: VARIANT = VARIANT::default();
                let mut sku_var: VARIANT = VARIANT::default();

                let hr1 =
                    unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
                let hr2 =
                    unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
                let hr3 = unsafe {
                    object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None)
                };
                let hr4 = unsafe {
                    object.Get(
                        &BSTR::from("OperatingSystemSKU"),
                        0,
                        &mut sku_var,
                        None,
                        None,
                    )
                };

                if hr1.is_ok() && hr2.is_ok() && hr3.is_ok() {
                    let caption = variant_to_string(&caption_var);
                    let ver = variant_to_string(&version_var);
                    let build = variant_to_string(&build_var);

                    name = Some(caption.clone());
                    version = Some(ver);

                    if hr4.is_ok() {
                        let sku = variant_to_u32(&sku_var);
                        let edition_str = sku_to_edition(sku);
                        edition = Some(format!("{} (Build {})", edition_str, build));
                    } else {
                        edition = Some(format!("{} (Build {})", caption, build));
                    }
                }
            }
        }

        std::mem::drop(enumerator);
        std::mem::drop(services);
        std::mem::drop(locator);
        CoUninitialize();

        (
            name.or_else(|| System::name()),
            version.or_else(|| System::os_version()),
            edition.or_else(|| System::os_version()),
        )
    }
}

#[cfg(target_os = "windows")]
fn sku_to_edition(sku: u32) -> String {
    match sku {
        1 => "Windows 10 Home",
        2 => "Windows 10 Pro",
        3 => "Windows 10 Enterprise",
        4 => "Windows 10 Education",
        7 => "Windows 10 Enterprise N",
        8 => "Windows 10 Education N",
        10 => "Windows 10 Enterprise G",
        11 => "Windows 10 Enterprise G N",
        27 => "Windows 10 Pro for Workstations",
        28 => "Windows 10 Pro N for Workstations",
        36 => "Windows 10 Pro Education",
        37 => "Windows 10 Pro Education N",
        46 => "Windows 10 Enterprise S",
        47 => "Windows 10 Enterprise S N",
        48 => "Windows 11 Home",
        49 => "Windows 11 Pro",
        50 => "Windows 11 Enterprise",
        51 => "Windows 11 Education",
        52 => "Windows 11 Enterprise G",
        53 => "Windows 11 Enterprise G N",
        54 => "Windows 11 Pro for Workstations",
        55 => "Windows 11 Pro N for Workstations",
        56 => "Windows 11 Pro Education",
        57 => "Windows 11 Pro Education N",
        58 => "Windows 11 Enterprise S",
        59 => "Windows 11 Enterprise S N",
        72 => "Windows 11 SE",
        73 => "Windows 11 SE N",
        _ => "Windows",
    }
    .to_string()
}

#[cfg(target_os = "windows")]
fn fallback_storage_info() -> Vec<PhysicalDiskInfo> {
    // Windows fallback: return empty storage info when WMI is unavailable
    Vec::new()
}

#[cfg(target_os = "windows")]
fn get_windows_storage_info() -> Vec<PhysicalDiskInfo> {
    use windows::core::BSTR;
    use windows::Win32::Foundation::*;
    use windows::Win32::System::Com::*;
    use windows::Win32::System::Rpc::*;
    use windows::Win32::System::Variant::*;
    use windows::Win32::System::Wmi::*;

    unsafe {
        let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        if hr.0 < 0 {
            let code = hr.0 as u32;
            if code != RPC_E_CHANGED_MODE.0 as u32 {
                eprintln!(
                    "[AuraOS] WMI Storage: CoInitializeEx failed: 0x{:08X}",
                    code
                );
                return fallback_storage_info();
            }
        }

        let hr = CoInitializeSecurity(
            None,
            -1,
            None,
            None,
            RPC_C_AUTHN_LEVEL_DEFAULT,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
            None,
        );
        if let Err(e) = hr {
            let code = e.code().0 as u32;
            eprintln!(
                "[AuraOS] WMI Storage: CoInitializeSecurity failed: 0x{:08X}",
                code
            );
            CoUninitialize();
            return fallback_storage_info();
        }

        let locator: IWbemLocator = match CoCreateInstance(
            &WbemLocator,
            None::<&windows::core::IUnknown>,
            CLSCTX_INPROC_SERVER,
        ) {
            Ok(locator) => locator,
            Err(e) => {
                eprintln!(
                    "[AuraOS] WMI Storage: CoCreateInstance WbemLocator failed: {:?}",
                    e
                );
                CoUninitialize();
                return fallback_storage_info();
            }
        };
        let services: IWbemServices = match locator.ConnectServer(
            &BSTR::from(r"ROOT\CIMV2"),
            &BSTR::from(""),
            &BSTR::from(""),
            &BSTR::from(""),
            0,
            &BSTR::from(""),
            None::<&IWbemContext>,
        ) {
            Ok(services) => services,
            Err(e) => {
                eprintln!("[AuraOS] WMI Storage: ConnectServer failed: {:?}", e);
                unsafe { std::mem::drop(locator) };
                CoUninitialize();
                return fallback_storage_info();
            }
        };
        let _ = CoSetProxyBlanket(
            &services,
            RPC_C_AUTHN_WINNT,
            RPC_C_AUTHZ_NONE,
            &BSTR::from(""),
            RPC_C_AUTHN_LEVEL_CALL,
            RPC_C_IMP_LEVEL_IMPERSONATE,
            None,
            EOAC_NONE,
        );

        let query = BSTR::from(
            "SELECT DeviceID, Model, Size, MediaType, InterfaceType FROM Win32_DiskDrive",
        );
        let enumerator: IEnumWbemClassObject = match unsafe {
            services.ExecQuery(
                &BSTR::from("WQL"),
                &query,
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None::<&IWbemContext>,
            )
        } {
            Ok(enumerator) => enumerator,
            Err(e) => {
                eprintln!(
                    "[AuraOS] WMI Storage: ExecQuery Win32_DiskDrive failed: {:?}",
                    e
                );
                unsafe { std::mem::drop(services) };
                unsafe { std::mem::drop(locator) };
                CoUninitialize();
                return fallback_storage_info();
            }
        };

        let mut physical_disks = Vec::new();

        let mut returned: u32 = 0;
        loop {
            let mut objects: [Option<IWbemClassObject>; 1] = [None];
            let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
            if hr.is_err() || returned == 0 {
                break;
            }

            if let Some(object) = objects[0].as_mut() {
                let mut device_id_var: VARIANT = VARIANT::default();
                let mut model_var: VARIANT = VARIANT::default();
                let mut size_var: VARIANT = VARIANT::default();
                let mut media_type_var: VARIANT = VARIANT::default();
                let mut interface_var: VARIANT = VARIANT::default();

                let hr1 = unsafe {
                    object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None)
                };
                let hr2 =
                    unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
                let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
                let hr4 = unsafe {
                    object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None)
                };
                let hr5 = unsafe {
                    object.Get(
                        &BSTR::from("InterfaceType"),
                        0,
                        &mut interface_var,
                        None,
                        None,
                    )
                };

                let device_id = if hr1.is_ok() {
                    variant_to_string(&device_id_var)
                } else {
                    String::new()
                };
                let model = if hr2.is_ok() {
                    Some(variant_to_string(&model_var))
                } else {
                    None
                };
                let size = if hr3.is_ok() {
                    variant_to_u64(&size_var)
                } else {
                    0
                };
                let media_type = if hr4.is_ok() {
                    variant_to_string(&media_type_var)
                } else {
                    String::new()
                };
                let interface_type = if hr5.is_ok() {
                    variant_to_string(&interface_var)
                } else {
                    String::new()
                };

                if !device_id.is_empty() && size > 0 {
                    let partitions = get_windows_partitions_for_disk(&services, &device_id);

                    let disk_type = if media_type.to_lowercase().contains("removable")
                        || interface_type.to_lowercase().contains("usb")
                    {
                        DiskType::Removable
                    } else if media_type.to_lowercase().contains("ssd")
                        || model
                            .as_ref()
                            .map_or(false, |m| m.to_lowercase().contains("ssd"))
                    {
                        DiskType::Ssd
                    } else if media_type.to_lowercase().contains("hdd")
                        || media_type.to_lowercase().contains("fixed")
                    {
                        DiskType::Hdd
                    } else {
                        DiskType::Unknown
                    };

                    physical_disks.push(PhysicalDiskInfo {
                        name: device_id,
                        total_bytes: Some(size),
                        model,
                        transport: Some(interface_type),
                        partitions,
                        disk_type,
                    });
                }
            }
        }

        std::mem::drop(enumerator);
        std::mem::drop(services);
        std::mem::drop(locator);
        CoUninitialize();

        eprintln!(
            "[AuraOS] WMI Storage: {} physical disk(s) found",
            physical_disks.len()
        );

        if physical_disks.is_empty() {
            fallback_storage_info()
        } else {
            physical_disks
        }
    }
}

#[cfg(target_os = "windows")]
fn variant_to_u64(variant: &VARIANT) -> u64 {
    // WMI can return numeric properties as various VARIANT types. Try each in turn.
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

#[cfg(target_os = "windows")]
fn get_windows_partitions_for_disk(
    services: &IWbemServices,
    disk_device_id: &str,
) -> Vec<PartitionInfo> {
    use windows::core::BSTR;
    use windows::Win32::System::Wmi::{
        IEnumWbemClassObject, IWbemClassObject, IWbemContext, WBEM_FLAG_FORWARD_ONLY,
        WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_INFINITE,
    };

    let mut partitions = Vec::new();

    let query_str = format!("ASSOCIATORS OF {{Win32_DiskDrive.DeviceID=\"{}\"}} WHERE AssocClass=Win32_DiskDriveToDiskPartition", disk_device_id.replace("\\", "\\\\"));
    let query = BSTR::from(&query_str);

    let enumerator: IEnumWbemClassObject = match unsafe {
        services.ExecQuery(
            &BSTR::from("WQL"),
            &query,
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None::<&IWbemContext>,
        )
    } {
        Ok(enumerator) => enumerator,
        Err(e) => {
            eprintln!(
                "[AuraOS] WMI Storage: partition query failed for {}: {:?}",
                disk_device_id, e
            );
            return partitions;
        }
    };
    let mut returned: u32 = 0;
    let mut partition_count = 0;
    loop {
        let mut objects: [Option<IWbemClassObject>; 1] = [None];
        let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
        if hr.is_err() || returned == 0 {
            break;
        }

        if let Some(object) = objects[0].as_mut() {
            let mut name_var: VARIANT = VARIANT::default();
            let mut size_var: VARIANT = VARIANT::default();
            let mut type_var: VARIANT = VARIANT::default();

            let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut name_var, None, None) };
            let hr2 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
            let hr3 = unsafe { object.Get(&BSTR::from("Type"), 0, &mut type_var, None, None) };

            let name = if hr1.is_ok() {
                variant_to_string(&name_var)
            } else {
                String::new()
            };
            let size = if hr2.is_ok() {
                variant_to_u64(&size_var)
            } else {
                0
            };
            let part_type = if hr3.is_ok() {
                variant_to_string(&type_var)
            } else {
                String::new()
            };

            if !name.is_empty() && size > 0 {
                let mount_point = get_windows_mount_point_for_partition(services, &name);
                partitions.push(PartitionInfo {
                    name,
                    mount_point,
                    total_bytes: Some(size),
                    available_bytes: None,
                    used_bytes: None,
                    file_system: if part_type.is_empty() {
                        None
                    } else {
                        Some(part_type)
                    },
                });
                partition_count += 1;
            }
        }
    }

    std::mem::drop(enumerator);
    eprintln!(
        "[AuraOS] WMI Storage: {} partition(s) found for disk {}",
        partition_count, disk_device_id
    );
    partitions
}

#[cfg(target_os = "windows")]
fn get_windows_mount_point_for_partition(
    services: &IWbemServices,
    partition_device_id: &str,
) -> Option<String> {
    use windows::core::BSTR;
    use windows::Win32::System::Wmi::{
        IEnumWbemClassObject, IWbemClassObject, IWbemContext, WBEM_FLAG_FORWARD_ONLY,
        WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_INFINITE,
    };

    let query_str = format!("ASSOCIATORS OF {{Win32_LogicalDiskToPartition.DeviceID=\"{}\"}} WHERE AssocClass=Win32_LogicalDiskToPartition", partition_device_id.replace("\\", "\\\\"));
    let query = BSTR::from(&query_str);

    let enumerator: IEnumWbemClassObject = match unsafe {
        services.ExecQuery(
            &BSTR::from("WQL"),
            &query,
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None::<&IWbemContext>,
        )
    } {
        Ok(enumerator) => enumerator,
        Err(e) => {
            eprintln!(
                "[AuraOS] WMI Storage: mount point query failed for {}: {:?}",
                partition_device_id, e
            );
            return None;
        }
    };
    let mut returned: u32 = 0;
    loop {
        let mut objects: [Option<IWbemClassObject>; 1] = [None];
        let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
        if hr.is_err() || returned == 0 {
            break;
        }

        if let Some(object) = objects[0].as_mut() {
            let mut device_id_var: VARIANT = VARIANT::default();

            let hr1 =
                unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
            let device_id = if hr1.is_ok() {
                variant_to_string(&device_id_var)
            } else {
                String::new()
            };

            if !device_id.is_empty() {
                return Some(device_id);
            }
        }
    }

    None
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

    #[test]
    fn normalize_cpu_vendor_intel() {
        assert_eq!(normalize_cpu_vendor("GenuineIntel".to_string()), "Intel");
    }

    #[test]
    fn normalize_cpu_vendor_amd() {
        assert_eq!(normalize_cpu_vendor("AuthenticAMD".to_string()), "AMD");
    }

    #[test]
    fn normalize_cpu_vendor_unknown() {
        assert_eq!(
            normalize_cpu_vendor("UnknownVendor".to_string()),
            "UnknownVendor"
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn parse_lspci_line_intel() {
        let line = "00:02.0 VGA compatible controller [0300]: Intel Corporation Core Processor Integrated Graphics Controller [8086:0046] (rev 18)";
        let result = parse_lspci_line(line);
        assert!(result.is_some());
        let adapter = result.unwrap();
        assert_eq!(adapter.manufacturer, Some("Intel".to_string()));
        assert_eq!(
            adapter.name,
            "Corporation Core Processor Integrated Graphics Controller"
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn parse_lspci_line_nvidia() {
        let line = "01:00.0 VGA compatible controller [0300]: NVIDIA Corporation GA102 [GeForce RTX 3080] [10de:2206] (rev a1)";
        let result = parse_lspci_line(line);
        assert!(result.is_some());
        let adapter = result.unwrap();
        assert_eq!(adapter.manufacturer, Some("NVIDIA".to_string()));
        assert_eq!(adapter.name, "Corporation GA102 [GeForce RTX 3080]");
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn parse_lspci_line_amd() {
        let line = "03:00.0 VGA compatible controller [0300]: Advanced Micro Devices, Inc. [AMD/ATI] Navi 21 [Radeon RX 6800/6800 XT/6900 XT] [1002:73bf] (rev c1)";
        let result = parse_lspci_line(line);
        assert!(result.is_some());
        let adapter = result.unwrap();
        assert_eq!(adapter.manufacturer, Some("Advanced".to_string()));
        assert_eq!(
            adapter.name,
            "Micro Devices, Inc. [AMD/ATI] Navi 21 [Radeon RX 6800/6800 XT/6900 XT]"
        );
    }

    #[test]
    fn parse_size_to_bytes_gb() {
        assert_eq!(parse_size_to_bytes("465.8G"), 465_800_000_000);
    }

    #[test]
    fn parse_size_to_bytes_mb() {
        assert_eq!(parse_size_to_bytes("513M"), 513_000_000);
    }

    #[test]
    fn parse_size_to_bytes_kb() {
        assert_eq!(parse_size_to_bytes("1024K"), 1_024_000);
    }

    #[test]
    fn determine_disk_type_nvme() {
        assert_eq!(
            determine_disk_type("nvme0n1", &Some("nvme".to_string()), None, &None),
            DiskType::Nvme
        );
    }

    #[test]
    fn determine_disk_type_usb() {
        assert_eq!(
            determine_disk_type("sdb", &Some("usb".to_string()), None, &None),
            DiskType::Removable
        );
    }

    #[test]
    fn determine_disk_type_optical() {
        assert_eq!(
            determine_disk_type("sr0", &Some("sata".to_string()), None, &None),
            DiskType::Optical
        );
    }

    #[test]
    fn determine_disk_type_rotational_hdd() {
        assert_eq!(
            determine_disk_type("sda", &Some("sata".to_string()), Some(1), &None),
            DiskType::Hdd
        );
    }

    #[test]
    fn determine_disk_type_rotational_ssd() {
        assert_eq!(
            determine_disk_type("sda", &Some("sata".to_string()), Some(0), &None),
            DiskType::Ssd
        );
    }

    #[cfg(target_os = "windows")]
    mod windows_tests {
        use super::*;

        #[test]
        fn sku_to_edition_windows_10_home() {
            assert_eq!(sku_to_edition(1), "Windows 10 Home");
        }

        #[test]
        fn sku_to_edition_windows_11_pro() {
            assert_eq!(sku_to_edition(49), "Windows 11 Pro");
        }
    }
}
