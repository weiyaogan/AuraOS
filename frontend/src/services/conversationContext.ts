/**
 * Conversation Context System
 *
 * Lightweight local context tracking for follow-up messages.
 * No AI, no external services, no network requests.
 */

export interface PendingAction {
  type: 'launch_application' | 'confirm_action' | 'list_files' | 'count_items' | 'show_details';
  data: Record<string, unknown>;
  timestamp: number;
  expiresAt: number;
  requiresConfirmation: boolean;
}

export interface ConversationContext {
  sessionId: string;
  messages: ContextMessage[];
  pendingAction: PendingAction | null;
  lastListedItems: ContextItem[];
  lastIntent: string | null;
  lastSubject: string | null;
  createdAt: number;
  updatedAt: number;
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

export interface ContextMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  intent?: string;
  attachments?: Attachment[];
}

export interface ContextItem {
  id: string;
  name: string;
  type: 'file' | 'folder' | 'application';
  metadata?: Record<string, unknown>;
}

/**
 * Common word abbreviations used in casual typing.
 * Maps abbreviated forms to their full expansions.
 * We use word boundaries (\b) so that 'u' matches 'u' but not 'but' or 'put'.
 */
const ABBREVIATIONS: Record<string, string> = {
  '\\bu\\b': 'you',
  '\\bur\\b': 'you are',
  '\\br\\b': 'are',
  '\\bthx\\b': 'thanks',
  '\\bty\\b': 'thank you',
  '\\bgm\\b': 'good morning',
  '\\bgn\\b': 'good night',
  '\\bbrb\\b': 'be right back',
  '\\bbtw\\b': 'by the way',
  '\\bomg\\b': 'oh my god',
  '\\bidk\\b': 'i do not know',
  '\\btbh\\b': 'to be honest',
  '\\bimo\\b': 'in my opinion',
  '\\blol\\b': 'laugh out loud',
  '\\brofl\\b': 'rolling on floor laughing',
  '\\blmao\\b': 'laughing my ass off',
  '\\bsmh\\b': 'shaking my head',
  '\\bafk\\b': 'away from keyboard',
  '\\bttyl\\b': 'talk to you later',
  '\\bgtg\\b': 'got to go',
  '\\bbbl\\b': 'be back later',
  '\\bafaik\\b': 'as far as i know',
  '\\biirc\\b': 'if i recall correctly',
  '\\bfwiw\\b': 'for what it is worth',
  '\\btmi\\b': 'too much information',
  '\\bnvm\\b': 'never mind',
  '\\bjk\\b': 'just kidding',
  '\\btldr\\b': 'too long did not read',
  '\\byolo\\b': 'you only live once',
  '\\bfomo\\b': 'fear of missing out',
  '\\biykyk\\b': 'if you know you know',
  '\\bwdym\\b': 'what do you mean',
  '\\bpls\\b': 'please',
  '\\bplz\\b': 'please',
  '\\brn\\b': 'right now',
  '\\bw\\b': 'with',
};

/**
 * Normalizes input for matching:
 * - Lowercase
 * - Expand common chat abbreviations (word-boundary aware)
 * - Remove punctuation
 * - Collapse whitespace
 * - Trim
 */
