/**
 * AI Provider Interface
 * 
 * Provider-independent abstraction for AI model integration.
 * Frontend only communicates via Tauri IPC - no direct HTTP calls.
 */

// ============================================================================
// Types
// ============================================================================

export type ProviderId = 'openai' | 'auralm' | string;

export interface ModelInfo {
  id: string;
  name: string;
  description?: string;
  contextLength?: number;
  capabilities?: ModelCapability[];
  isRecommended?: boolean;
}

export type ModelCapability = 
  | 'chat' 
  | 'completion' 
  | 'function_calling' 
  | 'vision' 
  | 'audio' 
  | 'reasoning';

export interface ProviderStatus {
  id: ProviderId;
  displayName: string;
  isCloud: boolean;
  available: boolean;
  configured: boolean;
  maskedKey?: string;
  models: ModelInfo[];
  error?: string;
}

export interface ConnectionResult {
  success: boolean;
  message: string;
  modelCount?: number;
  errorCode?: string;
}

export interface GenerationParams {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  attachments?: Attachment[];
}

export interface Attachment {
  id: string;
  name: string;
  kind: 'image' | 'document';
  mimeType: string;
  size: number;
  dataUrl: string;
  textContent?: string;
  preview?: string;
  status: 'pending' | 'ready' | 'error';
  error?: string;
}

export interface GenerationResult {
  content: string;
  model: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
}

// ============================================================================
// Provider Interface
// ============================================================================

export interface AIProvider {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly isCloud: boolean;
  
  // Get available models for this provider
  getAvailableModels(): Promise<ModelInfo[]>;
  
  // Test connection (validates credentials)
  testConnection(): Promise<ConnectionResult>;
  
  // Generate text completion
  generateText(params: GenerationParams): Promise<GenerationResult>;
  
  // Get current provider status
  getStatus(): Promise<ProviderStatus>;
}

// ============================================================================
// Provider Registry
// ============================================================================

class ProviderRegistry {
  private providers: Map<ProviderId, AIProvider> = new Map();
  
  register(provider: AIProvider): void {
    this.providers.set(provider.id, provider);
  }
  
  get(id: ProviderId): AIProvider | undefined {
    return this.providers.get(id);
  }
  
  getAll(): AIProvider[] {
    return Array.from(this.providers.values());
  }
  
  getCloudProviders(): AIProvider[] {
    return this.getAll().filter(p => p.isCloud);
  }
  
  getLocalProviders(): AIProvider[] {
    return this.getAll().filter(p => !p.isCloud);
  }
}

export const providerRegistry = new ProviderRegistry();

// Register all providers centrally after registry initialization.
import { openAIProvider } from './aiProviderOpenAI.ts';
import { nvidiaProvider } from './aiProviderNVIDIA.ts';
import { openRouterProvider } from './aiProviderOpenRouter.ts';
import { auraLMProvider } from './aiProviderAuraLM.ts';

providerRegistry.register(openAIProvider);
providerRegistry.register(nvidiaProvider);
providerRegistry.register(openRouterProvider);
providerRegistry.register(auraLMProvider);

// ============================================================================
// Helper Functions
// ============================================================================

export function getProvider(id: ProviderId): AIProvider | undefined {
  return providerRegistry.get(id);
}

export function getAllProviders(): AIProvider[] {
  return providerRegistry.getAll();
}

export async function getAvailableProviders(): Promise<AIProvider[]> {
  const all = providerRegistry.getAll();
  const available: AIProvider[] = [];
  
  for (const provider of all) {
    try {
      const status = await provider.getStatus();
      if (status.available) {
        available.push(provider);
      }
    } catch {
      // Provider unavailable, skip
    }
  }
  
  return available;
}

export async function getConfiguredProviders(): Promise<AIProvider[]> {
  const all = providerRegistry.getAll();
  const configured: AIProvider[] = [];
  
  for (const provider of all) {
    const status = await provider.getStatus();
    if (status.configured) {
      configured.push(provider);
    }
  }
  
  return configured;
}