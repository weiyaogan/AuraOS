use serde::Serialize;
use std::process::Command;
use sysinfo::{Disks, System};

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
    let (cpu_manufacturer, cpu_model, current_freq_mhz, max_freq_mhz) = collect_cpu_info(&cpus, global_cpu);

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
    let (vendor_id, model_name) = if let Ok(output) = Command::new("cat").arg("/proc/cpuinfo").output() {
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
                        "model name" if model_name.is_none() => model_name = Some(value.to_string()),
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
    cpus: &[sysinfo::Cpu],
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
                if line_lower.contains("vga") || line_lower.contains("3d") || line_lower.contains("display") {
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
            if after_bracket.contains(':') && after_bracket.starts_with(|c: char| c.is_ascii_hexdigit()) {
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
            if after_bracket.contains(':') && after_bracket.starts_with(|c: char| c.is_ascii_hexdigit()) {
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
        (capitalize_first(&distribution_id), version_str.to_string(), None)
    } else {
        // Fallback
        (name.unwrap_or_else(|| "Linux".to_string()), version_str.to_string(), edition)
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
    (System::name(), System::os_version(), System::long_os_version())
}

// ========== Platform-specific Storage detection ==========

#[cfg(target_os = "linux")]
fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
    // Use lsblk JSON output for structured storage information
    if let Ok(output) = Command::new("lsblk").args(["-J", "-o", "NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT,MODEL,TRAN,ROTA"]).output() {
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
    let blockdevices = value["blockdevices"].as_array().ok_or("No blockdevices array")?;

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

        let model = device["model"].as_str().map(|s| s.trim()).filter(|s| !s.is_empty()).map(String::from);
        let transport = device["tran"].as_str().map(|s| s.trim()).filter(|s| !s.is_empty()).map(String::from);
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
                    let part_fstype = child["fstype"].as_str().map(|s| s.trim()).filter(|s| !s.is_empty()).map(String::from);
                    let part_mountpoint = child["mountpoint"].as_str().map(|s| s.trim()).filter(|s| !s.is_empty()).map(String::from);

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

fn determine_disk_type(name: &str, transport: &Option<String>, rota: Option<u8>, model: &Option<String>) -> DiskType {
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
    if let Ok(output) = Command::new("df").args(["--output=avail,used", "-B1", mount_point]).output() {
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
                mount_point: if mount_point.is_empty() { None } else { Some(mount_point) },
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
                mount_point: if mount_point.is_empty() { None } else { Some(mount_point) },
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
fn get_windows_cpu_info() -> Result<(String, String, Option<u64>, Option<u64>), Box<dyn std::error::Error>> {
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

        let query = OsStr::new("SELECT Name, Manufacturer, CurrentClockSpeed, MaxClockSpeed FROM Win32_Processor").encode_wide().chain(Some(0)).collect::<Vec<_>>();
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
        let mut current_freq_mhz = None;
        let mut max_freq_mhz = None;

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

            let mut curr_freq_var = VARIANT::default();
            let curr_freq_prop = OsStr::new("CurrentClockSpeed").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let hr = (*object).Get(windows_sys::core::PCWSTR(curr_freq_prop.as_ptr()), 0, &mut curr_freq_var, std::ptr::null_mut(), std::ptr::null_mut());
            if hr >= 0 {
                let freq = variant_to_u32(&curr_freq_var);
                if freq > 0 {
                    current_freq_mhz = Some(freq as u64);
                }
            }

            let mut max_freq_var = VARIANT::default();
            let max_freq_prop = OsStr::new("MaxClockSpeed").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let hr = (*object).Get(windows_sys::core::PCWSTR(max_freq_prop.as_ptr()), 0, &mut max_freq_var, std::ptr::null_mut(), std::ptr::null_mut());
            if hr >= 0 {
                let freq = variant_to_u32(&max_freq_var);
                if freq > 0 {
                    max_freq_mhz = Some(freq as u64);
                }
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

        Ok((cpu_manufacturer, cpu_name, current_freq_mhz, max_freq_mhz))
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
fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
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
            return (None, None, Vec::new());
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
            return (None, None, Vec::new());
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
            return (None, None, Vec::new());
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
            return (None, None, Vec::new());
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
            return (None, None, Vec::new());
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
            return (None, None, Vec::new());
        }

        let mut adapters = Vec::new();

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
                if !name.is_empty() {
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

            (*object).Release();
        }

        (*enumerator).Release();
        (*services).Release();
        (*locator).Release();
        CoUninitialize();

        let (primary_name, primary_manufacturer) = if let Some(first) = adapters.first() {
            (Some(first.name.clone()), first.manufacturer.clone())
        } else {
            (None, None)
        };

        (primary_name, primary_manufacturer, adapters)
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
fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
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
            return (System::name(), System::os_version(), System::os_version());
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
            return (System::name(), System::os_version(), System::os_version());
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
            return (System::name(), System::os_version(), System::os_version());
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
            return (System::name(), System::os_version(), System::os_version());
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
            return (System::name(), System::os_version(), System::os_version());
        }

        let query = OsStr::new("SELECT Caption, Version, BuildNumber, OperatingSystemSKU FROM Win32_OperatingSystem").encode_wide().chain(Some(0)).collect::<Vec<_>>();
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
            return (System::name(), System::os_version(), System::os_version());
        }

        let mut name = None;
        let mut version = None;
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
            let mut sku_var = VARIANT::default();
            let sku_prop = OsStr::new("OperatingSystemSKU").encode_wide().chain(Some(0)).collect::<Vec<_>>();

            let hr1 = (*object).Get(windows_sys::core::PCWSTR(caption_prop.as_ptr()), 0, &mut caption_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr2 = (*object).Get(windows_sys::core::PCWSTR(version_prop.as_ptr()), 0, &mut version_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr3 = (*object).Get(windows_sys::core::PCWSTR(build_prop.as_ptr()), 0, &mut build_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr4 = (*object).Get(windows_sys::core::PCWSTR(sku_prop.as_ptr()), 0, &mut sku_var, std::ptr::null_mut(), std::ptr::null_mut());

            if hr1 >= 0 && hr2 >= 0 && hr3 >= 0 {
                let caption = variant_to_string(&caption_var);
                let ver = variant_to_string(&version_var);
                let build = variant_to_string(&build_var);

                name = Some(caption.clone());
                version = Some(ver);

                // Determine edition from SKU if available
                if hr4 >= 0 {
                    let sku = variant_to_u32(&sku_var);
                    let edition_str = sku_to_edition(sku);
                    edition = Some(format!("{} (Build {})", edition_str, build));
                } else {
                    edition = Some(format!("{} (Build {})", caption, build));
                }
            }

            (*object).Release();
        }

        (*enumerator).Release();
        (*services).Release();
        (*locator).Release();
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
    }.to_string()
}

#[cfg(target_os = "windows")]
fn get_windows_storage_info() -> Vec<PhysicalDiskInfo> {
    // Windows storage detection using WMI Win32_DiskDrive and Win32_DiskPartition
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
            return fallback_storage_info();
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
            return fallback_storage_info();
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
            return fallback_storage_info();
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
            return fallback_storage_info();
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
            return fallback_storage_info();
        }

        // Get physical disks
        let query = OsStr::new("SELECT DeviceID, Model, Size, MediaType, InterfaceType FROM Win32_DiskDrive").encode_wide().chain(Some(0)).collect::<Vec<_>>();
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
            return fallback_storage_info();
        }

        let mut physical_disks = Vec::new();

        loop {
            let mut object: *mut IWbemClassObject = std::ptr::null_mut();
            let mut returned: u32 = 0;
            let hr = (*enumerator).Next(WBEM_INFINITE, 1, &mut object, &mut returned);
            if hr < 0 || returned == 0 {
                break;
            }

            let mut device_id_var = VARIANT::default();
            let device_id_prop = OsStr::new("DeviceID").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let mut model_var = VARIANT::default();
            let model_prop = OsStr::new("Model").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let mut size_var = VARIANT::default();
            let size_prop = OsStr::new("Size").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let mut media_type_var = VARIANT::default();
            let media_type_prop = OsStr::new("MediaType").encode_wide().chain(Some(0)).collect::<Vec<_>>();
            let mut interface_var = VARIANT::default();
            let interface_prop = OsStr::new("InterfaceType").encode_wide().chain(Some(0)).collect::<Vec<_>>();

            let hr1 = (*object).Get(windows_sys::core::PCWSTR(device_id_prop.as_ptr()), 0, &mut device_id_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr2 = (*object).Get(windows_sys::core::PCWSTR(model_prop.as_ptr()), 0, &mut model_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr3 = (*object).Get(windows_sys::core::PCWSTR(size_prop.as_ptr()), 0, &mut size_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr4 = (*object).Get(windows_sys::core::PCWSTR(media_type_prop.as_ptr()), 0, &mut media_type_var, std::ptr::null_mut(), std::ptr::null_mut());
            let hr5 = (*object).Get(windows_sys::core::PCWSTR(interface_prop.as_ptr()), 0, &mut interface_var, std::ptr::null_mut(), std::ptr::null_mut());

            let device_id = if hr1 >= 0 { variant_to_string(&device_id_var) } else { String::new() };
            let model = if hr2 >= 0 { Some(variant_to_string(&model_var)) } else { None };
            let size = if hr3 >= 0 { variant_to_u64(&size_var) } else { 0 };
            let media_type = if hr4 >= 0 { variant_to_string(&media_type_var) } else { String::new() };
            let interface_type = if hr5 >= 0 { variant_to_string(&interface_var) } else { String::new() };

            if !device_id.is_empty() && size > 0 {
                // Get partitions for this disk
                let partitions = get_windows_partitions_for_disk(services, &device_id);

                let disk_type = if media_type.to_lowercase().contains("removable") || interface_type.to_lowercase().contains("usb") {
                    DiskType::Removable
                } else if media_type.to_lowercase().contains("ssd") || model.as_ref().map_or(false, |m| m.to_lowercase().contains("ssd")) {
                    DiskType::Ssd
                } else if media_type.to_lowercase().contains("hdd") || media_type.to_lowercase().contains("fixed") {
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

            (*object).Release();
        }

        (*enumerator).Release();
        (*services).Release();
        (*locator).Release();
        CoUninitialize();

        if physical_disks.is_empty() {
            fallback_storage_info()
        } else {
            physical_disks
        }
    }
}

#[cfg(target_os = "windows")]
fn variant_to_u64(variant: &VARIANT) -> u64 {
    use windows_sys::Win32::System::Variant::{VariantChangeType, VT_UI8};
    unsafe {
        let mut result = VARIANT::default();
        let hr = VariantChangeType(&mut result, variant, 0, VT_UI8);
        if hr < 0 {
            // Try I8
            let hr = VariantChangeType(&mut result, variant, 0, VT_I8);
            if hr < 0 {
                return 0;
            }
            return *result.Anonymous.Anonymous.llVal as u64;
        }
        *result.Anonymous.Anonymous.ullVal
    }
}

#[cfg(target_os = "windows")]
fn get_windows_partitions_for_disk(services: *mut windows_sys::Win32::System::Wmi::IWbemServices, disk_device_id: &str) -> Vec<PartitionInfo> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::*;
    use windows_sys::Win32::System::Com::*;
    use windows_sys::Win32::System::Ole::*;
    use windows_sys::Win32::System::Variant::*;
    use windows_sys::Win32::System::Wmi::*;

    let mut partitions = Vec::new();

    // Query partitions associated with this disk
    let query_str = format!("ASSOCIATORS OF {{Win32_DiskDrive.DeviceID=\"{}\"}} WHERE AssocClass=Win32_DiskDriveToDiskPartition", disk_device_id.replace("\\", "\\\\"));
    let query = OsStr::new(&query_str).encode_wide().chain(Some(0)).collect::<Vec<_>>();

    let mut enumerator: *mut IEnumWbemClassObject = std::ptr::null_mut();
    let hr = (*services).ExecQuery(
        windows_sys::core::PCWSTR(OsStr::new("WQL").encode_wide().chain(Some(0)).collect::<Vec<_>>().as_ptr()),
        windows_sys::core::PCWSTR(query.as_ptr()),
        WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
        std::ptr::null_mut(),
        &mut enumerator,
    );
    if hr < 0 {
        return partitions;
    }

    loop {
        let mut object: *mut IWbemClassObject = std::ptr::null_mut();
        let mut returned: u32 = 0;
        let hr = (*enumerator).Next(WBEM_INFINITE, 1, &mut object, &mut returned);
        if hr < 0 || returned == 0 {
            break;
        }

        let mut name_var = VARIANT::default();
        let name_prop = OsStr::new("DeviceID").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut size_var = VARIANT::default();
        let size_prop = OsStr::new("Size").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut type_var = VARIANT::default();
        let type_prop = OsStr::new("Type").encode_wide().chain(Some(0)).collect::<Vec<_>>();

        let hr1 = (*object).Get(windows_sys::core::PCWSTR(name_prop.as_ptr()), 0, &mut name_var, std::ptr::null_mut(), std::ptr::null_mut());
        let hr2 = (*object).Get(windows_sys::core::PCWSTR(size_prop.as_ptr()), 0, &mut size_var, std::ptr::null_mut(), std::ptr::null_mut());
        let hr3 = (*object).Get(windows_sys::core::PCWSTR(type_prop.as_ptr()), 0, &mut type_var, std::ptr::null_mut(), std::ptr::null_mut());

        let name = if hr1 >= 0 { variant_to_string(&name_var) } else { String::new() };
        let size = if hr2 >= 0 { variant_to_u64(&size_var) } else { 0 };
        let part_type = if hr3 >= 0 { variant_to_string(&type_var) } else { String::new() };

        if !name.is_empty() && size > 0 {
            // Try to get logical disk (mount point) for this partition
            let mount_point = get_windows_mount_point_for_partition(services, &name);

            partitions.push(PartitionInfo {
                name,
                mount_point,
                total_bytes: Some(size),
                available_bytes: None, // Would need additional query
                used_bytes: None,
                file_system: if part_type.is_empty() { None } else { Some(part_type) },
            });
        }

        (*object).Release();
    }

    (*enumerator).Release();
    partitions
}

#[cfg(target_os = "windows")]
fn get_windows_mount_point_for_partition(services: *mut windows_sys::Win32::System::Wmi::IWbemServices, partition_device_id: &str) -> Option<String> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Foundation::*;
    use windows_sys::Win32::System::Com::*;
    use windows_sys::Win32::System::Ole::*;
    use windows_sys::Win32::System::Variant::*;
    use windows_sys::Win32::System::Wmi::*;

    // Query logical disk associated with this partition
    let query_str = format!("ASSOCIATORS OF {{Win32_DiskPartition.DeviceID=\"{}\"}} WHERE AssocClass=Win32_LogicalDiskToPartition", partition_device_id.replace("\\", "\\\\"));
    let query = OsStr::new(&query_str).encode_wide().chain(Some(0)).collect::<Vec<_>>();

    let mut enumerator: *mut IEnumWbemClassObject = std::ptr::null_mut();
    let hr = (*services).ExecQuery(
        windows_sys::core::PCWSTR(OsStr::new("WQL").encode_wide().chain(Some(0)).collect::<Vec<_>>().as_ptr()),
        windows_sys::core::PCWSTR(query.as_ptr()),
        WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
        std::ptr::null_mut(),
        &mut enumerator,
    );
    if hr < 0 {
        return None;
    }

    loop {
        let mut object: *mut IWbemClassObject = std::ptr::null_mut();
        let mut returned: u32 = 0;
        let hr = (*enumerator).Next(WBEM_INFINITE, 1, &mut object, &mut returned);
        if hr < 0 || returned == 0 {
            break;
        }

        let mut device_id_var = VARIANT::default();
        let device_id_prop = OsStr::new("DeviceID").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut free_space_var = VARIANT::default();
        let free_space_prop = OsStr::new("FreeSpace").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut size_var = VARIANT::default();
        let size_prop = OsStr::new("Size").encode_wide().chain(Some(0)).collect::<Vec<_>>();
        let mut fs_var = VARIANT::default();
        let fs_prop = OsStr::new("FileSystem").encode_wide().chain(Some(0)).collect::<Vec<_>>();

        let hr1 = (*object).Get(windows_sys::core::PCWSTR(device_id_prop.as_ptr()), 0, &mut device_id_var, std::ptr::null_mut(), std::ptr::null_mut());
        let hr2 = (*object).Get(windows_sys::core::PCWSTR(free_space_prop.as_ptr()), 0, &mut free_space_var, std::ptr::null_mut(), std::ptr::null_mut());
        let hr3 = (*object).Get(windows_sys::core::PCWSTR(size_prop.as_ptr()), 0, &mut size_var, std::ptr::null_mut(), std::ptr::null_mut());
        let hr4 = (*object).Get(windows_sys::core::PCWSTR(fs_prop.as_ptr()), 0, &mut fs_var, std::ptr::null_mut(), std::ptr::null_mut());

        let device_id = if hr1 >= 0 { variant_to_string(&device_id_var) } else { String::new() };
        let free_space = if hr2 >= 0 { variant_to_u64(&free_space_var) } else { 0 };
        let size = if hr3 >= 0 { variant_to_u64(&size_var) } else { 0 };
        let fs = if hr4 >= 0 { Some(variant_to_string(&fs_var)) } else { None };

        (*object).Release();
        (*enumerator).Release();

        if !device_id.is_empty() {
            // We found the logical disk, but we can't easily update the partition info from here
            // Just return the mount point (drive letter)
            return Some(device_id);
        }
    }

    (*enumerator).Release();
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
        assert_eq!(normalize_cpu_vendor("UnknownVendor".to_string()), "UnknownVendor");
    }

    #[test]
    fn parse_lspci_line_intel() {
        let line = "00:02.0 VGA compatible controller [0300]: Intel Corporation Core Processor Integrated Graphics Controller [8086:0046] (rev 18)";
        let result = parse_lspci_line(line);
        assert!(result.is_some());
        let adapter = result.unwrap();
        assert_eq!(adapter.manufacturer, Some("Intel".to_string()));
        assert_eq!(adapter.name, "Corporation Core Processor Integrated Graphics Controller");
    }

    #[test]
    fn parse_lspci_line_nvidia() {
        let line = "01:00.0 VGA compatible controller [0300]: NVIDIA Corporation GA102 [GeForce RTX 3080] [10de:2206] (rev a1)";
        let result = parse_lspci_line(line);
        assert!(result.is_some());
        let adapter = result.unwrap();
        assert_eq!(adapter.manufacturer, Some("NVIDIA".to_string()));
        assert_eq!(adapter.name, "Corporation GA102 [GeForce RTX 3080]");
    }

    #[test]
    fn parse_lspci_line_amd() {
        let line = "03:00.0 VGA compatible controller [0300]: Advanced Micro Devices, Inc. [AMD/ATI] Navi 21 [Radeon RX 6800/6800 XT/6900 XT] [1002:73bf] (rev c1)";
        let result = parse_lspci_line(line);
        assert!(result.is_some());
        let adapter = result.unwrap();
        assert_eq!(adapter.manufacturer, Some("Advanced".to_string()));
        assert_eq!(adapter.name, "Micro Devices, Inc. [AMD/ATI] Navi 21 [Radeon RX 6800/6800 XT/6900 XT]");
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
        assert_eq!(determine_disk_type("nvme0n1", &Some("nvme".to_string()), None, &None), DiskType::Nvme);
    }

    #[test]
    fn determine_disk_type_usb() {
        assert_eq!(determine_disk_type("sdb", &Some("usb".to_string()), None, &None), DiskType::Removable);
    }

    #[test]
    fn determine_disk_type_optical() {
        assert_eq!(determine_disk_type("sr0", &Some("sata".to_string()), None, &None), DiskType::Optical);
    }

    #[test]
    fn determine_disk_type_rotational_hdd() {
        assert_eq!(determine_disk_type("sda", &Some("sata".to_string()), Some(1), &None), DiskType::Hdd);
    }

    #[test]
    fn determine_disk_type_rotational_ssd() {
        assert_eq!(determine_disk_type("sda", &Some("sata".to_string()), Some(0), &None), DiskType::Ssd);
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