function normalizeInput(input: string): string {
  let normalized = input.toLowerCase().trim();

  // Expand abbreviations using word boundaries so 'u' matches 'u' but not 'but'
  for (const [abbrev, expansion] of Object.entries(ABBREVIATIONS)) {
    normalized = normalized.replace(new RegExp(abbrev, 'g'), expansion);
  }

  // Remove punctuation
  normalized = normalized.replace(/[.,!?;:()[\]{}"'“”‘’]/g, '');

  // Collapse whitespace and trim
  normalized = normalized.replace(/\s+/g, ' ').trim();

  return normalized;
}

/**
 * Session timeout: 5 minutes of inactivity clears context
 */
const SESSION_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Pending action timeout: 30 seconds for confirmations
 */
const PENDING_ACTION_TIMEOUT_MS = 30 * 1000;

/**
 * Maximum messages to keep in context
 */
const MAX_CONTEXT_MESSAGES = 10;

/**
 * Maximum listed items to remember
 */
const MAX_LISTED_ITEMS = 50;

/**
 * Generate a simple session ID
 */
function generateSessionId(): string {
  return `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create a new empty context
 */
export function createContext(): ConversationContext {
  const now = Date.now();
  return {
    sessionId: generateSessionId(),
    messages: [],
    pendingAction: null,
    lastListedItems: [],
    lastIntent: null,
    lastSubject: null,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Check if context has expired (no activity for SESSION_TIMEOUT_MS)
 */
export function isContextExpired(context: ConversationContext): boolean {
  return Date.now() - context.updatedAt > SESSION_TIMEOUT_MS;
}

/**
 * Check if pending action has expired
 */
export function isPendingActionExpired(context: ConversationContext): boolean {
  if (!context.pendingAction) return true;
  return Date.now() > context.pendingAction.expiresAt;
}

/**
 * Add a message to context
 */
export function addMessage(
  context: ConversationContext,
  message: Omit<ContextMessage, 'timestamp'>
): ConversationContext {
  const newContext = { ...context };
  newContext.messages = [
    ...context.messages.slice(-(MAX_CONTEXT_MESSAGES - 1)),
    { ...message, timestamp: Date.now() },
  ];
  newContext.updatedAt = Date.now();
  return newContext;
}

/**
 * Set a pending action requiring confirmation
 */
export function setPendingAction(
  context: ConversationContext,
  action: Omit<PendingAction, 'timestamp' | 'expiresAt'>
): ConversationContext {
  const now = Date.now();
  const newContext = { ...context };
  newContext.pendingAction = {
    ...action,
    timestamp: now,
    expiresAt: now + PENDING_ACTION_TIMEOUT_MS,
  };
  newContext.updatedAt = now;
  return newContext;
}

/**
 * Clear pending action (after confirmation or timeout)
 */
export function clearPendingAction(context: ConversationContext): ConversationContext {
  const newContext = { ...context };
  newContext.pendingAction = null;
  newContext.updatedAt = Date.now();
  return newContext;
}

/**
 * Store listed items for follow-up questions
 */
export function setListedItems(
  context: ConversationContext,
  items: ContextItem[]
): ConversationContext {
  const newContext = { ...context };
  newContext.lastListedItems = items.slice(0, MAX_LISTED_ITEMS);
  newContext.updatedAt = Date.now();
  return newContext;
}

/**
 * Set the last intent detected from an assistant response
 */
export function setLastIntent(
  context: ConversationContext,
  intent: string | null
): ConversationContext {
  const newContext = { ...context };
  newContext.lastIntent = intent;
  newContext.updatedAt = Date.now();
  return newContext;
}

/**
 * Set the last subject discussed by the assistant
 */
export function setLastSubject(
  context: ConversationContext,
  subject: string | null
): ConversationContext {
  const newContext = { ...context };
  newContext.lastSubject = subject;
  newContext.updatedAt = Date.now();
  return newContext;
}

/**
 * Get the current pending action if valid
 */
export function getPendingAction(context: ConversationContext): PendingAction | null {
  if (!context.pendingAction) return null;
  if (isPendingActionExpired(context)) return null;
  return context.pendingAction;
}

/**
 * Follow-up intent types
 */
export type FollowUpIntent =
  | 'confirm_yes'
  | 'confirm_no'
  | 'select_item'
  | 'count_items'
  | 'show_details'
  | 'explain_more'
  | 'explain_why'
  | 'explain_how'
  | 'topic_files'
  | 'topic_applications'
  | 'none';

/**
 * Follow-up detection result
 */
export interface FollowUpResult {
  intent: FollowUpIntent;
  confidence: 'high' | 'medium' | 'low';
  data?: Record<string, unknown>;
}

/**
 * Detect follow-up intent from user message
 */
export function detectFollowUp(
  context: ConversationContext,
  userMessage: string
): FollowUpResult {
  const normalized = normalizeInput(userMessage);

  // No context or expired - no follow-up possible
  if (isContextExpired(context) || context.messages.length === 0) {
    return { intent: 'none', confidence: 'low' };
  }

  // Check for pending confirmation first
  const pending = getPendingAction(context);
  if (pending && pending.requiresConfirmation) {
    if (matchesPattern(normalized, YES_PATTERNS)) {
      return { intent: 'confirm_yes', confidence: 'high', data: { pendingAction: pending } };
    }
    if (matchesPattern(normalized, NO_PATTERNS)) {
      return { intent: 'confirm_no', confidence: 'high', data: { pendingAction: pending } };
    }
    // If there's a pending confirmation but user says something else,
    // treat as "no" for safety (don't execute unconfirmed actions)
    return { intent: 'confirm_no', confidence: 'medium', data: { pendingAction: pending } };
  }

  // Check for item selection ("that one", "the first one", "number 2")
  const selectionResult = detectSelection(normalized, context.lastListedItems);
  if (selectionResult) {
    return { intent: 'select_item', confidence: selectionResult.confidence, data: selectionResult.data };
  }

  // Check for count questions ("how many", "count")
  if (matchesPattern(normalized, COUNT_PATTERNS)) {
    if (context.lastListedItems.length > 0) {
      return { intent: 'count_items', confidence: 'high', data: { items: context.lastListedItems } };
    }
    // Check if last assistant message mentioned a count
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg && /(\d+)\s+(file|folder|item|application|result)/i.test(lastAssistantMsg.content)) {
      return { intent: 'count_items', confidence: 'medium', data: {} };
    }
  }

  // Check for "tell me more", "details", "more info", "explain"
  if (matchesPattern(normalized, DETAILS_PATTERNS)) {
    if (context.lastListedItems.length > 0) {
      return { intent: 'show_details', confidence: 'high', data: { items: context.lastListedItems } };
    }
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg) {
      return { intent: 'show_details', confidence: 'medium', data: { lastMessage: lastAssistantMsg.content } };
    }
  }

  // Check for "what do you mean?" - explain previous response
  if (matchesPattern(normalized, EXPLAIN_MORE_PATTERNS)) {
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg) {
      return {
        intent: 'explain_more',
        confidence: 'high',
        data: { lastMessage: lastAssistantMsg.content, lastIntent: context.lastIntent },
      };
    }
  }

  // Check for "why?" - explain reasoning
  if (matchesPattern(normalized, EXPLAIN_WHY_PATTERNS)) {
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg) {
      return {
        intent: 'explain_why',
        confidence: 'medium',
        data: { lastMessage: lastAssistantMsg.content, lastIntent: context.lastIntent },
      };
    }
  }

  // Check for "how?" - explain how to do something
  if (matchesPattern(normalized, EXPLAIN_HOW_PATTERNS)) {
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg) {
      return {
        intent: 'explain_how',
        confidence: 'medium',
        data: { lastMessage: lastAssistantMsg.content, lastIntent: context.lastIntent },
      };
    }
  }

  // Check for "which ones?" - asking which items from a previous list
  if (matchesPattern(normalized, WHICH_ONES_PATTERNS)) {
    const items = context.lastListedItems;
    return {
      intent: 'select_item',
      confidence: 'high',
      data: { selectedIndex: 0, items },
    };
  }

  // Check for "what about files?" / "what about applications?" - topic switch
  if (matchesPattern(normalized, WHAT_ABOUT_PATTERNS)) {
    if (/^what about files$/.test(normalized)) {
      return {
        intent: 'topic_files',
        confidence: 'high',
        data: { lastMessage: 'files', lastIntent: 'capabilities' },
      };
    }
    if (/^what about applications$/.test(normalized)) {
      return {
        intent: 'topic_applications',
        confidence: 'high',
        data: { lastMessage: 'applications', lastIntent: 'capabilities' },
      };
    }
  }

  // Check for "can you give an example?" - explain more about last topic
  if (matchesPattern(normalized, EXAMPLE_PATTERNS)) {
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg) {
      return {
        intent: 'explain_more',
        confidence: 'high',
        data: { lastMessage: lastAssistantMsg.content, lastIntent: context.lastIntent },
      };
    }
  }

  // Check for "continue." / "go on." - continue previous topic
  if (matchesPattern(normalized, CONTINUE_PATTERNS)) {
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg) {
      return {
        intent: 'explain_more',
        confidence: 'high',
        data: { lastMessage: lastAssistantMsg.content, lastIntent: context.lastIntent },
      };
    }
  }

  // Check for "give me details." / "give more details."
  if (matchesPattern(normalized, GIVE_DETAILS_PATTERNS)) {
    const lastAssistantMsg = context.messages
      .slice()
      .reverse()
      .find(m => m.role === 'assistant');
    if (lastAssistantMsg) {
      return {
        intent: 'show_details',
        confidence: 'high',
        data: { lastMessage: lastAssistantMsg.content, lastIntent: context.lastIntent },
      };
    }
  }

  return { intent: 'none', confidence: 'low' };
}

/**
 * Pattern matching helper
 */
function matchesPattern(input: string, patterns: RegExp[]): boolean {
  return patterns.some(p => p.test(input));
}

/**
 * Yes/confirmation patterns
 */
const YES_PATTERNS = [
  /^yes$/,
  /^yeah$/,
  /^yep$/,
  /^yup$/,
  /^sure$/,
  /^ok$/,
  /^okay$/,
  /^go ahead$/,
  /^do it$/,
  /^please$/,
  /^confirm$/,
  /^affirmative$/,
  /^y$/,
];

/**
 * No/rejection patterns
 */
const NO_PATTERNS = [
  /^no$/,
  /^nope$/,
  /^nah$/,
  /^cancel$/,
  /^dont$/,
  /^don\'t$/,
  /^do not$/,
  /^not really$/,
  /^stop$/,
  /^abort$/,
  /^never mind$/,
  /^nevermind$/,
  /^n$/,
];

/**
 * Count patterns
 */
const COUNT_PATTERNS = [
  /^how many$/,
  /^how many are there$/,
  /^count$/,
  /^what\'s the count$/,
  /^what is the count$/,
  /^number of/,
  /^total/,
];

/**
 * Details/more info patterns
 */
const DETAILS_PATTERNS = [
  /^tell me more$/,
  /^more info$/,
  /^more details$/,
  /^details$/,
  /^show details$/,
  /^explain/,
  /^elaborate/,
];

/**
 * "What do you mean?" patterns
 */
const EXPLAIN_MORE_PATTERNS = [
  /^what do you mean$/,
  /^what do you mean\?$/,
  /^wdym$/,
  /^what do u mean$/,
  /^what do u mean\?$/,
  /^explain that$/,
  /^explain that\?$/,
  /^what does that mean$/,
  /^what does that mean\?$/,
  /^clarify$/,
  /^clarify that$/,
  /^i don\'t get it$/,
  /^i don\'t get it\?$/,
  /^i don\'t understand$/,
  /^i don\'t understand\?$/,
];

/**
 * "Why?" patterns
 */
const EXPLAIN_WHY_PATTERNS = [
  /^why$/,
  /^why\?$/,
  /^why is that$/,
  /^why is that\?$/,
  /^why did you say that$/,
  /^why do you say that\?$/,
  /^why is that the case$/,
  /^why is that the case\?$/,
  /^how come$/,
  /^how come\?$/,
];

/**
 * "How?" patterns
 */
const EXPLAIN_HOW_PATTERNS = [
  /^how$/,
  /^how\?$/,
  /^how do you know$/,
  /^how do you know\?$/,
  /^how do you know that$/,
  /^how do you know that\?$/,
  /^how does that work$/,
  /^how does that work\?$/,
  /^how does it work$/,
  /^how does it work\?$/,
  /^how do i do that$/,
  /^how do i do that\?$/,
  /^how to do that$/,
  /^how to do that\?$/,
];

/**
 * "Which ones?" patterns - asking which items from a previous list
 */
const WHICH_ONES_PATTERNS = [
  /^which ones$/,
  /^which one$/,
  /^which one\?$/,
];

/**
 * "What about X?" patterns - asking about a specific topic
 */
const WHAT_ABOUT_PATTERNS = [
  /^what about files$/,
  /^what about applications$/,
  /^what about apps$/,
  /^what about folders$/,
  /^what about settings$/,
  /^what about storage$/,
  /^what about memory$/,
  /^what about cpu$/,
  /^what about gpu$/,
  /^what about memory$/,
];

/**
 * "Can you give an example?" patterns
 */
const EXAMPLE_PATTERNS = [
  /^can you give an example$/,
  /^give me an example$/,
  /^example$/,
  /^for example$/,
  /^like what$/,
  /^such as$/,
];

/**
 * "Continue" / "go on" patterns
 */
const CONTINUE_PATTERNS = [
  /^continue$/,
  /^go on$/,
  /^keep going$/,
  /^keep going$/,
  /^more$/,
  /^and then$/,
  /^then what$/,
  /^what next$/,
  /^what next\?$/,
];

/**
 * "Give me details" patterns
 */
const GIVE_DETAILS_PATTERNS = [
  /^give me details$/,
  /^give more details$/,
  /^details please$/,
  /^details\?$/,
  /^more details$/,
  /^more detail$/,
  /^in detail$/,
  /^in detail\?$/,
];

/**
 * Detect item selection from numbered list or "that one"
 */
function detectSelection(
  normalized: string,
  items: ContextItem[]
): { confidence: 'high' | 'medium'; data: Record<string, unknown> } | null {
  if (items.length === 0) return null;

  // "that one", "this one", "the one"
  if (/^(that|this|the)\s*(one|item|file|folder|app)$/.test(normalized)) {
    // Default to first item if user says "that one" without context
    return {
      confidence: 'medium',
      data: { selectedIndex: 0, items },
    };
  }

  // "the first one", "the second one", etc.
  const ordinalMatch = normalized.match(/^(the\s+)?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s*(one|item|file|folder|app)?$/);
  if (ordinalMatch) {
    const ordinals: Record<string, number> = {
      first: 0, second: 1, third: 2, fourth: 3, fifth: 4,
      sixth: 5, seventh: 6, eighth: 7, ninth: 8, tenth: 9,
    };
    const index = ordinals[ordinalMatch[2] ?? ''];
    if (index !== undefined && index < items.length) {
      return {
        confidence: 'high',
        data: { selectedIndex: index, items },
      };
    }
  }

  // "number 1", "number 2", "#1", "#2"
  const numberMatch = normalized.match(/^(number|#)\s*(\d+)$/);
  if (numberMatch) {
    const index = parseInt(numberMatch[2], 10) - 1;
    if (index >= 0 && index < items.length) {
      return {
        confidence: 'high',
        data: { selectedIndex: index, items },
      };
    }
  }

  // "item 1", "file 2", "folder 3"
  const itemNumberMatch = normalized.match(/^(item|file|folder|app)\s+(\d+)$/);
  if (itemNumberMatch) {
    const index = parseInt(itemNumberMatch[2], 10) - 1;
    if (index >= 0 && index < items.length) {
      return {
        confidence: 'high',
        data: { selectedIndex: index, items },
      };
    }
  }

  return null;
}

/**
 * Process follow-up and generate response
 */
export interface ProcessedFollowUp {
  handled: boolean;
  response?: {
    content: string;
    tone?: 'success' | 'info' | 'error' | 'loading';
    action?: Omit<PendingAction, 'timestamp' | 'expiresAt'>;
  };
  newContext: ConversationContext;
}

/**
 * Main entry point: process a user message with context
 */
export function processWithContext(
  context: ConversationContext,
  userMessage: string,
  deterministicResponse: { content: string; tone?: 'success' | 'info' | 'error' | 'loading' } | null
): ProcessedFollowUp {
  // First, check if context expired - if so, create fresh context
  let currentContext = isContextExpired(context) ? createContext() : context;

  // Add user message to context
  currentContext = addMessage(currentContext, {
    id: `msg-${Date.now()}`,
    role: 'user',
    content: userMessage,
  });

  // Detect follow-up intent
  const followUp = detectFollowUp(currentContext, userMessage);

  // If follow-up detected with high/medium confidence, handle it
  if (followUp.intent !== 'none' && followUp.confidence !== 'low') {
    return handleFollowUp(currentContext, followUp);
  }

  // If deterministic response exists, use it and update context
  if (deterministicResponse) {
    currentContext = addMessage(currentContext, {
      id: `msg-${Date.now() + 1}`,
      role: 'assistant',
      content: deterministicResponse.content,
      intent: 'deterministic',
    });
    return {
      handled: true,
      response: deterministicResponse,
      newContext: currentContext,
    };
  }

  // No follow-up, no deterministic response - let normal flow handle it
  return {
    handled: false,
    newContext: currentContext,
  };
}

/**
 * Handle specific follow-up intents
 */
function handleFollowUp(
  context: ConversationContext,
  followUp: FollowUpResult
): ProcessedFollowUp {
  let newContext = { ...context };

  switch (followUp.intent) {
    case 'confirm_yes': {
      const pending = followUp.data?.pendingAction as PendingAction;
      newContext = clearPendingAction(newContext);
      return {
        handled: true,
        response: {
          content: getConfirmationResponse(pending),
          tone: 'success',
          action: pending,
        },
        newContext,
      };
    }

    case 'confirm_no': {
      const pending = followUp.data?.pendingAction as PendingAction;
      newContext = clearPendingAction(newContext);
      return {
        handled: true,
        response: {
          content: getCancellationResponse(pending),
          tone: 'info',
        },
        newContext,
      };
    }

    case 'select_item': {
      const { selectedIndex, items } = followUp.data as { selectedIndex: number; items: ContextItem[] };
      const selected = items[selectedIndex];
      if (!selected) {
        // Provide context-aware response based on last intent
        const lastIntent = context.lastIntent;
        if (lastIntent === 'capabilities') {
          return {
            handled: true,
            response: {
              content: "I can help you launch applications by name. For example, try saying 'open Firefox' or 'launch VS Code'.",
              tone: 'info',
            },
            newContext,
          };
        }
        return {
          handled: true,
          response: {
            content: "I couldn't find that item. Could you clarify which one you mean?",
            tone: 'error',
          },
          newContext,
        };
      }
      const pendingConfirm = {
        type: 'confirm_action' as const,
        data: { selectedItem: selected },
        requiresConfirmation: true,
      };
      return {
        handled: true,
        response: {
          content: `You selected **${selected.name}** (${selected.type}). What would you like to do with it?`,
          tone: 'info',
          action: pendingConfirm,
        },
        newContext: setPendingAction(newContext, pendingConfirm),
      };
    }

    case 'count_items': {
      const items = (followUp.data?.items as ContextItem[]) || context.lastListedItems;
      const count = items.length;
      let breakdown = '';
      if (count > 0) {
        const byType = items.reduce((acc, item) => {
          acc[item.type] = (acc[item.type] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);
        breakdown = ' (' + Object.entries(byType).map(([t, c]) => `${c} ${t}${c !== 1 ? 's' : ''}`).join(', ') + ')';
      }
      return {
        handled: true,
        response: {
          content: `There are **${count} item${count !== 1 ? 's' : ''}**${breakdown}.`,
          tone: 'info',
        },
        newContext,
      };
    }

    case 'show_details': {
      const items = (followUp.data?.items as ContextItem[]) || context.lastListedItems;
      if (items.length === 0) {
        const { lastMessage } = (followUp.data || {}) as { lastMessage?: string };
        if (lastMessage) {
          return {
            handled: true,
            response: {
              content: `Here's more detail: ${lastMessage}`,
              tone: 'info',
            },
            newContext,
          };
        }
        return {
          handled: true,
          response: {
            content: "I don't have any recent items to show details for.",
            tone: 'info',
          },
          newContext,
        };
      }
      // Show details for first few items
      const details = items.slice(0, 5).map(item => {
        const meta = item.metadata ? Object.entries(item.metadata).map(([k, v]) => `${k}: ${v}`).join(', ') : '';
        return `• **${item.name}** (${item.type})${meta ? ` - ${meta}` : ''}`;
      }).join('\n');
      return {
        handled: true,
        response: {
          content: `Here are the details:\n${details}${items.length > 5 ? `\n... and ${items.length - 5} more items.` : ''}`,
          tone: 'info',
        },
        newContext,
      };
    }

    case 'explain_more': {
      const { lastMessage } = (followUp.data || {}) as { lastMessage?: string };
      if (lastMessage) {
        return {
          handled: true,
          response: {
            content: `Here's more detail on that: ${lastMessage}`,
            tone: 'info',
          },
          newContext,
        };
      }
      return {
        handled: true,
        response: {
          content: "I'm not sure what you'd like me to explain further. Could you tell me more about what you'd like to know?",
          tone: 'info',
        },
        newContext,
      };
    }

    case 'explain_why': {
      const { lastMessage } = (followUp.data || {}) as { lastMessage?: string };
      if (lastMessage) {
        return {
          handled: true,
          response: {
            content: `The reason for that is: ${lastMessage}`,
            tone: 'info',
          },
          newContext,
        };
      }
      return {
        handled: true,
        response: {
          content: "I'm not sure what you're asking about. Could you clarify what you'd like me to explain?",
          tone: 'info',
        },
        newContext,
      };
    }

    case 'explain_how': {
      const { lastMessage } = (followUp.data || {}) as { lastMessage?: string };
      if (lastMessage) {
        return {
          handled: true,
          response: {
            content: `Here's how that works: ${lastMessage}`,
            tone: 'info',
          },
          newContext,
        };
      }
      return {
        handled: true,
        response: {
          content: "I'm not sure what you'd like me to explain how to do. Could you clarify?",
          tone: 'info',
        },
        newContext,
      };
    }

    case 'topic_files': {
      return {
        handled: true,
        response: {
          content:
            'You can browse your files through **My Files**, import files and folders into **Workspace**, and view file details (size, modified date, type). What would you like to do with files?',
          tone: 'info',
        },
        newContext,
      };
    }

    case 'topic_applications': {
      return {
        handled: true,
        response: {
          content:
            'You can launch installed applications by name (e.g., "open Firefox" or "launch VS Code"). AuraOS will search for the application and ask for confirmation before launching it.',
          tone: 'info',
        },
        newContext,
      };
    }

    default:
      return { handled: false, newContext };
  }
}

