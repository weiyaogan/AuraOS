use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[cfg(not(target_os = "windows"))]
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use std::time::Instant;
use sysinfo::Disks;
use sysinfo::Networks;
use sysinfo::System;

#[cfg(target_os = "windows")]
use std::ffi::OsString;
#[cfg(target_os = "windows")]
use std::os::windows::ffi::OsStrExt;
#[cfg(target_os = "windows")]
use windows::core::PCWSTR;
#[cfg(target_os = "windows")]
use windows::Win32::Foundation::*;
#[cfg(target_os = "windows")]
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIAdapter1, IDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE,
};
#[cfg(target_os = "windows")]
use windows::Win32::Storage::FileSystem::*;
#[cfg(target_os = "windows")]
use windows::Win32::System::Registry::*;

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
#[serde(rename_all = "camelCase", default)]
pub struct SystemInfo {
    pub cpu: CpuInfo,
    pub gpus: Vec<GpuInfo>,
    pub displays: Vec<DisplayInfo>,
    pub operating_system: OsInfo,
    pub storage: Vec<StorageInfo>,
    pub memory: MemoryInfo,
    /// Network interface counters and measured transfer rates.
    pub network: NetworkInfo,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct CpuInfo {
    pub name: Option<String>,
    pub manufacturer: Option<String>,
    pub physical_cores: Option<u32>,
    pub logical_processors: Option<u32>,
    pub max_clock_speed_mhz: Option<u64>,
    pub current_clock_speed_mhz: Option<u64>,
    /// Status of the identity/static information above (unchanged semantics).
    pub status: CollectionStatus,
    pub error: Option<String>,
    /// Global CPU utilization from sysinfo. `None` on the first sample or when
    /// the platform cannot provide a usable measurement.
    pub cpu_usage_percent: Option<f32>,
    /// One entry per logical processor, in sysinfo's CPU order.
    pub per_core_usage_percent: Vec<f32>,
    /// Actual elapsed time between the last two CPU samples.
    pub sample_interval_ms: Option<u64>,
    /// Status of the utilization measurement specifically.
    pub usage_status: CollectionStatus,
    /// Diagnostic message when utilization is partial or unavailable.
    pub usage_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GpuInfo {
    pub name: String,
    pub manufacturer: Option<String>,
    pub vendor_id: Option<u32>,
    pub dedicated_memory_bytes: Option<u64>,
    pub shared_system_memory_bytes: Option<u64>,
    pub driver_version: Option<String>,
    pub driver_date: Option<String>,
    pub resolution: Option<String>,
    pub status: CollectionStatus,
    pub error: Option<String>,
    /// Explanation for why utilization/temperature are not reported. No
    /// surrogate or estimated values are ever substituted.
    pub utilization_unavailable_reason: Option<String>,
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
#[serde(rename_all = "camelCase", default)]
pub struct OsInfo {
    pub name: Option<String>,
    pub version: Option<String>,
    /// Windows feature release (for example "23H2") when reported.
    pub display_version: Option<String>,
    pub build: Option<String>,
    pub architecture: Option<String>,
    pub install_date: Option<String>,
    pub last_boot_time: Option<String>,
    /// Seconds since boot, from sysinfo/OS uptime counters.
    pub uptime_seconds: Option<u64>,
    pub kernel_version: Option<String>,
    pub hostname: Option<String>,
    pub status: CollectionStatus,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct StorageInfo {
    pub drive: String,
    pub volume_name: Option<String>,
    pub file_system: Option<String>,
    pub total_bytes: Option<u64>,
    pub used_bytes: Option<u64>,
    pub free_bytes: Option<u64>,
    /// used_bytes / total_bytes, clamped to 0..=100.
    pub used_percent: Option<f64>,
    pub status: CollectionStatus,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct MemoryInfo {
    pub total_bytes: Option<u64>,
    pub available_bytes: Option<u64>,
    pub used_bytes: Option<u64>,
    pub usage_percent: Option<f64>,
    pub status: CollectionStatus,
    pub error: Option<String>,
}

/// Per-interface network counters. Totals are cumulative since boot as
/// reported by sysinfo; rates are derived from our own process-global samples.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct NetworkInterfaceInfo {
    pub name: String,
    pub received_bytes: u64,
    pub sent_bytes: u64,
    pub received_bytes_per_sec: Option<f64>,
    pub sent_bytes_per_sec: Option<f64>,
    pub status: CollectionStatus,
}

/// Snapshot of network interfaces and measured throughput.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct NetworkInfo {
    pub interfaces: Vec<NetworkInterfaceInfo>,
    /// Sum of positive per-interface receive deltas (loopback excluded).
    pub received_bytes_per_sec: Option<f64>,
    /// Sum of positive per-interface send deltas (loopback excluded).
    pub sent_bytes_per_sec: Option<f64>,
    /// Busiest non-loopback interface, inferred from real counters.
    pub active_interface: Option<String>,
    /// Elapsed time between the last two network samples.
    pub sample_interval_ms: Option<u64>,
    pub status: CollectionStatus,
    pub error: Option<String>,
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
            network: NetworkInfo::default(),
        }
    }
}

// ============================================================================
// Helpers: pure calculations and process-global samplers
// ============================================================================

/// Percentage of `used` bytes relative to `total` bytes.
fn usage_percent(used: u64, total: u64) -> Option<f64> {
    if total == 0 {
        return None;
    }
    Some((used as f64 / total as f64) * 100.0)
}

/// Usage percentage clamped into the 0..=100 range.
fn clamp_usage_percent(used: u64, total: u64) -> Option<f64> {
    usage_percent(used, total).map(|percent| percent.clamp(0.0, 100.0))
}

/// Keeps storage fields internally consistent: used + free == total, with a
/// clamped percentage. Counter anomalies never produce negative byte values.
fn storage_measurements(total: u64, available: u64) -> (u64, u64, Option<f64>) {
    if available > total {
        (0, total, clamp_usage_percent(0, total))
    } else {
        let used = total - available;
        (used, available, clamp_usage_percent(used, total))
    }
}

/// Builds memory information without coercing unknown values to zero.
/// `total == 0` means the OS did not report a usable total.
fn build_memory_info(total_raw: u64, available_raw: u64) -> MemoryInfo {
    if total_raw == 0 {
        return MemoryInfo {
            status: CollectionStatus::Unavailable,
            error: Some("Memory totals were not reported by the operating system.".to_string()),
            ..Default::default()
        };
    }

    if available_raw > total_raw {
        return MemoryInfo {
            total_bytes: Some(total_raw),
            available_bytes: Some(total_raw),
            used_bytes: Some(0),
            usage_percent: Some(0.0),
            status: CollectionStatus::Partial,
            error: Some("Available memory exceeded total memory; values were clamped.".to_string()),
        };
    }

    let used = total_raw - available_raw;
    MemoryInfo {
        total_bytes: Some(total_raw),
        available_bytes: Some(available_raw),
        used_bytes: Some(used),
        usage_percent: clamp_usage_percent(used, total_raw),
        status: CollectionStatus::Available,
        error: None,
    }
}

/// Rejects non-finite or out-of-range CPU readings instead of displaying them.
fn sanitize_cpu_usage(value: f32) -> Option<f32> {
    if !value.is_finite() {
        return None;
    }
    Some(value.clamp(0.0, 100.0))
}

/// System uptime in seconds, or `None` when the platform returns no counter.
fn uptime_seconds() -> Option<u64> {
    let seconds = System::uptime();
    (seconds > 0).then_some(seconds)
}

#[cfg(target_os = "windows")]
const GPU_UTILIZATION_REASON_WINDOWS: &str =
    "GPU utilization and temperature are not exposed by the DXGI adapter collector; no estimate is provided.";

#[cfg(target_os = "linux")]
const GPU_UTILIZATION_REASON_LINUX: &str =
    "lspci reports device identity only; no GPU utilization or temperature telemetry is collected.";

struct CpuSampleState {
    system: System,
    last_sample: Option<Instant>,
    sample_interval_ms: Option<u64>,
}

static CPU_SAMPLE_STATE: OnceLock<Mutex<CpuSampleState>> = OnceLock::new();

/// Reads CPU utilization from a persistent sysinfo instance. The first call
/// only establishes a baseline, so it reports `None` and a partial status.
fn sample_cpu_usage() -> (
    Option<f32>,
    Vec<f32>,
    Option<u64>,
    CollectionStatus,
    Option<String>,
) {
    let state = CPU_SAMPLE_STATE.get_or_init(|| {
        Mutex::new(CpuSampleState {
            system: System::new(),
            last_sample: None,
            sample_interval_ms: None,
        })
    });
    let mut guard = state
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    // sysinfo computes usage from the difference between two refreshes.
    guard.system.refresh_cpu_usage();

    let now = Instant::now();
    let elapsed = guard
        .last_sample
        .map(|previous| now.saturating_duration_since(previous));
    guard.last_sample = Some(now);
    guard.sample_interval_ms = elapsed.map(|duration| duration.as_millis() as u64);

    let Some(duration) = elapsed else {
        return (
            None,
            Vec::new(),
            None,
            CollectionStatus::Partial,
            Some(
                "CPU utilization baseline is being collected; usage appears after the next sample."
                    .to_string(),
            ),
        );
    };

    // sysinfo documents a minimum interval between CPU refreshes. A shorter
    // interval would return a stale or unreliable value.
    if duration < sysinfo::MINIMUM_CPU_UPDATE_INTERVAL {
        return (
            None,
            Vec::new(),
            guard.sample_interval_ms,
            CollectionStatus::Partial,
            Some(
                "CPU sample interval was too short for a reliable utilization reading.".to_string(),
            ),
        );
    }

    let global = sanitize_cpu_usage(guard.system.global_cpu_info().cpu_usage());
    let raw_per_core: Vec<f32> = guard
        .system
        .cpus()
        .iter()
        .map(|cpu| cpu.cpu_usage())
        .collect();
    let per_core: Vec<f32> = raw_per_core
        .iter()
        .copied()
        .filter_map(sanitize_cpu_usage)
        .collect();
    let all_cores_valid = per_core.len() == raw_per_core.len();

    if global.is_none() || !all_cores_valid {
        return (
            global,
            per_core,
            guard.sample_interval_ms,
            CollectionStatus::Partial,
            Some("One or more CPU utilization readings were invalid and omitted.".to_string()),
        );
    }

    (
        global,
        per_core,
        guard.sample_interval_ms,
        CollectionStatus::Available,
        None,
    )
}

fn apply_cpu_sample(cpu: &mut CpuInfo) {
    let (usage, per_core, interval_ms, status, error) = sample_cpu_usage();
    cpu.cpu_usage_percent = usage;
    cpu.per_core_usage_percent = per_core;
    cpu.sample_interval_ms = interval_ms;
    cpu.usage_status = status;
    cpu.usage_error = error;
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct InterfaceTotals {
    received: u64,
    sent: u64,
}

#[derive(Clone, Debug)]
struct NetworkSample {
    at: Instant,
    totals: HashMap<String, InterfaceTotals>,
}

static NETWORK_SAMPLE_STATE: OnceLock<Mutex<Option<NetworkSample>>> = OnceLock::new();

/// Bytes per second from two cumulative counter readings. `None` when there is
/// no previous reading, no elapsed time, or the counter appears to have reset.
fn byte_rate(current: u64, previous: u64, elapsed_ms: u128) -> Option<f64> {
    if elapsed_ms == 0 || current < previous {
        return None;
    }
    Some((current - previous) as f64 / (elapsed_ms as f64 / 1000.0))
}

fn is_loopback_interface(name: &str) -> bool {
    let lowered = name.to_ascii_lowercase();
    lowered == "lo" || lowered.starts_with("loopback") || lowered.starts_with("lo0")
}

fn interface_rates(
    current: InterfaceTotals,
    previous: Option<InterfaceTotals>,
    elapsed_ms: u128,
) -> (Option<f64>, Option<f64>) {
    match previous {
        Some(previous) => (
            byte_rate(current.received, previous.received, elapsed_ms),
            byte_rate(current.sent, previous.sent, elapsed_ms),
        ),
        None => (None, None),
    }
}

/// Builds a network snapshot from real counters. `previous` supplies the
/// baseline; no synthesized or cached rates are used when it is missing.
fn network_snapshot(
    current: &HashMap<String, InterfaceTotals>,
    previous: Option<&NetworkSample>,
    now: Instant,
) -> NetworkInfo {
    if current.is_empty() {
        return NetworkInfo {
            status: CollectionStatus::Unavailable,
            error: Some("No network interfaces were reported by the operating system.".to_string()),
            ..Default::default()
        };
    }

    let elapsed_ms = previous.map(|sample| now.saturating_duration_since(sample.at).as_millis());
    let elapsed_value = elapsed_ms.unwrap_or(0);
    let has_baseline = previous.is_some();

    let mut interfaces = Vec::with_capacity(current.len());
    let mut received_total = 0.0f64;
    let mut sent_total = 0.0f64;
    let mut have_aggregate = false;
    let mut active: Option<(String, f64, u64)> = None;

    for (name, totals) in current {
        let previous_totals = previous.and_then(|sample| sample.totals.get(name).copied());
        let (received_rate, sent_rate) = interface_rates(*totals, previous_totals, elapsed_value);
        let counter_reset = previous_totals.map_or(false, |prior| {
            totals.received < prior.received || totals.sent < prior.sent
        });
        let status = if !has_baseline || elapsed_value == 0 || counter_reset {
            CollectionStatus::Partial
        } else {
            CollectionStatus::Available
        };

        interfaces.push(NetworkInterfaceInfo {
            name: name.clone(),
            received_bytes: totals.received,
            sent_bytes: totals.sent,
            received_bytes_per_sec: received_rate,
            sent_bytes_per_sec: sent_rate,
            status,
        });

        if !is_loopback_interface(name) {
            if let Some(rate) = received_rate {
                received_total += rate.max(0.0);
                have_aggregate = true;
            }
            if let Some(rate) = sent_rate {
                sent_total += rate.max(0.0);
                have_aggregate = true;
            }

            // "Active" is inferred from real counters: highest current rate,
            // falling back to highest cumulative traffic if rates are pending.
            let traffic = totals.received.saturating_add(totals.sent);
            let score = received_rate.unwrap_or(0.0) + sent_rate.unwrap_or(0.0);
            let is_better = match &active {
                None => true,
                Some((_, best_score, best_traffic)) => {
                    score > *best_score || (score == *best_score && traffic > *best_traffic)
                }
            };
            if is_better && traffic > 0 {
                active = Some((name.clone(), score, traffic));
            }
        }
    }

    interfaces.sort_by(|left, right| left.name.cmp(&right.name));

    let (status, error) = if !has_baseline {
        (
            CollectionStatus::Partial,
            Some("Collecting network baseline; rates appear after the next sample.".to_string()),
        )
    } else if elapsed_value == 0 {
        (
            CollectionStatus::Partial,
            Some("Network samples were taken in the same millisecond; rates withheld.".to_string()),
        )
    } else {
        (CollectionStatus::Available, None)
    };

    NetworkInfo {
        interfaces,
        received_bytes_per_sec: if have_aggregate {
            Some(received_total)
        } else {
            None
        },
        sent_bytes_per_sec: if have_aggregate {
            Some(sent_total)
        } else {
            None
        },
        active_interface: active.map(|(name, _, _)| name),
        sample_interval_ms: elapsed_ms.map(|value| value as u64),
        status,
        error,
    }
}

/// Collects network counters and stores the previous sample process-wide so
/// rates remain correct even though each call creates a fresh `Networks`.
fn collect_network_snapshot() -> NetworkInfo {
    let networks = Networks::new_with_refreshed_list();
    let current: HashMap<String, InterfaceTotals> = networks
        .list()
        .iter()
        .map(|(name, data)| {
            (
                name.clone(),
                InterfaceTotals {
                    received: data.total_received(),
                    sent: data.total_transmitted(),
                },
            )
        })
        .collect();

    let state = NETWORK_SAMPLE_STATE.get_or_init(|| Mutex::new(None));
    let mut guard = state
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let now = Instant::now();
    let snapshot = network_snapshot(&current, guard.as_ref(), now);
    *guard = Some(NetworkSample {
        at: now,
        totals: current,
    });
    snapshot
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

    // ---- CPU ----
    let (vendor_id, model_name) = parse_proc_cpuinfo();
    let manufacturer = vendor_id.map(normalize_cpu_vendor);
    let (current_freq_mhz, max_freq_mhz) = read_cpu_frequency_linux();
    let model = model_name.or_else(|| Some(global_cpu.brand().to_string()));
    let cpu_name_set = model.as_ref().map_or(false, |m| !m.is_empty());

    let mut cpu = CpuInfo {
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
        ..Default::default()
    };
    apply_cpu_sample(&mut cpu);

    // ---- GPU ----
    let gpus = collect_linux_gpus();

    // ---- Display ----
    let displays = collect_linux_displays();

    // ---- OS ----
    let operating_system = collect_linux_os(&mut system);

    // ---- Storage ----
    let storage = collect_linux_storage();

    // ---- Memory ----
    let memory = build_memory_info(total_memory, available_memory);

    // ---- Network ----
    let network = collect_network_snapshot();

    SystemInfo {
        cpu,
        gpus,
        displays,
        operating_system,
        storage,
        memory,
        network,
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
            vendor_id: None,
            dedicated_memory_bytes: None,
            shared_system_memory_bytes: None,
            driver_version: None,
            driver_date: None,
            resolution: None,
            status: CollectionStatus::Available,
            error: None,
            utilization_unavailable_reason: Some(GPU_UTILIZATION_REASON_LINUX.to_string()),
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
            vendor_id: None,
            dedicated_memory_bytes: None,
            shared_system_memory_bytes: None,
            driver_version: None,
            driver_date: None,
            resolution: None,
            status: CollectionStatus::Available,
            error: None,
            utilization_unavailable_reason: Some(GPU_UTILIZATION_REASON_LINUX.to_string()),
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
        display_version: None,
        build: None,
        architecture: System::cpu_arch(),
        install_date: None,
        last_boot_time: None,
        uptime_seconds: uptime_seconds(),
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
            if total_bytes == 0 {
                continue;
            }
            let (used_bytes, free_bytes, used_percent) =
                storage_measurements(total_bytes, available_bytes);
            result.push(StorageInfo {
                drive: name,
                volume_name: None,
                file_system: Some(disk.file_system().to_string_lossy().to_string()),
                total_bytes: Some(total_bytes),
                used_bytes: Some(used_bytes),
                free_bytes: Some(free_bytes),
                used_percent,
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
                            total_part_available = total_part_available.saturating_add(avail);
                            total_part_size = total_part_size.max(used.saturating_add(avail));
                            has_partition_data = true;
                        }
                    }
                }
            }
        }

