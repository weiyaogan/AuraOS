//! Secure credential storage for AI provider API keys.
//!
//! Uses OS-backed credential storage:
//! - Windows: Windows Credential Manager (via `windows` crate with Win32_Security_Credentials feature)
//! - Linux/macOS: Secret Service / Keyring (via `keyring` crate)
//!
//! No plaintext fallback. Fails explicitly if OS credential service is unavailable.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum CredentialError {
    #[error("Credential not found for provider: {0}")]
    NotFound(String),
    #[error("Invalid provider ID: {0}")]
    InvalidProvider(String),
    #[error("OS credential service unavailable: {0}")]
    ServiceUnavailable(String),
    #[error("Credential operation failed: {0}")]
    OperationFailed(String),
}

pub type Result<T> = std::result::Result<T, CredentialError>;

const SERVICE_NAME: &str = "AuraOS";
const CREDENTIAL_PREFIX: &str = "ai_provider_";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CredentialStatus {
    pub provider_id: String,
    pub configured: bool,
    pub masked_key: Option<String>, // e.g., "sk-****1234"
}

fn credential_key(provider_id: &str) -> String {
    format!("{}{}", CREDENTIAL_PREFIX, provider_id)
}

fn validate_provider_id(provider_id: &str) -> Result<()> {
    if provider_id.is_empty() || provider_id.len() > 64 {
        return Err(CredentialError::InvalidProvider(provider_id.to_string()));
    }
    // Only allow alphanumeric, hyphen, underscore
    if !provider_id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err(CredentialError::InvalidProvider(provider_id.to_string()));
    }
    Ok(())
}

// Platform-specific implementations
#[cfg(target_os = "windows")]
mod platform {
    use super::*;
    use std::ptr;
    use windows::core::PCWSTR;
    use windows::Win32::Security::Credentials::{
        CredDeleteW, CredEnumerateW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_FLAGS,
        CRED_PERSIST, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE, CRED_TYPE_GENERIC,
    };

