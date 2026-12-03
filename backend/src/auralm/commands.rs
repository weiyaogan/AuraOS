//! Tauri commands for AuraLM local inference

use super::model::{GenerationParams, ModelHandle, ModelInfo};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{command, State};

/// Model state wrapper for Tauri managed state
pub struct AuraLMState(pub Arc<std::sync::Mutex<Option<ModelHandle>>>);

/// Request to load a model
#[derive(Debug, Deserialize)]
pub struct LoadModelRequest {
    pub model_path: String,
    pub n_ctx: Option<u32>,
    pub n_gpu_layers: Option<u32>,
}

/// Response for model load
#[derive(Debug, Serialize)]
pub struct LoadModelResponse {
    pub success: bool,
    pub message: String,
    pub model_info: Option<ModelInfo>,
}

/// Request to generate text
#[derive(Debug, Deserialize)]
pub struct GenerateRequest {
    pub prompt: String,
    pub max_tokens: Option<u32>,
    pub temperature: Option<f32>,
    pub top_p: Option<f32>,
    pub repeat_penalty: Option<f32>,
}

/// Response for generation
#[derive(Debug, Serialize)]
pub struct GenerateResponse {
    pub success: bool,
    pub text: Option<String>,
    pub error: Option<String>,
}

/// Response for unload
#[derive(Debug, Serialize)]
pub struct UnloadResponse {
    pub success: bool,
    pub message: String,
}

/// Response for model info
#[derive(Debug, Serialize)]
pub struct ModelInfoResponse {
    pub success: bool,
    pub model_info: Option<ModelInfo>,
    pub error: Option<String>,
}

/// Load a GGUF model from file
#[command]
pub async fn auralm_load_model(
    request: LoadModelRequest,
    state: State<'_, AuraLMState>,
) -> Result<LoadModelResponse, String> {
    let path = PathBuf::from(&request.model_path);
    
    // Check if model is already loaded
    {
        let state_guard = state.0.lock().map_err(|e| format!("State lock error: {}", e))?;
        if state_guard.is_some() {
            return Ok(LoadModelResponse {
                success: false,
                message: "Model already loaded. Unload first.".into(),
                model_info: None,
            });
        }
    }

    // Load model in a blocking task to avoid blocking the event loop
    let model_result = tokio::task::spawn_blocking(move || {
        ModelHandle::load(
            &path,
            request.n_ctx,
            request.n_gpu_layers,
        )
    }).await;

    let model = match model_result {
        Ok(Ok(model)) => model,
        Ok(Err(e)) => return Ok(LoadModelResponse {
            success: false,
            message: e.to_string(),
            model_info: None,
        }),
        Err(e) => return Ok(LoadModelResponse {
            success: false,
            message: format!("Task join error: {}", e),
            model_info: None,
        }),
    };

    let model_info = match model.model_info() {
        Ok(info) => info,
        Err(e) => return Ok(LoadModelResponse {
            success: false,
            message: e.to_string(),
            model_info: None,
        }),
    };

    // Store model in state
    {
        let mut state_guard = state.0.lock().map_err(|e| format!("State lock error: {}", e))?;
        *state_guard = Some(model);
    }

    Ok(LoadModelResponse {
        success: true,
        message: "Model loaded successfully".into(),
        model_info: Some(model_info),
    })
}

/// Generate text using the loaded model
#[command]
pub async fn auralm_generate(
    request: GenerateRequest,
    state: State<'_, AuraLMState>,
) -> Result<GenerateResponse, String> {
    let params = GenerationParams {
        prompt: request.prompt,
        max_tokens: request.max_tokens.unwrap_or(512),
        temperature: request.temperature.unwrap_or(0.7),
        top_p: request.top_p.unwrap_or(0.9),
        repeat_penalty: request.repeat_penalty.unwrap_or(1.1),
    };

    // Extract handle from state in a limited scope
    let handle: ModelHandle = {
        let state_guard = state.0.lock().map_err(|e| format!("State lock error: {}", e))?;
        if state_guard.is_none() {
            return Ok(GenerateResponse {
                success: false,
                text: None,
                error: Some("No model loaded. Call auralm_load_model first.".into()),
            });
        }
        state_guard.as_ref().unwrap().clone()
    };

    // Generate in a blocking task (handle is owned, no borrow of state)
    let result = tokio::task::spawn_blocking(move || {
        handle.generate(
            &params.prompt,
            params.max_tokens,
            params.temperature,
            params.top_p,
            params.repeat_penalty,
        )
    }).await;

    match result {
        Ok(Ok(text)) => Ok(GenerateResponse {
            success: true,
            text: Some(text),
            error: None,
        }),
        Ok(Err(e)) => Ok(GenerateResponse {
            success: false,
            text: None,
            error: Some(e.to_string()),
        }),
        Err(e) => Ok(GenerateResponse {
            success: false,
            text: None,
            error: Some(format!("Task join error: {}", e)),
        }),
    }
}

/// Unload the current model
#[command]
pub async fn auralm_unload_model(state: State<'_, AuraLMState>) -> Result<UnloadResponse, String> {
    let mut state_guard = state.0.lock().map_err(|e| format!("State lock error: {}", e))?;
    
    if state_guard.is_none() {
        return Ok(UnloadResponse {
            success: false,
            message: "No model loaded".into(),
        });
    }

    *state_guard = None;
    
    Ok(UnloadResponse {
        success: true,
        message: "Model unloaded successfully".into(),
    })
}

/// Get current model info
#[command]
pub async fn auralm_get_model_info(state: State<'_, AuraLMState>) -> Result<ModelInfoResponse, String> {
    // Extract handle from state in a limited scope
    let handle: ModelHandle = {
        let state_guard = state.0.lock().map_err(|e| format!("State lock error: {}", e))?;
        if state_guard.is_none() {
            return Ok(ModelInfoResponse {
                success: false,
                model_info: None,
                error: Some("No model loaded".into()),
            });
        }
        state_guard.as_ref().unwrap().clone()
    };

    // Get model info in a blocking task (handle is owned)
    let result = tokio::task::spawn_blocking(move || {
        handle.model_info()
    }).await;

    match result {
        Ok(Ok(info)) => Ok(ModelInfoResponse {
            success: true,
            model_info: Some(info),
            error: None,
        }),
        Ok(Err(e)) => Ok(ModelInfoResponse {
            success: false,
            model_info: None,
            error: Some(e.to_string()),
        }),
        Err(e) => Ok(ModelInfoResponse {
            success: false,
            model_info: None,
            error: Some(format!("Task join error: {}", e)),
        }),
    }
}

/// Check if a model is currently loaded
#[command]
pub async fn auralm_is_loaded(state: State<'_, AuraLMState>) -> Result<bool, String> {
    let state_guard = state.0.lock().map_err(|e| format!("State lock error: {}", e))?;
    Ok(state_guard.is_some())
}