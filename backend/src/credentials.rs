//! Secure credential storage for AI provider API keys.
//!
//! Uses a local JSON file for credential storage.
//! Credentials are stored in the application data directory.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum CredentialError {
    #[error("Credential not found for provider: {0}")]
    NotFound(String),
    #[error("Invalid provider ID: {0}")]
    InvalidProvider(String),
    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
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

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CredentialStore {
    credentials: HashMap<String, String>, // provider_id -> api_key
}

impl CredentialStore {
    fn new() -> Self {
        Self {
            credentials: HashMap::new(),
        }
    }

    fn storage_path() -> Result<PathBuf> {
        let dir = dirs::data_local_dir()
            .ok_or_else(|| CredentialError::InvalidProvider("Cannot determine data directory".to_string()))?;
        let app_dir = dir.join(SERVICE_NAME);
        fs::create_dir_all(&app_dir)?;
        Ok(app_dir.join("credentials.json"))
    }

    fn load() -> Result<Self> {
        let path = Self::storage_path()?;
        if !path.exists() {
            return Ok(Self::new());
        }
        let contents = fs::read_to_string(&path)?;
        let store: CredentialStore = serde_json::from_str(&contents)?;
        Ok(store)
    }

    fn save(&self) -> Result<()> {
        let path = Self::storage_path()?;
        let contents = serde_json::to_string_pretty(&self)?;
        fs::write(&path, contents)?;
        Ok(())
    }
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

/// Save an API key for a provider to local file storage.
pub fn save_credential(provider_id: &str, api_key: &str) -> Result<()> {
    validate_provider_id(provider_id)?;

    if api_key.is_empty() {
        return Err(CredentialError::InvalidProvider("API key cannot be empty".to_string()));
    }

    let mut store = CredentialStore::load()?;
    store.credentials.insert(credential_key(provider_id), api_key.to_string());
    store.save()?;

    Ok(())
}

/// Retrieve an API key for a provider from local file storage.
pub fn get_credential(provider_id: &str) -> Result<String> {
    validate_provider_id(provider_id)?;

    let store = CredentialStore::load()?;
    let key = credential_key(provider_id);
    match store.credentials.get(&key) {
        Some(password) if !password.is_empty() => Ok(password.clone()),
        _ => Err(CredentialError::NotFound(provider_id.to_string())),
    }
}

/// Delete an API key for a provider from local file storage.
pub fn delete_credential(provider_id: &str) -> Result<()> {
    validate_provider_id(provider_id)?;

    let mut store = CredentialStore::load()?;
    let key = credential_key(provider_id);
    if store.credentials.remove(&key).is_some() {
        store.save()?;
        Ok(())
    } else {
        Err(CredentialError::NotFound(provider_id.to_string()))
    }
}

/// Check if a credential exists for a provider (without retrieving it).
pub fn has_credential(provider_id: &str) -> Result<bool> {
    validate_provider_id(provider_id)?;

    let store = CredentialStore::load()?;
    let key = credential_key(provider_id);
    Ok(store.credentials.contains_key(&key))
}

/// Get credential status for display (masked key, never the actual key).
pub fn get_credential_status(provider_id: &str) -> Result<CredentialStatus> {
    validate_provider_id(provider_id)?;

    let configured = has_credential(provider_id)?;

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
    // Since we store credentials in a file, we can iterate over all stored credentials
    let store = CredentialStore::load()?;
    let mut results = Vec::new();

    for (key, _) in &store.credentials {
        if let Some(provider_id) = key.strip_prefix(CREDENTIAL_PREFIX) {
            if let Ok(status) = get_credential_status(provider_id) {
                if status.configured {
                    results.push(status);
                }
            }
        }
    }

    Ok(results)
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