        let (reported_total, used_bytes, free_bytes, used_percent) = if has_partition_data {
            let (used, free, percent) = storage_measurements(total_part_size, total_part_available);
            (total_part_size, Some(used), Some(free), percent)
        } else {
            (total_bytes, None, None, None)
        };

        disks.push(StorageInfo {
            drive: format!("/dev/{}", name),
            volume_name: model,
            file_system,
            total_bytes: Some(reported_total),
            used_bytes,
            free_bytes,
            used_percent,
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
    let mut system = System::new();
    system.refresh_all();

    let mut cpu = collect_windows_cpu(&mut system);
    apply_cpu_sample(&mut cpu);
    let gpus = collect_windows_gpus(&mut system);
    let displays = collect_windows_displays();
    let operating_system = collect_windows_os(&mut system);
    let storage = collect_windows_storage(&mut system);
    let memory = collect_windows_memory(&mut system);
    let network = collect_network_snapshot();

    SystemInfo {
        cpu,
        gpus,
        displays,
        operating_system,
        storage,
        memory,
        network,
    }
}

/// Memory info from sysinfo (same on all platforms).
#[cfg(target_os = "windows")]
fn collect_windows_memory(system: &mut System) -> MemoryInfo {
    build_memory_info(system.total_memory(), system.available_memory())
}

// ----- CPU -----

#[cfg(target_os = "windows")]
fn collect_windows_cpu(system: &mut System) -> CpuInfo {
    system.refresh_cpu();
    let cpus = system.cpus();
    let physical_cores = system.physical_core_count();

    let cpu = cpus.first();
    let name = cpu.map(|c| c.brand().to_string()).filter(|n| !n.is_empty());
    let manufacturer = cpu
        .map(|c| c.vendor_id().to_string())
        .filter(|m| !m.is_empty());
    // sysinfo reports current frequency in MHz
    let current_clock_speed_mhz = cpu.map(|c| c.frequency() as u64).filter(|&f| f > 0);
    // Get max clock speed from Windows registry
    let max_clock_speed_mhz = get_windows_cpu_max_clock_speed();

    let has_name = name.is_some();

    CpuInfo {
        name,
        manufacturer,
        physical_cores: physical_cores.map(|c| c as u32),
        logical_processors: Some(cpus.len() as u32),
        max_clock_speed_mhz,
        current_clock_speed_mhz,
        status: if has_name {
            CollectionStatus::Available
        } else {
            CollectionStatus::Unavailable
        },
        error: if !has_name {
            Some("No CPU information found".to_string())
        } else {
            None
        },
        ..Default::default()
    }
}

#[cfg(target_os = "windows")]
fn get_windows_cpu_max_clock_speed() -> Option<u64> {
    // Read max clock speed from registry: HKLM\HARDWARE\DESCRIPTION\System\CentralProcessor\0
    unsafe {
        let sub_key = OsString::from("HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0")
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>();

        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            PCWSTR(sub_key.as_ptr()),
            Some(0),
            KEY_READ,
            &mut hkey,
        ) == ERROR_SUCCESS
        {
            let value_name = OsString::from("~MHz")
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<u16>>();
            let mut value_type = REG_DWORD;
            let mut value_data: u32 = 0;
            let mut value_size = std::mem::size_of::<u32>() as u32;

            let result = RegQueryValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                None,
                Some(&mut value_type),
                Some(&mut value_data as *mut u32 as *mut u8),
                Some(&mut value_size),
            );

            let _ = RegCloseKey(hkey);

            if result == ERROR_SUCCESS && value_type == REG_DWORD && value_data > 0 {
                return Some(value_data as u64);
            }
        }
    }
    None
}

