/**
 * App Context Orchestrator
 *
 * Coordinates chat intent detection, tool selection, and response generation.
 *
 * Flow:
 * 1. Analyze user message to determine intent (file query, system query, etc.)
 * 2. Select relevant tools based on intent
 * 3. Execute tools to retrieve current data
 * 4. Generate a grounded response using retrieved data
 * 5. Return response with source attribution
 *
 * All responses are deterministic (no AI model). For complex reasoning,
 * future AI integration can be added here.
 */

import { executeTool } from './appTools.ts';
import { getDeterministicResponse } from './deterministicResponses.ts';
import type { ConversationContext } from './conversationContext.ts';

// ============================================================================
// Types
// ============================================================================

export interface IntentResult {
  intent: string;
  confidence: 'high' | 'medium' | 'low';
  categories: string[]; // Context categories needed
  tools: string[]; // Tool ids to execute
  entities: Record<string, string>; // Extracted entities (app name, path, etc.)
}

export interface OrchestratorResult {
  handled: boolean;
  response: {
    content: string;
    tone: 'loading' | 'success' | 'info' | 'error';
    sources?: Array<{ category: string; label: string }>;
    toolResults?: Array<{ tool: string; success: boolean; data?: unknown; error?: string }>;
  };
  newContext: ConversationContext;
}

// ============================================================================
// Intent Detection Patterns
// ============================================================================