    const CRED_TYPE_GENERIC_CONST: u32 = windows::Win32::Security::Credentials::CRED_TYPE_GENERIC.0;
    const CRED_PERSIST_LOCAL_MACHINE_CONST: u32 =
        windows::Win32::Security::Credentials::CRED_PERSIST_LOCAL_MACHINE.0;

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(Some(0)).collect()
    }

    fn from_wide(wide: *const u16) -> String {
        if wide.is_null() {
            return String::new();
        }
        let len = (0..).take_while(|&i| unsafe { *wide.add(i) != 0 }).count();
        let slice = unsafe { std::slice::from_raw_parts(wide, len) };
        String::from_utf16_lossy(slice)
    }

    /// Save an API key for a provider to Windows Credential Manager.
    /// The API key is stored WITHOUT a trailing null terminator.
    pub fn save_credential(provider_id: &str, api_key: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        if api_key.is_empty() {
            return Err(CredentialError::InvalidProvider(
                "API key cannot be empty".to_string(),
            ));
        }

        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);
        // Store API key as UTF-16 bytes WITHOUT trailing null terminator
        let secret_bytes = api_key.as_bytes();
        let secret_wide: Vec<u16> = api_key.encode_utf16().collect();

        let mut cred = CREDENTIALW {
            Flags: windows::Win32::Security::Credentials::CRED_FLAGS(0),
            Type: windows::Win32::Security::Credentials::CRED_TYPE_GENERIC,
            TargetName: windows::core::PWSTR(target_name_wide.as_ptr() as *mut u16),
            Comment: windows::core::PWSTR(std::ptr::null_mut()),
            LastWritten: windows::Win32::Foundation::FILETIME {
                dwLowDateTime: 0,
                dwHighDateTime: 0,
            },
            // CredentialBlobSize is in bytes, not characters. UTF-16 = 2 bytes per char, NO null terminator.
            CredentialBlobSize: (secret_wide.len() * 2) as u32,
            CredentialBlob: secret_wide.as_ptr() as *mut u8,
            Persist: windows::Win32::Security::Credentials::CRED_PERSIST_LOCAL_MACHINE,
            AttributeCount: 0,
            Attributes: std::ptr::null_mut(),
            TargetAlias: windows::core::PWSTR(std::ptr::null_mut()),
            UserName: windows::core::PWSTR(std::ptr::null_mut()),
        };

        let result = unsafe { windows::Win32::Security::Credentials::CredWriteW(&cred, 0) };
        if result.is_err() {
            return Err(CredentialError::OperationFailed(format!(
                "CredWriteW failed: {:?}",
                result.err()
            )));
        }
        Ok(())
    }

    /// Retrieve an API key from Windows Credential Manager.
    /// Strips any trailing null characters that may have been stored.
    pub fn get_credential(provider_id: &str) -> Result<String> {
        validate_provider_id(provider_id)?;
        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);

        let mut cred_ptr: *mut CREDENTIALW = ptr::null_mut();
        let result = unsafe {
            windows::Win32::Security::Credentials::CredReadW(
                windows::core::PCWSTR(target_name_wide.as_ptr()),
                windows::Win32::Security::Credentials::CRED_TYPE_GENERIC,
                None,
                &mut cred_ptr,
            )
        };

        if result.is_err() {
            let err = result.err().unwrap();
            // Extract Win32 error code from HRESULT (lower 16 bits)
            let hresult = err.code().0 as u32;
            let win32_error = (hresult & 0xFFFF) as u32;
            // ERROR_NOT_FOUND = 1168
            // ERROR_NO_SUCH_LOGON_SESSION = 1312 is a service issue, not "not found"
            if win32_error == 1168 {
                return Err(CredentialError::NotFound(provider_id.to_string()));
            }
            if win32_error == 1312 {
                return Err(CredentialError::OperationFailed(format!(
                    "Credential service unavailable (no logon session): {:?}",
                    err
                )));
            }
            return Err(CredentialError::OperationFailed(format!(
                "CredReadW failed: {:?}",
                err
            )));
        }

        let cred = unsafe { &*cred_ptr };
        // CredentialBlobSize is in bytes. Convert to UTF-16 slice.
        let blob_size = cred.CredentialBlobSize as usize;
        let secret =
            unsafe { std::slice::from_raw_parts(cred.CredentialBlob as *const u16, blob_size / 2) };
        let api_key = String::from_utf16_lossy(secret);

        // Strip any trailing null characters that may have been stored
        let api_key = api_key.trim_end_matches('\0').to_string();

        unsafe { windows::Win32::Security::Credentials::CredFree(cred_ptr as _) };
        Ok(api_key)
    }

    pub fn delete_credential(provider_id: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);

        let result = unsafe {
            windows::Win32::Security::Credentials::CredDeleteW(
                windows::core::PCWSTR(target_name_wide.as_ptr()),
                windows::Win32::Security::Credentials::CRED_TYPE_GENERIC,
                None,
            )
        };
        if result.is_err() {
            let err = result.err().unwrap();
            // Extract Win32 error code from HRESULT (lower 16 bits)
            let hresult = err.code().0 as u32;
            let win32_error = (hresult & 0xFFFF) as u32;
            if win32_error == 1168 {
                // ERROR_NOT_FOUND
                return Err(CredentialError::NotFound(provider_id.to_string()));
            }
            if win32_error == 1312 {
                // ERROR_NO_SUCH_LOGON_SESSION - service issue, not "not found"
                return Err(CredentialError::OperationFailed(format!(
                    "Credential service unavailable (no logon session): {:?}",
                    err
                )));
            }
            return Err(CredentialError::OperationFailed(format!(
                "CredDeleteW failed: {:?}",
                err
            )));
        }
        Ok(())
    }

    pub fn has_credential(provider_id: &str) -> Result<bool> {
        validate_provider_id(provider_id)?;
        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);

        let mut cred_ptr: *mut CREDENTIALW = ptr::null_mut();
        let result = unsafe {
            windows::Win32::Security::Credentials::CredReadW(
                windows::core::PCWSTR(target_name_wide.as_ptr()),
                windows::Win32::Security::Credentials::CRED_TYPE_GENERIC,
                None,
                &mut cred_ptr,
            )
        };

        if result.is_ok() {
            unsafe { windows::Win32::Security::Credentials::CredFree(cred_ptr as _) };
            Ok(true)
        } else {
            let err = result.err().unwrap();
            // Extract Win32 error code from HRESULT (lower 16 bits)
            let hresult = err.code().0 as u32;
            let win32_error = (hresult & 0xFFFF) as u32;
            // ERROR_NOT_FOUND = 1168
            // ERROR_NO_SUCH_LOGON_SESSION = 1312 is a service issue, not "not found"
            if win32_error == 1168 {
                Ok(false)
            } else if win32_error == 1312 {
                Err(CredentialError::OperationFailed(format!(
                    "Credential service unavailable (no logon session): {:?}",
                    err
                )))
            } else {
                Err(CredentialError::OperationFailed(format!(
                    "CredReadW failed: {:?}",
                    err
                )))
            }
        }
    }

    pub fn list_configured_providers() -> Result<Vec<super::CredentialStatus>> {
        // Known AI provider IDs - check each one individually
        // This avoids the problematic CredEnumerateW API which has compatibility issues
        const KNOWN_PROVIDERS: &[&str] = &["openai", "nvidia", "openrouter", "auralm"];

        let mut results = Vec::new();
        for provider_id in KNOWN_PROVIDERS {
            if platform::has_credential(provider_id)? {
                results.push(super::CredentialStatus {
                    provider_id: provider_id.to_string(),
                    configured: true,
                    masked_key: Some("••••••••••••••••".to_string()),
                });
            }
        }
        Ok(results)
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    use super::*;
    use keyring::Entry;
    use keyring::Error as KeyringError;

    fn make_entry(provider_id: &str) -> Result<Entry> {
        let service = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        Entry::new(&service, "api_key").map_err(|e| {
            CredentialError::ServiceUnavailable(format!("Failed to create keyring entry: {}", e))
        })
    }

    pub fn save_credential(provider_id: &str, api_key: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        if api_key.is_empty() {
            return Err(CredentialError::InvalidProvider(
                "API key cannot be empty".to_string(),
            ));
        }

        let entry = make_entry(provider_id)?;
        entry.set_password(api_key).map_err(|e| {
            CredentialError::OperationFailed(format!("Failed to save credential: {}", e))
        })?;
        Ok(())
    }

    pub fn get_credential(provider_id: &str) -> Result<String> {
        validate_provider_id(provider_id)?;
        let entry = make_entry(provider_id)?;
        entry.get_password().map_err(|e| match e {
            KeyringError::NoEntry => CredentialError::NotFound(provider_id.to_string()),
            e => CredentialError::OperationFailed(format!("Failed to get credential: {}", e)),
        })
    }

    pub fn delete_credential(provider_id: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        let entry = make_entry(provider_id)?;
        entry.delete_credential().map_err(|e| match e {
            KeyringError::NoEntry => CredentialError::NotFound(provider_id.to_string()),
            e => CredentialError::OperationFailed(format!("Failed to delete credential: {}", e)),
        })?;
        Ok(())
    }

    pub fn has_credential(provider_id: &str) -> Result<bool> {
        validate_provider_id(provider_id)?;
        let entry = make_entry(provider_id)?;
        match entry.get_password() {
            Ok(_) => Ok(true),
            Err(KeyringError::NoEntry) => Ok(false),
            Err(e) => Err(CredentialError::OperationFailed(format!(
                "Failed to check credential: {}",
                e
            ))),
        }
    }

    pub fn list_configured_providers() -> Result<Vec<CredentialStatus>> {
        // keyring doesn't support enumeration directly.
        // We check known providers individually.
        const KNOWN_PROVIDERS: &[&str] = &["openai", "nvidia", "openrouter", "auralm"];

        let mut results = Vec::new();
        for provider_id in KNOWN_PROVIDERS {
            if platform::has_credential(provider_id)? {
                results.push(super::CredentialStatus {
                    provider_id: provider_id.to_string(),
                    configured: true,
                    masked_key: Some("••••••••••••••••".to_string()),
                });
            }
        }
        Ok(results)
    }
}

