/**
 * OpenAI Provider Adapter
 * 
 * Frontend IPC adapter for OpenAI provider.
 * All HTTP requests are handled by the Rust backend via Tauri commands.
 */

import { invoke } from '@tauri-apps/api/core';
import type { AIProvider, ProviderId, ModelInfo, ConnectionResult, GenerationParams, GenerationResult, ProviderStatus } from './aiProviderRegistry.ts';

const PROVIDER_ID: ProviderId = 'openai';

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

interface TauriCredentialStatus {
  provider_id: string;
  configured: boolean;
  masked_key?: string;
  maskedKey?: string; // Support both snake_case and camelCase
}

function mapModelInfo(tauriModel: TauriModelInfo): ModelInfo {
  // Determine capabilities based on model ID
  const capabilities = getModelCapabilities(tauriModel.id);
  
  return {
    id: tauriModel.id,
    name: formatModelName(tauriModel.id),
    description: getModelDescription(tauriModel.id),
    capabilities,
    isRecommended: isRecommendedModel(tauriModel.id),
  };
}

function getModelCapabilities(modelId: string): ModelCapability[] {
  const id = modelId.toLowerCase();
  const caps: ModelCapability[] = ['chat'];
  
  if (id.includes('gpt-4o') || id.includes('o1-') || id.includes('o3-')) {
    caps.push('function_calling', 'reasoning');
  }
  if (id.includes('gpt-4o') && !id.includes('mini')) {
    caps.push('vision');
  }
  if (id.includes('audio') || id.includes('realtime')) {
    caps.push('audio');
  }
  
  return caps;
}

function formatModelName(modelId: string): string {
  // Convert model IDs to human-readable names
  const nameMap: Record<string, string> = {
    'gpt-4o': 'GPT-4o',
    'gpt-4o-mini': 'GPT-4o Mini',
    'gpt-4-turbo': 'GPT-4 Turbo',
    'gpt-4-turbo-preview': 'GPT-4 Turbo Preview',
    'gpt-4': 'GPT-4',
    'gpt-3.5-turbo': 'GPT-3.5 Turbo',
    'o1-preview': 'o1 Preview',
    'o1-mini': 'o1 Mini',
    'o3-mini': 'o3 Mini',
  };
  
  return nameMap[modelId] || modelId
    .split('-')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function getModelDescription(modelId: string): string {
  const descriptions: Record<string, string> = {
    'gpt-4o': 'Most capable multimodal model - text, vision, and reasoning',
    'gpt-4o-mini': 'Fast, cost-effective multimodal model',
    'gpt-4-turbo': 'High-performance model with large context window',
    'gpt-4-turbo-preview': 'Preview of GPT-4 Turbo',
    'gpt-4': 'Original GPT-4 model',
    'gpt-3.5-turbo': 'Fast, economical model for everyday tasks',
    'o1-preview': 'Reasoning model for complex problems',
    'o1-mini': 'Faster, cheaper reasoning model',
    'o3-mini': 'Latest reasoning model',
  };
  
  return descriptions[modelId] || 'OpenAI chat model';
}

function isRecommendedModel(modelId: string): boolean {
  return ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo'].includes(modelId);
}

type ModelCapability = 'chat' | 'completion' | 'function_calling' | 'vision' | 'audio' | 'reasoning';

export const openAIProvider: AIProvider = {
  id: PROVIDER_ID,
  displayName: 'OpenAI',
  isCloud: true,
  
  async getAvailableModels(): Promise<ModelInfo[]> {
    try {
      const models = await invoke<TauriModelInfo[]>('ai_get_openai_models', { args: { providerId: PROVIDER_ID } });
      return models.map(mapModelInfo);
    } catch (error) {
      console.error('[OpenAI] Failed to get models:', error);
      return [];
    }
  },
  
  async testConnection(): Promise<ConnectionResult> {
    try {
      const result = await invoke<TauriConnectionResult>('ai_test_openai_connection', { args: { providerId: PROVIDER_ID } });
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
      // Convert messages to OpenAI Responses API format with multimodal support
      const messages = params.messages.map(m => {
        const contentParts: Array<{ type: string; text?: string; image_url?: string; detail?: string }> = [];
        
        // Add text content
        contentParts.push({ type: 'text', text: m.content });
        
        // Add image attachments
        if (m.attachments) {
          for (const att of m.attachments) {
            if (att.kind === 'image' && att.dataUrl) {
              contentParts.push({
                type: 'image',
                image_url: att.dataUrl,
                detail: 'auto',
              });
            }
          }
        }
        
        return {
          role: m.role,
          content: contentParts,
        };
      });
      
      const result = await invoke<TauriGenerationResult>('ai_openai_chat_completion', {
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
      throw new Error(`OpenAI generation failed: ${message}`);
    }
  },
  
  async getStatus(): Promise<ProviderStatus> {
    try {
      const credentialStatus = await invoke<TauriCredentialStatus>('ai_get_credential_status', { args: { providerId: PROVIDER_ID } });
      const models = await this.getAvailableModels();
      
      return {
        id: PROVIDER_ID,
        displayName: this.displayName,
        isCloud: this.isCloud,
        available: credentialStatus.configured,
        configured: credentialStatus.configured,
        maskedKey: credentialStatus.maskedKey,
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