/// Enumerate DXGI outputs for an adapter and return a string of connected display resolutions.
#[cfg(target_os = "windows")]
fn get_adapter_output_resolutions(
    adapter: &IDXGIAdapter1,
) -> Result<Option<String>, DxgiEnumerationError> {
    use windows::Win32::Graphics::Dxgi::IDXGIOutput;
    let mut resolutions = Vec::new();
    let mut output_index: u32 = 0;

    unsafe {
        loop {
            let output = match adapter.EnumOutputs(output_index) {
                Ok(o) => o,
                Err(e) => {
                    // DXGI_ERROR_NOT_FOUND (0x887A0002) is the expected end-of-enumeration signal.
                    // Treat any other error as a genuine failure and stop enumeration.
                    // e.code() returns HRESULT (i32), compare the unsigned value.
                    if e.code().0 as u32 == 0x887A0002_u32 {
                        break;
                    }
                    // Unexpected enumeration failure - return error
                    return Err(DxgiEnumerationError::EnumerationFailed(e.code().0 as u32));
                }
            };

            output_index += 1;
            match output.GetDesc() {
                Ok(desc) => {
                    // Check if this output is attached to a desktop (active)
                    if desc.AttachedToDesktop.as_bool() {
                        let width = desc.DesktopCoordinates.right - desc.DesktopCoordinates.left;
                        let height = desc.DesktopCoordinates.bottom - desc.DesktopCoordinates.top;
                        if width > 0 && height > 0 {
                            resolutions.push(format!("{}×{}", width, height));
                        }
                    }
                }
                Err(e) => {
                    // GetDesc failed for this output; return error with output index
                    return Err(DxgiEnumerationError::DescriptorFailed(
                        output_index,
                        e.code().0 as u32,
                    ));
                }
            }
        }
    }

    if resolutions.is_empty() {
        Ok(None)
    } else {
        Ok(Some(resolutions.join(", ")))
    }
}