// Public API - delegates to platform implementation

/// Save an API key for a provider to OS credential store.
pub fn save_credential(provider_id: &str, api_key: &str) -> Result<()> {
    platform::save_credential(provider_id, api_key)
}

/// Retrieve an API key for a provider from OS credential store.
pub fn get_credential(provider_id: &str) -> Result<String> {
    platform::get_credential(provider_id)
}

/// Delete an API key for a provider from OS credential store.
pub fn delete_credential(provider_id: &str) -> Result<()> {
    platform::delete_credential(provider_id)
}

/// Check if a credential exists for a provider (without retrieving it).
pub fn has_credential(provider_id: &str) -> Result<bool> {
    platform::has_credential(provider_id)
}

/// Get credential status for display (masked key, never the actual key).
pub fn get_credential_status(provider_id: &str) -> Result<CredentialStatus> {
    validate_provider_id(provider_id)?;

    let configured = platform::has_credential(provider_id)?;

    let masked_key = if configured {
        Some("••••••••••••••••".to_string())
    } else {
        None
    };

    Ok(CredentialStatus {
        provider_id: provider_id.to_string(),
        configured,
        masked_key,
    })
}

/// List all configured AI provider credentials.
pub fn list_configured_providers() -> Result<Vec<CredentialStatus>> {
    platform::list_configured_providers()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_credential_key_format() {
        assert_eq!(credential_key("openai"), "ai_provider_openai");
        assert_eq!(credential_key("auralm"), "ai_provider_auralm");
    }

    #[test]
    fn test_validate_provider_id() {
        assert!(validate_provider_id("openai").is_ok());
        assert!(validate_provider_id("auralm").is_ok());
        assert!(validate_provider_id("openai-gpt").is_ok());
        assert!(validate_provider_id("").is_err());
        assert!(validate_provider_id(&"a".repeat(65)).is_err());
        assert!(validate_provider_id("invalid@provider").is_err());
    }

    #[test]
    fn test_credential_roundtrip() {
        // Test save -> get -> delete cycle
        let provider = "test_provider";
        let key = "test_api_key_12345";

        // Clean up any existing
        let _ = delete_credential(provider);

        // Save
        assert!(save_credential(provider, key).is_ok());

        // Retrieve
        let retrieved = get_credential(provider).expect("Failed to get credential");
        assert_eq!(retrieved, key, "Retrieved key should match original");

        // Has credential
        assert!(has_credential(provider).expect("has_credential failed"));

        // Delete
        assert!(delete_credential(provider).is_ok());

        // Verify deleted
        assert!(!has_credential(provider).expect("has_credential failed after delete"));
    }

    #[test]
    fn test_credential_not_found() {
        let provider = "nonexistent_provider_xyz";
        let result = get_credential(provider);
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), CredentialError::NotFound(_)));
    }

    #[test]
    fn test_empty_key_rejected() {
        let provider = "test_empty";
        let result = save_credential(provider, "");
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), CredentialError::InvalidProvider(_)));
    }

    #[test]
    fn test_invalid_provider_id() {
        assert!(validate_provider_id("").is_err());
        assert!(validate_provider_id(&"a".repeat(65)).is_err());
        assert!(validate_provider_id("invalid@provider").is_err());
    }

    #[test]
    fn test_unicode_credential_roundtrip() {
        // Test save -> get -> delete cycle with Unicode characters
        let provider = "test_unicode";
        let key = "sk-\u{1F680}\u{1F4A1}\u{03B1}\u{03B2}\u{03B3}"; // Rocket, bulb, Greek letters
        
        // Clean up any existing
        let _ = delete_credential(provider);
        
        // Save
        assert!(save_credential(provider, key).is_ok());
        
        // Retrieve
        let retrieved = get_credential(provider).expect("Failed to get credential");
        assert_eq!(retrieved, key, "Retrieved key should match original Unicode");
        
        // Has credential
        assert!(has_credential(provider).expect("has_credential failed"));
        
        // Delete
        assert!(delete_credential(provider).is_ok());
        
        // Verify deleted
        assert!(!has_credential(provider).expect("has_credential failed after delete"));
    }

    #[test]
    fn test_credential_overwrite() {
        let provider = "test_overwrite";
        let key1 = "first_key";
        let key2 = "second_key";
        
        let _ = delete_credential(provider);
        
        // Save first key
        assert!(save_credential(provider, key1).is_ok());
        let retrieved = get_credential(provider).expect("Failed to get credential");
        assert_eq!(retrieved, key1);
        
        // Overwrite with second key
        assert!(save_credential(provider, key2).is_ok());
        let retrieved = get_credential(provider).expect("Failed to get credential");
        assert_eq!(retrieved, key2);
        
        // Clean up
        assert!(delete_credential(provider).is_ok());
    }

    #[test]
    fn test_credential_delete_not_found() {
        let provider = "nonexistent_delete";
        let result = delete_credential(provider);
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), CredentialError::NotFound(_)));
    }
}
