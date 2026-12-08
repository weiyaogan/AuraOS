/**
 * NVIDIA NIM Provider Adapter
 * 
 * Frontend IPC adapter for NVIDIA NIM provider.
 * All HTTP requests are handled by the Rust backend via Tauri commands.
 */

import { invoke } from '@tauri-apps/api/core';
import type { AIProvider, ProviderId, ModelInfo, ConnectionResult, GenerationParams, GenerationResult, ProviderStatus } from './aiProviderRegistry.ts';

const PROVIDER_ID: ProviderId = 'nvidia';

interface TauriModelInfo {
  id: string;
  object: string;
  created: number;
  owned_by: string;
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
    name: formatModelName(tauriModel.id),
    description: getModelDescription(tauriModel.id),
    capabilities: getModelCapabilities(tauriModel.id),
    isRecommended: isRecommendedModel(tauriModel.id),
  };
}

function getModelCapabilities(modelId: string): ModelCapability[] {
  const id = modelId.toLowerCase();
  const caps: ModelCapability[] = ['chat'];

  // Nemotron models support vision and reasoning
  if (id.includes('nemotron-3.5-super-vl') || id.includes('nemotron-3.5-vl')) {
    caps.push('vision', 'reasoning');
  }
  if (id.includes('nemotron-3.5')) {
    caps.push('reasoning');
  }
  if (id.includes('llama-3.1-nemotron')) {
    caps.push('function_calling', 'reasoning');
  }

  return caps;
}

function formatModelName(modelId: string): string {
  const nameMap: Record<string, string> = {
    'nvidia/nemotron-3.5-super-vl-120b-a12b': 'NVIDIA Nemotron 3.5 Super VL 120B',
    'nvidia/llama-3.1-nemotron-70b-instruct': 'NVIDIA Llama-3.1 Nemotron 70B',
    'nvidia/nemotron-3.5-8b-instruct': 'NVIDIA Nemotron 3.5 8B',
    'nvidia/nemotron-3.5-8b-v1': 'NVIDIA Nemotron 3.5 8B',
  };

  return nameMap[modelId] || modelId
    .split('/')
    .pop()
    ?.split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ') || modelId;
}

function getModelDescription(modelId: string): string {
  const descriptions: Record<string, string> = {
    'nvidia/nemotron-3.5-super-vl-120b-a12b': 'NVIDIA Nemotron 3.5 Super VL - Multimodal vision-language model with 120B parameters',
    'nvidia/llama-3.1-nemotron-70b-instruct': 'NVIDIA Llama-3.1 Nemotron 70B - Instruct-tuned language model',
    'nvidia/nemotron-3.5-8b-instruct': 'NVIDIA Nemotron 3.5 8B - Efficient language model',
    'nvidia/nemotron-3.5-8b-v1': 'NVIDIA Nemotron 3.5 8B - Base language model',
  };

  return descriptions[modelId] || 'NVIDIA NIM language model';
}

function isRecommendedModel(modelId: string): boolean {
  return ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'nvidia/llama-3.1-nemotron-70b-instruct'].includes(modelId);
}

type ModelCapability = 'chat' | 'completion' | 'function_calling' | 'vision' | 'audio' | 'reasoning';

export const nvidiaProvider: AIProvider = {
  id: PROVIDER_ID,
  displayName: 'NVIDIA NIM',
  isCloud: true,

  async getAvailableModels(): Promise<ModelInfo[]> {
    try {
      const models = await invoke<TauriModelInfo[]>('ai_nvidia_get_available_models', { args: { providerId: PROVIDER_ID } });
      return models.map(mapModelInfo);
    } catch (error) {
      console.error('[NVIDIA] Failed to get models:', error);
      return [];
    }
  },

  async testConnection(): Promise<ConnectionResult> {
    try {
      const result = await invoke<TauriConnectionResult>('ai_nvidia_test_connection', { args: { providerId: PROVIDER_ID } });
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
      // Convert messages to NVIDIA Chat Completions format with multimodal support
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
      
      const result = await invoke<TauriGenerationResult>('ai_nvidia_chat_completion', {
        args: { providerId: PROVIDER_ID, params: { model: params.model, messages, temperature: params.temperature, maxOutputTokens: params.maxTokens } },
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
      throw new Error(`NVIDIA generation failed: ${message}`);
    }
  },

  async getStatus(): Promise<ProviderStatus> {
    try {
      const credentialStatus = await invoke<{ provider_id: string; configured: boolean; masked_key?: string }>(
        'ai_get_credential_status',
        { args: { providerId: PROVIDER_ID } }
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

// Provider is registered in aiProviderRegistry.ts