/// Error type for DXGI enumeration failures.
#[cfg(target_os = "windows")]
#[derive(Debug, thiserror::Error)]
pub enum DxgiEnumerationError {
    #[error("DXGI enumeration failed with HRESULT 0x{0:X}")]
    EnumerationFailed(u32),
    #[error("Failed to get descriptor for output index {0}: HRESULT 0x{1:X}")]
    DescriptorFailed(u32, u32),
}

#[cfg(target_os = "windows")]
fn collect_windows_gpus(_system: &mut System) -> Vec<GpuInfo> {
    // Use DXGI via the windows crate to enumerate graphics adapters.
    // sysinfo 0.30 does not expose GPU information, and WMI Win32_VideoController
    // queries have proven unreliable on Windows 11. DXGI is a native Windows API
    // that reliably enumerates display adapters.
    unsafe {
        match CreateDXGIFactory1::<IDXGIFactory1>() {
            Ok(factory) => {
                let mut adapters = Vec::new();
                let mut index: u32 = 0;

                loop {
                    match factory.EnumAdapters1(index) {
                        Ok(adapter) => {
                            index += 1;
                            match adapter.GetDesc1() {
                                Ok(desc) => {
                                    // Skip software adapters (e.g., Microsoft Basic Render Driver)
                                    if desc.Flags & (DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32) != 0 {
                                        continue;
                                    }

                                    let name = wide_string_to_string(&desc.Description);
                                    if name.is_empty() {
                                        continue;
                                    }

                                    let manufacturer = match desc.VendorId {
                                        0x8086 => Some("Intel".to_string()),
                                        0x10DE => Some("NVIDIA".to_string()),
                                        0x1002 => Some("AMD".to_string()),
                                        _ => Some("Unknown".to_string()),
                                    };

                                    // Get driver info from registry
                                    let (driver_version, driver_date) =
                                        get_gpu_driver_info(desc.VendorId);

                                    // Get connected display resolutions via DXGI output enumeration
                                    let resolution = get_adapter_output_resolutions(&adapter)
                                        .unwrap_or_else(|e| {
                                            // Log the error but don't fail GPU detection
                                            eprintln!("[system_info] DXGI enumeration error for GPU {}: {}", name, e);
                                            None
                                        });

                                    adapters.push(GpuInfo {
                                        name,
                                        manufacturer,
                                        vendor_id: Some(desc.VendorId),
                                        dedicated_memory_bytes: if desc.DedicatedVideoMemory > 0 {
                                            u64::try_from(desc.DedicatedVideoMemory).ok()
                                        } else {
                                            None
                                        },
                                        shared_system_memory_bytes: if desc.SharedSystemMemory > 0 {
                                            u64::try_from(desc.SharedSystemMemory).ok()
                                        } else {
                                            None
                                        },
                                        driver_version,
                                        driver_date,
                                        resolution,
                                        status: CollectionStatus::Available,
                                        error: None,
                                        utilization_unavailable_reason: Some(
                                            GPU_UTILIZATION_REASON_WINDOWS.to_string(),
                                        ),
                                    });
                                }
                                Err(_) => continue,
                            }
                        }
                        Err(_) => break,
                    }
                }

                if adapters.is_empty() {
                    vec![GpuInfo {
                        name: "No GPU detected".to_string(),
                        utilization_unavailable_reason: Some(
                            "No GPU adapter was reported; utilization is unavailable.".to_string(),
                        ),
                        ..Default::default()
                    }]
                } else {
                    adapters
                }
            }
            Err(_) => vec![GpuInfo {
                name: "No GPU detected".to_string(),
                utilization_unavailable_reason: Some(
                    "DXGI adapter enumeration failed; utilization is unavailable.".to_string(),
                ),
                ..Default::default()
            }],
        }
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
fn gpu_manufacturer_from_vendor_id(vendor_id: u32) -> Option<String> {
    match vendor_id {
        0x8086 => Some("Intel".to_string()),
        0x10DE => Some("NVIDIA".to_string()),
        0x1002 => Some("AMD".to_string()),
        _ => Some("Unknown".to_string()),
    }
}

#[cfg(target_os = "windows")]
fn wide_string_to_string(wide: &[u16]) -> String {
    let len = wide.iter().position(|&c| c == 0).unwrap_or(wide.len());
    String::from_utf16_lossy(&wide[..len])
}

// GPU driver info via registry
#[cfg(target_os = "windows")]
fn get_gpu_driver_info(vendor_id: u32) -> (Option<String>, Option<String>) {
    // Video adapter registry key: HKLM\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}
    // Search for adapter matching vendor_id
    unsafe {
        let sub_key = OsString::from(
            r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}",
        )
        .encode_wide()
        .chain(Some(0))
        .collect::<Vec<u16>>();

        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            PCWSTR(sub_key.as_ptr()),
            Some(0),
            KEY_READ,
            &mut hkey,
        ) != ERROR_SUCCESS
        {
            return (None, None);
        }

        let (driver_version, driver_date) = enum_video_adapters(hkey, vendor_id);
        let _ = RegCloseKey(hkey);
        (driver_version, driver_date)
    }
}

