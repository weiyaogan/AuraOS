import { PageTransition } from '../components/PageTransition';
import { Send, Mic, Paperclip, Image, Sparkles, MoreVertical, ChevronDown } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { Tooltip, DisabledButton as DisabledBtn } from '../components/Tooltip';

export function ChatPage() {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [inputValue, setInputValue] = useState('');
  const [isComposing, setIsComposing] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isComposing) return;
    
    const newMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: inputValue,
      timestamp: new Date(),
    };
    
    setMessages(prev => [...prev, newMessage]);
    setInputValue('');
    
    // Simulate AI response (visual only - Phase 3)
    setTimeout(() => {
      const aiResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: "This is a visual demo. Message sending will be implemented in Phase 3.",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, aiResponse]);
    }, 500);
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
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Chat Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-auto">
              <Sparkles className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">AuraOS Assistant</h2>
              <p className="text-[11px] text-[#829087]">Ready to help • Local-first</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip content="Chat options will be available in Phase 3" position="top">
              <DisabledBtn aria-label="More options" title="Chat options will be available in Phase 3">
                <MoreVertical className="w-5 h-5" aria-hidden="true" />
              </DisabledBtn>
            </Tooltip>
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto p-[17px_16px] space-y-5 min-h-0">
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <form onSubmit={handleSubmit} className="flex-shrink-0 p-[17px_16px] bg-white border-t border-[#d7dfd6]">
          <div className="relative flex items-end gap-2 max-w-4xl mx-auto">
            <div className="bg-white rounded-2xl border border-[#d7dfd6] p-3 shadow-lg">
            <Tooltip content="Model selection will be available in Phase 3" position="top">
              <div className="flex items-center gap-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg px-3 py-1.5 flex-shrink-0 opacity-50 cursor-not-allowed">
                <Sparkles className="w-4 h-4 text-[#496957]" aria-hidden="true" />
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
              <Tooltip content="File attachment will be available in Phase 3" position="top">
                <DisabledBtn aria-label="Attach file" title="File attachment will be available in Phase 3">
                  <Paperclip className="w-5 h-5" aria-hidden="true" />
                </DisabledBtn>
              </Tooltip>
              <Tooltip content="Image attachment will be available in Phase 3" position="top">
                <DisabledBtn aria-label="Add image" title="Image attachment will be available in Phase 3">
                  <Image className="w-5 h-5" aria-hidden="true" />
                </DisabledBtn>
              </Tooltip>
              <Tooltip content="Voice input will be available in Phase 3" position="top">
                <DisabledBtn aria-label="Voice input" title="Voice input will be available in Phase 3">
                  <Mic className="w-5 h-5" aria-hidden="true" />
                </DisabledBtn>
              </Tooltip>
              <button type="submit" className="p-2 rounded-lg bg-[#496957] text-white hover:bg-[#3d5a4b] transition-colors disabled:opacity-50" disabled={!inputValue.trim() || isComposing} aria-label="Send message">
                <Send className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
          </div>
          
          {/* Privacy indicators only - no shortcuts */}
          <div className="mt-3 flex items-center justify-end gap-3 text-xs">
            <span className="flex items-center gap-1.5 px-2 py-1 bg-[#496957]/10 border border-[#496957]/20 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#496957]" aria-hidden="true" />
              <span className="text-[#496957] font-medium">Local-first</span>
            </span>
            <span className="flex items-center gap-1.5 px-2 py-1 bg-[#e0dfa0]/20 border border-[#e0dfa0]/30 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#e0dfa0]" aria-hidden="true" />
              <span className="text-[#bdbd5f] font-medium">Private</span>
            </span>
          </div>
        </form>
      </div>
    </PageTransition>
  );
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const initialMessages: Message[] = [
  {
    id: '1',
    role: 'assistant',
    content: "Hello! I'm your AuraOS assistant. How can I help you today?",
    timestamp: new Date(Date.now() - 300000),
  },
];

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user';
  
  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      {!isUser && (
        <div className="w-8 h-8 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0 mt-1">
          <Sparkles className="w-4 h-4 text-[#496957]" aria-hidden="true" />
        </div>
      )}
      <div className={`flex-1 max-w-[75%] ${isUser ? 'text-right' : ''}`}>
        <div
          className={`inline-block px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
            isUser
              ? 'bg-[#496957] text-white rounded-tr-sm'
              : 'bg-white text-[#2e4037] border border-[#d7dfd6] rounded-tl-sm shadow-sm'
          }`}
        >
          {message.content}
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
      {isUser && (
        <div className="w-8 h-8 rounded-full bg-[#e0dfa0]/30 flex items-center justify-center flex-shrink-0 mt-1">
          <span className="text-[11px] font-semibold text-[#bdbd5f]">U</span>
        </div>
      )}
    </div>
  );
}