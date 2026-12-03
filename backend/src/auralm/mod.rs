//! AuraLM Local Inference Module
//!
//! Provides local GGUF model inference using llama.cpp via llama-cpp-2.
//! CPU-only inference with OpenMP acceleration for Windows 10/11 x64.

pub mod model;
pub mod commands;

use crate::auralm::commands::AuraLMState;
use tauri::Manager;

/// Initialize AuraLM state for Tauri
pub fn init_auralm_state(app: &mut tauri::App) {
    app.manage(AuraLMState(std::sync::Arc::new(std::sync::Mutex::new(None))));
}

#[cfg(test)]
mod tests {
    use super::model::{ModelHandle, GenerationParams, AuraLMError, Result};
    use std::path::Path;

    #[test]
    fn test_generation_params_default() {
        let params = GenerationParams::default();
        assert_eq!(params.max_tokens, 512);
        assert_eq!(params.temperature, 0.7);
        assert_eq!(params.top_p, 0.9);
        assert_eq!(params.repeat_penalty, 1.1);
    }

    #[test]
    fn test_model_handle_load_invalid_path() {
        let path = Path::new("/nonexistent/model.gguf");
        let result = ModelHandle::load(path, None, None);
        assert!(matches!(result, Err(AuraLMError::ModelNotFound(_))));
    }
}