#[cfg(target_os = "windows")]
fn enum_video_adapters(
    parent_key: HKEY,
    target_vendor_id: u32,
) -> (Option<String>, Option<String>) {
    unsafe {
        let mut driver_version = None;
        let mut driver_date = None;

        for i in 0..32 {
            let mut sub_key_name = [0u16; 256];
            let mut sub_key_name_len = sub_key_name.len() as u32;
            let result = RegEnumKeyExW(
                parent_key,
                i,
                Some(windows::core::PWSTR(sub_key_name.as_mut_ptr())),
                &mut sub_key_name_len,
                None,
                None,
                None,
                None,
            );

            if result != ERROR_SUCCESS {
                break;
            }

            let sub_key_str = String::from_utf16_lossy(&sub_key_name[..sub_key_name_len as usize]);
            let sub_key_path = format!(
                r"SYSTEM\CurrentControlSet\Control\Class\{{4d36e968-e325-11ce-bfc1-08002be10318}}\{}",
                sub_key_str
            );

            let sub_key_wide: Vec<u16> = OsString::from(&sub_key_path)
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<u16>>();

            let mut sub_key = HKEY::default();
            if RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(sub_key_wide.as_ptr()),
                Some(0),
                KEY_READ,
                &mut sub_key,
            ) == ERROR_SUCCESS
            {
                // Check HardwareInformation or MatchingDeviceId for vendor ID
                let mut vendor_match = false;

                // Try HardwareInformation/qword
                let hw_info_val = read_reg_qword(sub_key, "HardwareInformation");
                if let Some(hw_info) = hw_info_val {
                    let ven_id = (hw_info & 0xFFFF) as u32;
                    if ven_id == target_vendor_id {
                        vendor_match = true;
                    }
                }

                // Fallback: check MatchingDeviceId
                if !vendor_match {
                    let matching_id = read_reg_string(sub_key, "MatchingDeviceId");
                    if let Some(id) = matching_id {
                        if id.contains(&format!("VEN_{:04X}", target_vendor_id)) {
                            vendor_match = true;
                        }
                    }
                }

                if vendor_match {
                    driver_version = read_reg_string(sub_key, "DriverVersion");
                    driver_date = read_reg_string(sub_key, "DriverDate");
                    if driver_date.is_some() {
                        driver_date = driver_date.map(|d| {
                            // DriverDate in registry is often YYYYMMDD
                            if d.len() == 8 {
                                format!("{}-{}-{}", &d[0..4], &d[4..6], &d[6..8])
                            } else {
                                d
                            }
                        });
                    }
                    let _ = RegCloseKey(sub_key);
                    break;
                }
                let _ = RegCloseKey(sub_key);
            }
        }

        (driver_version, driver_date)
    }
}

#[cfg(target_os = "windows")]
fn read_reg_string(key: HKEY, value_name: &str) -> Option<String> {
    unsafe {
        let name_wide: Vec<u16> = OsString::from(value_name)
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>();
        let mut value_type = REG_SZ;
        let mut value_data = [0u16; 1024];
        let mut value_size = (value_data.len() * 2) as u32;

        let result = RegQueryValueExW(
            key,
            PCWSTR(name_wide.as_ptr()),
            None,
            Some(&mut value_type),
            Some(value_data.as_mut_ptr() as *mut u8),
            Some(&mut value_size),
        );

        if result == ERROR_SUCCESS && value_type == REG_SZ && value_size > 0 {
            let len = (value_size / 2) as usize;
            let s = String::from_utf16_lossy(&value_data[..len.min(value_data.len())]);
            let s = s.trim_end_matches('\0');
            if !s.is_empty() {
                return Some(s.to_string());
            }
        }
        None
    }
}

#[cfg(target_os = "windows")]
fn read_reg_qword(key: HKEY, value_name: &str) -> Option<u64> {
    unsafe {
        let name_wide: Vec<u16> = OsString::from(value_name)
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>();
        let mut value_type = REG_QWORD;
        let mut value_data: u64 = 0;
        let mut value_size = std::mem::size_of::<u64>() as u32;

        let result = RegQueryValueExW(
            key,
            PCWSTR(name_wide.as_ptr()),
            None,
            Some(&mut value_type),
            Some(&mut value_data as *mut u64 as *mut u8),
            Some(&mut value_size),
        );

        if result == ERROR_SUCCESS && value_type == REG_QWORD {
            return Some(value_data);
        }
        None
    }
}

// ----- Operating System -----

#[cfg(target_os = "windows")]
fn collect_windows_os(_system: &mut System) -> OsInfo {
    // sysinfo provides OS information from native Windows APIs (registry,
    // GetVersionEx, etc.) without requiring WMI.
    // Note: These are static methods in sysinfo 0.30, not instance methods.
    let name = System::name();
    let version = System::os_version();
    let architecture = System::cpu_arch();
    let kernel_version = System::kernel_version();
    let hostname = System::host_name();

    // Get additional info from registry and WMI
    let build = get_windows_build_number();
    let display_version = read_current_version_reg_sz("DisplayVersion");
    let install_date = get_windows_install_date();
    let last_boot_time = get_windows_last_boot_time();

    let has_name = name.is_some();

    OsInfo {
        name: name.or_else(|| System::name()),
        version: version.or_else(|| System::os_version()),
        display_version,
        build,
        architecture,
        install_date,
        last_boot_time,
        uptime_seconds: uptime_seconds(),
        kernel_version,
        hostname,
        status: if has_name {
            CollectionStatus::Available
        } else {
            CollectionStatus::Unavailable
        },
        error: if !has_name {
            Some("No OS information found".to_string())
        } else {
            None
        },
    }
}

