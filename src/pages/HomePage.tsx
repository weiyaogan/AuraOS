import { AuraCore } from '../components/AuraCore';
import { useNavigation } from '../context/NavigationContext';
import { Tooltip, DisabledButton as DisabledBtn } from '../components/Tooltip';

export function HomePage() {
  const { navigate } = useNavigation();

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning.';
    if (hour < 17) return 'Good afternoon.';
    return 'Good evening.';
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
        <span className="online flex items-center gap-[5px] font-normal text-[10px]">
          <i className="dot w-[6px] h-[6px] rounded-full bg-[#76a486]" aria-hidden="true" />
          ONLINE <b className="dots text-[#6e7f74] text-[17px] leading-[8px] ml-[3px]" aria-hidden="true">···</b>
        </span>
      </div>

      {/* Greeting section */}
      <section className="intro flex items-center justify-between mb-8 flex-shrink-0">
        <div>
          <h1 className="text-[clamp(27px,4.8vw,36px)] leading-[1.05] font-normal tracking-[-1px] mb-2 text-[#2e4037]">
            {getGreeting()}
          </h1>
          <p className="subtitle text-[#829087] text-[12px] m-0">Your digital space is ready.</p>
        </div>
        <div className="ready bg-[#f5f6f2] text-[#617467] rounded-[20px] px-[11px] py-[9px] text-[10px] whitespace-nowrap font-medium flex-shrink-0">
          ALL SYSTEMS READY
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
        <Tooltip content="View all capabilities will be available in Phase 3" position="top">
          <DisabledBtn className="text-[#89958c] text-[10px] cursor-pointer hover:text-[#496957]" title="View all capabilities will be available in Phase 3">
            VIEW ALL →
          </DisabledBtn>
        </Tooltip>
      </div>

      <section className="quick-grid grid gap-4 flex-shrink-0" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }} aria-label="Quick access">
        <QuickCard icon={<ComputerIcon />} label="Computer" onClick={() => navigate('computer')} />
        <QuickCard icon={<FilesIcon />} label="Files" onClick={() => navigate('files')} />
        <QuickCard icon={<TasksIcon />} label="Tasks" onClick={() => navigate('tasks')} />
        <QuickCard icon={<AppsIcon />} label="Apps" onClick={() => navigate('computer')} />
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
      onClick={onClick}
      className="quick-card min-w-0 h-[64px] border border-[#d7dfd6] rounded-[12px] bg-[#f5f6f2] p-4 flex flex-col justify-between text-[#42594b] text-[12px] cursor-pointer transition-colors hover:border-[#496957]/50 hover:shadow-sm"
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

function AppsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 9h18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}