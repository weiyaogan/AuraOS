/**
 * Chat Persistence Service
 * 
 * Conversations and messages are stored locally in localStorage with
 * account-aware isolation. Authenticated users get separate storage
 * keyed by Firebase UID. Guest/local users share a common namespace.
 * 
 * No backend, network, or additional dependency required.
 */

export type MessageRole = 'user' | 'assistant' | 'system';
export type MessageTone = 'loading' | 'success' | 'info' | 'error';

export type AttachmentKind = 'image' | 'document';

export interface Attachment {
  id: string;
  name: string;
  kind: AttachmentKind;
  mimeType: string;
  size: number;
  dataUrl: string;        // base64 data URL for images/preview
  textContent?: string;   // extracted text for documents
  preview?: string;       // thumbnail data URL for images
  status: 'pending' | 'ready' | 'error';
  error?: string;
}

export interface MessageInput {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: number | Date;
  tone?: MessageTone;
  candidates?: Array<{ id: string; name: string }>;
  attachments?: Attachment[];
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: number; // Unix ms
  tone?: MessageTone;
  candidates?: Array<{ id: string; name: string }>;
  attachments?: Attachment[];
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  messageCount: number;
  archivedAt?: number; // If set, conversation is archived
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messageCount: number;
  lastMessagePreview: string;
  archivedAt?: number;
}

export interface ChatStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const CONVERSATIONS_PREFIX = 'auraos.conversations.';
const ACTIVE_CONVERSATION_PREFIX = 'auraos.active_conversation.';
const MAX_CONVERSATIONS = 100;
const MAX_MESSAGES_PER_CONVERSATION = 500;
const TITLE_MAX_LENGTH = 80;

const MESSAGE_ROLES: readonly MessageRole[] = ['user', 'assistant', 'system'];
const MESSAGE_TONES: readonly MessageTone[] = ['loading', 'success', 'info', 'error'];

export class ChatValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChatValidationError';
  }
}

export class ChatStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChatStorageError';
  }
}

/**
 * Get the storage key for the current user context.
 * For authenticated users: keyed by UID.
 * For guest/local: shared 'local' key.
 */
function getStorageKey(userId: string | null, prefix: string): string {
  return `${prefix}${userId ?? 'local'}`;
}

/**
 * Generate a stable, collision-resistant conversation ID.
 */
export function createConversationId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `conv-${uuid}`;
  return `conv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Generate a stable, collision-resistant message ID.
 */
export function createMessageId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `msg-${uuid}`;
  return `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isMessageRole(value: unknown): value is MessageRole {
  return typeof value === 'string' && MESSAGE_ROLES.includes(value as MessageRole);
}

function isMessageTone(value: unknown): value is MessageTone {
  return typeof value === 'string' && MESSAGE_TONES.includes(value as MessageTone);
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

function normalizeMessage(value: unknown): ChatMessage | null {
  if (!value || typeof value !== 'object') return null;

  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id) return null;
  if (!isMessageRole(record.role)) return null;
  if (typeof record.content !== 'string') return null;

  const timestamp = parseTimestamp(record.timestamp);
  if (timestamp === null) return null;

  const message: ChatMessage = {
    id: record.id,
    role: record.role,
    content: record.content,
    timestamp,
  };

  if (isMessageTone(record.tone)) {
    message.tone = record.tone;
  }

  if (Array.isArray(record.candidates)) {
    message.candidates = record.candidates
      .filter((c): c is { id: string; name: string } => 
        c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string'
      )
      .slice(0, 10);
  }

  if (Array.isArray(record.attachments)) {
    message.attachments = record.attachments
      .filter((a): a is Attachment =>
        a && typeof a === 'object' &&
        typeof a.id === 'string' &&
        typeof a.name === 'string' &&
        typeof a.kind === 'string' &&
        typeof a.mimeType === 'string' &&
        typeof a.size === 'number' &&
        typeof a.dataUrl === 'string' &&
        typeof a.status === 'string'
      );
  }

  return message;
}