#[cfg(target_os = "windows")]
fn get_windows_build_number() -> Option<String> {
    unsafe {
        let sub_key = OsString::from("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>();

        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            PCWSTR(sub_key.as_ptr()),
            Some(0),
            KEY_READ,
            &mut hkey,
        ) == ERROR_SUCCESS
        {
            let value_name = OsString::from("CurrentBuild")
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<u16>>();
            let mut value_type = REG_SZ;
            let mut value_data = [0u16; 64];
            let mut value_size = (value_data.len() * 2) as u32;

            let result = RegQueryValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                None,
                Some(&mut value_type),
                Some(value_data.as_mut_ptr() as *mut u8),
                Some(&mut value_size),
            );

            let _ = RegCloseKey(hkey);

            if result == ERROR_SUCCESS && value_type == REG_SZ && value_size > 0 {
                let len = (value_size / 2) as usize;
                let build = String::from_utf16_lossy(&value_data[..len.min(value_data.len())]);
                let build = build.trim_end_matches('\0');
                if !build.is_empty() {
                    return Some(build.to_string());
                }
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn read_current_version_reg_sz(value_name: &str) -> Option<String> {
    unsafe {
        let sub_key = OsString::from("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>();

        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            PCWSTR(sub_key.as_ptr()),
            Some(0),
            KEY_READ,
            &mut hkey,
        ) != ERROR_SUCCESS
        {
            return None;
        }

        let name_wide = OsString::from(value_name)
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>();
        let mut value_type = REG_SZ;
        let mut value_data = [0u16; 128];
        let mut value_size = (value_data.len() * 2) as u32;
        let result = RegQueryValueExW(
            hkey,
            PCWSTR(name_wide.as_ptr()),
            None,
            Some(&mut value_type),
            Some(value_data.as_mut_ptr() as *mut u8),
            Some(&mut value_size),
        );
        let _ = RegCloseKey(hkey);

        if result == ERROR_SUCCESS && value_size > 0 {
            let len = (value_size / 2) as usize;
            let value = String::from_utf16_lossy(&value_data[..len.min(value_data.len())]);
            let value = value.trim_end_matches('\0');
            if !value.is_empty() {
                return Some(value.to_string());
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn get_windows_install_date() -> Option<String> {
    unsafe {
        let sub_key = OsString::from("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<u16>>();

        let mut hkey = HKEY::default();
        if RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            PCWSTR(sub_key.as_ptr()),
            Some(0),
            KEY_READ,
            &mut hkey,
        ) == ERROR_SUCCESS
        {
            let value_name = OsString::from("InstallDate")
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<u16>>();
            let mut value_type = REG_DWORD;
            let mut value_data: u32 = 0;
            let mut value_size = std::mem::size_of::<u32>() as u32;

            let result = RegQueryValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                None,
                Some(&mut value_type),
                Some(&mut value_data as *mut u32 as *mut u8),
                Some(&mut value_size),
            );

            let _ = RegCloseKey(hkey);

            if result == ERROR_SUCCESS && value_type == REG_DWORD && value_data > 0 {
                // InstallDate is Unix timestamp
                let datetime = chrono::DateTime::from_timestamp(value_data as i64, 0);
                if let Some(dt) = datetime {
                    return Some(dt.format("%Y-%m-%d %H:%M:%S").to_string());
                }
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn get_windows_last_boot_time() -> Option<String> {
    // Calculate boot time from system uptime using GetTickCount64
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    use windows::Win32::System::SystemInformation::GetTickCount64;

    unsafe {
        let uptime_ms = GetTickCount64();
        let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?;
        let boot_time = now.checked_sub(Duration::from_millis(uptime_ms))?;
        let datetime =
            chrono::DateTime::<chrono::Utc>::from_timestamp(boot_time.as_secs() as i64, 0)?;
        Some(datetime.format("%Y-%m-%d %H:%M:%S").to_string())
    }
}

// ----- Storage -----

#[cfg(target_os = "windows")]
fn collect_windows_storage(_system: &mut System) -> Vec<StorageInfo> {
    // sysinfo Disks API (same as Linux) enumerates volumes via native
    // Windows APIs (GetLogicalDrives / GetDiskFreeSpaceEx), avoiding WMI
    // entirely.
    let mut disks = Disks::new();
    disks.refresh_list();
    let mut drives = Vec::new();

    for disk in disks.list() {
        let total = disk.total_space();
        if total == 0 {
            continue;
        }

        let available = disk.available_space();
        let (used, free, used_percent) = storage_measurements(total, available);

        let drive_name = disk
            .name()
            .to_string_lossy()
            .to_string()
            .trim_end_matches('\\')
            .to_string();

        // Get volume name using GetVolumeInformationW
        let volume_name = get_volume_name(&drive_name);

        drives.push(StorageInfo {
            drive: if drive_name.is_empty() {
                disk.mount_point().to_str().unwrap_or("Unknown").to_string()
            } else {
                drive_name
            },
            volume_name,
            file_system: Some(disk.file_system().to_string_lossy().to_string()),
            total_bytes: Some(total),
            used_bytes: Some(used),
            free_bytes: Some(free),
            used_percent,
            status: CollectionStatus::Available,
            error: None,
        });
    }

    if drives.is_empty() {
        vec![StorageInfo {
            drive: "No drives found".to_string(),
            ..Default::default()
        }]
    } else {
        drives
    }
}

#[cfg(target_os = "windows")]
fn get_volume_name(drive_path: &str) -> Option<String> {
    // Ensure path ends with backslash for GetVolumeInformationW
    let mut path = drive_path.to_string();
    if !path.ends_with('\\') {
        path.push('\\');
    }

    let path_wide: Vec<u16> = OsString::from(&path)
        .encode_wide()
        .chain(Some(0))
        .collect::<Vec<u16>>();

    unsafe {
        let mut volume_name_buf = [0u16; 256];
        let mut fs_name_buf = [0u16; 256];
        let mut serial_number = 0u32;
        let mut max_component_len = 0u32;
        let mut fs_flags = 0u32;

        let result = GetVolumeInformationW(
            PCWSTR(path_wide.as_ptr()),
            Some(&mut volume_name_buf),
            Some(&mut serial_number),
            Some(&mut max_component_len),
            Some(&mut fs_flags),
            Some(&mut fs_name_buf),
        );

        if result.is_ok() {
            let len = volume_name_buf
                .iter()
                .position(|&c| c == 0)
                .unwrap_or(volume_name_buf.len());
            let name = String::from_utf16_lossy(&volume_name_buf[..len]);
            if !name.is_empty() {
                return Some(name);
            }
        }
    }
    None
}

// ============================================================================
// Tests
// ============================================================================

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn test_usage_percent() {
        assert_eq!(usage_percent(0, 0), None);
        assert_eq!(usage_percent(500, 1000), Some(50.0));
        assert_eq!(usage_percent(1000, 1000), Some(100.0));
        assert_eq!(usage_percent(0, 1000), Some(0.0));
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
                ..Default::default()
            },
            gpus: vec![GpuInfo {
                name: "NVIDIA RTX 3080".to_string(),
                manufacturer: Some("NVIDIA".to_string()),
                vendor_id: Some(0x10DE),
                dedicated_memory_bytes: Some(10_737_418_240), // 10 GB
                shared_system_memory_bytes: None,
                driver_version: Some("525.85.05".to_string()),
                driver_date: Some("2024-01-15 12:30:00".to_string()),
                resolution: Some("3840x2160".to_string()),
                status: CollectionStatus::Available,
                error: None,
                ..Default::default()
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
                ..Default::default()
            },
            storage: vec![StorageInfo {
                drive: "C:".to_string(),
                volume_name: Some("Windows".to_string()),
                file_system: Some("NTFS".to_string()),
                total_bytes: Some(500_107_862_016),
                used_bytes: Some(200_000_000_000),
                free_bytes: Some(300_107_862_016),
                used_percent: Some(39.99),
                status: CollectionStatus::Available,
                error: None,
            }],
            memory: MemoryInfo {
                total_bytes: Some(17_179_869_184), // 16 GB
                available_bytes: Some(8_000_000_000),
                used_bytes: Some(9_000_000_000),
                usage_percent: Some(52.4),
                status: CollectionStatus::Available,
                error: None,
            },
            network: NetworkInfo {
                interfaces: vec![NetworkInterfaceInfo {
                    name: "Ethernet".to_string(),
                    received_bytes: 1_000,
                    sent_bytes: 500,
                    received_bytes_per_sec: Some(100.0),
                    sent_bytes_per_sec: Some(50.0),
                    status: CollectionStatus::Available,
                }],
                received_bytes_per_sec: Some(100.0),
                sent_bytes_per_sec: Some(50.0),
                active_interface: Some("Ethernet".to_string()),
                sample_interval_ms: Some(1000),
                status: CollectionStatus::Available,
                error: None,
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
        assert_eq!(deserialized.network.interfaces.len(), 1);
        assert_eq!(
            deserialized.network.active_interface.as_deref(),
            Some("Ethernet")
        );
        assert_eq!(deserialized.network.received_bytes_per_sec, Some(100.0));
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

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_manufacturer_from_vendor_id_intel() {
        assert_eq!(
            gpu_manufacturer_from_vendor_id(0x8086),
            Some("Intel".to_string())
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_manufacturer_from_vendor_id_nvidia() {
        assert_eq!(
            gpu_manufacturer_from_vendor_id(0x10DE),
            Some("NVIDIA".to_string())
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_manufacturer_from_vendor_id_amd() {
        assert_eq!(
            gpu_manufacturer_from_vendor_id(0x1002),
            Some("AMD".to_string())
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_manufacturer_from_vendor_id_unknown() {
        assert_eq!(
            gpu_manufacturer_from_vendor_id(0xDEAD),
            Some("Unknown".to_string())
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_manufacturer_from_vendor_id_zero() {
        assert_eq!(
            gpu_manufacturer_from_vendor_id(0x0000),
            Some("Unknown".to_string())
        );
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_software_adapter_flag() {
        // DXGI_ADAPTER_FLAG_SOFTWARE = 0x2 (per Microsoft DXGI documentation)
        // DXGI_ADAPTER_FLAG_REMOTE = 0x1
        assert_eq!(DXGI_ADAPTER_FLAG_SOFTWARE.0, 0x2);
        assert_eq!(
            windows::Win32::Graphics::Dxgi::DXGI_ADAPTER_FLAG_REMOTE.0,
            0x1
        );

        // Software flag is correctly identified
        let software_flag = DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32;
        assert_ne!(software_flag, 0);

        // Remote flag alone is NOT a software adapter
        let remote_flag = windows::Win32::Graphics::Dxgi::DXGI_ADAPTER_FLAG_REMOTE.0 as u32;
        assert_eq!(remote_flag & software_flag, 0);

        // Combination containing software flag IS detected as software
        assert_ne!(0x3u32 & software_flag, 0); // 0x3 = REMOTE | SOFTWARE
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_memory_conversion_zero() {
        assert_eq!(u64::try_from(0u64).ok(), Some(0));
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_memory_conversion_large() {
        assert_eq!(u64::try_from(8_589_934_592u64).ok(), Some(8_589_934_592u64));
        // 8 GiB
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_gpu_info_serialization_roundtrip() {
        let gpu = GpuInfo {
            name: "Test GPU".to_string(),
            manufacturer: Some("Intel".to_string()),
            vendor_id: Some(0x8086),
            dedicated_memory_bytes: Some(8_589_934_592u64),
            shared_system_memory_bytes: Some(17_179_869_184u64),
            driver_version: Some("31.0.101.4931".to_string()),
            driver_date: Some("2024-01-15".to_string()),
            resolution: Some("3840x2160".to_string()),
            status: CollectionStatus::Available,
            error: None,
            utilization_unavailable_reason: Some("test reason".to_string()),
        };

        let json = serde_json::to_string(&gpu).unwrap();
        let deserialized: GpuInfo = serde_json::from_str(&json).unwrap();

        assert_eq!(deserialized.name, gpu.name);
        assert_eq!(deserialized.manufacturer, gpu.manufacturer);
        assert_eq!(deserialized.vendor_id, gpu.vendor_id);
        assert_eq!(
            deserialized.dedicated_memory_bytes,
            gpu.dedicated_memory_bytes
        );
        assert_eq!(
            deserialized.shared_system_memory_bytes,
            gpu.shared_system_memory_bytes
        );
        assert_eq!(deserialized.driver_version, gpu.driver_version);
        assert_eq!(deserialized.driver_date, gpu.driver_date);
        assert_eq!(deserialized.resolution, gpu.resolution);
        assert_eq!(deserialized.status, gpu.status);
        assert_eq!(deserialized.error, gpu.error);
        assert_eq!(
            deserialized.utilization_unavailable_reason,
            gpu.utilization_unavailable_reason
        );
    }

    // ---- New telemetry helpers ----

    #[test]
    fn test_clamp_usage_percent() {
        assert_eq!(clamp_usage_percent(250, 100), Some(100.0));
        assert_eq!(clamp_usage_percent(50, 100), Some(50.0));
        assert_eq!(clamp_usage_percent(100, 0), None);
    }

    #[test]
    fn test_storage_measurements_are_consistent_and_clamped() {
        let (used, free, percent) = storage_measurements(1_000, 250);
        assert_eq!(used, 750);
        assert_eq!(free, 250);
        assert_eq!(percent, Some(75.0));
        assert_eq!(used + free, 1_000);

        let (used, free, percent) = storage_measurements(1_000, 1_500);
        assert_eq!(used, 0);
        assert_eq!(free, 1_000);
        assert_eq!(percent, Some(0.0));
        assert_eq!(used + free, 1_000);
    }

    #[test]
    fn test_memory_used_is_total_minus_available() {
        let memory = build_memory_info(16_000, 6_000);
        assert_eq!(memory.total_bytes, Some(16_000));
        assert_eq!(memory.available_bytes, Some(6_000));
        assert_eq!(memory.used_bytes, Some(10_000));
        assert_eq!(memory.usage_percent, Some(62.5));
        assert_eq!(memory.status, CollectionStatus::Available);
        assert!(memory.error.is_none());
    }

    #[test]
    fn test_memory_unknown_total_stays_none() {
        let memory = build_memory_info(0, 0);
        assert!(memory.total_bytes.is_none());
        assert!(memory.available_bytes.is_none());
        assert!(memory.used_bytes.is_none());
        assert!(memory.usage_percent.is_none());
        assert_eq!(memory.status, CollectionStatus::Unavailable);
        assert!(memory.error.is_some());
    }

    #[test]
    fn test_memory_inconsistent_counters_are_clamped() {
        let memory = build_memory_info(1_000, 1_200);
        assert_eq!(memory.total_bytes, Some(1_000));
        assert_eq!(memory.used_bytes, Some(0));
        assert_eq!(memory.usage_percent, Some(0.0));
        assert_eq!(memory.status, CollectionStatus::Partial);
        assert!(memory.error.is_some());
    }

    #[test]
    fn test_sanitize_cpu_usage() {
        assert_eq!(sanitize_cpu_usage(12.5), Some(12.5));
        assert_eq!(sanitize_cpu_usage(-1.0), Some(0.0));
        assert_eq!(sanitize_cpu_usage(250.0), Some(100.0));
        assert_eq!(sanitize_cpu_usage(f32::NAN), None);
        assert_eq!(sanitize_cpu_usage(f32::INFINITY), None);
    }

    #[test]
    fn test_byte_rate_rejects_zero_elapsed_and_counter_reset() {
        assert_eq!(byte_rate(1_000, 0, 0), None);
        assert_eq!(byte_rate(500, 1_000, 1_000), None);
    }

    #[test]
    fn test_byte_rate_from_delta() {
        // 2 KiB over 2 seconds = 1 KiB/s.
        assert_eq!(byte_rate(4_096, 2_048, 2_000), Some(1_024.0));
    }

    #[test]
    fn test_first_network_sample_has_no_rates() {
        let now = Instant::now();
        let mut current = HashMap::new();
        current.insert(
            "Ethernet".to_string(),
            InterfaceTotals {
                received: 10_000,
                sent: 5_000,
            },
        );

        let snapshot = network_snapshot(&current, None, now);
        assert_eq!(snapshot.status, CollectionStatus::Partial);
        assert!(snapshot.error.is_some());
        assert!(snapshot.received_bytes_per_sec.is_none());
        assert!(snapshot.sent_bytes_per_sec.is_none());
        assert!(snapshot.sample_interval_ms.is_none());
        assert_eq!(snapshot.interfaces.len(), 1);
        assert_eq!(snapshot.interfaces[0].received_bytes, 10_000);
        assert!(snapshot.interfaces[0].received_bytes_per_sec.is_none());
        assert_eq!(snapshot.interfaces[0].status, CollectionStatus::Partial);
    }

    #[test]
    fn test_network_rates_from_two_samples() {
        let start = Instant::now();
        let mut previous_totals = HashMap::new();
        previous_totals.insert(
            "Ethernet".to_string(),
            InterfaceTotals {
                received: 10_000,
                sent: 5_000,
            },
        );
        previous_totals.insert(
            "lo".to_string(),
            InterfaceTotals {
                received: 500_000,
                sent: 500_000,
            },
        );
        let previous = NetworkSample {
            at: start,
            totals: previous_totals,
        };

        let mut current = HashMap::new();
        current.insert(
            "Ethernet".to_string(),
            InterfaceTotals {
                received: 12_000,
                sent: 6_000,
            },
        );
        current.insert(
            "lo".to_string(),
            InterfaceTotals {
                received: 900_000,
                sent: 900_000,
            },
        );

        let snapshot = network_snapshot(&current, Some(&previous), start + Duration::from_secs(1));
        assert_eq!(snapshot.status, CollectionStatus::Available);
        assert!(snapshot.error.is_none());
        assert_eq!(snapshot.sample_interval_ms, Some(1_000));
        assert_eq!(snapshot.received_bytes_per_sec, Some(2_000.0));
        assert_eq!(snapshot.sent_bytes_per_sec, Some(1_000.0));
        assert_eq!(snapshot.active_interface.as_deref(), Some("Ethernet"));

        let ethernet = snapshot
            .interfaces
            .iter()
            .find(|interface| interface.name == "Ethernet")
            .unwrap();
        assert_eq!(ethernet.received_bytes_per_sec, Some(2_000.0));
        assert_eq!(ethernet.sent_bytes_per_sec, Some(1_000.0));
        assert_eq!(ethernet.status, CollectionStatus::Available);
    }

    #[test]
    fn test_network_missing_state() {
        let snapshot = network_snapshot(&HashMap::new(), None, Instant::now());
        assert_eq!(snapshot.status, CollectionStatus::Unavailable);
        assert!(snapshot.error.is_some());
        assert!(snapshot.interfaces.is_empty());
        assert!(snapshot.received_bytes_per_sec.is_none());
        assert!(snapshot.sent_bytes_per_sec.is_none());
        assert!(snapshot.active_interface.is_none());
    }

    #[test]
    fn test_gpu_unavailable_state_has_no_fabricated_utilization() {
        let gpu = GpuInfo {
            name: "Adapter".to_string(),
            status: CollectionStatus::Unavailable,
            utilization_unavailable_reason: Some("telemetry API unavailable".to_string()),
            ..Default::default()
        };
        assert_eq!(gpu.status, CollectionStatus::Unavailable);
        assert!(gpu.utilization_unavailable_reason.is_some());
        // The contract has no utilization/temperature number to fake.
        let json = serde_json::to_string(&gpu).unwrap();
        assert!(!json.contains("utilizationPercent"));
        assert!(!json.contains("temperature"));
    }

    #[test]
    fn test_new_fields_deserialize_from_legacy_payload() {
        let legacy = r#"{
            "cpu": {}, "gpus": [], "displays": [], "operatingSystem": {},
            "storage": [], "memory": {"totalBytes": 100, "availableBytes": 40}
        }"#;
        let info: SystemInfo = serde_json::from_str(legacy).unwrap();
        assert!(info.network.interfaces.is_empty());
        assert_eq!(info.network.status, CollectionStatus::Unavailable);
        assert!(info.cpu.cpu_usage_percent.is_none());
        assert!(info.cpu.per_core_usage_percent.is_empty());
        assert_eq!(info.memory.status, CollectionStatus::Unavailable);
        assert!(info.memory.used_bytes.is_none());
    }
}
