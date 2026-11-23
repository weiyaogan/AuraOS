import {
  Search,
  Archive,
  Trash2,
  RotateCcw,
  MessageSquare,
  Plus,
} from 'lucide-react';
import { useState, useMemo, useCallback, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigation } from '../context/NavigationContext';
import { chatStore, ConversationSummary } from '../services/chat';
import { Tooltip } from '../components/Tooltip';

export function SessionsPage() {
  const { user, authState } = useAuth();
  const { currentPage, navigate } = useNavigation();
  const userId = user?.uid ?? null;

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [conversationToDelete, setConversationToDelete] = useState<string | null>(null);

  // Load conversations when the account changes or the Sessions page is opened
  useEffect(() => {
    if (currentPage !== 'sessions') return;
    if (authState === 'unauthenticated') {
      setConversations([]);
      return;
    }
    const loaded = chatStore.loadConversationSummaries(userId);
    setConversations(loaded);
  }, [userId, authState, currentPage]);

  // Filter conversations by search query and archive status
  const filteredConversations = useMemo(() => {
    let result = conversations;

    // Filter by archive status
    if (activeTab === 'active') {
      result = result.filter(c => !c.archivedAt);
    } else {
      result = result.filter(c => c.archivedAt);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      result = result.filter(c =>
        c.title.toLowerCase().includes(query) ||
        c.lastMessagePreview.toLowerCase().includes(query)
      );
    }

    // Sort newest first
    return result.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [conversations, activeTab, searchQuery]);

  // Archive a conversation
  const handleArchive = useCallback((conversationId: string) => {
    const updated = chatStore.archiveConversation(userId, conversationId);
    if (updated) {
      setConversations(chatStore.loadConversationSummaries(userId));
    }
  }, [userId]);

  // Restore an archived conversation
  const handleRestore = useCallback((conversationId: string) => {
    const updated = chatStore.restoreConversation(userId, conversationId);
    if (updated) {
      setConversations(chatStore.loadConversationSummaries(userId));
    }
  }, [userId]);

  // Open delete confirmation dialog
  const handleDeleteConfirm = useCallback((conversationId: string) => {
    setConversationToDelete(conversationId);
    setShowDeleteConfirm(true);
  }, []);

  // Delete a conversation
  const handleDelete = useCallback(() => {
    if (!conversationToDelete) return;
    
    const success = chatStore.deleteConversation(userId, conversationToDelete);
    if (success) {
      setConversations(chatStore.loadConversationSummaries(userId));
    }
    setShowDeleteConfirm(false);
    setConversationToDelete(null);
  }, [userId, conversationToDelete]);

  // Open an existing conversation
  const handleOpenConversation = useCallback((conversationId: string) => {
    sessionStorage.setItem('auraos.open_conversation', conversationId);
    navigate('chat');
  }, [navigate]);

  // Create new conversation and navigate to chat
  const handleNewChat = useCallback(() => {
    sessionStorage.removeItem('auraos.open_conversation');
    navigate('chat');
  }, [navigate]);

  // Format date for display
  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterday = today - 24 * 60 * 60 * 1000;

    if (timestamp >= today) {
      return `Today, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } else if (timestamp >= yesterday) {
      return `Yesterday, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } else {
      return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    }
  };

  const activeCount = conversations.filter(c => !c.archivedAt).length;
  const archivedCount = conversations.filter(c => c.archivedAt).length;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
      {/* Page Header */}
      <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-1.5">
            <MessageSquare className="w-5 h-5 text-[#496957]" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-[#2e4037]">Sessions</h2>
            <p className="text-[11px] text-[#829087]">Your previous conversations</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Tooltip content="New Chat" position="top">
            <button
              onClick={handleNewChat}
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors flex items-center justify-center"
              aria-label="New conversation"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* Search and Tab Navigation */}
      <div className="flex flex-col gap-4 px-[17px_16px] py-4 bg-white border-b border-[#d7dfd6] flex-shrink-0">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-[#829087]" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-10 pr-3 py-2 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#829087] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
            aria-label="Search conversations"
          />
        </div>

        {/* Active/Archived Tabs */}
        <div className="flex gap-1">
          <button
            onClick={() => setActiveTab('active')}
            className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'active'
                ? 'bg-[#496957] text-white'
                : 'text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#e8ebe5]'
            }`}
            aria-current={activeTab === 'active' ? 'page' : undefined}
          >
            <span className="flex items-center justify-center gap-1.5">
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              Active
            </span>
            <span className={`ml-2 px-1.5 py-0.5 text-[10px] font-medium rounded-full ${
              activeTab === 'active'
                ? 'bg-white/20 text-white'
                : 'bg-[#e8ebe5] text-[#7d8d82]'
            }`}>
              {activeCount}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('archived')}
            className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === 'archived'
                ? 'bg-[#496957] text-white'
                : 'text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#e8ebe5]'
            }`}
            aria-current={activeTab === 'archived' ? 'page' : undefined}
          >
            <span className="flex items-center justify-center gap-1.5">
              <Archive className="w-4 h-4" aria-hidden="true" />
              Archived
            </span>
            <span className={`ml-2 px-1.5 py-0.5 text-[10px] font-medium rounded-full ${
              activeTab === 'archived'
                ? 'bg-white/20 text-white'
                : 'bg-[#e8ebe5] text-[#7d8d82]'
            }`}>
              {archivedCount}
            </span>
          </button>
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto p-[17px_16px]">
        {filteredConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-4 text-center text-[#829087]">
            <div className="w-16 h-16 rounded-full bg-[#e8ebe5] flex items-center justify-center mb-4">
              {activeTab === 'active' ? (
                <MessageSquare className="w-8 h-8 text-[#c9d7cc]" aria-hidden="true" />
              ) : (
                <Archive className="w-8 h-8 text-[#c9d7cc]" aria-hidden="true" />
              )}
            </div>
            <p className="text-sm font-medium text-[#7d8d82]">
              {activeTab === 'active' ? 'No active conversations' : 'No archived conversations'}
            </p>
            <p className="text-xs text-[#829087] mt-1">
              {searchQuery
                ? `No ${activeTab} conversations match "${searchQuery}"`
                : activeTab === 'active'
                  ? 'Start a new chat to create your first conversation'
                  : 'Archive conversations to see them here'}
            </p>
            {activeTab === 'active' && !searchQuery && (
              <button
                onClick={handleNewChat}
                className="mt-4 px-4 py-2 bg-[#496957] text-white rounded-lg text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                New Chat
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2 max-w-2xl mx-auto">
            {filteredConversations.map((conversation) => {
              const isArchived = !!conversation.archivedAt;
              return (
                <div
                  key={conversation.id}
                  className="bg-white border border-[#d7dfd6] rounded-xl p-4 transition-colors hover:border-[#496957]/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-[#2e4037] truncate">{conversation.title}</span>
                        {isArchived && (
                          <span className="px-2 py-0.5 text-[10px] font-medium text-[#829087] bg-[#e8ebe5] rounded-full">
                            Archived
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#7d8d82] truncate mb-2">
                        {conversation.lastMessagePreview || 'No messages yet'}
                      </p>
                      <div className="flex items-center gap-3 text-[11px] text-[#829087]">
                        <span>Updated {formatDate(conversation.updatedAt)}</span>
                        <span className="font-mono">{conversation.messageCount} message{conversation.messageCount !== 1 ? 's' : ''}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {/* Open conversation */}
                      <Tooltip content="Open conversation" position="top">
                        <button
                          onClick={() => handleOpenConversation(conversation.id)}
                          className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors flex items-center justify-center"
                          aria-label="Open conversation"
                        >
                          <MessageSquare className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </Tooltip>
                      
                      {/* Archive/Restore */}
                      {isArchived ? (
                        <Tooltip content="Restore" position="top">
                          <button
                            onClick={() => handleRestore(conversation.id)}
                            className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors flex items-center justify-center"
                            aria-label="Restore conversation"
                          >
                            <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </Tooltip>
                      ) : (
                        <Tooltip content="Archive" position="top">
                          <button
                            onClick={() => handleArchive(conversation.id)}
                            className="p-2 rounded-lg text-[#7d8d82] hover:text-[#496957] hover:bg-[#e8ebe5] transition-colors flex items-center justify-center"
                            aria-label="Archive conversation"
                          >
                            <Archive className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </Tooltip>
                      )}
                      
                      {/* Delete */}
                      <Tooltip content="Delete" position="top">
                        <button
                          onClick={() => handleDeleteConfirm(conversation.id)}
                          className="p-2 rounded-lg text-[#7d8d82] hover:text-[#ef4444] hover:bg-[#fef2f2] transition-colors flex items-center justify-center"
                          aria-label="Delete conversation"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* New Chat Button at bottom */}
        <div className="mt-6 pt-4 border-t border-[#d7dfd6]">
          <button
            onClick={handleNewChat}
            className="w-full px-4 py-3 bg-[#f5f6f2] border border-[#d7dfd6] rounded-xl text-sm font-medium text-[#2e4037] hover:bg-[#e8ebe5] hover:border-[#496957]/50 transition-colors flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4 text-[#496957]" aria-hidden="true" />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="delete-confirm-title">
          <div className="bg-white rounded-xl p-6 max-w-md w-full mx-4 shadow-xl animate-fade-in">
            <h3 id="delete-confirm-title" className="text-lg font-semibold text-[#2e4037] mb-2">Delete Conversation</h3>
            <p className="text-[#7d8d87] mb-4">
              Are you sure you want to delete this conversation? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => { setShowDeleteConfirm(false); setConversationToDelete(null); }}
                className="px-4 py-2 text-sm font-medium text-[#7d8d82] border border-[#d7dfd6] rounded-lg hover:bg-[#f5f6f2] hover:border-[#b45454]/50 hover:text-[#b45454] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 text-sm font-medium text-white bg-[#ef4444] rounded-lg hover:bg-[#dc2626] transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default SessionsPage;