// Normalize input for intent matching
function normalizeInput(input: string): string {
  return input.toLowerCase().trim().replace(/[.,!?;:()[\]{}"'“”‘’]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Intent patterns mapped to categories and tools
const INTENT_PATTERNS: Array<{
  intent: string;
  patterns: RegExp[];
  categories: string[];
  tools: string[];
  confidence: 'high' | 'medium' | 'low';
}> = [
  {
    intent: 'files.list',
    patterns: [
      /what files/, /list files/, /show files/, /browse files/,
      /files in/, /folder/, /directory/, /workspace files/,
      /my files/, /downloads folder/, /documents folder/
    ],
    categories: ['files'],
    tools: ['files.read_dir'],
    confidence: 'high',
  },
  {
    intent: 'applications.list',
    patterns: [
      /what applications/, /list applications/, /show applications/,
      /installed apps/, /installed applications/, /what apps/,
      /can i launch/, /what can i open/
    ],
    categories: ['applications'],
    tools: ['applications.list'],
    confidence: 'high',
  },
  {
    intent: 'system.info',
    patterns: [
      /system info/, /computer info/, /my computer/, /system spec/,
      /cpu/, /ram/, /memory/, /storage/, /gpu/, /graphics/,
      /operating system/, /windows version/
    ],
    categories: ['computer'],
    tools: ['system.info'],
    confidence: 'high',
  },
  {
    intent: 'settings.get',
    patterns: [
      /what theme/, /theme/, /language settings/,
      /my settings/, /preferences/, /auto.start/
    ],
    categories: ['settings'],
    tools: ['settings.get'],
    confidence: 'high',
  },
  {
    intent: 'tasks.list',
    patterns: [
      /what tasks/, /list tasks/, /show tasks/, /my tasks/,
      /pending tasks/, /unfinished tasks/, /completed tasks/
    ],
    categories: ['tasks'],
    tools: ['tasks.list'],
    confidence: 'high',
  },
  {
    intent: 'activity.list',
    patterns: [
      /recent activity/, /activity history/, /what did i do/,
      /recently launched/, /recent files/
    ],
    categories: ['activity'],
    tools: ['activity.list'],
    confidence: 'high',
  },
  {
    intent: 'sessions.list',
    patterns: [
      /my conversations/, /previous conversations/, /past conversations/,
      /list sessions/, /show sessions/, /chat history/
    ],
    categories: ['sessions'],
    tools: ['sessions.list'],
    confidence: 'high',
  },
  {
    intent: 'workspaces.list',
    patterns: [
      /my workspaces/, /list workspaces/, /show workspaces/,
      /workspace files/, /group workspace/
    ],
    categories: ['workspaces'],
    tools: ['workspaces.list'],
    confidence: 'high',
  },
  {
    intent: 'applications.launch',
    patterns: [
      /^open /, /^launch /, /^start /, /^run /
    ],
    categories: ['applications'],
    tools: ['applications.list'],
    confidence: 'high',
  },
];

// Generic fallback patterns
const GENERAL_PATTERNS: Array<{
  intent: string;
  patterns: RegExp[];
}> = [
  { intent: 'help', patterns: [/^help$/, /^what can you do/, /^capabilities/] },
  { intent: 'greeting', patterns: [/^hi$/, /^hello$/, /^hey/] },
];

// ============================================================================
// Intent Detection
// ============================================================================

export function detectIntent(message: string): IntentResult {
  const normalized = normalizeInput(message);

  // Check specific intents first
  for (const { intent, patterns, categories, tools, confidence } of INTENT_PATTERNS) {
    if (patterns.some(p => p.test(normalized))) {
      // Extract entities
      const entities: Record<string, string> = {};
      if (intent === 'applications.launch') {
        const appMatch = normalized.match(/^(?:open|launch|start|run)\s+(.+)/);
        if (appMatch) {
          entities.appName = appMatch[1].trim();
        }
      }
      if (intent === 'files.list' || intent === 'files.read_dir') {
        const pathMatch = normalized.match(/in\s+(.+)/);
        if (pathMatch) {
          entities.path = pathMatch[1].trim();
        }
      }

      return { intent, confidence, categories, tools, entities };
    }
  }

  // Check general patterns
  for (const { intent, patterns } of GENERAL_PATTERNS) {
    if (patterns.some(p => p.test(normalized))) {
      return { intent, confidence: 'medium', categories: [], tools: [], entities: {} };
    }
  }

  return { intent: 'unknown', confidence: 'low', categories: [], tools: [], entities: {} };
}

// ============================================================================
// Tool Selection
// ============================================================================

/**
 * Select tools based on intent and entities.
 * Returns ordered list of tool ids to execute.
 */
export function selectTools(intentResult: IntentResult): string[] {
  const tools: string[] = [];
  const seen = new Set<string>();

  for (const toolId of intentResult.tools) {
    if (!seen.has(toolId)) {
      tools.push(toolId);
      seen.add(toolId);
    }
  }

  return tools;
}

// ============================================================================
// Argument Building
// ============================================================================

/**
 * Build tool arguments based on intent and entities.
 */
export function buildToolArgs(toolId: string, intentResult: IntentResult): Record<string, unknown> {
  const { entities } = intentResult;

  switch (toolId) {
    case 'files.read_dir':
      return { path: entities.path ?? '.', limit: 50 };
    case 'files.stat':
      return { path: entities.path ?? '.' };
    case 'files.exists':
      return { path: entities.path ?? '.' };
    case 'tasks.create':
      return { title: '', description: '', priority: 'medium', assignee: 'AuraOS' };
    case 'tasks.complete':
      return { taskId: '' };
    case 'tasks.delete':
      return { taskId: '' };
    default:
      return {};
  }
}

// ============================================================================
// Response Generation
// ============================================================================

/**
 * Generate a grounded response from tool results.
 */
function generateResponse(
  intentResult: IntentResult,
  toolResults: Array<{ tool: string; success: boolean; data?: unknown; error?: string }>
): { content: string; tone: 'loading' | 'success' | 'info' | 'error'; sources: Array<{ category: string; label: string }>; toolResults?: Array<{ tool: string; success: boolean; data?: unknown; error?: string }> } {
  const sources: Array<{ category: string; label: string }> = [];
  const failedTools = toolResults.filter(r => !r.success);
  const successfulTools = toolResults.filter(r => r.success);

  // Add sources for successful tools
  for (const result of successfulTools) {
    sources.push({ category: result.tool, label: result.tool });
  }

  // Handle no results
  if (toolResults.length === 0) {
    if (intentResult.intent === 'help') {
      return {
        content: "I'm AuraOS, your local-first computer assistant. I can help you:\n\n• Browse files and folders\n• List installed applications\n• View system information (CPU, memory, storage)\n• Check your settings\n• Manage tasks\n• View recent activity\n• See conversation sessions\n\nTry asking 'What applications are installed?' or 'How much RAM am I using?'",
        tone: 'info',
        sources: [],
      };
    }
    if (intentResult.intent === 'greeting') {
      return {
        content: "Hello! I'm AuraOS, your local-first assistant. I can help you browse files, launch applications, check system information, and more. What would you like to do?",
        tone: 'info',
        sources: [],
      };
    }
    return {
      content: "I'm not sure how to help with that yet. Try asking about your files, applications, system information, settings, tasks, or activity.",
      tone: 'info',
      sources: [],
    };
  }

  // Handle failures
  if (failedTools.length > 0 && successfulTools.length === 0) {
    return {
      content: "I wasn't able to retrieve that information. " + failedTools.map(t => t.error).join(' '),
      tone: 'error',
      sources,
    };
  }

  // Generate response based on intent
  switch (intentResult.intent) {
    case 'applications.list': {
      const result = successfulTools.find(t => t.tool === 'applications.list');
      const apps = (result?.data as any)?.applications ?? [];
      const count = (result?.data as any)?.count ?? 0;
      if (count === 0) {
        return { content: "No applications found in the catalogue.", tone: 'info', sources };
      }
      const appList = apps.slice(0, 10).map((a: any) => `• ${a.name}`).join('\n');
      const more = count > 10 ? `\n... and ${count - 10} more` : '';
      return {
        content: `Here are the installed applications (${count} total):\n${appList}${more}`,
        tone: 'info',
        sources,
      };
    }

    case 'system.info': {
      const result = successfulTools.find(t => t.tool === 'system.info');
      const info = result?.data as any;
      const memGb = info.memory.totalBytes ? (info.memory.totalBytes / (1024**3)).toFixed(1) : 'unknown';
      const storageInfo = info.storage?.slice(0, 3).map((s: any) => {
        const totalGb = s.totalBytes ? (s.totalBytes / (1024**3)).toFixed(1) : '?';
        const usedGb = s.usedBytes ? (s.usedBytes / (1024**3)).toFixed(1) : '?';
        return `• ${s.drive}: ${usedGb} / ${totalGb} GB`;
      }).join('\n') || 'No storage info';
      return {
        content: `**System Information**\n\n• CPU: ${info.cpu.name ?? 'Unknown'}\n• Memory: ${memGb} GB total (${info.memory.usagePercent ?? '?'}% used)\n• OS: ${info.operatingSystem.name ?? 'Unknown'} ${info.operatingSystem.architecture ?? ''}\n\n**Storage:**\n${storageInfo}`,
        tone: 'info',
        sources,
      };
    }

    case 'settings.get': {
      const result = successfulTools.find(t => t.tool === 'settings.get');
      const settings = result?.data as any;
      return {
        content: `**Current Settings**\n\n• Theme: ${settings.theme}\n• Language: ${settings.language}\n• Local-first: ${settings.localFirst ? 'Yes' : 'No'}\n• Auto-start: ${settings.autoStart ? 'Yes' : 'No'}\n• Data collection: ${settings.dataCollection ? 'Yes' : 'No'}`,
        tone: 'info',
        sources,
      };
    }

    case 'tasks.list': {
      const result = successfulTools.find(t => t.tool === 'tasks.list');
      const tasks = (result?.data as any)?.tasks ?? [];
      const count = (result?.data as any)?.count ?? 0;
      if (count === 0) {
        return { content: "No tasks found.", tone: 'info', sources };
      }
      const pending = tasks.filter((t: any) => t.status === 'pending').length;
      const completed = tasks.filter((t: any) => t.status === 'completed').length;
      const list = tasks.slice(0, 10).map((t: any) => `• ${t.title} [${t.status}, ${t.priority}]`).join('\n');
      return {
        content: `**Tasks** (${count} total, ${pending} pending, ${completed} completed):\n${list}`,
        tone: 'info',
        sources,
      };
    }

    case 'activity.list': {
      const result = successfulTools.find(t => t.tool === 'activity.list');
      const activities = (result?.data as any)?.activities ?? [];
      const count = (result?.data as any)?.count ?? 0;
      if (count === 0) {
        return { content: "No recent activity found.", tone: 'info', sources };
      }
      const list = activities.slice(0, 10).map((a: any) => `• ${a.title} (${a.status})`).join('\n');
      return { content: `**Recent Activity** (${count} total):\n${list}`, tone: 'info', sources };
    }

    case 'sessions.list': {
      const result = successfulTools.find(t => t.tool === 'sessions.list');
      const sessions = (result?.data as any)?.sessions ?? [];
      const count = (result?.data as any)?.count ?? 0;
      if (count === 0) {
        return { content: "No conversation sessions found.", tone: 'info', sources };
      }
      const list = sessions.slice(0, 10).map((s: any) => `• ${s.title} (${s.messageCount} messages)`).join('\n');
      return { content: `**Conversation Sessions** (${count} total):\n${list}`, tone: 'info', sources };
    }

    case 'workspaces.list': {
      const result = successfulTools.find(t => t.tool === 'workspaces.list');
      const workspaces = (result?.data as any)?.workspaces ?? [];
      const count = (result?.data as any)?.count ?? 0;
      if (count === 0) {
        return { content: "No workspaces found.", tone: 'info', sources };
      }
      const list = workspaces.slice(0, 10).map((w: any) => `• ${w.name}`).join('\n');
      return { content: `**Workspaces** (${count} total):\n${list}`, tone: 'info', sources };
    }

    case 'applications.launch': {
      // The orchestrator only resolves names; explicit Chat launch commands
      // use find_application and launch_application_by_id directly.
      const listResult = successfulTools.find(t => t.tool === 'applications.list');
      const apps = (listResult?.data as any)?.applications ?? [];
      const appName = intentResult.entities.appName ?? '';
      const match = apps.find((a: any) => a.name.toLowerCase().includes(appName.toLowerCase()));
      if (match) {
        return {
          content: `I found "${match.name}" in the application catalogue. Use an explicit launch command such as "open ${match.name}" to start it.`,
          tone: 'info',
          sources,
        };
      }
      return {
        content: `I couldn't find an application matching "${appName}". Would you like me to list all installed applications?`,
        tone: 'info',
        sources,
      };
    }

    default:
      return {
        content: "I can help you with files, applications, system information, settings, tasks, activity, and sessions. What would you like to know?",
        tone: 'info',
        sources,
      };
  }
}

// ============================================================================
// Main Orchestration Entry Point
// ============================================================================

/**
 * Process a user message through the orchestrator.
 * Detects intent, selects tools, executes them, and generates a response.
 */
export async function orchestrate(
  message: string,
  context: ConversationContext,
  userId: string | null
): Promise<OrchestratorResult> {
  // First check if it's a simple deterministic response (greeting, thanks, etc.)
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

  // Detect intent
  const intentResult = detectIntent(message);

  // If low confidence and no clear intent, return unhandled
  if (intentResult.confidence === 'low' && intentResult.intent === 'unknown') {
    return { handled: false, response: { content: '', tone: 'info', sources: [] }, newContext: context };
  }

  // Select and execute tools
  const toolIds = selectTools(intentResult);
  const toolResults: Array<{ tool: string; success: boolean; data?: unknown; error?: string }> = [];

  for (const toolId of toolIds) {
    const args = buildToolArgs(toolId, intentResult);
    const result = await executeTool(toolId, args, userId, false);
    toolResults.push({ tool: toolId, success: result.success, data: result.data, error: result.error });
  }

  // Generate response
  const response = generateResponse(intentResult, toolResults);

  return {
    handled: true,
    response: {
      content: response.content,
      tone: response.tone,
      sources: response.sources,
      toolResults: toolResults.length > 0 ? toolResults : undefined,
    },
    newContext: context,
  };
}
