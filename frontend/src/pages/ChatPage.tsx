import {
  AlertCircle,
  CheckCircle2,
  History,
  Info,
  Loader2,
  MessageSquare,
  Mic,
  MoreVertical,
  Paperclip,
  Play,
  Send,
  X,
  Check,
  FolderOpen,
  FileText,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Brain,
  Cloud,
  ChevronDown,
} from 'lucide-react';
import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useNavigation } from '../context/NavigationContext';
import { Tooltip, DisabledButton as DisabledBtn } from '../components/Tooltip';
import { getDeterministicResponse } from '../services/deterministicResponses';
import {
  ConversationContext,
  createContext,
  processWithContext,
} from '../services/conversationContext';
import { parseLaunchCommand } from '../utils/launchCommandParser';
import { parseFileCommand } from '../utils/fileCommandParser';
import {
  createFileOperationPlan,
  executeFileOperationPlan,
  cancelFileOperationPlan,
  FileOperationPlan,
  PlannedFileOperation,
} from '../services/files';
import { chatStore, generateConversationTitle, type Conversation } from '../services/chat';
import { useAuth } from '../context/AuthContext';
import { AuthState } from '../services/authProvider';
import { orchestrateWithAI, getAvailableProviderOptions, SelectedProvider } from '../services/aiOrchestrator';
import { Attachment } from '../services/chat';

type MessageTone = 'loading' | 'success' | 'info' | 'error';

interface ApplicationChoice {
  id: string;
  name: string;
}

interface FindResponse {
  status: 'found' | 'not_found' | 'ambiguous' | 'discovery_failed';
  message: string;
  application?: ApplicationChoice;
  candidates?: ApplicationChoice[];
  query?: string;
}

interface LaunchResponse {
  status: 'launched' | 'not_found' | 'ambiguous' | 'discovery_failed' | 'launch_failed';
  message: string;
  application?: ApplicationChoice;
  candidates?: ApplicationChoice[];
  query?: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  tone?: MessageTone;
  candidates?: ApplicationChoice[];
  attachments?: Attachment[];
}

const FIND_TIMEOUT_MS = 12_000;
const LAUNCH_TIMEOUT_MS = 8_000;

// Attachment limits
const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024; // 20MB
const MAX_ATTACHMENT_COUNT = 5;

const IMAGE_MIME_TYPES = new Set([
  'image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/bmp', 'image/svg+xml',
]);

function isImageMimeType(mimeType: string): boolean {
  return IMAGE_MIME_TYPES.has(mimeType);
}

class RequestTimeoutError extends Error {
  constructor() {
    super('request timed out');
    this.name = 'RequestTimeoutError';
  }
}

class TauriInvokeUnavailableError extends Error {
  constructor(command: string) {
    super(`Tauri IPC invoke is unavailable for command ${command}`);
    this.name = 'TauriInvokeUnavailableError';
  }
}

function toUiMessages(conversation: Conversation): Message[] {
  return conversation.messages.map((message) => ({
    id: message.id,
    role: message.role === 'user' ? 'user' : 'assistant',
    content: message.content,
    timestamp: new Date(message.timestamp),
    tone: message.tone,
    candidates: message.candidates,
    attachments: message.attachments,
  }));
}

