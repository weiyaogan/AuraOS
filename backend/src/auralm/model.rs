//! AuraLM Local Inference Model
//!
//! Wraps llama.cpp via llama-cpp-2 for local GGUF model inference.
//! Runs on CPU with OpenMP acceleration (Windows 10/11 x64).

use llama_cpp_2::{
    context::params::LlamaContextParams,
    llama_batch::LlamaBatch,
    llama_backend::LlamaBackend,
    model::{LlamaModel, params::LlamaModelParams},
    sampling::LlamaSampler,
};
use std::num::NonZeroU32;
use std::path::Path;
use std::sync::{Arc, Mutex};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AuraLMError {
    #[error("Model file not found: {0}")]
    ModelNotFound(String),
    #[error("Failed to initialize llama.cpp backend: {0}")]
    BackendInit(String),
    #[error("Failed to load model: {0}")]
    ModelLoad(String),
    #[error("Failed to create context: {0}")]
    ContextCreate(String),
    #[error("Tokenization failed: {0}")]
    Tokenization(String),
    #[error("Generation failed: {0}")]
    Generation(String),
    #[error("Model already loaded")]
    AlreadyLoaded,
    #[error("Model not loaded")]
    NotLoaded,
    #[error("Invalid parameter: {0}")]
    InvalidParameter(String),
    #[error("Lock poisoned: {0}")]
    LockPoisoned(String),
}

impl From<String> for AuraLMError {
    fn from(s: String) -> Self {
        AuraLMError::Generation(s)
    }
}

impl From<&str> for AuraLMError {
    fn from(s: &str) -> Self {
        AuraLMError::Generation(s.to_string())
    }
}

