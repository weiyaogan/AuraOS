import { AuraCore } from '../components/AuraCore';
import { useNavigation } from '../context/NavigationContext';
import { Tooltip } from '../components/Tooltip';
import { Plus } from 'lucide-react';
import { useUserName } from '../hooks/useUserName';

export function HomePage() {
  const { navigate } = useNavigation();
  const { name } = useUserName();

  const getGreeting = () => {
    const hour = new Date().getHours();
    const base = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    return name ? `${base}, ${name}` : `${base}.`;
  };

  const getDay = () => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[new Date().getDay()];
  };

  return (
    <main className="flex-1 flex flex-col min-h-0 p-[17px_16px_24px]">
      {/* Top line */}
      <div className="topline flex-shrink-0 mb-6">
        <span>{getDay().toUpperCase()} · YOUR WORKSPACE</span>
      </div>

      {/* Greeting section */}
      <section className="intro flex items-center justify-between mb-8 flex-shrink-0">
        <div>
          <h1 className="text-[clamp(27px,4.8vw,36px)] leading-[1.05] font-normal tracking-[-1px] mb-2 text-[#2e4037]">
            {getGreeting()}
          </h1>
          <p className="subtitle text-[#829087] text-[12px] m-0">Your digital space is ready.</p>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <Tooltip content="Create new task" position="left">
            <button
              type="button"
              onClick={() => navigate('tasks')}
              className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center text-[#496957] hover:bg-[#496957]/20 active:bg-[#496957]/30 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2f4ef] transition-[background-color,transform]"
              aria-label="New task"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </section>

      {/* Aura Core panel */}
      <section className="core-panel min-h-0 flex-1 border border-[#d7dfd6] rounded-[16px] bg-[#f2f4ef] flex flex-col items-center justify-center gap-4 overflow-hidden">
        <AuraCore />
        <div className="text-center">
          <h2 className="core-title text-[24px] font-normal m-0 text-[#385244]">Aura Core</h2>
          <p className="core-subtitle text-[12px] text-[#87958b] m-0 mt-1">Your command centre</p>
        </div>
      </section>

      {/* Quick Access */}
      <div className="quick-head flex items-center justify-between mb-4 mt-6 flex-shrink-0">
        <strong className="text-[14px] text-[#242b28]">QUICK ACCESS</strong>
        <Tooltip content="View all capabilities" position="top">
          <button
            type="button"
            onClick={() => navigate('computer')}
            className="text-[#89958c] text-[10px] cursor-pointer hover:text-[#496957] active:text-[#385244] font-medium rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2f4ef] transition-colors"
            aria-label="View all capabilities"
          >
            VIEW ALL →
          </button>
        </Tooltip>
      </div>

      <section className="quick-grid grid gap-4 flex-shrink-0" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} aria-label="Quick access">
        <QuickCard icon={<ComputerIcon />} label="Computer" onClick={() => navigate('computer')} />
        <QuickCard icon={<FilesIcon />} label="Files" onClick={() => navigate('files')} />
        <QuickCard icon={<TasksIcon />} label="Tasks" onClick={() => navigate('tasks')} />
        <QuickCard icon={<ChatIcon />} label="Chat" onClick={() => navigate('chat')} />
      </section>
    </main>
  );
}

interface QuickCardProps {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}

function QuickCard({ icon, label, onClick }: QuickCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="quick-card min-w-0 h-[64px] border border-[#d7dfd6] rounded-[12px] bg-[#f5f6f2] p-4 flex flex-col justify-between text-[#42594b] text-[12px] cursor-pointer transition-[background-color,border-color,transform] hover:border-[#496957]/50 hover:bg-[#f8f9f5] hover:shadow-sm active:border-[#496957]/70 active:bg-[#e9ede5] active:shadow-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f2f4ef]"
      aria-label={label}
    >
      <div className="flex items-start gap-3">
        <span className="quick-icon text-[#557662] h-[17px] w-[17px] flex-shrink-0 mt-0.5" aria-hidden="true">{icon}</span>
        <span className="font-medium leading-tight">{label}</span>
      </div>
    </button>
  );
}

function ComputerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 21h8m-4-4v4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FilesIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TasksIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="6" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="15" y="15" width="6" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 6h4a2 2 0 0 1 2 2v7m0 0h-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}