/**
 * AI Provider Interface
 * 
 * Provider-independent abstraction for AI model integration.
 * Frontend only communicates via Tauri IPC - no direct HTTP calls.
 */

// ============================================================================
// Provider Registry (separate module - avoids circular dependency)
// ============================================================================
//
// Types are defined once in aiProviderRegistry.ts and re-exported here so that
// existing consumers (aiOrchestrator, provider adapters, tests) keep working.
// Provider adapters now import types from aiProviderRegistry.ts directly,
// never from aiProviders.ts, so there is no circular dependency.

import { providerRegistry, type AIProvider, type ProviderId } from './aiProviderRegistry.ts';

export { providerRegistry };
export type {
  ProviderId,
  ModelInfo,
  ModelCapability,
  ProviderStatus,
  ConnectionResult,
  GenerationParams,
  ChatMessage,
  Attachment,
  GenerationResult,
  AIProvider,
} from './aiProviderRegistry.ts';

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