impl<T> From<std::sync::PoisonError<std::sync::MutexGuard<'_, T>>> for AuraLMError {
    fn from(e: std::sync::PoisonError<std::sync::MutexGuard<'_, T>>) -> Self {
        AuraLMError::LockPoisoned(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, AuraLMError>;

/// Model handle containing the loaded model and context.
/// Uses Arc<LlamaModel> so that LlamaContext can borrow from it with 'static lifetime.
#[derive(Clone)]
pub struct ModelHandle {
    model: Arc<LlamaModel>,
    context: Arc<Mutex<llama_cpp_2::context::LlamaContext<'static>>>,
    backend: Arc<LlamaBackend>,
    n_ctx: u32,
}

impl ModelHandle {
    /// Load a GGUF model from the given file path.
    pub fn load(model_path: &Path, n_ctx: Option<u32>, n_gpu_layers: Option<u32>) -> Result<Self> {
        if !model_path.exists() {
            return Err(AuraLMError::ModelNotFound(format!(
                "Model file not found: {}",
                model_path.display()
            )));
        }

        let backend = LlamaBackend::init()
            .map_err(|e| AuraLMError::BackendInit(e.to_string()))?;

        // Model loading parameters
        let model_params = LlamaModelParams::default()
            .with_n_gpu_layers(n_gpu_layers.unwrap_or(0));

        let model = LlamaModel::load_from_file(&backend, model_path, &model_params)
            .map_err(|e| AuraLMError::ModelLoad(e.to_string()))?;

        // Store model in Arc first
        let model_arc: Arc<LlamaModel> = Arc::new(model);

        let n_ctx = n_ctx.unwrap_or(4096);
        let ctx_params = LlamaContextParams::default()
            .with_n_ctx(NonZeroU32::new(n_ctx));
        
        // Create context from the Arc<LlamaModel>. Since LlamaModel is 'static (no lifetime params),
        // the context can safely be 'static. We use a helper to satisfy the borrow checker.
        let context = Self::create_context(&model_arc, &backend, ctx_params)?;

        let context_arc = Arc::new(Mutex::new(context));

        Ok(Self {
            model: model_arc,
            context: context_arc,
            backend: Arc::new(backend),
            n_ctx,
        })
}

/// Helper to create LlamaContext with 'static lifetime from Arc<LlamaModel>.
/// Safe because LlamaModel has no lifetime parameters and Arc ensures it lives for 'static.
fn create_context(
    model: &Arc<LlamaModel>,
    backend: &LlamaBackend,
    params: LlamaContextParams,
) -> Result<llama_cpp_2::context::LlamaContext<'static>> {
    // SAFETY: model is Arc<LlamaModel> which is 'static. The returned context holds a raw pointer
    // to llama.cpp context, not a Rust reference to the model. The model's data lives in the Arc
    // which is stored alongside the context in ModelHandle, ensuring it outlives the context.
    let model_ref: &LlamaModel = model.as_ref();
    let context = model_ref.new_context(backend, params)
        .map_err(|e| AuraLMError::ContextCreate(e.to_string()))?;
    // Extend lifetime to 'static - safe because model data lives in Arc<LlamaModel> which is 'static
    // The context is already LlamaContext<'_>, we just need to convince the compiler it's 'static
    unsafe { Ok(std::mem::transmute::<llama_cpp_2::context::LlamaContext<'_>, llama_cpp_2::context::LlamaContext<'static>>(context)) }
}

    /// Generate text using the loaded model.
    pub fn generate(
        &self,
        prompt: &str,
        max_tokens: u32,
        temperature: f32,
        top_p: f32,
        repeat_penalty: f32,
    ) -> Result<String> {
        let mut context = self.context.lock()?;
        let model = &self.model;

        // Tokenize the prompt using the model's vocabulary
        let vocab = model.vocab();
        let tokens = vocab.tokenize(prompt.as_bytes(), true, true);

        if tokens.is_empty() {
            return Err(AuraLMError::InvalidParameter("Prompt produced no tokens".into()));
        }

        let n_tokens = tokens.len();
        if n_tokens >= self.n_ctx as usize {
            return Err(AuraLMError::InvalidParameter(format!(
                "Prompt too long: {} tokens (max context: {})",
                n_tokens, self.n_ctx
            )));
        }

        // Create batch for prompt processing using add_sequence
        let mut batch = LlamaBatch::new(n_tokens, 1);
        batch.add_sequence(&tokens, 0, true)
            .map_err(|e| AuraLMError::Generation(format!("Batch add error: {:?}", e)))?;

        // Evaluate the prompt
        context
            .decode(&mut batch)
            .map_err(|e| AuraLMError::Generation(e.to_string()))?;

        // Setup sampling parameters
        let n_vocab = model.n_vocab();
        let mut sampler = LlamaSampler::chain_simple([
            LlamaSampler::temp(temperature),
            LlamaSampler::top_p(top_p, 1),
            LlamaSampler::penalties(n_vocab, 64, repeat_penalty, 0.0, 0.0),
            LlamaSampler::greedy(),
        ]);

        // Generate tokens
        let mut generated = String::new();
        let mut token_count = 0;

        while token_count < max_tokens {
            // Sample next token
            let token = sampler.sample(&context, batch.n_tokens() - 1);

            // Check for EOS token using vocabulary
            let vocab = model.vocab();
            if vocab.is_eog(token) {
                break;
            }

            // Decode token to string
            if let Some(text) = vocab.text(token) {
                if let Ok(piece) = text.to_str() {
                    generated.push_str(piece);
                }
            }

            // Prepare next batch
            batch.clear();
            batch.add(token, 0, &[0], true)
                .map_err(|e| AuraLMError::Generation(format!("Batch add error: {:?}", e)))?;

            // Evaluate
            context
                .decode(&mut batch)
                .map_err(|e| AuraLMError::Generation(e.to_string()))?;

            sampler.accept(token);
            token_count += 1;
        }

        Ok(generated)
    }

    /// Get model info
    pub fn model_info(&self) -> Result<ModelInfo> {
        let model = &self.model;
        let n_params = model.n_params();
        let n_vocab = model.n_vocab() as u32;
        let n_ctx_train = model.n_ctx_train();

        Ok(ModelInfo {
            n_params,
            n_vocab,
            n_ctx_train,
            n_ctx: self.n_ctx,
        })
    }
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ModelInfo {
    pub n_params: u64,
    pub n_vocab: u32,
    pub n_ctx_train: u32,
    pub n_ctx: u32,
}

/// Generation parameters
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct GenerationParams {
    pub prompt: String,
    pub max_tokens: u32,
    pub temperature: f32,
    pub top_p: f32,
    pub repeat_penalty: f32,
}

impl Default for GenerationParams {
    fn default() -> Self {
        Self {
            prompt: String::new(),
            max_tokens: 512,
            temperature: 0.7,
            top_p: 0.9,
            repeat_penalty: 1.1,
        }
    }
}

/// Global model state for Tauri commands
static MODEL_STATE: std::sync::OnceLock<Arc<Mutex<Option<ModelHandle>>>> = std::sync::OnceLock::new();

fn get_model_state() -> &'static Arc<Mutex<Option<ModelHandle>>> {
    MODEL_STATE.get_or_init(|| Arc::new(Mutex::new(None)))
}