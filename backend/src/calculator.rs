use std::io;
use std::process::Command;

#[cfg(target_os = "linux")]
const LINUX_CALCULATOR_CANDIDATES: &[&str] = &["gnome-calculator", "mate-calc", "kcalc", "xcalc"];

#[cfg(target_os = "windows")]
const WINDOWS_CALCULATOR: &str = "calc.exe";

/// Launch the platform Calculator application.
///
/// Only the compiled-in candidates below are ever executed. The frontend
/// cannot supply an executable name or arguments.
pub fn launch() -> Result<String, String> {
    #[cfg(target_os = "linux")]
    {
        launch_first(LINUX_CALCULATOR_CANDIDATES)
    }

    #[cfg(target_os = "windows")]
    {
        launch_first(&[WINDOWS_CALCULATOR])
    }

    #[cfg(not(any(target_os = "linux", target_os = "windows")))]
    {
        Err("Launching Calculator is currently supported only on Windows and Linux.".to_string())
    }
}

fn launch_first(candidates: &[&str]) -> Result<String, String> {
    let mut attempts = Vec::with_capacity(candidates.len());

    for candidate in candidates {
        match Command::new(candidate).spawn() {
            Ok(mut child) => {
                // Reap the child process in a background thread to prevent
                // zombie process accumulation, matching the approach used
                // in launch_linux_command.
                std::thread::spawn(move || {
                    let _ = child.wait();
                });
                return Ok(format!("Calculator launched using {candidate}."));
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                attempts.push(format!("{candidate} was not found"));
            }
            Err(error) => {
                attempts.push(format!("{candidate} failed: {error}"));
            }
        }
    }

    if attempts.is_empty() {
        return Err("Unable to launch Calculator: no launcher is configured.".to_string());
    }

    Err(format!(
        "Unable to launch Calculator. {}",
        attempts.join("; ")
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_calculators_return_a_clear_error() {
        let error = launch_first(&[
            "auraos-calculator-does-not-exist-one",
            "auraos-calculator-does-not-exist-two",
        ])
        .expect_err("missing executables should not launch");

        assert!(error.contains("Unable to launch Calculator"));
        assert!(error.contains("was not found"));
        assert!(!error.contains("auraos-calculator-does-not-exist-one failed"));
    }
}
