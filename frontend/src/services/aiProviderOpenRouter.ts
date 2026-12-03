/**
 * OpenRouter Provider Adapter
 * 
 * Frontend IPC adapter for OpenRouter provider.
 * All HTTP requests are handled by the Rust backend via Tauri commands.
 * 
 * OpenRouter uses OpenAI-compatible API format.
 * Base URL: https://openrouter.ai/api/v1
 */

import { invoke } from '@tauri-apps/api/core';
import { AIProvider, ProviderId, ModelInfo, ConnectionResult, GenerationParams, GenerationResult, ProviderStatus } from './aiProviders';

const PROVIDER_ID: ProviderId = 'openrouter';

interface TauriModelInfo {
  id: string;
  name: string;
  description?: string;
  context_length?: number;
  pricing?: {
    prompt: string;
    completion: string;
  };
  architecture?: {
    modality: string;
    tokenizer: string;
    instruct_type?: string;
  };
}

interface TauriConnectionResult {
  success: boolean;
  message: string;
  model_count?: number;
  error_code?: string;
}

interface TauriGenerationResult {
  content: string;
  model: string;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
}

function mapModelInfo(tauriModel: TauriModelInfo): ModelInfo {
  return {
    id: tauriModel.id,
    name: formatModelName(tauriModel.id, tauriModel.name),
    description: tauriModel.description || getModelDescription(tauriModel.id),
    contextLength: tauriModel.context_length,
    capabilities: getModelCapabilities(tauriModel.id, tauriModel.architecture),
    isRecommended: isRecommendedModel(tauriModel.id),
  };
}

function getModelCapabilities(modelId: string, architecture?: TauriModelInfo['architecture']): ModelCapability[] {
  const id = modelId.toLowerCase();
  const caps: ModelCapability[] = ['chat'];

  // Check architecture for modality
  if (architecture?.modality) {
    if (architecture.modality.includes('image') || architecture.modality.includes('vision')) {
      caps.push('vision');
    }
    if (architecture.modality.includes('audio')) {
      caps.push('audio');
    }
  }

  // Nemotron 3 Ultra - reasoning capable
  if (id.includes('nemotron-3-ultra')) {
    caps.push('reasoning');
  }
  // Nemotron 3.5 Super VL - vision + reasoning
  if (id.includes('nemotron-3.5-super-vl')) {
    caps.push('vision', 'reasoning');
  }
  // Nemotron 3.5 Lightning - fast inference
  if (id.includes('nemotron-3.5-lightning')) {
    caps.push('reasoning');
  }
  // Llama Nemotron models - function calling + reasoning
  if (id.includes('llama') && id.includes('nemotron')) {
    caps.push('function_calling', 'reasoning');
  }
  // GPT-4o models
  if (id.includes('gpt-4o') || id.includes('gpt-4-turbo')) {
    caps.push('vision', 'function_calling');
  }
  // o1/o3 models - reasoning
  if (id.includes('o1-') || id.includes('o3-')) {
    caps.push('reasoning');
  }

  return caps;
}

function formatModelName(modelId: string, fallbackName: string): string {
  // Use the name from OpenRouter if it's descriptive
  if (fallbackName && fallbackName !== modelId) {
    return fallbackName;
  }
  
  const nameMap: Record<string, string> = {
    'nvidia/nemotron-3-ultra-550b-a55b': 'Nemotron 3 Ultra',
    'nvidia/nemotron-3-ultra-550b-a55b:free': 'Nemotron 3 Ultra (Free)',
    'nvidia/nemotron-3.5-super-vl': 'Nemotron 3.5 Super VL',
    'nvidia/nemotron-3.5-super-vl:free': 'Nemotron 3.5 Super VL (Free)',
    'nvidia/nemotron-3.5-lightning': 'Nemotron 3.5 Lightning',
    'nvidia/nemotron-3.5-lightning:free': 'Nemotron 3.5 Lightning (Free)',
    'nvidia/nemotron-3-super-120b-a12b': 'Nemotron 3 Super 120B',
    'nvidia/nemotron-3-nano-30b-a3b': 'Nemotron 3 Nano 30B',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free': 'Nemotron 3 Nano Omni (Free)',
    'openai/gpt-4o': 'GPT-4o',
    'openai/gpt-4o-mini': 'GPT-4o Mini',
    'openai/gpt-4-turbo': 'GPT-4 Turbo',
    'openai/o1-preview': 'o1 Preview',
    'openai/o1-mini': 'o1 Mini',
    'anthropic/claude-3.5-sonnet': 'Claude 3.5 Sonnet',
    'anthropic/claude-3.5-haiku': 'Claude 3.5 Haiku',
    'google/gemini-pro-1.5': 'Gemini 1.5 Pro',
    'google/gemini-flash-1.5': 'Gemini 1.5 Flash',
    'meta-llama/llama-3.1-405b-instruct': 'Llama 3.1 405B',
    'meta-llama/llama-3.1-70b-instruct': 'Llama 3.1 70B',
    'meta-llama/llama-3.1-8b-instruct': 'Llama 3.1 8B',
    'mistralai/mistral-large': 'Mistral Large',
    'mistralai/mixtral-8x7b-instruct': 'Mixtral 8x7B',
  };

  return nameMap[modelId] || fallbackName || modelId.split('/').pop()?.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || modelId;
}