/**
 * Get appropriate response for confirmed action
 */
function getConfirmationResponse(pending: PendingAction): string {
  switch (pending.type) {
    case 'launch_application':
      return `Launching **${pending.data.applicationName}**...`;
    case 'confirm_action':
      return `Confirmed. Processing **${(pending.data.selectedItem as ContextItem)?.name}**...`;
    default:
      return 'Confirmed. Processing...';
  }
}

/**
 * Get appropriate response for cancelled action
 */
function getCancellationResponse(pending: PendingAction): string {
  switch (pending.type) {
    case 'launch_application':
      return `Launch cancelled. **${pending.data.applicationName}** was not opened.`;
    case 'confirm_action':
      return 'Action cancelled.';
    default:
      return 'Cancelled.';
  }
}

/**
 * Helper: Create pending launch action
 */
export function createLaunchPendingAction(applicationName: string): PendingAction {
  const now = Date.now();
  return {
    type: 'launch_application',
    data: { applicationName },
    timestamp: now,
    expiresAt: now + PENDING_ACTION_TIMEOUT_MS,
    requiresConfirmation: true,
  };
}

/**
 * Helper: Create context item from file/workspace item
 */
export function createContextItem(item: {
  id: string;
  name: string;
  type: 'file' | 'folder' | 'application';
  metadata?: Record<string, unknown>;
}): ContextItem {
  return {
    id: item.id,
    name: item.name,
    type: item.type,
    metadata: item.metadata,
  };
}

/**
 * Reset context completely (new conversation)
 */
export function resetContext(): ConversationContext {
  return createContext();
}