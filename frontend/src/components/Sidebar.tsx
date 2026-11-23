import { Home, MessageSquare, Monitor, FolderOpen, CheckSquare, Settings, ChevronLeft, ChevronRight, Code, Users } from 'lucide-react';
import { useNavigation } from '../context/NavigationContext';
import { useRef, useEffect } from 'react';
import type { PageName } from '../types';

const navItems: { id: PageName; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'computer', label: 'Computer', icon: Monitor },
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'coding', label: 'Coding', icon: Code },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: (collapsed: boolean) => void;
}

export function Sidebar({ isCollapsed, onToggleCollapse }: SidebarProps) {
  const { currentPage, navigate } = useNavigation();
  const navButtonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = navItems.findIndex(item => item.id === currentPage);

  useEffect(() => {
    if (activeIndex >= 0 && navButtonsRef.current[activeIndex]) {
      navButtonsRef.current[activeIndex]?.focus();
    }
  }, [activeIndex]);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let newIndex = index;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      newIndex = Math.min(index + 1, navItems.length - 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      newIndex = Math.max(index - 1, 0);
    } else if (e.key === 'Home') {
      e.preventDefault();
      newIndex = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      newIndex = navItems.length - 1;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      navigate(navItems[index].id);
      return;
    }
    
    if (newIndex !== index && navButtonsRef.current[newIndex]) {
      navButtonsRef.current[newIndex]?.focus();
    }
  };

  return (
    <aside
      className={`bg-[#dce3db] flex flex-col px-3 py-4 min-h-0 transition-all duration-300 ease-out relative ${
        isCollapsed ? 'w-16' : 'w-52'
      }`}
      role="navigation"
      aria-label="Main navigation"
    >
      {/* Logo at top */}
      <div className="flex items-center gap-3 mb-6 flex-shrink-0">
        <AuraLogo size={36} />
        {!isCollapsed && (
          <span className="font-bold text-[14px] tracking-[-0.3px] text-[#17251f]">AuraOS</span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto" aria-label="Workspace navigation">
        {navItems.map((item, index) => {
          const isActive = currentPage === item.id;
          const Icon = item.icon;
          return (
            <button
              ref={(el) => { navButtonsRef.current[index] = el; }}
              key={item.id}
              onClick={(e) => {
                e.stopPropagation();
                navigate(item.id);
              }}
              onKeyDown={(e) => handleKeyDown(e, index)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[#40554a] text-sm font-medium transition-all justify-start ${
                isActive
                  ? 'bg-[#c9d7cc] text-[#263c31]'
                  : 'hover:bg-[#c9d7cc]/50 hover:text-[#2e4037]'
              }`}
              aria-current={isActive ? 'page' : undefined}
              aria-label={item.label}
            >
              <Icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
              {!isCollapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Collapse toggle handle */}
      <button
        type="button"
        className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-12 bg-[#cbd5cb] rounded-l-lg flex items-center justify-center cursor-pointer hover:bg-[#b8c8b9] transition-colors focus:outline-none focus:ring-2 focus:ring-[#496957] focus:ring-offset-2 focus:ring-offset-[#dce3db] z-10"
        onClick={(e) => {
          e.stopPropagation();
          onToggleCollapse(!isCollapsed);
        }}
        aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!isCollapsed}
      >
        {isCollapsed ? (
          <ChevronRight className="w-4 h-4 text-[#40554a]" aria-hidden="true" />
        ) : (
          <ChevronLeft className="w-4 h-4 text-[#40554a]" aria-hidden="true" />
        )}
      </button>

      {/* Bottom status */}
      <div className="flex items-center gap-2 pt-4 border-t border-[#d7dfd6] flex-shrink-0">
        <div className="w-2 h-2 rounded-full bg-[#76a486] animate-pulse" aria-hidden="true" />
        {!isCollapsed && <span className="text-xs font-medium text-[#40554a]">Ready</span>}
      </div>
    </aside>
  );
}

function AuraLogo({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="filter drop-shadow-[0_0_8px_rgba(73,105,87,0.3)]"
    >
      {/* Dark green background square */}
      <rect x="6" y="6" width="88" height="88" rx="12" fill="#263a32" />
      {/* Geometric A-shape in light sage */}
      <path
        d="M23 76 L46 27 Q50 18 55 27 L78 76 M37 62 Q50 55 64 62"
        stroke="#d6e4d8"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}