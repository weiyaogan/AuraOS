/**
 * AI Orchestrator
 * 
 * Routes chat requests to the explicitly selected and configured provider.
 * Integrates with existing deterministic responses and app orchestration.
 * 
 * Priority order:
 * 1. Deterministic responses (greetings, capabilities, etc.)
 * 2. Existing app orchestration (file ops, app launching, system info)
 * 3. Selected AI provider (only if configured and explicitly chosen)
 */

import { getDeterministicResponse } from './deterministicResponses';
import { orchestrate as orchestrateApp } from './appOrchestrator';
import { processWithContext, ConversationContext } from './conversationContext';
import { getProvider, getConfiguredProviders, GenerationParams, ProviderStatus, Attachment } from './aiProviders';

// ============================================================================
// Types
// ============================================================================

export interface AIOrchestratorResult {
  handled: boolean;
  response: {
    content: string;
    tone: 'loading' | 'success' | 'info' | 'error';
    sources?: Array<{ category: string; label: string }>;
    provider?: string;
    model?: string;
  };
  newContext: ConversationContext;
}

export interface SelectedProvider {
  providerId: string;
  modelId: string;
}

// Store for user's selected provider (persisted in settings)
let selectedProvider: SelectedProvider | null = null;

// ============================================================================
// Provider Selection
// ============================================================================

export function getSelectedProvider(): SelectedProvider | null {
  return selectedProvider;
}

export function setSelectedProvider(providerId: string, modelId: string): void {
  selectedProvider = { providerId, modelId };
}

export function clearSelectedProvider(): void {
  selectedProvider = null;
}

export async function getAvailableProviderOptions(): Promise<Array<{
  providerId: string;
  providerName: string;
  isCloud: boolean;
  models: Array<{ id: string; name: string; isRecommended?: boolean }>;
}>> {
  const configured = await getConfiguredProviders();
  
  const results = await Promise.all(configured.map(async (provider) => {
    const models = await provider.getAvailableModels();
    return {
      providerId: provider.id,
      providerName: provider.displayName,
      isCloud: provider.isCloud,
      models: models.map(m => ({
        id: m.id,
        name: m.name,
        isRecommended: m.isRecommended,
      })),
    };
  }));
  
  return results;
}

// ============================================================================
// Main Orchestration Entry Point
// ============================================================================

/**
 * Process a user message through the full orchestration pipeline.
 * 
 * Flow:
 * 1. Check deterministic responses (instant, no AI)
 * 2. Check app orchestration (file ops, app launching, system info)
 * 3. If neither handled, route to selected AI provider (if configured)
 * 4. If no provider configured, return helpful guidance
 */
