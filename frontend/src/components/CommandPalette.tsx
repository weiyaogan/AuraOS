import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigation } from '../context/NavigationContext';
import { Search, MousePointer, Monitor, FolderOpen, CheckSquare, Settings, MessageSquare, Plus, RefreshCw, Zap } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';

interface Command {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  keywords: string[];
  action: () => void | Promise<void>;
  category: CommandCategory;
  available: boolean;
}

type CommandCategory = 
  | 'navigation' 
  | 'chat' 
  | 'computer' 
  | 'tasks' 
  | 'files' 
  | 'settings' 
  | 'system';



function CommandItem({ 
  command, 
  isSelected, 
  onSelect, 
}: { 
  command: Command; 
  isSelected: boolean; 
  onSelect: () => void; 
}) {
  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
        isSelected 
          ? 'bg-[#496957]/10 text-[#496957]' 
          : 'hover:bg-[#f5f6f2] text-[#2e4037]'
      }`}
      disabled={!command.available}
      aria-selected={isSelected}
    >
      <div className="w-8 h-8 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0 text-[#496957]">
        {command.icon}
      </div>
      <div className="flex-1 min-w-0">
        <span className="font-medium truncate block">{command.label}</span>
        {command.description && (
          <span className="text-[11px] text-[#829087] truncate block">{command.description}</span>
        )}
      </div>
      {!command.available && (
        <span className="text-[10px] px-1.5 py-0.5 bg-[#fef2f2] text-[#b45454] rounded-full flex-shrink-0">
          Unavailable
        </span>
      )}
      <kbd className="text-[10px] px-1.5 py-0.5 bg-[#e8ebe5] text-[#7d8d82] rounded font-mono flex-shrink-0">
        Enter
      </kbd>
    </button>
  );
}



export function CommandPalette({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { navigate } = useNavigation();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Build command registry
  const allCommands = useMemo((): Array<{
    id: string;
    label: string;
    description: string;
    icon: React.ReactNode;
    keywords: string[];
    action: () => void | Promise<void>;
    category: 'navigation' | 'chat' | 'computer' | 'tasks' | 'files' | 'settings' | 'system';
    available: boolean;
  }> => {
    const commands: Array<{
      id: string;
      label: string;
      description: string;
      icon: React.ReactNode;
      keywords: string[];
      action: () => void | Promise<void>;
      category: 'navigation' | 'chat' | 'computer' | 'tasks' | 'files' | 'settings' | 'system';
      available: boolean;
    }> = [];

    // Navigation
    const navPages = [
      { id: 'home', label: 'Home', icon: <MousePointer className="w-4 h-4" />, description: 'Open the AuraOS dashboard', category: 'navigation' as const },
      { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-4 h-4" />, description: 'Open AI chat workspace', category: 'chat' as const },
      { id: 'computer', label: 'Computer', icon: <Monitor className="w-4 h-4" />, description: 'Manage applications and system', category: 'computer' as const },
      { id: 'files', label: 'Files', icon: <FolderOpen className="w-4 h-4" />, description: 'Browse and manage files', category: 'files' as const },
      { id: 'tasks', label: 'Tasks', icon: <CheckSquare className="w-4 h-4" />, description: 'Manage tasks and projects', category: 'tasks' as const },
      { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" />, description: 'Configure AuraOS preferences', category: 'settings' as const },
    ];

    navPages.forEach(page => {
      commands.push({
        id: `nav-${page.id}`,
        label: page.label,
        description: page.description,
        icon: page.icon,
        keywords: [page.label.toLowerCase(), 'open', 'go to', 'navigate'],
        category: page.category,
        available: true,
        action: () => {
          navigate(page.id as any);
          onClose();
        },
      });
    });

    // Chat actions
    commands.push({
      id: 'chat-new',
      label: 'New Conversation',
      description: 'Start a fresh chat session',
      icon: <Plus className="w-4 h-4" />,
      keywords: ['new', 'chat', 'conversation', 'start'],
      category: 'chat',
      available: true,
      action: () => {
        navigate('chat');
        window.dispatchEvent(new CustomEvent('auraos:new-conversation'));
        onClose();
      },
    });

    commands.push({
      id: 'chat-search',
      label: 'Search Conversations',
      description: 'Find past conversations',
      icon: <Search className="w-4 h-4" />,
      keywords: ['search', 'find', 'history', 'conversations'],
      category: 'chat',
      available: true,
      action: () => {
        navigate('chat');
        setTimeout(() => {
          const searchInput = document.querySelector('[aria-label="Search conversations"]') as HTMLInputElement;
          searchInput?.focus();
        }, 100);
        onClose();
      },
    });

    // Computer actions
    commands.push({
      id: 'computer-refresh',
      label: 'Refresh Application Catalogue',
      description: 'Re-scan installed applications',
      icon: <RefreshCw className="w-4 h-4" />,
      keywords: ['refresh', 'reload', 'scan', 'apps', 'applications'],
      category: 'computer',
      available: true,
      action: async () => {
        try {
          await invoke('refresh_application_catalogue');
        } catch (e) {
          console.error('Failed to refresh catalogue:', e);
        }
        onClose();
      },
    });

    // Tasks actions
    commands.push({
      id: 'tasks-new',
      label: 'Create Task',
      description: 'Add a new task',
      icon: <Plus className="w-4 h-4" />,
      keywords: ['create', 'add', 'task', 'todo'],
      category: 'tasks',
      available: true,
      action: () => {
        navigate('tasks');
        setTimeout(() => {
          const input = document.querySelector('[data-testid="task-input"]') as HTMLInputElement;
          input?.focus();
        }, 100);
        onClose();
      },
    });

    // Settings actions
    commands.push({
      id: 'settings-theme',
      label: 'Toggle Theme',
      description: 'Switch between light and dark mode',
      icon: <Monitor className="w-4 h-4" />,
      keywords: ['theme', 'dark', 'light', 'appearance'],
      category: 'settings',
      available: true,
      action: () => {
        navigate('settings');
        setTimeout(() => {
          const themeToggle = document.querySelector('[data-testid="theme-toggle"]') as HTMLButtonElement;
          themeToggle?.click();
        }, 100);
        onClose();
      },
    });

    // System actions
    commands.push({
      id: 'system-refresh-apps',
      label: 'Refresh Applications',
      description: 'Re-scan for installed applications',
      icon: <RefreshCw className="w-4 h-4" />,
      keywords: ['refresh', 'reload', 'applications', 'apps'],
      category: 'system',
      available: true,
      action: async () => {
        try {
          await invoke('refresh_application_catalogue');
        } catch (e) {
          console.error('Failed to refresh:', e);
        }
        onClose();
      },
    });

    return commands;
  }, [navigate, onClose]);

  // Filter commands based on search query
  const filteredCommands = useMemo(() => {
    if (!searchQuery.trim()) return allCommands;
    
    const query = searchQuery.toLowerCase().trim();
    return allCommands.filter(cmd => 
      cmd.label.toLowerCase().includes(query) ||
      cmd.description.toLowerCase().includes(query) ||
      cmd.keywords.some(k => k.toLowerCase().includes(query))
    );
  }, [allCommands, searchQuery]);

  // Group filtered commands by category
  const groupedCommands = useMemo(() => {
    const groups: Record<string, typeof allCommands> = {};
    filteredCommands.forEach(cmd => {
      if (!groups[cmd.category]) groups[cmd.category] = [];
      groups[cmd.category].push(cmd);
    });
    return groups;
  }, [filteredCommands]);

  // Flatten commands for keyboard navigation
  const flatCommands = useMemo(() => {
    const categoryOrder: Array<'navigation' | 'chat' | 'computer' | 'tasks' | 'files' | 'settings' | 'system'> = ['navigation', 'chat', 'computer', 'tasks', 'files', 'settings', 'system'];
    const flat: typeof allCommands = [];
    categoryOrder.forEach(cat => {
      if (groupedCommands[cat]) {
        flat.push(...groupedCommands[cat]);
      }
    });
    return flat;
  }, [groupedCommands]);

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => Math.min(prev + 1, flatCommands.length - 1));
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => Math.max(prev - 1, 0));
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const cmd = flatCommands[selectedIndex];
        if (cmd && cmd.available) {
          cmd.action();
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, flatCommands, selectedIndex, onClose]);

  // Focus input on open
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
      setSelectedIndex(0);
      setSearchQuery('');
    }
  }, [isOpen]);

  // Scroll selected item into view
  useEffect(() => {
    if (!isOpen) return;
    const selectedElement = listRef.current?.querySelector('[aria-selected="true"]');
    selectedElement?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, isOpen]);

  if (!isOpen) return null;

  

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 pointer-events-none" role="dialog" aria-modal="true" aria-label="Command Palette">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/30 backdrop-blur-sm" 
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Palette */}
      <div className="relative w-full max-w-2xl pointer-events-auto animate-slide-down">
        {/* Input */}
        <div className="bg-white rounded-t-2xl border border-[#d7dfd6] shadow-xl overflow-hidden">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#829087]" aria-hidden="true" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSelectedIndex(0);
              }}
              placeholder="Type a command or search..."
              className="w-full pl-12 pr-12 py-4 bg-white border-none outline-none text-[#2e4037] placeholder-[#829087] text-base font-sans"
              autoFocus
              aria-label="Command palette search"
              aria-autocomplete="list"
              aria-controls="command-list"
              aria-activedescendant={flatCommands[selectedIndex]?.id}
            />
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2 text-[11px] text-[#829087]">
              <kbd className="px-2 py-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded text-[10px] font-mono text-[#7d8d82]">↑</kbd>
              <kbd className="px-2 py-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded text-[10px] font-mono text-[#7d8d82]">↓</kbd>
              <kbd className="px-2 py-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded text-[10px] font-mono text-[#7d8d82]">Enter</kbd>
              <kbd className="px-2 py-1 bg-[#f5f6f2] border border-[#d7dfd6] rounded text-[10px] font-mono text-[#7d8d82]">Esc</kbd>
            </div>
          </div>
        </div>

        {/* Results */}
        <div 
          ref={listRef}
          id="command-list"
          className="bg-white rounded-b-2xl border border-[#d7dfd6] border-t-0 shadow-xl max-h-[50vh] overflow-y-auto"
          role="listbox"
          aria-label="Available commands"
        >
          {flatCommands.length > 0 ? (
            <>
              {Object.entries(
                flatCommands.reduce((acc, cmd) => {
                  if (!acc[cmd.category]) acc[cmd.category] = [];
                  acc[cmd.category].push(cmd);
                  return acc;
                }, {} as Record<string, typeof flatCommands>)
              ).map(([category, commands]) => (
                <div key={category} className="space-y-1">
                  <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-[#829087] uppercase tracking-wider">
                    <span className="w-4 h-4 flex-shrink-0">
                      {category === 'navigation' && <MousePointer className="w-4 h-4" />}
                      {category === 'chat' && <MessageSquare className="w-4 h-4" />}
                      {category === 'computer' && <Monitor className="w-4 h-4" />}
                      {category === 'tasks' && <CheckSquare className="w-4 h-4" />}
                      {category === 'files' && <FolderOpen className="w-4 h-4" />}
                      {category === 'settings' && <Settings className="w-4 h-4" />}
                      {category === 'system' && <Zap className="w-4 h-4" />}
                    </span>
                    <span>{category.charAt(0).toUpperCase() + category.slice(1)}</span>
                    <span className="ml-auto px-1.5 py-0.5 bg-[#e8ebe5] text-[10px] font-medium text-[#496957] rounded-full">
                      {commands.length}
                    </span>
                  </div>
                  <div className="space-y-1" role="group" aria-label={`${category.charAt(0).toUpperCase() + category.slice(1)} commands`}>
                    {commands.map((command, _i) => {
                      const flatIndex = flatCommands.indexOf(command);
                      return (
                        <CommandItem
                          key={command.id}
                          command={command}
                          isSelected={flatIndex === selectedIndex}
                          onSelect={() => {
                            setSelectedIndex(flatIndex);
                            if (command.available) {
                              command.action();
                            }
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center text-[#829087]">
              <Search className="w-10 h-10 text-[#c9d7cc] mb-3" aria-hidden="true" />
              <p className="text-sm font-medium text-[#7d8d82]">No commands found</p>
              <p className="text-xs text-[#829087] mt-1">Try a different search term</p>
            </div>
          )}

          {/* Footer hint */}
          <div className="px-3 py-2 border-t border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between text-[11px] text-[#829087]">
            <span>{flatCommands.filter(c => c.available).length} commands available</span>
            <span className="flex items-center gap-2">
              <kbd className="px-1.5 py-0.5 bg-white border border-[#d7dfd6] rounded text-[10px] font-mono">Ctrl+K</kbd>
              <span className="text-[#c9d7cc]">Close</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CommandPalette;