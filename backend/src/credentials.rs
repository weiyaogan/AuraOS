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
    if !provider_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err(CredentialError::InvalidProvider(provider_id.to_string()));
    }
    Ok(())
}

// Platform-specific implementations
#[cfg(target_os = "windows")]
mod platform {
    use super::*;
    use windows::Win32::Security::Credentials::{
        CredReadW, CredWriteW, CredDeleteW, CredEnumerateW, CredFree,
        CRED_TYPE_GENERIC, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE,
        CRED_TYPE, CRED_PERSIST, CRED_FLAGS, CRED_ENUMERATE_FLAGS,
    };
    use windows::core::PCWSTR;
    use std::ptr;

    const CRED_TYPE_GENERIC_CONST: CRED_TYPE = CRED_TYPE(CRED_TYPE_GENERIC.0);
    const CRED_PERSIST_LOCAL_MACHINE_CONST: CRED_PERSIST = CRED_PERSIST(CRED_PERSIST_LOCAL_MACHINE.0);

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

    pub fn save_credential(provider_id: &str, api_key: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        if api_key.is_empty() {
            return Err(CredentialError::InvalidProvider("API key cannot be empty".to_string()));
        }

        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);
        let secret_wide = to_wide(api_key);

        let mut cred = CREDENTIALW {
            Flags: CRED_FLAGS(0),
            Type: CRED_TYPE_GENERIC_CONST,
            TargetName: windows::core::PWSTR(target_name_wide.as_ptr() as *mut u16),
            Comment: windows::core::PWSTR(std::ptr::null_mut()),
            LastWritten: windows::Win32::Foundation::FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 },
            CredentialBlobSize: (secret_wide.len() * 2) as u32,
            CredentialBlob: secret_wide.as_ptr() as *mut u8,
            Persist: CRED_PERSIST_LOCAL_MACHINE_CONST,
            AttributeCount: 0,
            Attributes: std::ptr::null_mut(),
            TargetAlias: windows::core::PWSTR(std::ptr::null_mut()),
            UserName: windows::core::PWSTR(std::ptr::null_mut()),
        };

        let result = unsafe { CredWriteW(&cred, 0) };
        if result.is_err() {
            return Err(CredentialError::OperationFailed(
                format!("CredWriteW failed: {:?}", result.err())
            ));
        }
        Ok(())
    }

    pub fn get_credential(provider_id: &str) -> Result<String> {
        validate_provider_id(provider_id)?;
        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);

        let mut cred_ptr: *mut CREDENTIALW = ptr::null_mut();
        let result = unsafe { CredReadW(PCWSTR(target_name_wide.as_ptr()), CRED_TYPE_GENERIC_CONST, None, &mut cred_ptr) };
        
        if result.is_err() {
            return Err(CredentialError::NotFound(provider_id.to_string()));
        }

        let cred = unsafe { &*cred_ptr };
        let secret = unsafe {
            std::slice::from_raw_parts(
                cred.CredentialBlob as *const u16,
                (cred.CredentialBlobSize / 2) as usize
            )
        };
        let api_key = String::from_utf16_lossy(secret);
        
        unsafe { CredFree(cred_ptr as _) };
        Ok(api_key)
    }

    pub fn delete_credential(provider_id: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);

        let result = unsafe { CredDeleteW(PCWSTR(target_name_wide.as_ptr()), CRED_TYPE_GENERIC_CONST, None) };
        if result.is_err() {
            return Err(CredentialError::NotFound(provider_id.to_string()));
        }
        Ok(())
    }

    pub fn has_credential(provider_id: &str) -> Result<bool> {
        validate_provider_id(provider_id)?;
        let target_name = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        let target_name_wide = to_wide(&target_name);

        let mut cred_ptr: *mut CREDENTIALW = ptr::null_mut();
        let result = unsafe { CredReadW(PCWSTR(target_name_wide.as_ptr()), CRED_TYPE_GENERIC_CONST, None, &mut cred_ptr) };
        
        if result.is_ok() {
            unsafe { CredFree(cred_ptr as _) };
            Ok(true)
        } else {
            Ok(false)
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

    fn make_entry(provider_id: &str) -> Result<Entry> {
        let service = format!("{}{}", super::SERVICE_NAME, credential_key(provider_id));
        Entry::new(&service, "api_key")
            .map_err(|e| CredentialError::ServiceUnavailable(format!("Failed to create keyring entry: {}", e)))
    }

    pub fn save_credential(provider_id: &str, api_key: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        if api_key.is_empty() {
            return Err(CredentialError::InvalidProvider("API key cannot be empty".to_string()));
        }

        let entry = make_entry(provider_id)?;
        entry.set_password(api_key)
            .map_err(|e| CredentialError::OperationFailed(format!("Failed to save credential: {}", e)))?;
        Ok(())
    }

    pub fn get_credential(provider_id: &str) -> Result<String> {
        validate_provider_id(provider_id)?;
        let entry = make_entry(provider_id)?;
        entry.get_password()
            .map_err(|_| CredentialError::NotFound(provider_id.to_string()))
    }

    pub fn delete_credential(provider_id: &str) -> Result<()> {
        validate_provider_id(provider_id)?;
        let entry = make_entry(provider_id)?;
        entry.delete_credential()
            .map_err(|_| CredentialError::NotFound(provider_id.to_string()))?;
        Ok(())
    }

    pub fn has_credential(provider_id: &str) -> Result<bool> {
        validate_provider_id(provider_id)?;
        let entry = make_entry(provider_id)?;
        Ok(entry.get_password().is_ok())
    }

    pub fn list_configured_providers() -> Result<Vec<CredentialStatus>> {
        // keyring doesn't support enumeration, return empty list
        // Callers should use get_credential_status for specific providers
        Ok(Vec::new())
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
/// Note: On non-Windows platforms, this may return empty due to keyring limitations.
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
}