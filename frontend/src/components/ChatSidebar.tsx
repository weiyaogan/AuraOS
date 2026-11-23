import {
  Search,
  Trash2,
  Edit2,
  ChevronDown,
  ChevronRight,
  X,
} from 'lucide-react';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ConversationSummary,
} from '../services/chat';
import { Tooltip } from './Tooltip';

interface ChatSidebarProps {
  isCollapsed?: boolean;
  activeConversationId: string | null;
  conversations: ConversationSummary[];
  onConversationSelect: (conversationId: string) => void;
  onNewConversation: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

function ConversationItem({
  conversation,
  isActive,
  isRenaming,
  isDeleting,
  renameValue,
  renameInputRef,
  onSelect,
  onRenameStart,
  onDeleteConfirm,
}: {
  conversation: ConversationSummary;
  isActive: boolean;
  isRenaming: boolean;
  isDeleting: boolean;
  renameValue: string;
  renameInputRef: React.RefObject<HTMLInputElement>;
  onSelect: (id: string) => void;
  onRenameStart: (conversation: ConversationSummary) => void;
  onDeleteConfirm: (id: string) => void;
}) {
  if (isRenaming) {
    return (
      <div className="flex-1 flex items-center gap-2 min-w-0">
        <input
          ref={renameInputRef}
          type="text"
          value={renameValue}
          onChange={() => { /* handled by parent */ }}
          onKeyDown={() => { /* handled by parent */ }}
          onBlur={() => { /* handled by parent */ }}
          className="flex-1 px-2 py-1 bg-white border border-[#496957] rounded text-sm text-[#2e4037] focus:outline-none focus:ring-1 focus:ring-[#496957]"
          autoFocus
        />
        <button
          onClick={() => { /* handled by parent */ }}
          className="p-1.5 text-[#496957] hover:bg-[#e8ebe5] rounded transition-colors"
          aria-label="Confirm rename"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
        </button>
        <button
          onClick={() => { /* handled by parent */ }}
          className="p-1.5 text-[#7d8d82] hover:bg-[#f5f6f2] rounded transition-colors"
          aria-label="Cancel rename"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (isDeleting) {
    return (
      <div className="flex-1 flex items-center justify-between px-2 py-2">
        <span className="text-sm text-[#2e4037]">Delete "{conversation.title}"?</span>
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => { /* handled by parent */ }}
            className="p-1.5 text-[#ef4444] hover:bg-[#fef2f2] rounded transition-colors"
            aria-label="Confirm delete"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            onClick={() => { /* handled by parent */ }}
            className="p-1.5 text-[#7d8d82] hover:bg-[#f5f6f2] rounded transition-colors"
            aria-label="Cancel delete"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 w-full">
      <button
        onClick={() => onSelect(conversation.id)}
        className={`flex-1 flex items-center gap-2 px-2 py-2 text-left min-w-0 rounded-lg transition-all ${
          isActive
            ? 'bg-[#496957]/10 text-[#496957]'
            : 'hover:bg-[#f5f6f2] text-[#2e4037]'
        }`}
        aria-current={isActive ? 'true' : 'false'}
        aria-label={conversation.title}
      >
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className={`truncate font-medium ${isActive ? 'text-[#496957]' : 'text-[#2e4037]'}`}>
            {conversation.title}
          </span>
          <span className="truncate text-[11px] text-[#829087]">
            {conversation.lastMessagePreview || 'No messages yet'}
          </span>
        </div>
        <span className={`text-[10px] font-mono ${isActive ? 'text-[#496957]/70' : 'text-[#c9d7cc]'}`}>
          {new Date(conversation.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </button>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Tooltip content="Rename" position="top">
          <button
            onClick={(event) => { event.stopPropagation(); onRenameStart(conversation); }}
            className="p-1.5 text-[#7d8d82] hover:text-[#496957] hover:bg-[#f5f6f2] rounded transition-colors"
            aria-label="Rename conversation"
          >
            <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip content="Delete" position="top">
          <button
            onClick={(event) => { event.stopPropagation(); onDeleteConfirm(conversation.id); }}
            className="p-1.5 text-[#7d8d82] hover:text-[#ef4444] hover:bg-[#fef2f2] rounded transition-colors"
            aria-label="Delete conversation"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

function ConversationGroup({
  key,
  items,
  label,
  isExpanded,
  onToggle,
  activeConversationId,
  renamingId,
  deletingId,
  renameValue,
  renameInputRef,
  onConversationSelect,
  onRenameStart,
  onDeleteConfirm,
}: {
  key: string;
  items: ConversationSummary[];
  label: string;
  isExpanded: boolean;
  onToggle: (key: string) => void;
  activeConversationId: string | null;
  renamingId: string | null;
  deletingId: string | null;
  renameValue: string;
  renameInputRef: React.RefObject<HTMLInputElement>;
  onConversationSelect: (id: string) => void;
  onRenameStart: (conversation: ConversationSummary) => void;
  onDeleteConfirm: (conversationId: string) => void;
}) {
  if (items.length === 0) return null;

  return (
    <div key={key} className="space-y-1">
      <button
        onClick={() => onToggle(key)}
        className="w-full flex items-center justify-between px-2 py-1.5 text-xs font-semibold text-[#829087] uppercase tracking-wider hover:text-[#496957] transition-colors rounded-lg hover:bg-[#f5f6f2]"
        aria-expanded={isExpanded}
        aria-controls={`conversation-group-${key}`}
      >
        <span className="flex items-center gap-1.5">
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#7d8d82]" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#7d8d82]" aria-hidden="true" />
          )}
          <span>{label}</span>
        </span>
        <span className="px-1.5 py-0.5 bg-[#e8ebe5] text-[10px] font-medium text-[#496957] rounded-full">
          {items.length}
        </span>
      </button>
      <div
        id={`conversation-group-${key}`}
        className={`space-y-1 overflow-hidden transition-all duration-200 ${isExpanded ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}
        role="group"
        aria-label={`${label} conversations`}
      >
        {items.map((conversation) => {
          const isActive = conversation.id === activeConversationId;
          const isRenaming = renamingId === conversation.id;
          const isDeleting = deletingId === conversation.id;

          return (
            <div
              key={conversation.id}
              className={`relative flex items-center gap-2 px-2 py-2 rounded-lg transition-all ${
                isActive
                  ? 'bg-[#496957]/10'
                  : 'hover:bg-[#f5f6f2]'
              } ${isRenaming ? 'bg-[#fefce8]' : ''}`}
            >
              {isRenaming ? (
                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <input
                    ref={renameInputRef}
                    type="text"
                    value={renameValue}
                    onChange={() => { /* handled by parent */ }}
                    onKeyDown={() => { /* handled by parent */ }}
                    onBlur={() => { /* handled by parent */ }}
                    className="flex-1 px-2 py-1 bg-white border border-[#496957] rounded text-sm text-[#2e4037] focus:outline-none focus:ring-1 focus:ring-[#496957]"
                    autoFocus
                  />
                  <Tooltip content="Confirm" position="top">
                    <button
                      onClick={() => { /* handled by parent */ }}
                      className="p-1.5 text-[#496957] hover:bg-[#e8ebe5] rounded transition-colors"
                      aria-label="Confirm rename"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
                      </svg>
                    </button>
                  </Tooltip>
                  <Tooltip content="Cancel" position="top">
                    <button
                      onClick={() => { /* handled by parent */ }}
                      className="p-1.5 text-[#7d8d82] hover:bg-[#f5f6f2] rounded transition-colors"
                      aria-label="Cancel rename"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </Tooltip>
                </div>
              ) : isDeleting ? (
                <div className="flex-1 flex items-center justify-between px-2 py-2">
                  <span className="text-sm text-[#2e4037]">Delete "{conversation.title}"?</span>
                  <div className="flex items-center gap-1.5">
                    <Tooltip content="Confirm delete" position="top">
                      <button
                        onClick={() => { /* handled by parent */ }}
                        className="p-1.5 text-[#ef4444] hover:bg-[#fef2f2] rounded transition-colors"
                        aria-label="Confirm delete"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </Tooltip>
                    <Tooltip content="Cancel" position="top">
                      <button
                        onClick={() => { /* handled by parent */ }}
                        className="p-1.5 text-[#7d8d82] hover:bg-[#f5f6f2] rounded transition-colors"
                        aria-label="Cancel delete"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </Tooltip>
                  </div>
                </div>
              ) : (
                <ConversationItem
                  conversation={conversation}
                  isActive={isActive}
                  isRenaming={isRenaming}
                  isDeleting={isDeleting}
                  renameValue={renameValue}
                  renameInputRef={renameInputRef}
                  onSelect={onConversationSelect}
                  onRenameStart={onRenameStart}
                  onDeleteConfirm={onDeleteConfirm}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ChatSidebar({
  isCollapsed = false,
  activeConversationId,
  conversations,
  onConversationSelect,
  onNewConversation,
  searchQuery,
  onSearchChange,
}: ChatSidebarProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Filter conversations by search query
  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const query = searchQuery.toLowerCase().trim();
    return conversations.filter(c =>
      c.title.toLowerCase().includes(query) ||
      c.lastMessagePreview.toLowerCase().includes(query)
    );
  }, [conversations, searchQuery]);

  // Group conversations by time period
  const groupedConversations = useMemo(() => {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayStartMs = todayStart.getTime();

    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);
    const yesterdayStartMs = yesterdayStart.getTime();

    const weekAgoMs = todayStartMs - 7 * 24 * 60 * 60 * 1000;

    const groups: Record<string, ConversationSummary[]> = {
      today: [],
      yesterday: [],
      thisWeek: [],
      older: [],
    };

    filteredConversations.forEach(conv => {
      if (conv.updatedAt >= todayStartMs) {
        groups.today.push(conv);
      } else if (conv.updatedAt >= yesterdayStartMs) {
        groups.yesterday.push(conv);
      } else if (conv.updatedAt >= weekAgoMs) {
        groups.thisWeek.push(conv);
      } else {
        groups.older.push(conv);
      }
    });

    return groups;
  }, [filteredConversations]);

  const groupLabels: Record<string, string> = {
    today: 'Today',
    yesterday: 'Yesterday',
    thisWeek: 'Previous 7 Days',
    older: 'Older',
  };

  const toggleGroup = useCallback((group: string) => {
    setExpandedGroups(prev => ({ ...prev, [group]: !prev[group] }));
  }, []);

  const handleRenameStart = useCallback((conversation: ConversationSummary) => {
    setRenamingId(conversation.id);
    setRenameValue(conversation.title);
    setTimeout(() => renameInputRef.current?.focus(), 0);
  }, []);

  const handleDeleteConfirm = useCallback((conversationId: string) => {
    setDeletingId(conversationId);
  }, []);

  // Focus rename input when renaming starts
  useEffect(() => {
    if (renamingId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingId]);

  return (
    <aside
      className={`bg-white border-r border-[#d7dfd6] flex flex-col min-h-0 transition-all duration-300 ${isCollapsed ? 'w-16' : 'w-80'}`}
      role="complementary"
      aria-label="Conversation history"
    >
      {/* Sidebar Header */}
      <div className="flex items-center justify-between px-3 py-3 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
        {!isCollapsed && (
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#496957]/10 flex items-center justify-center">
              <svg className="w-5 h-5 text-[#496957]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <span className="text-[14px] font-semibold text-[#2e4037]">Chats</span>
          </div>
        )}
        <Tooltip content="New conversation" position="top">
          <button
            onClick={onNewConversation}
            className={`p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors flex items-center justify-center ${isCollapsed ? 'mx-auto' : ''}`}
            aria-label="New conversation"
            aria-expanded={false}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M12 5v14M5 12h14"/>
            </svg>
          </button>
        </Tooltip>
      </div>

      {/* Search */}
      {!isCollapsed && (
        <div className="px-3 py-2 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#829087]" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search conversations..."
              className="w-full pl-10 pr-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#829087] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
              aria-label="Search conversations"
            />
          </div>
        </div>
      )}

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {(() => {
          const hasConversations = conversations.length > 0;

          if (!hasConversations) {
            return (
              <div className="flex flex-col items-center justify-center h-full px-4 text-center text-[#829087]">
                <svg className="w-12 h-12 text-[#c9d7cc] mb-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                </svg>
                <p className="text-sm font-medium text-[#7d8d82]">No conversations yet</p>
                <p className="text-xs text-[#829087] mt-1">Start a new conversation to get started</p>
              </div>
            );
          }

          const groupKeys = ['today', 'yesterday', 'thisWeek', 'older'] as const;

          return (
            <div className="p-2 space-y-3">
              {groupKeys.map((key) => {
                const items = groupedConversations[key] || [];
                const label = groupLabels[key];
                if (items.length === 0) return null;
                const isExpanded = expandedGroups[key] !== false;

                return (
                  <ConversationGroup
                    key={key}
                    items={items}
                    label={label}
                    isExpanded={isExpanded}
                    onToggle={toggleGroup}
                    activeConversationId={activeConversationId}
                    renamingId={renamingId}
                    deletingId={deletingId}
                    renameValue={renameValue}
                    renameInputRef={renameInputRef}
                    onConversationSelect={onConversationSelect}
                    onRenameStart={handleRenameStart}
                    onDeleteConfirm={handleDeleteConfirm}
                  />
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* Footer */}
      {!isCollapsed && (
        <div className="p-3 border-t border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center justify-between text-[11px] text-[#829087]">
            <span>Conversations are stored locally</span>
            <span className="text-[#c9d7cc] font-mono">
              {conversations.length} / {100}
            </span>
          </div>
        </div>
      )}
    </aside>
  );
}

export default ChatSidebar;