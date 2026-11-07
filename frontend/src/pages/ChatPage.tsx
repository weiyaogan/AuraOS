import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Image,
  Info,
  Loader2,
  MessageSquare,
  Mic,
  MoreVertical,
  Paperclip,
  Play,
  Send,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Tooltip, DisabledButton as DisabledBtn } from '../components/Tooltip';
import { getDeterministicResponse } from '../services/deterministicResponses';
import {
  ConversationContext,
  createContext,
  processWithContext,
  createLaunchPendingAction,
} from '../services/conversationContext';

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
}

const FIND_TIMEOUT_MS = 12_000;
const LAUNCH_TIMEOUT_MS = 8_000;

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

const LAUNCH_COMMAND_PATTERN = /^\s*([a-z][a-z]*)\b([\s\S]*)$/i;

const LAUNCH_COMMAND_ALIASES: Record<string, string> = {
  open: 'open',
  launch: 'launch',
  start: 'start',
  run: 'run',
  execute: 'execute',
  opn: 'open',
  launc: 'launch',
  strt: 'start',
  runn: 'run',
  exect: 'execute',
};

interface ParsedLaunchCommand {
  command: string;
  applicationNames: string[];
}

function trimApplicationName(value: string): string {
  return value
    .replace(/^[\s"'“”‘’.,!?;:()[\]{}]+/, '')
    .replace(/[\s"'“”‘’.,!?;:()[\]{}]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseLaunchCommand(input: string): ParsedLaunchCommand | null {
  const match = input.match(LAUNCH_COMMAND_PATTERN);
  if (!match) return null;

  const command = LAUNCH_COMMAND_ALIASES[match[1].toLowerCase()];
  if (!command) return null;

  const rest = (match[2] ?? '').trim();
  const rawNames = rest
    .split(/\s*(?:,|&|\band\b)\s*/i)
    .map((name) => trimApplicationName(name))
    .filter((name) => name.length > 0);

  const applicationNames: string[] = [];
  for (const rawName of rawNames) {
    const words = rawName.split(/\s+/).filter((word) => word.length > 0);
    const dedupedWords: string[] = [];
    for (const word of words) {
      const previous = dedupedWords[dedupedWords.length - 1];
      if (previous && previous.toLowerCase() === word.toLowerCase()) continue;
      dedupedWords.push(word);
    }
    const applicationName = dedupedWords.join(' ');
    if (
      applicationName &&
      !applicationNames.some(
        (name) => name.toLowerCase() === applicationName.toLowerCase(),
      )
    ) {
      applicationNames.push(applicationName);
    }
  }

  if (applicationNames.length === 0) return null;

  return { command, applicationNames };
}

export function ChatPage() {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [inputValue, setInputValue] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const [launchPending, setLaunchPending] = useState(false);
  const [conversationContext, setConversationContext] = useState<ConversationContext>(() => createContext());
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launchInProgressRef = useRef(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isComposing) return;

    const content = inputValue;
    const launchCommand = parseLaunchCommand(content);

    // Ignore rapid repeat commands while a launch request is still running.
    if (launchCommand && launchInProgressRef.current) return;

    // Process with conversation context
    const deterministicResponse = getDeterministicResponse(content);
    const result = processWithContext(conversationContext, content, deterministicResponse);

    // Update context
    setConversationContext(result.newContext);

    // Add user message to UI
    const userMessage: Message = {
      id: nextMessageId(),
      role: 'user',
      content,
      timestamp: new Date(),
    };
    setMessages((previous) => [...previous, userMessage]);
    setInputValue('');

    if (result.handled && result.response) {
      // Add assistant response to UI
      const assistantId = nextMessageId();
      const assistantMessage: Message = {
        id: assistantId,
        role: 'assistant',
        content: result.response.content,
        timestamp: new Date(),
        tone: result.response.tone,
      };
      setMessages((previous) => [...previous, assistantMessage]);

      // If there's a pending action from the response, execute it
      if (result.response.action) {
        const action = result.response.action;
        if (action.type === 'launch_application' && action.data.applicationName) {
          await startLaunch(action.data.applicationName as string);
        }
        // Other action types can be handled here in the future
      }
      return;
    }

    // If no context follow-up handled, check for launch commands
    if (launchCommand) {
      for (const applicationName of launchCommand.applicationNames) {
        // For launches, ask for confirmation first
        const pendingAction = createLaunchPendingAction(applicationName);

        // Show confirmation message
        const assistantId = nextMessageId();
        const confirmMessage: Message = {
          id: assistantId,
          role: 'assistant',
          content: `Found **${applicationName}**. Launch it?`,
          timestamp: new Date(),
          tone: 'info',
        };
        setMessages((previous) => [...previous, confirmMessage]);

        // Update context with pending launch
        setConversationContext(prev => {
          const withPending = { ...prev };
          withPending.pendingAction = pendingAction;
          withPending.updatedAt = Date.now();
          return withPending;
        });
      }
      return;
    }
    // Unknown messages are currently not handled - could be extended for AI in future
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !isComposing) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleCompositionStart = () => setIsComposing(true);
  const handleCompositionEnd = (e: React.CompositionEvent<HTMLTextAreaElement>) => {
    setIsComposing(false);
    setInputValue(e.currentTarget.value);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
      {/* Chat Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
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
            <DisabledBtn aria-label="More options" title="Chat options will be available in Phase 3">
              <MoreVertical className="w-5 h-5" aria-hidden="true" />
            </DisabledBtn>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-[17px_16px] space-y-5 min-h-0">
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              launchPending={launchPending}
              onChooseApplication={chooseApplication}
              onCancelCandidates={cancelCandidateLaunch}
            />
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <form onSubmit={handleSubmit} className="flex-shrink-0 py-[17px] px-0 bg-transparent border-t border-[#d7dfd6]">
          <div className="relative flex items-end gap-2 mx-4 mt-4">
            <div className="bg-white rounded-2xl border border-[#d7dfd6] p-4 shadow-xl w-full">
              <Tooltip content="Model selection will be available in Phase 3" position="top">
                <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg px-3 py-1.5 flex-shrink-0 opacity-50 cursor-not-allowed" tabIndex={0} role="button" aria-disabled="true" aria-label="Model selection">
                  <MessageSquare className="w-4 h-4 text-[#496957]" aria-hidden="true" />
                  <span className="text-sm font-medium text-[#2e4037]">Auto</span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#7d8d82] ml-1" aria-hidden="true" />
                </div>
              </Tooltip>

              <div className="flex-1 relative">
                <textarea
                  ref={inputRef}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onCompositionStart={handleCompositionStart}
                  onCompositionEnd={handleCompositionEnd}
                  className="w-full bg-transparent resize-none border-none outline-none text-[#2e4037] placeholder-[#7d8d82] text-base py-2 pr-16 font-sans text-sm leading-relaxed min-h-[24px] max-h-48"
                  placeholder="Ask AuraOS anything..."
                  rows={1}
                  aria-label="Message input"
                />
              </div>

              <div className="flex items-center gap-1">
                <DisabledBtn aria-label="Attach file" title="File attachment will be available in Phase 3">
                  <Paperclip className="w-5 h-5" aria-hidden="true" />
                </DisabledBtn>
                <DisabledBtn aria-label="Add image" title="Image attachment will be available in Phase 3">
                  <Image className="w-5 h-5" aria-hidden="true" />
                </DisabledBtn>
                <DisabledBtn aria-label="Voice input" title="Voice input will be available in Phase 3">
                  <Mic className="w-5 h-5" aria-hidden="true" />
                </DisabledBtn>
                <button type="submit" className="p-2 rounded-lg bg-[#496957] text-white hover:bg-[#3d5a4b] transition-colors disabled:opacity-50" disabled={!inputValue.trim() || isComposing} aria-label="Send message">
                  <Send className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
  );
}

const initialMessages: Message[] = [
  {
    id: '1',
    role: 'assistant',
    content: "Hello! I'm your AuraOS assistant. How can I help you today?",
    timestamp: new Date(Date.now() - 300000),
  },
];

function MessageBubble({
  message,
  launchPending,
  onChooseApplication,
  onCancelCandidates,
}: {
  message: Message;
  launchPending: boolean;
  onChooseApplication: (messageId: string, application: ApplicationChoice) => void;
  onCancelCandidates?: (messageId: string) => void;
}) {
  const isUser = message.role === 'user';
  const tone = message.tone;
  const hasStatus = !isUser && tone !== undefined;

  const bubbleClassName = isUser
    ? 'bg-[#496957] text-white rounded-tr-sm'
    : `bg-white text-[#2e4037] border rounded-tl-sm shadow-sm ${
        tone === 'success'
          ? 'border-[#496957]/40'
          : tone === 'error'
            ? 'border-[#b45454]/40'
            : 'border-[#d7dfd6]'
      }`;

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0 mt-1">
          <MessageSquare className="w-4 h-4 text-[#496957]" aria-hidden="true" />
        </div>
      )}
      <div className={`flex-1 max-w-[75%] ${isUser ? 'text-right' : ''}`}>
        <div
          className={`inline-block max-w-full px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${bubbleClassName}`}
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
              </div>
              <button
                type="button"
                onClick={() => onCancelCandidates?.(message.id)}
                className="mt-2 text-[11px] font-medium text-[#7d8d82] underline underline-offset-2 hover:text-[#b45454] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 rounded"
              >
                No, cancel
              </button>
            </div>
          )}
        </div>
        <div className={`flex items-center gap-1.5 mt-1.5 text-[10px] text-[#7d8d82] ${isUser ? 'justify-end' : ''}`}>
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