function getModelDescription(modelId: string): string {
  const descriptions: Record<string, string> = {
    'nvidia/nemotron-3-ultra-550b-a55b': 'NVIDIA Nemotron 3 Ultra - 550B parameter flagship model with advanced reasoning capabilities',
    'nvidia/nemotron-3-ultra-550b-a55b:free': 'NVIDIA Nemotron 3 Ultra (Free tier) - 550B parameter flagship model with advanced reasoning capabilities',
    'nvidia/nemotron-3.5-super-vl': 'NVIDIA Nemotron 3.5 Super VL - Multimodal vision-language model with 120B parameters',
    'nvidia/nemotron-3.5-super-vl:free': 'NVIDIA Nemotron 3.5 Super VL (Free tier) - Multimodal vision-language model',
    'nvidia/nemotron-3.5-lightning': 'NVIDIA Nemotron 3.5 Lightning - Optimized for fast inference',
    'nvidia/nemotron-3.5-lightning:free': 'NVIDIA Nemotron 3.5 Lightning (Free tier) - Optimized for fast inference',
    'nvidia/nemotron-3-super-120b-a12b': 'NVIDIA Nemotron 3 Super 120B - High-performance language model',
    'nvidia/nemotron-3-nano-30b-a3b': 'NVIDIA Nemotron 3 Nano 30B - Efficient compact model',
  };

  return descriptions[modelId] || 'OpenRouter model';
}

function isRecommendedModel(modelId: string): boolean {
  return [
    'nvidia/nemotron-3-ultra-550b-a55b',
    'nvidia/nemotron-3.5-super-vl',
    'openai/gpt-4o',
    'anthropic/claude-3.5-sonnet',
    'google/gemini-pro-1.5',
    'meta-llama/llama-3.1-405b-instruct',
  ].includes(modelId);
}

type ModelCapability = 'chat' | 'completion' | 'function_calling' | 'vision' | 'audio' | 'reasoning';

export const openRouterProvider: AIProvider = {
  id: PROVIDER_ID,
  displayName: 'OpenRouter',
  isCloud: true,

  async getAvailableModels(): Promise<ModelInfo[]> {
    try {
      const models = await invoke<TauriModelInfo[]>('ai_openrouter_get_available_models', { providerId: PROVIDER_ID });
      return models.map(mapModelInfo);
    } catch (error) {
      console.error('[OpenRouter] Failed to get models:', error);
      return [];
    }
  },

  async testConnection(): Promise<ConnectionResult> {
    try {
      const result = await invoke<TauriConnectionResult>('ai_openrouter_test_connection', { providerId: PROVIDER_ID });
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        message: `Connection test failed: ${message}`,
        errorCode: 'ipc_error',
      };
    }
  },

  async generateText(params: GenerationParams): Promise<GenerationResult> {
    try {
      // Convert messages to OpenRouter Chat Completions format with multimodal support
      const messages = params.messages.map(m => {
        const contentParts: Array<{ type: string; text?: string; image_url?: string; detail?: string }> = [];
        
        // Add text content
        contentParts.push({ type: 'text', text: m.content });
        
        // Add image attachments
        if (m.attachments) {
          for (const att of m.attachments) {
            if (att.kind === 'image' && att.dataUrl) {
              contentParts.push({
                type: 'image_url',
                image_url: att.dataUrl,
              });
            }
          }
        }
        
        return {
          role: m.role,
          content: contentParts,
        };
      });
      
      const result = await invoke<TauriGenerationResult>('ai_openrouter_chat_completion', {
        providerId: PROVIDER_ID,
        model: params.model,
        messages,
      });

      return {
        content: result.content,
        model: result.model,
        usage: result.usage ? {
          inputTokens: result.usage.input_tokens,
          outputTokens: result.usage.output_tokens,
          totalTokens: result.usage.total_tokens,
        } : undefined,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`OpenRouter generation failed: ${message}`);
    }
  },

  async getStatus(): Promise<ProviderStatus> {
    try {
      const credentialStatus = await invoke<{ provider_id: string; configured: boolean; masked_key?: string }>(
        'ai_get_credential_status',
        { providerId: PROVIDER_ID }
      );
      const models = await this.getAvailableModels();

      return {
        id: PROVIDER_ID,
        displayName: this.displayName,
        isCloud: this.isCloud,
        available: credentialStatus.configured,
        configured: credentialStatus.configured,
        maskedKey: credentialStatus.masked_key,
        models,
        error: credentialStatus.configured ? undefined : 'API key not configured',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        id: PROVIDER_ID,
        displayName: this.displayName,
        isCloud: this.isCloud,
        available: false,
        configured: false,
        models: [],
        error: `Status check failed: ${message}`,
      };
    }
  },
};

// Register the provider
import { providerRegistry } from './aiProviders';
providerRegistry.register(openRouterProvider);
