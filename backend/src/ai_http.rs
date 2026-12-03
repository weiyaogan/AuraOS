//! OpenAI HTTP client using the Responses API.
//!
//! References:
//! - https://platform.openai.com/docs/api-reference/responses
//! - https://platform.openai.com/docs/api-reference/models

use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::command;
use thiserror::Error;

use crate::credentials;

#[derive(Debug, Error)]
pub enum OpenAIError {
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

pub type Result<T> = std::result::Result<T, OpenAIError>;

const OPENAI_API_BASE: &str = "https://api.openai.com/v1";
const REQUEST_TIMEOUT_SECS: u64 = 60;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelInfo {
    pub id: String,
    pub object: String,
    pub created: u64,
    pub owned_by: String,
    #[serde(default)]
    pub permission: Vec<serde_json::Value>,
    #[serde(default)]
    pub root: Option<String>,
    #[serde(default)]
    pub parent: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelsResponse {
    pub object: String,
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
            content: vec![
                ChatContentPart::Text {
                    text: "".to_string(),
                },
                ChatContentPart::Image {
                    image_url: image_url.to_string(),
                    detail: detail.to_string(),
                },
            ],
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

// Responses API request/response structures
#[derive(Debug, Serialize)]
struct ResponsesRequest {
    model: String,
    input: Vec<ResponseInput>,
    #[serde(skip_serializing_if = "Option::is_none")]
    temperature: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    max_output_tokens: Option<u32>,
}

#[derive(Debug, Serialize)]
#[serde(tag = "type")]
enum ResponseInput {
    #[serde(rename = "message")]
    Message {
        role: String,
        content: Vec<ResponseContent>,
    },
}

#[derive(Debug, Serialize)]
#[serde(tag = "type")]
enum ResponseContent {
    #[serde(rename = "input_text")]
    InputText { text: String },
    #[serde(rename = "input_image")]
    InputImage {
        image_url: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        detail: Option<String>,
    },
}

#[derive(Debug, Deserialize)]
struct ResponsesResponse {
    id: String,
    object: String,
    created_at: u64,
    status: String,
    model: String,
    output: Vec<ResponseOutput>,
    usage: Option<ResponsesUsage>,
}

#[derive(Debug, Deserialize)]
struct ResponseOutput {
    #[serde(rename = "type")]
    output_type: String,
    content: Option<Vec<ResponseOutputContent>>,
    #[serde(default)]
    status: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ResponseOutputContent {
    #[serde(rename = "type")]
    content_type: String,
    text: Option<String>,
    #[serde(default)]
    annotations: Vec<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
struct ResponsesUsage {
    input_tokens: u32,
    output_tokens: u32,
    total_tokens: u32,
}

#[derive(Debug, Deserialize)]
struct ErrorResponse {
    error: ApiError,
}

#[derive(Debug, Deserialize)]
struct ApiError {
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

/// Test OpenAI connection by listing models (low-cost validation).
pub async fn test_connection(provider_id: &str) -> Result<ConnectionResult> {
    let api_key = credentials::get_credential(provider_id)?;
    let client = get_client();

    let response = client
        .get(&format!("{}/models", OPENAI_API_BASE))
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

    // Filter for chat-compatible models (basic heuristic)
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

/// Get available chat models for a provider.
pub async fn get_available_models(provider_id: &str) -> Result<Vec<ModelInfo>> {
    let api_key = credentials::get_credential(provider_id)?;
    let client = get_client();

    let response = client
        .get(&format!("{}/models", OPENAI_API_BASE))
        .header("Authorization", auth_header(&api_key))
        .send()
        .await?;

    let status = response.status();

    if !status.is_success() {
        let error_text = response.text().await.unwrap_or_default();
        return Err(OpenAIError::Api {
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

/// Generate text using OpenAI Responses API.
pub async fn generate_text(
    provider_id: &str,
    params: GenerationParams,
) -> Result<GenerationResult> {
    let api_key = credentials::get_credential(provider_id)?;
    let client = get_client();

    // Convert messages to Responses API format (supports multimodal content)
    let input: Vec<ResponseInput> = params
        .messages
        .into_iter()
        .map(|msg| {
            let content: Vec<ResponseContent> = msg
                .content
                .into_iter()
                .map(|part| match part {
                    ChatContentPart::Text { text } => ResponseContent::InputText { text },
                    ChatContentPart::Image { image_url, detail } => ResponseContent::InputImage {
                        image_url,
                        detail: Some(detail),
                    },
                })
                .collect();

            ResponseInput::Message {
                role: msg.role,
                content,
            }
        })
        .collect();

    let request = ResponsesRequest {
        model: params.model,
        input,
        temperature: params.temperature,
        max_output_tokens: params.max_output_tokens,
    };

    let response = client
        .post(&format!("{}/responses", OPENAI_API_BASE))
        .header("Authorization", auth_header(&api_key))
        .header("Content-Type", "application/json")
        .json(&request)
        .send()
        .await?;

    let status = response.status();
    let response_text = response.text().await?;

    if !status.is_success() {
        let error_msg = parse_error_response(&response_text, status.as_u16());
        return Err(OpenAIError::Api {
            status: status.as_u16(),
            message: error_msg,
        });
    }

    let resp: ResponsesResponse = serde_json::from_str(&response_text)
        .map_err(|e| OpenAIError::InvalidResponse(format!("Failed to parse response: {}", e)))?;

    // Extract text from response output
    let content = resp
        .output
        .iter()
        .filter(|o| o.output_type == "message")
        .flat_map(|o| o.content.iter().flatten())
        .filter(|c| c.content_type == "output_text")
        .filter_map(|c| c.text.as_ref())
        .cloned()
        .collect::<Vec<_>>()
        .join("\n");

    if content.is_empty() {
        return Err(OpenAIError::InvalidResponse(
            "No text content in response".to_string(),
        ));
    }

    let usage = resp.usage.map(|u| Usage {
        input_tokens: u.input_tokens,
        output_tokens: u.output_tokens,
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

    // Known chat model patterns
    id.contains("gpt-4") || 
    id.contains("gpt-3.5-turbo") ||
    id.contains("gpt-4o") ||
    id.contains("o1-") ||
    id.contains("o3-") ||
    // Exclude non-chat models
    !id.contains("embedding") &&
    !id.contains("moderation") &&
    !id.contains("whisper") &&
    !id.contains("tts") &&
    !id.contains("dall-e") &&
    !id.contains("image") &&
    !id.contains("audio") &&
    !id.contains("realtime")
}

/// Parse error response from OpenAI API.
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
        assert!(is_chat_model("gpt-4o"));
        assert!(is_chat_model("gpt-4o-mini"));
        assert!(is_chat_model("gpt-4-turbo"));
        assert!(is_chat_model("gpt-3.5-turbo"));
        assert!(is_chat_model("o1-preview"));
        assert!(is_chat_model("o3-mini"));

        assert!(!is_chat_model("text-embedding-ada-002"));
        assert!(!is_chat_model("whisper-1"));
        assert!(!is_chat_model("tts-1"));
        assert!(!is_chat_model("dall-e-3"));
    }

    #[test]
    fn test_parse_error_response() {
        let body = r#"{"error": {"message": "Invalid API key", "type": "invalid_request_error", "code": "invalid_api_key"}}"#;
        let result = parse_error_response(body, 401);
        assert!(result.contains("Invalid API key"));
        assert!(result.contains("invalid_api_key"));
    }
}
