import { PageTransition } from '../components/PageTransition';
import { AlertCircle, CheckCircle2, Cpu, HardDrive, Loader2, MemoryStick, Wifi, Monitor, Thermometer, Activity, Settings, Play, Square, RefreshCw } from 'lucide-react';
import { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Tooltip, DisabledButton } from '../components/Tooltip';

type CalculatorLaunchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; message: string }
  | { status: 'error'; message: string };

function getLaunchErrorMessage(error: unknown) {
  if (typeof error === 'string' && error.trim()) return error;
  return 'Unable to launch Calculator. Please try again.';
}

export function ComputerPage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'apps' | 'terminal' | 'resources'>('overview');

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Page Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-1.5">
              <Monitor className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">Computer</h2>
              <p className="text-[11px] text-[#829087]">System information and control</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <DisabledButton aria-label="Refresh" title="Refresh system information will be available in Phase 4">
              <RefreshCw className="w-5 h-5" aria-hidden="true" />
            </DisabledButton>
            <DisabledButton aria-label="Settings" title="System settings will be available in Phase 4">
              <Settings className="w-5 h-5" aria-hidden="true" />
            </DisabledButton>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#d7dfd6] bg-white px-[17px_16px] flex-shrink-0 overflow-x-auto">
          {[
            { id: 'overview' as const, label: 'Overview', icon: Monitor },
            { id: 'apps' as const, label: 'Applications', icon: Square },
            { id: 'terminal' as const, label: 'Terminal', icon: Cpu },
            { id: 'resources' as const, label: 'Resources', icon: Activity },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-[#496957] text-[#496957]'
                  : 'border-transparent text-[#7d8d82] hover:text-[#2e4037] hover:border-[#d7dfd6]'
              }`}
              aria-current={activeTab === tab.id ? 'page' : undefined}
            >
              <tab.icon className="w-4 h-4" aria-hidden="true" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <div className="h-full flex flex-col">
            <div className="flex-1 overflow-auto p-[17px_16px]">
              {activeTab === 'overview' && <OverviewTab />}
              {activeTab === 'apps' && <AppsTab />}
              {activeTab === 'terminal' && <TerminalTab />}
              {activeTab === 'resources' && <ResourcesTab />}
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

function OverviewTab() {
  const systemInfo = [
    { label: 'OS', value: 'Linux 6.8.0 (Ubuntu 24.04 LTS)', icon: Monitor, note: 'Sample Data' },
    { label: 'Kernel', value: '6.8.0-31-generic', icon: Cpu, note: 'Sample Data' },
    { label: 'Architecture', value: 'x86_64', icon: Cpu, note: 'Sample Data' },
    { label: 'Hostname', value: 'auraos-desktop', icon: Monitor, note: 'Sample Data' },
    { label: 'Uptime', value: '3 days, 4 hours', icon: Activity, note: 'Sample Data' },
    { label: 'Shell', value: 'bash 5.2.21', icon: TerminalIcon, note: 'Sample Data' },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* System Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <InfoCard icon={<Cpu className="w-5 h-5" />} label="CPU" value="AMD Ryzen 7 5800X" detail="8 cores, 16 threads • 3.8 GHz (Sample Data)" />
        <InfoCard icon={<MemoryStick className="w-5 h-5" />} label="Memory" value="32 GB DDR4" detail="2x16 GB • 3200 MHz • 12% used (Sample Data)" />
        <InfoCard icon={<HardDrive className="w-5 h-5" />} label="Storage" value="1 TB NVMe SSD" detail="847 GB free • 153 GB used (Sample Data)" />
        <InfoCard icon={<Wifi className="w-5 h-5" />} label="Network" value="Connected" detail="eth0: 1 Gbps • WiFi: 866 Mbps (Sample Data)" />
      </div>

      {/* System Information */}
      <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2]">
          <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">System Information (Sample Data)</h3>
        </div>
        <div className="divide-y divide-[#d7dfd6]">
          {systemInfo.map((item) => (
            <div key={item.label} className="flex items-center justify-between px-5 py-4 hover:bg-[#f5f6f2] transition-colors">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0">
                  <item.icon className="w-4 h-4 text-[#496957]" aria-hidden="true" />
                </div>
                <div>
                  <span className="text-[13px] font-medium text-[#2e4037]">{item.label}</span>
                  <span className="text-[10px] text-[#496957] ml-2 px-1.5 py-0.5 rounded text-[9px] font-medium">{item.note}</span>
                </div>
              </div>
              <span className="text-[13px] text-[#7d8d82] font-mono">{item.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#d7dfd6] bg-[#f5f6f2]">
          <h3 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">Quick Actions</h3>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <DisabledButton title="Launch terminal will be available in Phase 4">
            <Play className="w-4 h-4" />
            Launch Terminal
          </DisabledButton>
          <DisabledButton title="Resource monitor will be available in Phase 4">
            <Activity className="w-4 h-4" />
            Resource Monitor
          </DisabledButton>
          <DisabledButton title="App manager will be available in Phase 4">
            <Square className="w-4 h-4" />
            App Manager
          </DisabledButton>
          <DisabledButton title="System settings will be available in Phase 4">
            <Settings className="w-4 h-4" />
            System Settings
          </DisabledButton>
        </div>
      </div>
    </div>
  );
}

function AppsTab() {
  const [calculatorLaunch, setCalculatorLaunch] = useState<CalculatorLaunchState>({ status: 'idle' });
  const launchInProgress = useRef(false);

  const apps = [
    { name: 'Firefox', category: 'Web Browser', status: 'running', icon: GlobeIcon },
    { name: 'VS Code', category: 'Development', status: 'running', icon: CodeIcon },
    { name: 'Terminal', category: 'System', status: 'running', icon: TerminalIcon },
    { name: 'Files', category: 'File Manager', status: 'stopped', icon: FolderIcon },
    { name: 'Settings', category: 'System', status: 'stopped', icon: SettingsIcon },
    { name: 'Calculator', category: 'Utility', status: 'stopped', icon: CalculatorIcon },
  ];

  const handleLaunchCalculator = async () => {
    if (launchInProgress.current) return;

    launchInProgress.current = true;
    setCalculatorLaunch({ status: 'loading' });

    try {
      const message = await invoke<string>('launch_calculator');
      setCalculatorLaunch({
        status: 'success',
        message: message || 'Calculator launched.',
      });
    } catch (error) {
      setCalculatorLaunch({
        status: 'error',
        message: getLaunchErrorMessage(error),
      });
    } finally {
      launchInProgress.current = false;
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-full">
      <div className="flex items-center justify-between mb-6">
        <h3 className="text-[14px] font-semibold text-[#2e4037]">Installed Applications (Sample Data)</h3>
        <div className="flex items-center gap-2">
          <input type="text" placeholder="Search apps..." className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] placeholder-[#7d8d82] w-64" />
        </div>
      </div>
      <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden h-full">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 h-full">
          {apps.map((app) => (
            <AppCard
              key={app.name}
              app={app}
              launchState={app.name === 'Calculator' ? calculatorLaunch : undefined}
              onLaunch={app.name === 'Calculator' ? handleLaunchCalculator : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function TerminalTab() {
  return (
    <div className="max-w-4xl mx-auto h-full">
      <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden h-full flex flex-col">
        <div className="px-5 py-3 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              <div className="w-3 h-3 rounded-full bg-[#e03e3e]" />
              <div className="w-3 h-3 rounded-full bg-[#ecc94b]" />
              <div className="w-3 h-3 rounded-full bg-[#38a169]" />
            </div>
            <span className="text-[12px] text-[#7d8d82] font-mono">terminal@auraos:~$ — Sample Data</span>
          </div>
          <div className="flex items-center gap-2">
            <DisabledButton title="New tab will be available in Phase 4">+</DisabledButton>
            <DisabledButton title="Split pane will be available in Phase 4">⧉</DisabledButton>
          </div>
        </div>
        <div className="p-4 font-mono text-[13px] bg-[#1e1e20] text-[#e1e1e3] h-[400px] overflow-y-auto">
          <div className="text-[#7d8d82] mb-4">Welcome to AuraOS Terminal</div>
          <div className="text-[#496957] mb-2">➜  ~ echo "AuraOS Terminal - Visual Demo"</div>
          <div className="text-[#e1e1e3] mb-2">AuraOS Terminal - Visual Demo</div>
          <div className="text-[#496957] mb-2">➜  ~ uname -a</div>
          <div className="text-[#e1e1e3] mb-2">Linux auraos-desktop 6.8.0-31-generic #31-Ubuntu SMP x86_64 GNU/Linux</div>
          <div className="text-[#496957] mb-2">➜  ~ _</div>
          <div className="flex items-center gap-2">
            <span className="text-[#496957]">➜  ~ </span>
            <input type="text" className="flex-1 bg-transparent border-none outline-none text-[#e1e1e3] font-mono text-[13px]" placeholder="Type a command..." disabled title="Terminal functionality will be implemented in Phase 4" />
          </div>
        </div>
      </div>
      <p className="text-sm text-[#7d8d82] mt-4 text-center">Terminal functionality will be implemented in Phase 4</p>
    </div>
  );
}

function ResourcesTab() {
  const resources = [
    { label: 'CPU Usage', value: '12%', icon: Cpu, color: '#496957', progress: 12 },
    { label: 'Memory', value: '3.8 / 32 GB', icon: MemoryStick, color: '#3b82f6', progress: 12 },
    { label: 'Disk', value: '153 / 1000 GB', icon: HardDrive, color: '#8b5cf6', progress: 15 },
    { label: 'GPU', value: '8%', icon: Monitor, color: '#f59e0b', progress: 8 },
    { label: 'Network ↑', value: '2.4 Mbps', icon: Wifi, color: '#06b6d4', progress: 5 },
    { label: 'Network ↓', value: '15.7 Mbps', icon: Wifi, color: '#06b6d4', progress: 8 },
    { label: 'Temperature', value: '42°C', icon: Thermometer, color: '#ef4444', progress: 30 },
    { label: 'Battery', value: '87%', icon: BatteryIcon, color: '#496957', progress: 87 },
  ];

  return (
    <div className="max-w-4xl mx-auto h-full">
      <p className="mb-4 text-sm text-[#7d8d82] text-center">Resource monitoring (Sample Data) - live data in Phase 4</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 h-full">
        {resources.map((resource) => (
          <ResourceCard key={resource.label} {...resource} />
        ))}
      </div>
    </div>
  );
}

function InfoCard({ icon, label, value, detail }: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium text-[#7d8d82] uppercase tracking-wider mb-1">{label}</p>
          <p className="text-[16px] font-semibold text-[#2e4037]">{value}</p>
          <p className="text-[11px] text-[#7d8d82] mt-1">{detail}</p>
        </div>
        <div className="w-12 h-12 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0 text-[#496957]">
          {icon}
        </div>
      </div>
    </div>
  );
}

function AppCard({
  app,
  launchState,
  onLaunch,
}: {
  app: { name: string; category: string; status: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }> };
  launchState?: CalculatorLaunchState;
  onLaunch?: () => void;
}) {
  const Icon = app.icon;
  const isRunning = app.status === 'running';
  const isLaunching = launchState?.status === 'loading';
  const launchMessage =
    launchState?.status === 'loading'
      ? 'Launching Calculator...'
      : launchState?.status === 'success' || launchState?.status === 'error'
        ? launchState.message
        : '';
  const launchMessageClasses =
    launchState?.status === 'success'
      ? 'border-[#496957]/30 bg-[#496957]/10 text-[#385244]'
      : launchState?.status === 'error'
        ? 'border-[#b45454]/30 bg-[#fbeaea] text-[#984747]'
        : 'border-[#d7dfd6] bg-white text-[#7d8d82]';

  return (
    <div className="p-4 bg-[#f5f6f2] rounded-lg border border-[#d7dfd6] hover:border-[#496957]/50 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg bg-white border border-[#d7dfd6] flex items-center justify-center">
            <Icon className="w-6 h-6 text-[#496957]" aria-hidden="true" />
          </div>
          <div>
            <p className="font-medium text-[#2e4037]">{app.name}</p>
            <p className="text-[12px] text-[#7d8d82]">{app.category}</p>
          </div>
        </div>
        <span className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium ${
          isRunning
            ? 'bg-[#496957]/10 text-[#496957]'
            : 'bg-[#d7dfd6] text-[#7d8d82]'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${isRunning ? 'bg-[#496957]' : 'bg-[#7d8d82]'}`} />
          {isRunning ? 'Running' : 'Stopped'}
        </span>
      </div>
      <div className="mt-3 flex gap-2">
        {onLaunch ? (
          <button
            type="button"
            onClick={onLaunch}
            disabled={isLaunching}
            aria-busy={isLaunching}
            aria-label={isLaunching ? 'Launching Calculator' : 'Launch Calculator'}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[11px] font-medium transition-colors bg-[#496957] text-white hover:bg-[#3d5a4b] active:bg-[#385244] disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
          >
            {isLaunching ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Launching...
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                Launch
              </>
            )}
          </button>
        ) : (
          <Tooltip content={isRunning ? 'Stop application will be available in Phase 4' : 'Launch application will be available in Phase 4'} position="top">
            <button className={`flex-1 py-2 px-3 rounded-lg text-[11px] font-medium transition-colors opacity-50 cursor-not-allowed ${
              isRunning
                ? 'bg-[#e0dfa0]/20 text-[#bdbd5f]'
                : 'bg-[#496957] text-white'
            }`} aria-disabled="true">
              {isRunning ? 'Stop' : 'Launch'}
            </button>
          </Tooltip>
        )}
        <Tooltip content="App details will be available in Phase 4" position="top">
          <button className="px-3 py-2 rounded-lg text-[11px] font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] hover:bg-[#d7dfd6] transition-colors opacity-50 cursor-not-allowed" aria-disabled="true">
            Details
          </button>
        </Tooltip>
      </div>
      {onLaunch && (
        <div role="status" aria-live="polite" aria-atomic="true">
          {launchMessage && (
            <div className={`mt-3 flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium leading-snug ${launchMessageClasses}`}>
              {launchState?.status === 'loading' ? (
                <Loader2 className="w-3.5 h-3.5 flex-shrink-0 mt-px animate-spin" aria-hidden="true" />
              ) : launchState?.status === 'success' ? (
                <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-px" aria-hidden="true" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-px" aria-hidden="true" />
              )}
              <span>{launchMessage}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ResourceCard({ label, value, icon: Icon, color, progress }: { label: string; value: string; icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string; progress: number }) {
  return (
    <div className="bg-white border border-[#d7dfd6] rounded-xl p-5 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}15` }}>
          <Icon className="w-5 h-5" style={{ color }} aria-hidden="true" />
        </div>
        <div className="text-right">
          <p className="text-[20px] font-bold text-[#2e4037]" style={{ color }}>{value}</p>
        </div>
      </div>
      <p className="text-[12px] text-[#7d8d82] mb-3">{label} (Sample Data)</p>
      <div className="h-2 bg-[#d7dfd6] rounded-full overflow-hidden flex-1">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progress}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function GlobeIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>;
}
function CodeIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>;
}
function TerminalIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>;
}
function FolderIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>;
}
function SettingsIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
}
function CalculatorIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="16" y1="10" x2="16" y2="14"/><line x1="12" y1="14" x2="12" y2="18"/></svg>;
}
function BatteryIcon({ className, style, ...props }: { className?: string; style?: React.CSSProperties }) {
  return <svg className={className} style={style} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="23" y1="8" x2="23" y2="16"/></svg>;
}