function invokeWithTimeout<T>(
  command: string,
  args: Record<string, unknown>,
  timeoutMs: number,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new RequestTimeoutError()), timeoutMs);

    const tauriInvoke = (window as unknown as {
      __TAURI_INTERNALS__?: { invoke?: unknown };
    }).__TAURI_INTERNALS__?.invoke;

    if (typeof tauriInvoke !== 'function') {
      window.clearTimeout(timer);
      reject(new TauriInvokeUnavailableError(command));
      return;
    }

    invoke<T>(command, args).then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function ChatPage() {
  const { user, authState } = useAuth();
  const { currentPage, navigate } = useNavigation();
  const userId = user?.uid ?? null;

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const [launchPending, setLaunchPending] = useState(false);
  const [conversationContext, setConversationContext] = useState<ConversationContext>(() => createContext());
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isWelcomeMounted, setIsWelcomeMounted] = useState(false);

  // AI Provider selection state
  const [selectedProvider, setSelectedProviderState] = useState<SelectedProvider | null>(null);
  const [availableProviders, setAvailableProviders] = useState<Array<{
    providerId: string;
    providerName: string;
    isCloud: boolean;
    models: Array<{ id: string; name: string; isRecommended?: boolean }>;
  }>>([]);
  const [providerMenuOpen, setProviderMenuOpen] = useState(false);

  // File operation plan state
  const [pendingFilePlan, setPendingFilePlan] = useState<{
    plan: FileOperationPlan;
    messageId: string;
    isExecuting: boolean;
    originalRules: Array<{ category: 'pdf' | 'image'; destination: 'documents' | 'pictures' }>;
  } | null>(null);

  // Attachment state for chat messages
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [isReadingFile, setIsReadingFile] = useState(false);

  // Load the active conversation on mount and when the signed-in user changes.
  useEffect(() => {
    if (!userId) {
      setMessages([]);
      setActiveConversationId(null);
      setIsWelcomeMounted(false);
      setConversationContext(createContext());
      return;
    }

    const summaries = chatStore.loadConversationSummaries(userId);
    const activeId = chatStore.getActiveConversationId(userId);
    const activeConversation = activeId
      ? chatStore.getConversation(userId, activeId)
      : null;
    const latestConversation = activeConversation
      ?? (summaries.length > 0
        ? chatStore.getConversation(userId, summaries[0].id)
        : null);
    const conversation = latestConversation ?? chatStore.createConversation(userId);

    chatStore.setActiveConversationId(userId, conversation.id);
    setActiveConversationId(conversation.id);
    setMessages(toUiMessages(conversation));
    setConversationContext(createContext());
  }, [userId]);

  // Track welcome message display state
  useEffect(() => {
    if (messages.length === 0 && activeConversationId) {
      setIsWelcomeMounted(true);
    } else {
      setIsWelcomeMounted(false);
    }
  }, [messages.length, activeConversationId]);

  // Open a specific conversation requested by the Sessions page. Entering Chat
  // without an explicit request reuses the active conversation.
  useEffect(() => {
    if (currentPage !== 'chat' || !userId) return;

    const storedConvId = sessionStorage.getItem('auraos.open_conversation');
    if (!storedConvId) return;
    sessionStorage.removeItem('auraos.open_conversation');

    const conversation = chatStore.getConversation(userId, storedConvId);
    if (!conversation) return;

    chatStore.setActiveConversationId(userId, conversation.id);
    setActiveConversationId(conversation.id);
    setMessages(toUiMessages(conversation));
    setConversationContext(createContext());
  }, [currentPage, userId]);

  // Clear conversations when user logs out / switches accounts
  useEffect(() => {
    if (authState === AuthState.Unauthenticated) {
      setMessages([]);
      setActiveConversationId(null);
      setIsWelcomeMounted(false);
      setConversationContext(createContext());
      setSelectedProviderState(null);
      setAvailableProviders([]);
    }
  }, [authState]);

  // Load AI provider configuration on mount and user change
  useEffect(() => {
    if (!userId) return;
    
    const loadProviderConfig = async () => {
      try {
        // Load selected provider from localStorage (persisted setting)
        const stored = localStorage.getItem('auraos-selected-provider');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            if (parsed.providerId && parsed.modelId) {
              setSelectedProviderState(parsed);
            }
          } catch {
            // Ignore parse errors
          }
        }
        
        // Load available providers
        const providers = await getAvailableProviderOptions();
        setAvailableProviders(providers);
        
        // If we have a stored provider but it's no longer available, clear it
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            const stillAvailable = providers.some(
              p => p.providerId === parsed.providerId && 
                   p.models.some(m => m.id === parsed.modelId)
            );
            if (!stillAvailable) {
              setSelectedProviderState(null);
              localStorage.removeItem('auraos-selected-provider');
            }
          } catch {
            // Ignore
          }
        }
      } catch (error) {
        console.error('[AuraOS] Failed to load provider config:', error);
      }
    };
    
    loadProviderConfig();
  }, [userId]);

  // Persist the complete message list, including updates to in-flight messages.
  useEffect(() => {
    if (!activeConversationId || messages.length === 0) return;

    try {
      const conversation = chatStore.saveMessages(
        userId,
        activeConversationId,
        messages.map((message) => ({
          ...message,
          timestamp: message.timestamp.getTime(),
        })),
      );

      if (conversation?.title === 'New Conversation' || conversation?.title === '') {
        const firstUserMessage = conversation.messages.find((message) => message.role === 'user');
        if (firstUserMessage) {
          chatStore.updateConversationTitle(
            userId,
            activeConversationId,
            generateConversationTitle(firstUserMessage.content),
          );
        }
      }
    } catch (error) {
      console.error('[AuraOS] Failed to persist chat messages:', error);
    }
  }, [messages, activeConversationId, userId]);

  // Conversation management handlers
  const handleNewConversation = useCallback(() => {
    const newConv = chatStore.createConversation(userId);
    setActiveConversationId(newConv.id);
    setMessages([]);
  }, [userId]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launchInProgressRef = useRef(false);
  const submitInFlightRef = useRef(false);
  const messageCounterRef = useRef(0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const nextMessageId = () => {
    messageCounterRef.current += 1;
    return `message-${Date.now()}-${messageCounterRef.current}`;
  };

  const updateMessage = (id: string, update: Partial<Message>) => {
    setMessages((previous) =>
      previous.map((message) => (message.id === id ? { ...message, ...update } : message)),
    );
  };

  const applyLaunchResponse = (messageId: string, response: LaunchResponse) => {
    const tone: MessageTone =
      response.status === 'launched'
        ? 'success'
        : response.status === 'not_found' || response.status === 'ambiguous'
          ? 'info'
          : 'error';

    updateMessage(messageId, {
      content: response.message,
      tone,
      candidates: response.status === 'ambiguous' ? response.candidates ?? [] : undefined,
    });
  };

  const showFindResponse = (messageId: string, response: FindResponse) => {
    const tone: MessageTone =
      response.status === 'not_found' || response.status === 'ambiguous' ? 'info' : 'error';

    updateMessage(messageId, {
      content: response.message,
      tone,
      candidates: response.status === 'ambiguous' ? response.candidates ?? [] : undefined,
    });
  };

  const runLaunch = async (messageId: string, application: ApplicationChoice) => {
    try {
      const response = await invokeWithTimeout<LaunchResponse>(
        'launch_application_by_id',
        { id: application.id },
        LAUNCH_TIMEOUT_MS,
      );
      applyLaunchResponse(messageId, response);
    } catch (error) {
      updateMessage(messageId, {
        content:
          error instanceof RequestTimeoutError
            ? `Launching ${application.name} timed out. Please try again.`
            : error instanceof TauriInvokeUnavailableError
              ? `${application.name} was found, but AuraOS couldn't send the launch request. Please try again.`
              : `${application.name} was found, but AuraOS couldn't send the launch request. Please try again.`,
        tone: 'error',
      });
    }
  };

  const startLaunch = async (applicationName: string) => {
    if (launchInProgressRef.current) return;

    launchInProgressRef.current = true;
    setLaunchPending(true);

    const assistantId = nextMessageId();
    const loadingMessage: Message = {
      id: assistantId,
      role: 'assistant',
      content: applicationName
        ? `Finding ${applicationName}...`
        : 'Checking the application name...',
      timestamp: new Date(),
      tone: 'loading',
    };
    setMessages((previous) => [...previous, loadingMessage]);

    try {
      let pingSucceeded = true;
      try {
        const pong = await invokeWithTimeout<string>('ping', {}, Math.min(FIND_TIMEOUT_MS, 5_000));
        if (pong !== 'pong') {
          pingSucceeded = false;
        }
      } catch (error) {
        console.error('[AuraOS] ping failed', { command: 'ping', error });
        pingSucceeded = false;
      }

      if (!pingSucceeded) {
        updateMessage(assistantId, {
          content: "AuraOS couldn't reach the application launcher. Please try again.",
          tone: 'error',
        });
        return;
      }

      let findResponse: FindResponse;
      try {
        findResponse = await invokeWithTimeout<FindResponse>(
          'find_application',
          { name: applicationName },
          FIND_TIMEOUT_MS,
        );
      } catch (error) {
        console.error('[AuraOS] find_application failed', { command: 'find_application', error });

        updateMessage(assistantId, {
          content:
            error instanceof RequestTimeoutError
              ? 'Application discovery timed out. Please try again.'
              : error instanceof TauriInvokeUnavailableError
                ? "AuraOS couldn't reach the application launcher. Please try again."
                : "AuraOS couldn't search for installed applications. Please try again.",
          tone: 'error',
        });
        return;
      }

      if (findResponse.status !== 'found' || !findResponse.application) {
        if (findResponse.status === 'found') {
          updateMessage(assistantId, {
            content: "AuraOS couldn't complete the application search. Please try again.",
            tone: 'error',
          });
        } else {
          showFindResponse(assistantId, findResponse);
        }
        return;
      }

      const application = findResponse.application;
      updateMessage(assistantId, {
        content: findResponse.message || `${application.name} found. Launching...`,
        tone: 'loading',
      });

      await runLaunch(assistantId, application);
    } finally {
      launchInProgressRef.current = false;
      setLaunchPending(false);
    }
  };

  const chooseApplication = async (messageId: string, application: ApplicationChoice) => {
    if (launchInProgressRef.current) return;

    launchInProgressRef.current = true;
    setLaunchPending(true);
    updateMessage(messageId, {
      content: `Launching ${application.name}...`,
      tone: 'loading',
      candidates: undefined,
    });

    try {
      await runLaunch(messageId, application);
    } finally {
      launchInProgressRef.current = false;
      setLaunchPending(false);
    }
  };

  const cancelCandidateLaunch = (messageId: string) => {
    updateMessage(messageId, {
      content: 'Launch cancelled.',
      tone: 'info',
      candidates: undefined,
    });
  };

  // File Operation Handling
  const handleFileCommand = async (command: {
    type: 'organize_files';
    source: 'downloads';
    rules: Array<{ category: 'pdf' | 'image'; destination: 'documents' | 'pictures' }>;
    unmatched_policy: 'leave_untouched';
  }) => {
    const assistantId = nextMessageId();

    const loadingMessage: Message = {
      id: assistantId,
      role: 'assistant',
      content: 'Analyzing your Downloads folder and creating organization plan...',
      timestamp: new Date(),
      tone: 'loading',
    };
    setMessages((previous) => [...previous, loadingMessage]);

    try {
      const plan = await createFileOperationPlan({
        type: 'organize_files',
        source: 'downloads',
        rules: command.rules,
        unmatchedPolicy: command.unmatched_policy,
      });

      updateMessage(assistantId, {
        content: '',
        tone: 'info',
      });

      setPendingFilePlan({ plan, messageId: assistantId, isExecuting: false, originalRules: command.rules });
    } catch (error) {
      updateMessage(assistantId, {
        content: error instanceof Error
          ? `Failed to create file organization plan: ${error.message}`
          : 'Failed to create file organization plan. Please try again.',
        tone: 'error',
      });
    }
  };

  const approveFilePlan = async () => {
    if (!pendingFilePlan) return;

    const { plan, messageId } = pendingFilePlan;

    setPendingFilePlan(prev => prev ? { ...prev, isExecuting: true } : null);
    updateMessage(messageId, {
      content: 'Executing file organization plan...',
      tone: 'loading',
    });

    try {
      const result = await executeFileOperationPlan(plan.plan_id);

      setPendingFilePlan(null);

      const { successful_count, failed_count, skipped_count } = result;
      let message = '';
      let tone: MessageTone = 'success';

      if (failed_count === 0 && skipped_count === 0) {
        message = `Organization completed. ${successful_count} file${successful_count !== 1 ? 's' : ''} moved successfully. ${plan.untouched_files.length} file${plan.untouched_files.length !== 1 ? 's' : ''} left untouched.`;
      } else if (failed_count > 0 && successful_count === 0) {
        message = `Organization failed. ${failed_count} operation${failed_count !== 1 ? 's' : ''} failed. No files were moved.`;
        tone = 'error';
      } else {
        message = `Organization partially completed. ${successful_count} file${successful_count !== 1 ? 's' : ''} moved successfully. ${failed_count} operation${failed_count !== 1 ? 's' : ''} failed. ${plan.untouched_files.length} file${plan.untouched_files.length !== 1 ? 's' : ''} left untouched.`;
        tone = 'info';
      }

      updateMessage(messageId, {
        content: message,
        tone,
      });

      try {
        const { loadActivities, saveActivities, generateId } = await import('../services/activityHistory');
        type ActivityStatus = import('../services/activityHistory').ActivityStatus;
        const activities = loadActivities(userId);
        const now = Date.now();

        const status: ActivityStatus = failed_count === 0 ? 'completed' : 'failed';

        const activity = {
          id: generateId(),
          timestamp: now,
          completedAt: now,
          title: 'File Organization',
          description: `Organized Downloads folder: ${pendingFilePlan.originalRules.map(r => `${r.category} → ${r.destination}`).join(', ')}`,
          status,
          source: 'file_operation' as const,
          sourceDetails: {
            source: 'downloads',
            rules: pendingFilePlan.originalRules,
            planId: plan.plan_id,
            successfulCount: successful_count,
            failedCount: failed_count,
            skippedCount: skipped_count,
            untouchedFiles: plan.untouched_files,
          },
          result: message,
          error: failed_count > 0 ? `${failed_count} operations failed` : undefined,
          durationMs: 0,
        };

        activities.unshift(activity);
        if (activities.length > 1000) {
          activities.length = 1000;
        }
        saveActivities(userId, activities);
      } catch (e) {
        console.warn('Failed to record activity:', e);
      }
    } catch (error) {
      setPendingFilePlan(null);

      updateMessage(messageId, {
        content: error instanceof Error
          ? `Failed to execute file organization: ${error.message}`
          : 'Failed to execute file organization. Please try again.',
        tone: 'error',
      });
    }
  };

  const cancelFilePlan = async () => {
    if (!pendingFilePlan) return;

    const { plan, messageId } = pendingFilePlan;

    try {
      await cancelFileOperationPlan(plan.plan_id);
    } catch (error) {
      console.warn('Failed to cancel plan on backend:', error);
    }

    setPendingFilePlan(null);
    updateMessage(messageId, {
      content: 'File organization cancelled.',
      tone: 'info',
    });
  };

  // ============================================================================
  // Attachment Handling
  // ============================================================================

  const handleFileSelect = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    
    if (pendingAttachments.length + fileArray.length > MAX_ATTACHMENT_COUNT) {
      console.error(`[AuraOS] Maximum ${MAX_ATTACHMENT_COUNT} attachments allowed.`);
      return;
    }

    setIsReadingFile(true);
    try {
      for (const file of fileArray) {
        if (file.size > MAX_ATTACHMENT_SIZE) {
          console.error(`[AuraOS] File "${file.name}" exceeds ${MAX_ATTACHMENT_SIZE / (1024 * 1024)}MB limit.`);
          continue;
        }

        const attachment: Attachment = {
          id: `attach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          kind: isImageMimeType(file.type) ? 'image' : 'document',
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataUrl: '',
          status: 'pending',
        };

        setPendingAttachments(prev => [...prev, attachment]);

        // Read file as data URL using FileReader API
        try {
          const dataUrl = await readFileAsDataUrl(file);

          setPendingAttachments(prev => prev.map(a => 
            a.id === attachment.id 
              ? { ...a, dataUrl, preview: isImageMimeType(a.mimeType) ? dataUrl : undefined, status: 'ready' }
              : a
          ));
        } catch (error) {
          console.error('[AuraOS] Failed to read file:', error);
          setPendingAttachments(prev => prev.map(a => 
            a.id === attachment.id 
              ? { ...a, status: 'error', error: error instanceof Error ? error.message : 'Failed to read file' }
              : a
          ));
        }
      }
    } finally {
      setIsReadingFile(false);
    }
  };

  const readFileAsDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  };

  const removeAttachment = (attachmentId: string) => {
    setPendingAttachments(prev => prev.filter(a => a.id !== attachmentId));
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isComposing || submitInFlightRef.current) return;

    const content = inputValue;
    const launchCommand = parseLaunchCommand(content);
    const fileCommand = parseFileCommand(content);

    if (launchCommand && launchInProgressRef.current) return;
    if (pendingFilePlan) return;

    // Collect attachments to send
    const attachmentsToSend = [...pendingAttachments];
    
    // Set synchronously: two submit events can occur before React re-renders.
    submitInFlightRef.current = true;

    try {
      const deterministicResponse = getDeterministicResponse(content);
      const contextResult = processWithContext(conversationContext, content, deterministicResponse);

      setConversationContext(contextResult.newContext);

      const userMessage: Message = {
        id: nextMessageId(),
        role: 'user',
        content,
        timestamp: new Date(),
        attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
      };
      setMessages((previous) => [...previous, userMessage]);
      setInputValue('');
      setPendingAttachments([]);

      if (fileCommand.success) {
        await handleFileCommand(fileCommand.command);
        return;
      }

      if (contextResult.handled && contextResult.response) {
        const action = contextResult.response.action;
        if (action?.type === 'launch_application' && action.data.applicationName) {
          // startLaunch adds its own status message; avoid a duplicate bubble.
          await startLaunch(action.data.applicationName as string);
          return;
        }

        const assistantMessage: Message = {
          id: nextMessageId(),
          role: 'assistant',
          content: contextResult.response.content,
          timestamp: new Date(),
          tone: contextResult.response.tone,
        };
        setMessages((previous) => [...previous, assistantMessage]);
        return;
      }

      if (launchCommand) {
        for (const applicationName of launchCommand.applicationNames) {
          await startLaunch(applicationName);
        }
        return;
      }

      try {
        const aiResult = await orchestrateWithAI(content, contextResult.newContext, userId, attachmentsToSend);
        setConversationContext(aiResult.newContext);

        if (aiResult.handled) {
          const assistantMessage: Message = {
            id: nextMessageId(),
            role: 'assistant',
            content: aiResult.response.content,
            timestamp: new Date(),
            tone: aiResult.response.tone,
          };
          setMessages((previous) => [...previous, assistantMessage]);
          return;
        }

        // AI not configured or provider unavailable - show helpful message
        const providers = availableProviders;
        if (providers.length > 0) {
          setMessages((previous) => [...previous, {
            id: nextMessageId(),
            role: 'assistant',
            content: "I'm not sure how to help with that yet. Try asking me to launch an application (e.g., 'open calculator'), organize files, check system information, or share an image for me to analyze.",
            timestamp: new Date(),
            tone: 'info',
          }]);
        } else {
          setMessages((previous) => [...previous, {
            id: nextMessageId(),
            role: 'assistant',
            content: "I'm not sure how to help with that yet. To use AI chat, configure a provider in Settings → AI & Models. You can still ask me to launch apps, organize files, or check system info.",
            timestamp: new Date(),
            tone: 'info',
          }]);
        }
      } catch (error) {
        console.error('[AuraOS] AI orchestration failed', error);
        setMessages((previous) => [...previous, {
          id: nextMessageId(),
          role: 'assistant',
          content: "AuraOS couldn't complete that request. Please try again.",
          timestamp: new Date(),
          tone: 'error',
        }]);
        return;
      }
    } finally {
      submitInFlightRef.current = false;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !isComposing) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const welcomeMessage = useMemo(() => ({
    id: 'welcome',
    role: 'assistant' as const,
    content: "Hello! I'm your AuraOS assistant. How can I help you today?",
    timestamp: new Date(),
    tone: 'info' as MessageTone,
  }), []);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
      <header className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-1.5">
            <MessageSquare className="w-5 h-5 text-[#496957]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-[#2e4037]">AuraOS Assistant</h2>
            <p className="text-[11px] text-[#829087]">Ready to help • Local-first</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Tooltip content="New conversation" position="top">
            <button
              onClick={handleNewConversation}
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors flex items-center justify-center"
              aria-label="New conversation"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip content="Sessions" position="top">
            <button
              onClick={() => navigate('sessions')}
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors flex items-center justify-center"
              aria-label="View all sessions"
            >
              <History className="w-5 h-5" aria-hidden="true" />
            </button>
          </Tooltip>
          <DisabledBtn aria-label="More options" title="Chat options will be available in Phase 3">
            <MoreVertical className="w-5 h-5" aria-hidden="true" />
          </DisabledBtn>
        </div>
      </header>

      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef] overflow-hidden">
        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="flex flex-col items-center max-w-[800px] w-full mx-auto px-4 py-6 space-y-5 min-h-0">
            {isWelcomeMounted && (
              <WelcomeMessage message={welcomeMessage} />
            )}
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                launchPending={launchPending}
                onChooseApplication={chooseApplication}
                onCancelCandidates={cancelCandidateLaunch}
                pendingFilePlan={pendingFilePlan}
                onApproveFilePlan={approveFilePlan}
                onCancelFilePlan={cancelFilePlan}
              />
            ))}
            <div ref={messagesEndRef} />
          </div>
        </div>

        <ChatForm
          inputValue={inputValue}
          isComposing={isComposing}
          inputRef={inputRef}
          onInputChange={setInputValue}
          onCompositionChange={setIsComposing}
          handleSubmit={handleSubmit}
          handleKeyDown={handleKeyDown}
          selectedProvider={selectedProvider}
          availableProviders={availableProviders}
          setSelectedProviderState={setSelectedProviderState}
          setProviderMenuOpen={setProviderMenuOpen}
          providerMenuOpen={providerMenuOpen}
          pendingAttachments={pendingAttachments}
          isReadingFile={isReadingFile}
          removePendingAttachment={removeAttachment}
          handleFileSelect={handleFileSelect}
          formatFileSize={formatFileSize}
        />
      </div>
    </div>
  );
}

function ChatForm({
  inputValue,
  isComposing,
  inputRef,
  onInputChange,
  onCompositionChange,
  handleSubmit,
  handleKeyDown,
  selectedProvider,
  availableProviders,
  setSelectedProviderState,
  setProviderMenuOpen,
  providerMenuOpen,
  pendingAttachments,
  isReadingFile,
  removePendingAttachment,
  handleFileSelect,
  formatFileSize,
}: {
  inputValue: string;
  isComposing: boolean;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  onInputChange: (value: string) => void;
  onCompositionChange: (composing: boolean) => void;
  handleSubmit: (e: React.FormEvent) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  selectedProvider: SelectedProvider | null;
  availableProviders: Array<{
    providerId: string;
    providerName: string;
    isCloud: boolean;
    models: Array<{ id: string; name: string; isRecommended?: boolean }>;
  }>;
  setSelectedProviderState: React.Dispatch<React.SetStateAction<SelectedProvider | null>>;
  setProviderMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  providerMenuOpen: boolean;
  pendingAttachments: Attachment[];
  isReadingFile: boolean;
  removePendingAttachment: (id: string) => void;
  handleFileSelect: (files: FileList | File[]) => void;
  formatFileSize: (bytes: number) => string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const handleProviderSelect = (providerId: string, modelId: string) => {
    availableProviders.find(p => p.providerId === providerId); // Validate provider exists
    const newSelection = { providerId, modelId };
    setSelectedProviderState(newSelection);
    localStorage.setItem('auraos-selected-provider', JSON.stringify(newSelection));
    setProviderMenuOpen(false);
  };

  const handleAttachmentClick = () => {
    fileInputRef.current?.click();
  };

  const renderProviderMenu = () => {
    if (!providerMenuOpen) return null;
    
    return (
      <div className="absolute bottom-full left-0 right-0 mb-1 z-10 bg-white border border-[#d7dfd6] rounded-xl shadow-xl overflow-hidden">
        {availableProviders.length === 0 ? (
          <div className="p-4 text-center text-[#7d8d82] text-sm">
            No AI providers configured. <br />
            <span className="text-[#496957] underline">Open Settings → AI & Models</span> to add one.
          </div>
        ) : (
          <>
            {availableProviders.map(provider => (
              <div key={provider.providerId} className="border-t border-[#e8ebe5] first:border-t-0">
                <div className="px-3 py-2 bg-[#f5f6f2] flex items-center gap-2 text-xs font-medium text-[#7d8d82] uppercase tracking-wider">
                  {provider.isCloud ? <Cloud className="w-3 h-3" /> : <Brain className="w-3 h-3" />}
                  {provider.providerName} {provider.isCloud && '(Cloud)'}
                </div>
                <div className="p-2 space-y-1 max-h-60 overflow-y-auto">
                  {provider.models.map(model => (
                    <button
                      key={`${provider.providerId}-${model.id}`}
                      type="button"
                      onClick={() => handleProviderSelect(provider.providerId, model.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                        selectedProvider?.providerId === provider.providerId && selectedProvider?.modelId === model.id
                          ? 'bg-[#496957]/10 text-[#496957]'
                          : 'text-[#2e4037] hover:bg-[#e8ebe5]'
                      }`}
                    >
                      <span className="truncate flex-1">{model.name}</span>
                      {model.isRecommended && (
                        <span className="text-[10px] px-1.5 py-0.5 bg-[#496957]/10 text-[#496957] rounded">Recommended</span>
                      )}
                      {selectedProvider?.providerId === provider.providerId && selectedProvider?.modelId === model.id && (
                        <Check className="w-4 h-4 text-[#496957] flex-shrink-0 ml-2" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="flex-shrink-0 py-4 px-4 bg-transparent border-t border-[#d7dfd6]">
      <div className="relative flex items-end gap-2 max-w-[800px] mx-auto w-full">
        <div className="bg-white rounded-2xl border border-[#d7dfd6] p-3 shadow-xl w-full">
          <div className="flex items-center justify-between gap-2 border-b border-[#e8ebe5] pb-2 mb-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => setProviderMenuOpen(!providerMenuOpen)}
                className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                  selectedProvider
                    ? 'bg-[#496957]/10 text-[#496957] border border-[#496957]/30'
                    : 'text-[#7d8d82] hover:bg-[#e8ebe5] border border-transparent'
                }`}
                aria-label="Select AI model"
                aria-expanded={providerMenuOpen}
                aria-haspopup="listbox"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="truncate max-w-[160px]">
                  {selectedProvider
                    ? `${availableProviders.find(p => p.providerId === selectedProvider.providerId)?.providerName || selectedProvider.providerId}: ${availableProviders.find(p => p.providerId === selectedProvider.providerId)?.models.find(m => m.id === selectedProvider.modelId)?.name || selectedProvider.modelId}`
                    : 'Select model'}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${providerMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {renderProviderMenu()}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleAttachmentClick}
                className={`p-1.5 rounded-lg transition-colors ${
                  pendingAttachments.length > 0
                    ? 'bg-[#496957]/10 text-[#496957] border border-[#496957]/30'
                    : 'text-[#7d8d82] hover:bg-[#e8ebe5] border border-transparent'
                }`}
                aria-label="Attach files"
              >
                <Paperclip className="w-4 h-4" aria-hidden="true" />
                {pendingAttachments.length > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#b45454] border-2 border-white"></span>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.pdf,.docx,.txt,.md,.csv,.json,.py,.rs,.ts,.tsx,.js,.jsx,.html,.css,.toml,.yaml,.yml,.log"
                onChange={(e) => {
                  if (e.target.files) {
                    handleFileSelect(e.target.files);
                    e.target.value = '';
                  }
                }}
                className="hidden"
                aria-label="File attachment"
              />
              <button
                type="button"
                onClick={() => setProviderMenuOpen(!providerMenuOpen)}
                className="p-1.5 rounded-lg text-[#7d8d82] hover:bg-[#e8ebe5]"
                aria-label="Image attachments"
                disabled
              >
                <ImageIcon className="w-4 h-4" aria-hidden="true" />
              </button>
              <DisabledBtn
                title="Voice input will be available in a future release"
                className="p-1.5 rounded-lg text-[#7d8d82]"
              >
                <Mic className="w-4 h-4" aria-hidden="true" />
              </DisabledBtn>
            </div>
          </div>

          {/* Attachment chips */}
          {pendingAttachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border ${
                    att.kind === 'image'
                      ? 'bg-[#496957]/10 border-[#496957]/30 text-[#496957]'
                      : 'bg-[#e8ebe5] border-[#d7dfd6] text-[#7d8d82]'
                  }`}
                >
                  {att.kind === 'image' ? (
                    <ImageIcon className="w-3 h-3 text-[#496957] flex-shrink-0" aria-hidden="true" />
                  ) : (
                    <FileText className="w-3 h-3 text-[#7d8d82] flex-shrink-0" aria-hidden="true" />
                  )}
                  <span className="text-[10px] truncate max-w-[120px]" title={att.name}>
                    {att.name}
                  </span>
                  <span className="text-[9px] opacity-60">{formatFileSize(att.size)}</span>
                  <button
                    type="button"
                    onClick={() => removePendingAttachment(att.id)}
                    className="p-1 text-[#b45454] hover:bg-[#b45454]/10 rounded hover:text-white transition-colors"
                    aria-label={`Remove ${att.name}`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
              {isReadingFile && (
                <div className="flex items-center gap-2 px-2.5 py-1.5 bg-[#e8ebe5] border border-[#d7dfd6] rounded-lg">
                  <Loader2 className="w-3 h-3 animate-spin text-[#496957]" aria-hidden="true" />
                  <span className="text-[10px] text-[#7d8d82]">Reading attachment...</span>
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-1 max-w-full">
            <textarea
              ref={inputRef}
              value={inputValue}
              onChange={(e) => onInputChange(e.target.value)}
              onCompositionStart={() => onCompositionChange(true)}
              onCompositionEnd={(e) => {
                onCompositionChange(false);
                onInputChange(e.currentTarget.value);
              }}
              onKeyDown={handleKeyDown}
              className="w-full bg-transparent resize-none border-none outline-none text-[#2e4037] placeholder-[#7d8d82] text-base py-2 pr-14 font-sans text-sm leading-relaxed min-h-[24px] max-h-48"
              placeholder={pendingAttachments.length > 0 ? 'Add a message about your attachment...' : 'Ask AuraOS anything...'}
              rows={1}
              aria-label="Message input"
            />
            <button type="submit" className="p-2 rounded-lg bg-[#496957] text-white hover:bg-[#3d5a4b] transition-colors disabled:opacity-50" disabled={!inputValue.trim() || isComposing} aria-label="Send message">
              <Send className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}

function WelcomeMessage({ message }: { message: Message }) {
  return (
    <div className="w-full max-w-[800px] flex flex-col items-center gap-4 py-8">
      <div className="w-12 h-12 rounded-full bg-[#496957]/10 flex items-center justify-center flex-shrink-0">
        <MessageSquare className="w-6 h-6 text-[#496957]" aria-hidden="true" />
      </div>
      <div className="text-center max-w-xl">
        <h3 className="text-lg font-semibold text-[#2e4037] mb-2">Welcome to AuraOS</h3>
        <p className="text-[#7d8d82] text-base leading-relaxed">{message.content}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#829082] opacity-70">
        <span>Try asking me to:</span>
        <span className="bg-[#e8ebe5] px-2 py-0.5 rounded text-[#496957] font-mono">"open calculator"</span>
        <span className="bg-[#e8ebe5] px-2 py-0.5 rounded text-[#496957] font-mono">"organize downloads"</span>
        <span className="bg-[#e8ebe5] px-2 py-0.5 rounded text-[#496957] font-mono">"what's my cpu usage"</span>
      </div>
    </div>
  );
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

function MessageBubble({
  message,
  launchPending,
  onChooseApplication,
  onCancelCandidates,
  pendingFilePlan,
  onApproveFilePlan,
  onCancelFilePlan,
}: {
  message: Message;
  launchPending: boolean;
  onChooseApplication: (messageId: string, application: ApplicationChoice) => void;
  onCancelCandidates?: (messageId: string) => void;
  pendingFilePlan: { plan: FileOperationPlan; messageId: string; isExecuting: boolean } | null;
  onApproveFilePlan: () => void;
  onCancelFilePlan: () => void;
}) {
  const isUser = message.role === 'user';
  const tone = message.tone;
  const hasStatus = !isUser && tone !== undefined;

  const isPendingFilePlan = pendingFilePlan && pendingFilePlan.messageId === message.id;

  const bubbleClassName = isUser
    ? 'bg-[#496957] text-white rounded-2xl rounded-tr-md'
    : 'bg-white text-[#2e4037] border rounded-2xl rounded-tl-md shadow-sm ' +
      (tone === 'success'
        ? 'border-[#496957]/40'
        : tone === 'error'
          ? 'border-[#b45454]/40'
          : 'border-[#d7dfd6]');

  return (
    <div className={`w-full flex gap-3 ${isUser ? 'flex-row-reverse' : ''} max-w-[720px] ${isUser ? 'ml-auto' : 'mr-auto'}`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-full bg-[#496957]/10 flex items-center justify-center flex-shrink-0 mt-0.5 self-start">
          <MessageSquare className="w-4 h-4 text-[#496957]" aria-hidden="true" />
        </div>
      )}
      <div className={`flex-1 min-w-0 ${isUser ? 'text-right' : ''}`}>
        <div
          className={`inline-block max-w-full px-4 py-3 rounded-2xl text-sm leading-relaxed ${bubbleClassName}`}
        >
          <div
            role={hasStatus ? 'status' : undefined}
            aria-live={hasStatus ? 'polite' : undefined}
            aria-atomic={hasStatus ? 'true' : undefined}
            className="flex items-start gap-2"
          >
            {hasStatus && <MessageToneIcon tone={tone} />}
            <span className="whitespace-pre-wrap break-words">{message.content}</span>
          </div>

          {message.attachments && message.attachments.length > 0 && (
            <div className="mt-3 border-t border-[#d7dfd6] pt-3 animate-fade-in">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-[10px] uppercase tracking-wide text-[#7d8d82]">
                  {message.attachments.length === 1 ? 'Attachment' : 'Attachments'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {message.attachments.map((att) => (
                  <div
                    key={att.id}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border ${
                      att.kind === 'image'
                        ? 'bg-[#496957]/10 border-[#496957]/30 text-[#496957]'
                        : 'bg-[#e8ebe5] border-[#d7dfd6] text-[#7d8d82]'
                    }`}
                  >
                    {att.kind === 'image' && att.preview ? (
                      <img
                        src={att.preview}
                        alt={att.name}
                        className="w-8 h-8 rounded-md object-cover flex-shrink-0 border border-white"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-md bg-[#496957]/20 flex items-center justify-center flex-shrink-0 border border-white">
                        <FileText className="w-4 h-4 text-[#496957]" aria-hidden="true" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <span className="text-[10px] truncate block">{att.name}</span>
                      <span className="text-[9px] text-[#7d8d82]">{formatFileSize(att.size)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!isUser && message.candidates && message.candidates.length > 0 && (
            <div className="mt-3 border-t border-[#d7dfd6] pt-3">
              <p className="text-[10px] uppercase tracking-wide text-[#7d8d82] mb-2">
                Matching applications
              </p>
              <div className="flex flex-col gap-2" role="group" aria-label="Matching applications">
                {message.candidates.map((candidate) => (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={() => onChooseApplication(message.id, candidate)}
                    disabled={launchPending}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#d7dfd6] bg-[#f5f6f2] px-3 py-2 text-left text-[12px] font-medium text-[#2e4037] transition-colors hover:border-[#496957]/50 hover:bg-[#496957]/5 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
                  >
                    <span className="truncate">{candidate.name}</span>
                    <Play className="w-3.5 h-3.5 flex-shrink-0 text-[#496957]" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onCancelCandidates?.(message.id)}
                  className="mt-2 text-[11px] font-medium text-[#7d8d82] underline underline-offset-2 hover:text-[#b45454] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 rounded"
                >
                  No, cancel
                </button>
              </div>
            </div>
          )}

          {isPendingFilePlan && !isUser && (
            <div className="mt-3 border-t border-[#d7dfd6] pt-3 animate-fade-in">
              <div className="flex items-center gap-2 mb-3">
                <FolderOpen className="w-4 h-4 text-[#496957] flex-shrink-0" aria-hidden="true" />
                <span className="text-sm font-semibold text-[#2e4037]">Proposed file changes</span>
              </div>

              {pendingFilePlan.plan.operations.length > 0 && (
                <div className="space-y-2 mb-3">
                  <p className="text-[10px] uppercase tracking-wide text-[#7d8d82] mb-2">
                    Move ({pendingFilePlan.plan.operations.length})
                  </p>
                  <div className="max-h-48 overflow-y-auto space-y-1.5">
                    {pendingFilePlan.plan.operations.map((operation: PlannedFileOperation) => (
                      <div key={operation.operation_id} className="flex items-center gap-2 text-sm text-[#2e4037] bg-[#f5f6f2] rounded-lg p-2">
                        {operation.file_name.toLowerCase().endsWith('.pdf') ? (
                          <FileText className="w-4 h-4 text-[#496957] flex-shrink-0" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#496957] flex-shrink-0" aria-hidden="true" />
                        )}
                        <div className="flex-1 min-w-0 flex flex-col">
                          <span className="truncate font-medium">{operation.file_name}</span>
                          <span className="text-[10px] text-[#7d8d82] flex items-center gap-1">
                            <span className="bg-[#e8ebe5] px-1.5 py-0.5 rounded text-xs">
                            {operation.file_name.toLowerCase().endsWith('.pdf') ? 'documents' : 'pictures'}
                            </span>
                            <span className="text-[#496957]">→</span>
                            <span className="bg-[#e8ebe5] px-1.5 py-0.5 rounded text-xs">
                            {operation.file_name.toLowerCase().endsWith('.pdf') ? 'documents' : 'pictures'}
                            </span>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {pendingFilePlan.plan.untouched_files.length > 0 && (
                <div className="mb-3">
                  <p className="text-[10px] uppercase tracking-wide text-[#7d8d82] mb-2">
                    Leave untouched ({pendingFilePlan.plan.untouched_files.length})
                  </p>
                  <div className="max-h-32 overflow-y-auto space-y-1">
                    {pendingFilePlan.plan.untouched_files.slice(0, 10).map((file, index) => (
                      <div key={index} className="flex items-center gap-2 text-sm text-[#7d8d82] bg-[#f5f6f2] rounded-lg p-2">
                        <span className="w-4 h-4 flex-shrink-0" aria-hidden="true">📄</span>
                        <span className="truncate">{file}</span>
                      </div>
                    ))}
                    {pendingFilePlan.plan.untouched_files.length > 10 && (
                      <div className="text-[10px] text-[#7d8d82] italic">
                        ... and {pendingFilePlan.plan.untouched_files.length - 10} more
                      </div>
                    )}
                  </div>
                </div>
              )}

              {pendingFilePlan.plan.warnings.length > 0 && (
                <div className="mb-3 p-2 bg-[#fff8e8] border border-[#e8d5a8] rounded-lg">
                  <p className="text-[10px] uppercase tracking-wide text-[#8a7a4a] mb-1">Warnings</p>
                  <ul className="text-sm text-[#8a7a4a] space-y-1 ml-4 list-disc">
                    {pendingFilePlan.plan.warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#d7dfd6]">
                <button
                  type="button"
                  onClick={onCancelFilePlan}
                  disabled={pendingFilePlan.isExecuting}
                  className="px-3 py-1.5 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] hover:border-[#b45454]/50 hover:text-[#b45454] transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b45454]/60"
                >
                  <X className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onApproveFilePlan}
                  disabled={pendingFilePlan.isExecuting}
                  className="px-3 py-1.5 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60"
                >
                  {pendingFilePlan.isExecuting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 inline mr-1 animate-spin" aria-hidden="true" />
                      Organizing...
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                      Approve & Organize
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
        <div className={`flex items-center gap-1.5 mt-1.5 text-[10px] text-[#7d8d82] ${isUser ? 'justify-end' : 'justify-start'}`}>
          <span>{message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          {isUser && (
            <span className="flex items-center gap-1 text-[#496957]">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6L7 17M17 6l-5 11" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function MessageToneIcon({ tone }: { tone: MessageTone }) {
  const className = 'w-4 h-4 flex-shrink-0 mt-0.5';

  switch (tone) {
    case 'loading':
      return <Loader2 className={`${className} animate-spin text-[#496957]`} aria-hidden="true" />;
    case 'success':
      return <CheckCircle2 className={`${className} text-[#496957]`} aria-hidden="true" />;
    case 'error':
      return <AlertCircle className={`${className} text-[#b45454]`} aria-hidden="true" />;
    case 'info':
      return <Info className={`${className} text-[#7d8d82]`} aria-hidden="true" />;
  }
}
