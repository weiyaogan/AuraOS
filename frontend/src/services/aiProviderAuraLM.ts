/**
 * AuraLM Local Provider
 * 
 * Local GGUF model inference via llama.cpp (Rust backend).
 * Uses Tauri IPC to communicate with the Rust inference engine.
 */

import { invoke } from '@tauri-apps/api/core';
import { AIProvider, ProviderId, ModelInfo, ConnectionResult, GenerationParams, GenerationResult, ProviderStatus, ChatMessage } from './aiProviders';

const PROVIDER_ID: ProviderId = 'auralm';

interface TauriModelInfo {
  n_params: number;
  n_vocab: number;
  n_ctx_train: number;
  n_ctx: number;
}

interface TauriGenerateResponse {
  success: boolean;
  text?: string;
  error?: string;
}

interface TauriModelInfoResponse {
  success: boolean;
  model_info?: TauriModelInfo;
  error?: string;
}

function mapModelInfo(tauriModel: TauriModelInfo): ModelInfo {
  return {
    id: 'auralm-0.6b',
    name: 'AuraLM 0.6B',
    description: 'Local Qwen3-0.6B with AuraLM LoRA fine-tuning',
    contextLength: tauriModel.n_ctx_train,
    capabilities: ['chat'],
    isRecommended: true,
  };
}

function messagesToPrompt(messages: ChatMessage[]): string {
  // Simple conversion: concatenate messages with role prefixes
  return messages.map(m => `${m.role}: ${m.content}`).join('\n') + '\nassistant:';
}

export const auraLMProvider: AIProvider = {
  id: PROVIDER_ID,
  displayName: 'AuraLM Local',
  isCloud: false,
  
  async getAvailableModels(): Promise<ModelInfo[]> {
    try {
      const response = await invoke<TauriModelInfoResponse>('auralm_get_model_info');
      if (response.success && response.model_info) {
        return [mapModelInfo(response.model_info)];
      }
      // Return planned model info if no model loaded
      return [
        {
          id: 'auralm-0.6b',
          name: 'AuraLM 0.6B',
          description: 'Local Qwen3-0.6B with AuraLM LoRA fine-tuning (GGUF required)',
          contextLength: 8192,
          capabilities: ['chat'],
          isRecommended: true,
        },
      ];
    } catch (error) {
      console.error('[AuraLM] Failed to get models:', error);
      return [
        {
          id: 'auralm-0.6b',
          name: 'AuraLM 0.6B',
          description: 'Local Qwen3-0.6B with AuraLM LoRA fine-tuning (GGUF required)',
          contextLength: 8192,
          capabilities: ['chat'],
          isRecommended: true,
        },
      ];
    }
  },
  
  async testConnection(): Promise<ConnectionResult> {
    try {
      const loaded = await invoke<boolean>('auralm_is_loaded');
      if (!loaded) {
        return {
          success: false,
          message: 'No model loaded. Please load a GGUF model first.',
          errorCode: 'no_model',
        };
      }
      
      // Try a minimal generation to verify the model works
      const result = await invoke<TauriGenerateResponse>('auralm_generate', {
        prompt: 'Hello',
        max_tokens: 5,
      });
      
      if (result.success) {
        return {
          success: true,
          message: 'AuraLM local runtime is working',
        };
      } else {
        return {
          success: false,
          message: result.error || 'Generation test failed',
          errorCode: 'generation_failed',
        };
      }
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
      // Convert messages to prompt
      const prompt = messagesToPrompt(params.messages);
      
      const result = await invoke<TauriGenerateResponse>('auralm_generate', {
        prompt,
        max_tokens: params.maxTokens,
        temperature: params.temperature,
        top_p: 0.9,
        repeat_penalty: 1.1,
      });
      
      if (!result.success) {
        throw new Error(result.error || 'Generation failed');
      }
      
      return {
        content: result.text || '',
        model: 'auralm-0.6b',
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`AuraLM generation failed: ${message}`);
    }
  },
  
  async getStatus(): Promise<ProviderStatus> {
    try {
      const loaded = await invoke<boolean>('auralm_is_loaded');
      if (!loaded) {
        return {
          id: PROVIDER_ID,
          displayName: this.displayName,
          isCloud: this.isCloud,
          available: false,
          configured: false,
          models: await this.getAvailableModels(),
          error: 'No model loaded. Load a GGUF model in Settings → AI & Models.',
        };
      }
      
      const response = await invoke<TauriModelInfoResponse>('auralm_get_model_info');
      if (!response.success || !response.model_info) {
        return {
          id: PROVIDER_ID,
          displayName: this.displayName,
          isCloud: this.isCloud,
          available: false,
          configured: false,
          models: await this.getAvailableModels(),
          error: response.error || 'Model info unavailable',
        };
      }
      
      return {
        id: PROVIDER_ID,
        displayName: this.displayName,
        isCloud: this.isCloud,
        available: true,
        configured: true,
        models: [mapModelInfo(response.model_info)],
        error: undefined,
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
providerRegistry.register(auraLMProvider);