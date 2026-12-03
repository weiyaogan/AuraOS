//! OpenRouter API client using OpenAI-compatible Chat Completions API.
//!
//! References:
//! - https://openrouter.ai/docs
//! - https://openrouter.ai/docs/api-reference/chat-completions

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::command;
use thiserror::Error;

use crate::credentials;

#[derive(Debug, Error)]
pub enum OpenRouterError {
    #[error("Credential error: {0}")]
    Credential(#[from] credentials::CredentialError),
    #[error("HTTP request failed: {0}")]
    Request(#[from] reqwest::Error),
    #[error("API error: {status} - {message}")]
    Api { status: u16, message: String },
    #[error("Invalid response: {0}")]
    InvalidResponse(String),
    #[error("Configuration error: {0}")]
    Config(String),
}

pub type Result<T> = std::result::Result<T, OpenRouterError>;

const OPENROUTER_API_BASE: &str = "https://openrouter.ai/api/v1";
const REQUEST_TIMEOUT_SECS: u64 = 120;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub context_length: Option<u32>,
    #[serde(default)]
    pub pricing: Option<ModelPricing>,
    #[serde(default)]
    pub architecture: Option<ModelArchitecture>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelPricing {
    pub prompt: String,
    pub completion: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelArchitecture {
    pub modality: String,
    pub tokenizer: String,
    pub instruct_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelsResponse {
    pub data: Vec<ModelInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionResult {
    pub success: bool,
    pub message: String,
    pub model_count: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error_code: Option<String>,
}

// Content part for multimodal messages (text + images)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ChatContentPart {
    Text {
        text: String,
    },
    Image {
        image_url: String,
        #[serde(default = "default_image_detail")]
        detail: String,
    },
}

fn default_image_detail() -> String {
    "auto".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: Vec<ChatContentPart>,
}

impl ChatMessage {
    pub fn text(role: &str, text: &str) -> Self {
        ChatMessage {
            role: role.to_string(),
            content: vec![ChatContentPart::Text {
                text: text.to_string(),
            }],
        }
    }

    pub fn image(role: &str, image_url: &str, detail: &str) -> Self {
        ChatMessage {
            role: role.to_string(),
            content: vec![ChatContentPart::Image {
                image_url: image_url.to_string(),
                detail: detail.to_string(),
            }],
        }
    }

    pub fn text_and_image(role: &str, text: &str, image_url: &str, detail: &str) -> Self {
        ChatMessage {
            role: role.to_string(),
            content: vec![
                ChatContentPart::Text {
                    text: text.to_string(),
                },
                ChatContentPart::Image {
                    image_url: image_url.to_string(),
                    detail: detail.to_string(),
                },
            ],
        }
    }

    /// Extract all text content from a message for legacy/single-text use cases
    pub fn text_content(&self) -> String {
        self.content
            .iter()
            .filter_map(|part| match part {
                ChatContentPart::Text { text } => Some(text.clone()),
                _ => None,
            })
            .collect::<Vec<_>>()
            .join("\n")
    }

    /// Check if message contains any image content
    pub fn has_image(&self) -> bool {
        self.content
            .iter()
            .any(|part| matches!(part, ChatContentPart::Image { .. }))
    }

    /// Get image URLs from the message
    pub fn image_urls(&self) -> Vec<String> {
        self.content
            .iter()
            .filter_map(|part| match part {
                ChatContentPart::Image { image_url, .. } => Some(image_url.clone()),
                _ => None,
            })
            .collect()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationParams {
    pub model: String,
    pub messages: Vec<ChatMessage>,
    #[serde(default)]
    pub temperature: Option<f32>,
    #[serde(default)]
    pub max_output_tokens: Option<u32>,
    #[serde(default)]
    pub stream: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenerationResult {
    pub content: String,
    pub model: String,
    pub usage: Option<Usage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Usage {
    pub input_tokens: u32,
    pub output_tokens: u32,
    pub total_tokens: u32,
}

#[derive(Debug, Serialize)]
struct ChatCompletionsRequest {
    model: String,
    messages: Vec<ChatMessage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    max_tokens: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    stream: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct ChatCompletionsResponse {
    id: String,
    object: String,
    created: u64,
    model: String,
    choices: Vec<ChatCompletionChoice>,
    usage: Option<CompletionUsage>,
}

#[derive(Debug, Deserialize)]
struct ChatCompletionChoice {
    index: u32,
    message: ChatCompletionMessage,
    finish_reason: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ChatCompletionMessage {
    role: String,
    content: String,
}

#[derive(Debug, Deserialize)]
struct CompletionUsage {
    prompt_tokens: u32,
    completion_tokens: u32,
    total_tokens: u32,
}

#[derive(Debug, Deserialize)]
struct ErrorResponse {
    error: OpenRouterApiError,
}

#[derive(Debug, Deserialize)]
struct OpenRouterApiError {
    message: String,
    #[serde(rename = "type")]
    error_type: String,
    code: Option<String>,
}

fn get_client() -> Client {
    Client::builder()
        .timeout(Duration::from_secs(REQUEST_TIMEOUT_SECS))
        .build()
        .expect("Failed to create HTTP client")
}

fn auth_header(api_key: &str) -> String {
    format!("Bearer {}", api_key)
}

/// Test OpenRouter connection by listing models (low-cost validation).
#[command]
pub async fn test_connection(provider_id: &str) -> Result<ConnectionResult> {
    let api_key = credentials::get_credential(provider_id)?;
    let client = get_client();

    let response = client
        .get(&format!("{}/models", OPENROUTER_API_BASE))
        .header("Authorization", auth_header(&api_key))
        .send()
        .await?;

    let status = response.status();

    if !status.is_success() {
        let error_text = response.text().await.unwrap_or_default();
        let error_msg = parse_error_response(&error_text, status.as_u16());
        return Ok(ConnectionResult {
            success: false,
            message: error_msg,
            model_count: None,
            error_code: Some(map_error_code(status.as_u16())),
        });
    }

    let models_resp: ModelsResponse = response.json().await?;

    // Filter for chat-compatible models (exclude embedding, moderation, etc.)
    let chat_models: Vec<&ModelInfo> = models_resp
        .data
        .iter()
        .filter(|m| is_chat_model(&m.id))
        .collect();

    Ok(ConnectionResult {
        success: true,
        message: format!(
            "Connected successfully. {} chat models available.",
            chat_models.len()
        ),
        model_count: Some(chat_models.len()),
        error_code: None,
    })
}

/// Get available chat models from OpenRouter.
#[command]
pub async fn get_available_models(provider_id: &str) -> Result<Vec<ModelInfo>> {
    let api_key = credentials::get_credential(provider_id)?;
    let client = get_client();

    let response = client
        .get(&format!("{}/models", OPENROUTER_API_BASE))
        .header("Authorization", auth_header(&api_key))
        .send()
        .await?;

    let status = response.status();

    if !status.is_success() {
        let error_text = response.text().await.unwrap_or_default();
        return Err(OpenRouterError::Api {
            status: status.as_u16(),
            message: parse_error_response(&error_text, status.as_u16()),
        });
    }

    let models_resp: ModelsResponse = response.json().await?;

    // Filter for chat-compatible models
    let chat_models: Vec<ModelInfo> = models_resp
        .data
        .into_iter()
        .filter(|m| is_chat_model(&m.id))
        .collect();

    Ok(chat_models)
}

/// Generate text using OpenRouter Chat Completions API.
#[command]
pub async fn chat_completion(
    provider_id: &str,
    params: GenerationParams,
) -> Result<GenerationResult> {
    let api_key = credentials::get_credential(provider_id)?;
    let client = get_client();

    let request = ChatCompletionsRequest {
        model: params.model,
        messages: params.messages,
        temperature: params.temperature,
        max_tokens: params.max_output_tokens,
        stream: Some(false), // Non-streaming via Tauri command
    };

    let response = client
        .post(&format!("{}/chat/completions", OPENROUTER_API_BASE))
        .header("Authorization", auth_header(&api_key))
        .header("Content-Type", "application/json")
        // OpenRouter recommends including these headers for analytics
        .header("HTTP-Referer", "https://auraos.local")
        .header("X-Title", "AuraOS")
        .json(&request)
        .send()
        .await?;

    let status = response.status();
    let response_text = response.text().await?;

    if !status.is_success() {
        let error_msg = parse_error_response(&response_text, status.as_u16());
        return Err(OpenRouterError::Api {
            status: status.as_u16(),
            message: error_msg,
        });
    }

    let resp: ChatCompletionsResponse = serde_json::from_str(&response_text).map_err(|e| {
        OpenRouterError::InvalidResponse(format!("Failed to parse response: {}", e))
    })?;

    // Extract text from response choices
    let content = resp
        .choices
        .iter()
        .filter(|c| c.message.role == "assistant")
        .map(|c| c.message.content.clone())
        .collect::<Vec<_>>()
        .join("\n");

    if content.is_empty() {
        return Err(OpenRouterError::InvalidResponse(
            "No text content in response".to_string(),
        ));
    }

    let usage = resp.usage.map(|u| Usage {
        input_tokens: u.prompt_tokens,
        output_tokens: u.completion_tokens,
        total_tokens: u.total_tokens,
    });

    Ok(GenerationResult {
        content,
        model: resp.model,
        usage,
    })
}

/// Check if a model ID appears to be a chat-compatible model.
fn is_chat_model(model_id: &str) -> bool {
    let id = model_id.to_lowercase();

    // Exclude non-chat models
    !id.contains("embed")
        && !id.contains("moderation")
        && !id.contains("whisper")
        && !id.contains("tts")
        && !id.contains("dall-e")
        && !id.contains("image")
        && !id.contains("audio")
        && !id.contains("realtime")
        && !id.contains("rerank")
}

// Parse error response from OpenRouter API.
fn parse_error_response(body: &str, status: u16) -> String {
    if let Ok(err_resp) = serde_json::from_str::<ErrorResponse>(body) {
        let code_str = err_resp
            .error
            .code
            .map(|c| format!(" (code: {})", c))
            .unwrap_or_default();
        format!("{}: {}{}", status, err_resp.error.message, code_str)
    } else {
        format!(
            "HTTP {}: {}",
            status,
            body.chars().take(500).collect::<String>()
        )
    }
}

/// Map HTTP status to error code.
fn map_error_code(status: u16) -> String {
    match status {
        400 => "bad_request",
        401 => "unauthorized",
        403 => "forbidden",
        404 => "not_found",
        429 => "rate_limited",
        500..=599 => "server_error",
        _ => "unknown_error",
    }
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_is_chat_model() {
        assert!(is_chat_model("nvidia/nemotron-3-ultra-550b-a55b"));
        assert!(is_chat_model("nvidia/nemotron-3.5-super-vl"));
        assert!(is_chat_model("openai/gpt-4o"));
        assert!(!is_chat_model("nvidia/embed-qa-4"));
        assert!(!is_chat_model("openai/text-embedding-ada-002"));
        assert!(!is_chat_model("openai/whisper-1"));
    }

    #[test]
    fn test_parse_error_response() {
        let body = r#"{"error": {"message": "Invalid API key", "type": "invalid_request_error", "code": "invalid_api_key"}}"#;
        let result = parse_error_response(body, 401);
        assert!(result.contains("Invalid API key"));
        assert!(result.contains("invalid_api_key"));
    }
}
