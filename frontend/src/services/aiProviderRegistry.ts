export type ProviderId = 'openai' | 'auralm' | string;

export interface ModelInfo {
  id: string;
  name: string;
  description?: string;
  contextLength?: number;
  capabilities?: ModelCapability[];
  isRecommended?: boolean;
}

export type ModelCapability = 'chat' | 'completion' | 'function_calling' | 'vision' | 'audio' | 'reasoning';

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

export interface AIProvider {
  readonly id: ProviderId;
  readonly displayName: string;
  readonly isCloud: boolean;
  getAvailableModels(): Promise<ModelInfo[]>;
  testConnection(): Promise<ConnectionResult>;
  generateText(params: GenerationParams): Promise<GenerationResult>;
  getStatus(): Promise<ProviderStatus>;
}

export class ProviderRegistry {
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

// ============================================================================
// Built-in provider registration
// ============================================================================
//
// Provider adapters are registered here, centrally, instead of in aiProviders.ts.
// aiProviderRegistry.ts never imports aiProviders.ts, so adapters never depend
// on aiProviders.ts while the registry is being initialized: there is no
// circular dependency and no TDZ hazard for providerRegistry.

import { openAIProvider } from './aiProviderOpenAI.ts';
import { nvidiaProvider } from './aiProviderNVIDIA.ts';
import { openRouterProvider } from './aiProviderOpenRouter.ts';
import { auraLMProvider } from './aiProviderAuraLM.ts';

providerRegistry.register(openAIProvider);
providerRegistry.register(nvidiaProvider);
providerRegistry.register(openRouterProvider);
providerRegistry.register(auraLMProvider);