export async function orchestrateWithAI(
  message: string,
  context: ConversationContext,
  userId: string | null,
  attachments?: Attachment[]
): Promise<AIOrchestratorResult> {
  // 1. Deterministic responses (no AI needed)
  const deterministic = getDeterministicResponse(message);
  if (deterministic) {
    return {
      handled: true,
      response: {
        content: deterministic.content,
        tone: deterministic.tone ?? 'info',
        sources: [],
      },
      newContext: context,
    };
  }

  // 2. App orchestration (local tools: files, apps, system, tasks, etc.)
  const appResult = await orchestrateApp(message, context, userId);
  if (appResult.handled) {
    return {
      handled: true,
      response: {
        content: appResult.response.content,
        tone: appResult.response.tone,
        sources: appResult.response.sources,
      },
      newContext: appResult.newContext,
    };
  }

  // 3. AI Provider (only if explicitly selected and configured)
  const selected = getSelectedProvider();
  
  if (!selected) {
    return {
      handled: false,
      response: {
        content: "I'm not sure how to help with that yet. Try asking me to launch an application (e.g., 'open calculator'), organize files, or check system information. To use AI chat, configure a provider in Settings → AI & Models.",
        tone: 'info',
        sources: [],
      },
      newContext: context,
    };
  }

  const provider = getProvider(selected.providerId);
  if (!provider) {
    return {
      handled: false,
      response: {
        content: `Selected AI provider "${selected.providerId}" is not available. Please check your Settings.`,
        tone: 'error',
        sources: [],
      },
      newContext: context,
    };
  }

  const status = await provider.getStatus();
  if (!status.configured) {
    return {
      handled: false,
      response: {
        content: `AI provider "${provider.displayName}" is not configured. Please add your API key in Settings → AI & Models.`,
        tone: 'error',
        sources: [],
      },
      newContext: context,
    };
  }

  try {
    // Check vision capability if images are attached
    if (attachments && attachments.some(a => a.kind === 'image')) {
      const providerModel = provider.getAvailableModels ? await provider.getAvailableModels() : [];
      const modelInfo = providerModel.find(m => m.id === selected.modelId);
      if (!modelInfo?.capabilities?.includes('vision')) {
        return {
          handled: false,
          response: {
            content: `The selected model "${selected.modelId}" does not support image understanding. Please select a vision-capable model (e.g., GPT-4o) in Settings → AI & Models, or remove the image attachment.`,
            tone: 'error',
            sources: [],
          },
          newContext: context,
        };
      }
    }

    // Build conversation context for the AI
    const messages = buildAIMessages(context, message, attachments);
    
    const generationParams: GenerationParams = {
      model: selected.modelId,
      messages,
      temperature: 0.7,
      maxTokens: 4096,
    };

    const result = await provider.generateText(generationParams);
    
    // Process through conversation context for follow-up handling
    const contextResult = processWithContext(context, message, { content: result.content, tone: 'info' });
    
    return {
      handled: true,
      response: {
        content: result.content,
        tone: 'info',
        sources: [{ category: 'ai', label: `${provider.displayName} (${selected.modelId})` }],
        provider: provider.displayName,
        model: selected.modelId,
      },
      newContext: contextResult.newContext,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    
    // Check for specific error types
    if (message.includes('unauthorized') || message.includes('401') || message.includes('invalid_api_key')) {
      return {
        handled: false,
        response: {
          content: `Your ${provider.displayName} API key appears to be invalid. Please update it in Settings → AI & Models.`,
          tone: 'error',
          sources: [],
        },
        newContext: context,
      };
    }
    
    if (message.includes('rate_limit') || message.includes('429')) {
      return {
        handled: false,
        response: {
          content: `The ${provider.displayName} API rate limit has been reached. Please wait a moment and try again.`,
          tone: 'error',
          sources: [],
        },
        newContext: context,
      };
    }
    
    if (message.includes('network') || message.includes('fetch') || message.includes('connection')) {
      return {
        handled: false,
        response: {
          content: `Unable to connect to ${provider.displayName}. Please check your internet connection and try again.`,
          tone: 'error',
          sources: [],
        },
        newContext: context,
      };
    }
    
    return {
      handled: false,
      response: {
        content: `AI generation failed: ${message}`,
        tone: 'error',
        sources: [],
      },
      newContext: context,
    };
  }
}

// ============================================================================
// Helper Functions
// ============================================================================

function buildAIMessages(context: ConversationContext, currentMessage: string, currentAttachments?: Attachment[]): Array<{ role: 'user' | 'assistant' | 'system'; content: string; attachments?: Attachment[] }> {
  const messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string; attachments?: Attachment[] }> = [
    {
      role: 'system',
      content: `You are AuraOS, a helpful computer assistant. You can help users with questions, explanations, coding, writing, and analysis. Be concise and practical. You have access to the user's computer through the AuraOS application for tasks like launching apps, browsing files, and checking system info.`,
    },
  ];
  
  // Add recent conversation history (last 10 messages)
  const recentMessages = context.messages.slice(-10);
  for (const msg of recentMessages) {
    messages.push({
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.content,
      attachments: msg.attachments,
    });
  }
  
  // Add current message with attachments
  messages.push({
    role: 'user',
    content: currentMessage,
    attachments: currentAttachments,
  });
  
  return messages;
}

// ============================================================================
// Provider Status Helpers (for Settings UI)
// ============================================================================

export async function getAllProviderStatuses(): Promise<ProviderStatus[]> {
  const providers = [
    await import('./aiProviderOpenAI').then(m => m.openAIProvider),
    await import('./aiProviderOpenRouter').then(m => m.openRouterProvider),
    await import('./aiProviderNVIDIA').then(m => m.nvidiaProvider),
    await import('./aiProviderAuraLM').then(m => m.auraLMProvider),
  ];
  
  const statuses: ProviderStatus[] = [];
  for (const provider of providers) {
    statuses.push(await provider.getStatus());
  }
  
  return statuses;
}