function normalizeMessageInput(message: MessageInput): ChatMessage | null {
  const timestamp = message.timestamp instanceof Date
    ? message.timestamp.getTime()
    : message.timestamp;

  return normalizeMessage({ ...message, timestamp });
}

function normalizeConversation(value: unknown): Conversation | null {
  if (!value || typeof value !== 'object') return null;

  const record = value as Record<string, unknown>;
  if (typeof record.id !== 'string' || !record.id) return null;
  if (typeof record.title !== 'string') return null;

  const createdAt = parseTimestamp(record.createdAt);
  if (createdAt === null) return null;

  const updatedAt = parseTimestamp(record.updatedAt);
  if (updatedAt === null) return null;

  const messages = Array.isArray(record.messages)
    ? record.messages.map(normalizeMessage).filter((m): m is ChatMessage => m !== null)
    : [];

  const archivedAt = parseTimestamp(record.archivedAt);

  return {
    id: record.id,
    title: record.title.slice(0, TITLE_MAX_LENGTH) || 'New Conversation',
    messages,
    createdAt,
    updatedAt,
    messageCount: messages.length,
    archivedAt: archivedAt ?? undefined,
  };
}

function defaultStorage(): ChatStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createChatStore(storage: ChatStorage | null = defaultStorage()) {
  function requireStorage(): ChatStorage {
    if (!storage) {
      throw new ChatStorageError(
        'Chat storage is unavailable in this environment. Conversations cannot be saved.'
      );
    }
    return storage;
  }

  function getConversationsKey(userId: string | null): string {
    return getStorageKey(userId, CONVERSATIONS_PREFIX);
  }

  function getActiveConversationKey(userId: string | null): string {
    return getStorageKey(userId, ACTIVE_CONVERSATION_PREFIX);
  }

  function loadConversations(userId: string | null): Conversation[] {
    const store = requireStorage();
    const key = getConversationsKey(userId);

    let raw: string | null;
    try {
      raw = store.getItem(key);
    } catch {
      throw new ChatStorageError('Conversation data could not be read from local storage.');
    }

    if (raw === null) return [];

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new ChatStorageError(
        'Stored conversation data is invalid. Clear the data to continue.'
      );
    }

    if (!Array.isArray(parsed)) {
      throw new ChatStorageError(
        'Stored conversation data is invalid. Clear the data to continue.'
      );
    }

    return parsed
      .map(normalizeConversation)
      .filter((c): c is Conversation => c !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt); // Most recent first
  }

  function saveConversations(userId: string | null, conversations: Conversation[]): void {
    const store = requireStorage();
    const key = getConversationsKey(userId);
    try {
      store.setItem(key, JSON.stringify(conversations));
    } catch {
      throw new ChatStorageError('Conversations could not be saved to local storage.');
    }
  }

  function loadActiveConversationId(userId: string | null): string | null {
    const store = requireStorage();
    const key = getActiveConversationKey(userId);
    try {
      return store.getItem(key);
    } catch {
      return null;
    }
  }

  function saveActiveConversationId(userId: string | null, conversationId: string | null): void {
    const store = requireStorage();
    const key = getActiveConversationKey(userId);
    try {
      if (conversationId) {
        store.setItem(key, conversationId);
      } else {
        store.removeItem(key);
      }
    } catch {
      // Non-critical, ignore
    }
  }

  return {
    /**
     * Load all conversations for the current user.
     */
    loadConversations(userId: string | null): Conversation[] {
      return loadConversations(userId);
    },

    /**
     * Load conversation summaries for the sidebar/list view.
     */
    loadConversationSummaries(userId: string | null): ConversationSummary[] {
      return loadConversations(userId).map(conv => ({
        id: conv.id,
        title: conv.title,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
        messageCount: conv.messageCount,
        lastMessagePreview: conv.messages[conv.messages.length - 1]?.content.slice(0, 100) || '',
        archivedAt: conv.archivedAt,
      }));
    },

    /**
     * Get a single conversation by ID.
     */
    getConversation(userId: string | null, conversationId: string): Conversation | null {
      const conversations = loadConversations(userId);
      return conversations.find(c => c.id === conversationId) ?? null;
    },

    /**
     * Create a new conversation.
     */
    createConversation(userId: string | null, title?: string): Conversation {
      const conversations = loadConversations(userId);
      const now = Date.now();
      const conversation: Conversation = {
        id: createConversationId(),
        title: title?.trim() || 'New Conversation',
        messages: [],
        createdAt: now,
        updatedAt: now,
        messageCount: 0,
      };

      conversations.unshift(conversation);
      if (conversations.length > MAX_CONVERSATIONS) {
        conversations.length = MAX_CONVERSATIONS;
      }

      saveConversations(userId, conversations);
      saveActiveConversationId(userId, conversation.id);
      return conversation;
    },

    /**
     * Update conversation title.
     */
    updateConversationTitle(userId: string | null, conversationId: string, title: string): Conversation | null {
      const trimmed = title.trim();
      if (!trimmed) return null;
      if (trimmed.length > TITLE_MAX_LENGTH) {
        throw new ChatValidationError(`Title must be ${TITLE_MAX_LENGTH} characters or fewer.`);
      }

      const conversations = loadConversations(userId);
      const index = conversations.findIndex(c => c.id === conversationId);
      if (index === -1) return null;

      conversations[index] = {
        ...conversations[index],
        title: trimmed,
        updatedAt: Date.now(),
      };

      saveConversations(userId, conversations);
      return conversations[index];
    },

    /**
     * Delete a conversation.
     */
    deleteConversation(userId: string | null, conversationId: string): boolean {
      const conversations = loadConversations(userId);
      const filtered = conversations.filter(c => c.id !== conversationId);
      if (filtered.length === conversations.length) return false;

      saveConversations(userId, filtered);

      // Clear active conversation if it was deleted
      const activeId = loadActiveConversationId(userId);
      if (activeId === conversationId) {
        saveActiveConversationId(userId, filtered[0]?.id ?? null);
      }

      return true;
    },

    /**
     * Archive a conversation (move to archived list).
     */
    archiveConversation(userId: string | null, conversationId: string): Conversation | null {
      const conversations = loadConversations(userId);
      const index = conversations.findIndex(c => c.id === conversationId);
      if (index === -1) return null;

      const now = Date.now();
      conversations[index] = {
        ...conversations[index],
        archivedAt: now,
        updatedAt: now,
      };

      saveConversations(userId, conversations);

      // Clear the active pointer if the active conversation was archived.
      const activeId = loadActiveConversationId(userId);
      if (activeId === conversationId) {
        const nextActiveId = conversations.find((conversation) => !conversation.archivedAt)?.id ?? null;
        saveActiveConversationId(userId, nextActiveId);
      }

      return conversations[index];
    },

    /**
     * Restore an archived conversation (move back to active list).
     */
    restoreConversation(userId: string | null, conversationId: string): Conversation | null {
      const conversations = loadConversations(userId);
      const index = conversations.findIndex(c => c.id === conversationId);
      if (index === -1) return null;

      const now = Date.now();
      conversations[index] = {
        ...conversations[index],
        archivedAt: undefined,
        updatedAt: now,
      };

      saveConversations(userId, conversations);
      return conversations[index];
    },

    /**
     * Replace a conversation's messages with the current UI message list.
     * This preserves stable message ids and updates to in-flight messages.
     */
    saveMessages(
      userId: string | null,
      conversationId: string,
      messages: MessageInput[]
    ): Conversation | null {
      const conversations = loadConversations(userId);
      const index = conversations.findIndex(c => c.id === conversationId);
      if (index === -1) return null;

      const normalized = messages
        .map(normalizeMessageInput)
        .filter((message): message is ChatMessage => message !== null)
        .slice(-MAX_MESSAGES_PER_CONVERSATION);

      conversations[index] = {
        ...conversations[index],
        messages: normalized,
        updatedAt: Date.now(),
        messageCount: normalized.length,
      };

      saveConversations(userId, conversations);
      saveActiveConversationId(userId, conversationId);
      return conversations[index];
    },

    /**
     * Add a message to a conversation.
     */
    addMessage(
      userId: string | null,
      conversationId: string,
      message: Omit<ChatMessage, 'id' | 'timestamp'> & { timestamp?: number }
    ): ChatMessage | null {
      const conversations = loadConversations(userId);
      const index = conversations.findIndex(c => c.id === conversationId);
      if (index === -1) return null;

      const now = message.timestamp ?? Date.now();
      const newMessage: ChatMessage = {
        id: createMessageId(),
        role: message.role,
        content: message.content,
        timestamp: now,
        tone: message.tone,
        candidates: message.candidates,
      };

      conversations[index] = {
        ...conversations[index],
        messages: [
          ...conversations[index].messages.slice(-(MAX_MESSAGES_PER_CONVERSATION - 1)),
          newMessage,
        ],
        updatedAt: now,
        messageCount: conversations[index].messages.length + 1,
      };

      saveConversations(userId, conversations);
      return newMessage;
    },

    /**
     * Update a message (e.g., to change tone after loading completes).
     */
    updateMessage(
      userId: string | null,
      conversationId: string,
      messageId: string,
      update: Partial<ChatMessage>
    ): ChatMessage | null {
      const conversations = loadConversations(userId);
      const convIndex = conversations.findIndex(c => c.id === conversationId);
      if (convIndex === -1) return null;

      const msgIndex = conversations[convIndex].messages.findIndex(m => m.id === messageId);
      if (msgIndex === -1) return null;

      const updatedMessage = {
        ...conversations[convIndex].messages[msgIndex],
        ...update,
      };

      conversations[convIndex] = {
        ...conversations[convIndex],
        messages: [
          ...conversations[convIndex].messages.slice(0, msgIndex),
          updatedMessage,
          ...conversations[convIndex].messages.slice(msgIndex + 1),
        ],
        updatedAt: Date.now(),
      };

      saveConversations(userId, conversations);
      return updatedMessage;
    },

    /**
     * Get the active conversation ID for the user.
     */
    getActiveConversationId(userId: string | null): string | null {
      return loadActiveConversationId(userId);
    },

    /**
     * Set the active conversation ID for the user.
     */
    setActiveConversationId(userId: string | null, conversationId: string | null): void {
      saveActiveConversationId(userId, conversationId);
    },

    /**
     * Clear all conversations for the user (e.g., on logout/account switch).
     */
    clearUserData(userId: string | null): void {
      const store = requireStorage();
      const convKey = getConversationsKey(userId);
      const activeKey = getActiveConversationKey(userId);
      try {
        store.removeItem(convKey);
        store.removeItem(activeKey);
      } catch {
        // Ignore
      }
    },

    /**
     * Get storage usage info for debugging.
     */
    getStorageInfo(userId: string | null): { conversationCount: number; estimatedSize: number } {
      const conversations = loadConversations(userId);
      const json = JSON.stringify(conversations);
      return {
        conversationCount: conversations.length,
        estimatedSize: new Blob([json]).size,
      };
    },
  };
}

/** Shared browser store used by the Chat page. */
export const chatStore = createChatStore();

/**
 * Generate a conversation title from the first user message.
 */
export function generateConversationTitle(firstUserMessage: string): string {
  const trimmed = firstUserMessage.trim();
  if (!trimmed) return 'New Conversation';
  if (trimmed.length <= 50) return trimmed;
  return trimmed.slice(0, 47) + '...';
}