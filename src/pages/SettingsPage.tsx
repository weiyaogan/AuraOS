import { PageTransition } from '../components/PageTransition';
import { Settings as SettingsIcon, Palette, Bell, Shield, HardDrive, Cpu, Save, RefreshCw, Trash2, Download, Upload } from 'lucide-react';
import { useState } from 'react';

interface SettingSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  component: React.ReactNode;
}

export function SettingsPage() {
  const [activeSection, setActiveSection] = useState<'general' | 'appearance' | 'notifications' | 'privacy' | 'storage' | 'advanced'>('general');
  const [settings, setSettings] = useState({
    // General
    language: 'en',
    autoStart: true,
    checkUpdates: true,
    telemetry: false,
    // Appearance
    theme: 'system' as 'light' | 'dark' | 'system',
    accentColor: 'sage',
    fontSize: 'medium',
    compactMode: false,
    animations: true,
    // Notifications
    desktopNotifications: true,
    soundNotifications: false,
    quietHours: true,
    quietStart: '22:00',
    quietEnd: '08:00',
    // Privacy
    localFirst: true,
    dataCollection: false,
    crashReports: true,
    historyRetention: 30,
    // Storage
    dataPath: '/home/user/.auraos',
    maxCacheSize: 2,
    autoBackup: true,
    backupInterval: 24,
    // Advanced
    developerMode: false,
    logLevel: 'info',
    hardwareAcceleration: true,
    maxConcurrentTasks: 4,
  });

  const sections: SettingSection[] = [
    { id: 'general', label: 'General', icon: SettingsIcon, component: <GeneralSettings settings={settings} onChange={handleChange} /> },
    { id: 'appearance', label: 'Appearance', icon: Palette, component: <AppearanceSettings settings={settings} onChange={handleChange} /> },
    { id: 'notifications', label: 'Notifications', icon: Bell, component: <NotificationSettings settings={settings} onChange={handleChange} /> },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield, component: <PrivacySettings settings={settings} onChange={handleChange} /> },
    { id: 'storage', label: 'Storage', icon: HardDrive, component: <StorageSettings settings={settings} onChange={handleChange} /> },
    { id: 'advanced', label: 'Advanced', icon: Cpu, component: <AdvancedSettings settings={settings} onChange={handleChange} /> },
  ];

  function handleChange(key: string, value: any) {
    setSettings(prev => ({ ...prev, [key]: value }));
  }

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center">
              <SettingsIcon className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">Settings</h2>
              <p className="text-[11px] text-[#829087]">Configure AuraOS preferences</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="px-4 py-2 rounded-lg text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] hover:bg-[#d7dfd6] transition-colors" onClick={() => { /* Reset */ }}>
              <RefreshCw className="w-4 h-4 inline mr-1" /> Reset
            </button>
            <button className="px-4 py-2 rounded-lg bg-[#496957] text-white text-sm font-medium hover:bg-[#3d5a4b] transition-colors flex items-center gap-2" onClick={() => { /* Save */ }}>
              <Save className="w-4 h-4" aria-hidden="true" />
              Save Changes
            </button>
          </div>
        </div>

        {/* Settings Layout */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Sidebar Navigation */}
          <aside className="w-56 bg-white border-r border-[#d7dfd6] flex flex-col flex-shrink-0 overflow-y-auto">
            <nav className="p-3 space-y-1" aria-label="Settings categories">
              {sections.map((section) => {
                const Icon = section.icon;
                const isActive = activeSection === section.id;
                return (
                  <button
                    key={section.id}
                    onClick={() => setActiveSection(section.id as typeof activeSection)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-[#496957]/10 text-[#496957]'
                        : 'text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2]'
                    }`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                    {section.label}
                  </button>
                );
              })}
            </nav>
            <div className="mt-auto p-3 border-t border-[#d7dfd6]">
              <div className="text-[11px] text-[#829087] text-center">
                AuraOS v0.1.0-alpha
              </div>
            </div>
          </aside>

          {/* Content */}
          <div className="flex-1 overflow-auto min-h-0 p-[17px_16px]">
            <div className="max-w-3xl mx-auto">
              {sections.find(s => s.id === activeSection)?.component}
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

function GeneralSettings({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <SettingsSection>
      <SettingGroup title="Application">
        <SettingItem label="Language" description="Interface language (requires restart)">
          <select value={settings.language} onChange={(e) => onChange('language', e.target.value)} className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
            <option value="en">English</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
            <option value="de">German</option>
            <option value="zh">Chinese</option>
            <option value="ja">Japanese</option>
          </select>
        </SettingItem>
        <SettingItem label="Auto-start on login" description="Launch AuraOS automatically when you sign in">
          <Toggle checked={settings.autoStart} onChange={(v) => onChange('autoStart', v)} />
        </SettingItem>
        <SettingItem label="Check for updates" description="Automatically check for new versions">
          <Toggle checked={settings.checkUpdates} onChange={(v) => onChange('checkUpdates', v)} />
        </SettingItem>
        <SettingItem label="Send anonymous telemetry" description="Help improve AuraOS with usage statistics">
          <Toggle checked={settings.telemetry} onChange={(v) => onChange('telemetry', v)} />
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Behavior">
        <SettingItem label="Confirm before closing" description="Ask for confirmation when closing the app">
          <Toggle checked={true} onChange={() => {}} />
        </SettingItem>
        <SettingItem label="Minimize to tray" description="Keep running in background when window closed">
          <Toggle checked={true} onChange={() => {}} />
        </SettingItem>
      </SettingGroup>
    </SettingsSection>
  );
}

function AppearanceSettings({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <SettingsSection>
      <SettingGroup title="Theme">
        <SettingItem label="Color theme" description="Choose light, dark, or follow system">
          <div className="flex gap-2">
            {['light', 'dark', 'system'].map((theme) => (
              <button
                key={theme}
                onClick={() => onChange('theme', theme)}
                className={`flex-1 py-2 px-3 rounded-lg border-2 text-sm font-medium transition-all ${
                  settings.theme === theme
                    ? 'border-[#496957] bg-[#496957]/10 text-[#496957]'
                    : 'border-[#d7dfd6] text-[#7d8d82] hover:border-[#496957]/50'
                }`}
              >
                {theme.charAt(0).toUpperCase() + theme.slice(1)}
              </button>
            ))}
          </div>
        </SettingItem>
        <SettingItem label="Accent color" description="Primary accent color for the interface">
          <div className="flex gap-2 flex-wrap">
            {['sage', 'blue', 'purple', 'orange', 'red', 'teal'].map((color) => (
              <button
                key={color}
                onClick={() => onChange('accentColor', color)}
                className={`w-10 h-10 rounded-lg border-2 transition-all ${
                  settings.accentColor === color ? 'border-[#2e4037] scale-105' : 'border-transparent hover:border-[#d7dfd6]'
                }`}
                style={{ backgroundColor: getAccentColor(color) }}
                aria-label={`${color} accent`}
              />
            ))}
          </div>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Display">
        <SettingItem label="Font size" description="Adjust interface text size">
          <select value={settings.fontSize} onChange={(e) => onChange('fontSize', e.target.value)} className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        </SettingItem>
        <SettingItem label="Compact mode" description="Reduce padding and spacing">
          <Toggle checked={settings.compactMode} onChange={(v) => onChange('compactMode', v)} />
        </SettingItem>
        <SettingItem label="Animations" description="Enable smooth transitions and effects">
          <Toggle checked={settings.animations} onChange={(v) => onChange('animations', v)} />
        </SettingItem>
      </SettingGroup>
    </SettingsSection>
  );
}

function NotificationSettings({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <SettingsSection>
      <SettingGroup title="Desktop Notifications">
        <SettingItem label="Enable notifications" description="Show desktop notifications for task updates">
          <Toggle checked={settings.desktopNotifications} onChange={(v) => onChange('desktopNotifications', v)} />
        </SettingItem>
        <SettingItem label="Play sound" description="Play a sound when notifications arrive">
          <Toggle checked={settings.soundNotifications} onChange={(v) => onChange('soundNotifications', v)} disabled={!settings.desktopNotifications} />
        </SettingItem>
        <SettingItem label="Notification duration" description="How long notifications stay visible">
          <select className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
            <option value="5">5 seconds</option>
            <option value="10">10 seconds</option>
            <option value="30">30 seconds</option>
            <option value="persistent">Until dismissed</option>
          </select>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Quiet Hours">
        <SettingItem label="Enable quiet hours" description="Suppress notifications during set hours">
          <Toggle checked={settings.quietHours} onChange={(v) => onChange('quietHours', v)} />
        </SettingItem>
        <div className="ml-10 flex items-center gap-4" style={{ opacity: settings.quietHours ? 1 : 0.5 }}>
          <SettingItem label="Start time" description="">
            <input type="time" value={settings.quietStart} onChange={(e) => onChange('quietStart', e.target.value)} className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] w-32" />
          </SettingItem>
          <SettingItem label="End time" description="">
            <input type="time" value={settings.quietEnd} onChange={(e) => onChange('quietEnd', e.target.value)} className="px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] w-32" />
          </SettingItem>
        </div>
      </SettingGroup>

      <SettingGroup title="Notification Types">
        {['Task completed', 'Task failed', 'System updates', 'Security alerts', 'Backup status'].map((type) => (
          <SettingItem key={type} label={type} description="">
            <Toggle checked={true} onChange={() => {}} />
          </SettingItem>
        ))}
      </SettingGroup>
    </SettingsSection>
  );
}

function PrivacySettings({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <SettingsSection>
      <SettingGroup title="Data Processing">
        <SettingItem label="Local-first processing" description="Prefer local AI models over cloud (recommended)">
          <Toggle checked={settings.localFirst} onChange={(v) => onChange('localFirst', v)} />
        </SettingItem>
        <SettingItem label="Allow cloud AI" description="Enable cloud AI providers for complex tasks">
          <Toggle checked={!settings.localFirst} onChange={(v) => onChange('localFirst', !v)} />
        </SettingItem>
        <SettingItem label="Data collection" description="Share anonymous usage data to improve AuraOS">
          <Toggle checked={settings.dataCollection} onChange={(v) => onChange('dataCollection', v)} />
        </SettingItem>
        <SettingItem label="Crash reports" description="Automatically send crash reports for debugging">
          <Toggle checked={settings.crashReports} onChange={(v) => onChange('crashReports', v)} />
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="History & Retention">
        <SettingItem label="Conversation history" description="Keep chat history for context">
          <Toggle checked={true} onChange={() => {}} />
        </SettingItem>
        <SettingItem label="Retention period" description="Days to keep history before auto-deletion">
          <select value={settings.historyRetention} onChange={(e) => onChange('historyRetention', parseInt(e.target.value))} className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={365}>1 year</option>
            <option value={0}>Forever</option>
          </select>
        </SettingItem>
        <SettingItem label="Clear all history" description="Permanently delete all conversation history">
          <button className="px-4 py-2 text-sm font-medium text-[#ef4444] bg-white border border-[#ef4444]/30 rounded-lg hover:bg-[#ef4444]/10 transition-colors flex items-center gap-1.5">
            <Trash2 className="w-4 h-4" /> Clear History
          </button>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Permissions">
        <SettingItem label="Microphone access" description="Allow voice input">
          <Toggle checked={true} onChange={() => {}} />
        </SettingItem>
        <SettingItem label="Screen recording" description="Allow screen awareness for context">
          <Toggle checked={false} onChange={() => {}} />
        </SettingItem>
        <SettingItem label="File system access" description="Allow reading and writing files">
          <Toggle checked={true} onChange={() => {}} />
        </SettingItem>
      </SettingGroup>
    </SettingsSection>
  );
}

function StorageSettings({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <SettingsSection>
      <SettingGroup title="Data Location">
        <SettingItem label="Data directory" description="Where AuraOS stores its data">
          <div className="flex items-center gap-2">
            <input type="text" value={settings.dataPath} readOnly className="flex-1 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] font-mono" />
            <button className="px-3 py-1.5 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors">Change</button>
          </div>
        </SettingItem>
        <SettingItem label="Current usage" description="Disk space used by AuraOS">
          <div className="flex items-center gap-3">
            <div className="flex-1 h-2 bg-[#d7dfd6] rounded-full overflow-hidden">
              <div className="h-full bg-[#496957] rounded-full" style={{ width: '15%' }} />
            </div>
            <span className="text-sm text-[#7d8d82] font-mono">2.4 GB / 15 GB</span>
          </div>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Cache & Temporary Files">
        <SettingItem label="Maximum cache size" description="Limit cache storage">
          <div className="flex items-center gap-3">
            <input type="range" min="1" max="10" step="1" value={settings.maxCacheSize} onChange={(e) => onChange('maxCacheSize', parseInt(e.target.value))} className="flex-1 accent-[#496957]" />
            <span className="text-sm font-mono text-[#2e4037] w-16">{settings.maxCacheSize} GB</span>
          </div>
        </SettingItem>
        <SettingItem label="Clear cache now" description="Remove all cached data">
          <button className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors flex items-center gap-1.5">
            <Trash2 className="w-4 h-4" /> Clear Cache
          </button>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Backups">
        <SettingItem label="Auto backup" description="Automatically backup settings and data">
          <Toggle checked={settings.autoBackup} onChange={(v) => onChange('autoBackup', v)} />
        </SettingItem>
        <div className="ml-10 flex items-center gap-4" style={{ opacity: settings.autoBackup ? 1 : 0.5 }}>
          <SettingItem label="Interval" description="">
            <select value={settings.backupInterval} onChange={(e) => onChange('backupInterval', parseInt(e.target.value))} className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
              <option value={6}>Every 6 hours</option>
              <option value={12}>Every 12 hours</option>
              <option value={24}>Daily</option>
              <option value={168}>Weekly</option>
            </select>
          </SettingItem>
        </div>
        <SettingItem label="Backup location" description="Where to store backups">
          <input type="text" value="/home/user/.auraos/backups" readOnly className="flex-1 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] font-mono max-w-md" />
        </SettingItem>
        <div className="flex gap-3">
          <button className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors flex items-center gap-1.5">
            <Download className="w-4 h-4" /> Export Backup
          </button>
          <button className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors flex items-center gap-1.5">
            <Upload className="w-4 h-4" /> Import Backup
          </button>
        </div>
      </SettingGroup>
    </SettingsSection>
  );
}

function AdvancedSettings({ settings, onChange }: { settings: any; onChange: (key: string, value: any) => void }) {
  return (
    <SettingsSection>
      <SettingGroup title="Developer Options">
        <SettingItem label="Developer mode" description="Enable debug features and logging">
          <Toggle checked={settings.developerMode} onChange={(v) => onChange('developerMode', v)} />
        </SettingItem>
        <div className="ml-10 flex items-center gap-4" style={{ opacity: settings.developerMode ? 1 : 0.5 }}>
          <SettingItem label="Log level" description="">
            <select value={settings.logLevel} onChange={(e) => onChange('logLevel', e.target.value)} className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
              <option value="debug">Debug</option>
              <option value="info">Info</option>
              <option value="warn">Warning</option>
              <option value="error">Error</option>
            </select>
          </SettingItem>
          <SettingItem label="Show debug panel" description="">
            <Toggle checked={false} onChange={() => {}} />
          </SettingItem>
        </div>
      </SettingGroup>

      <SettingGroup title="Performance">
        <SettingItem label="Hardware acceleration" description="Use GPU for rendering">
          <Toggle checked={settings.hardwareAcceleration} onChange={(v) => onChange('hardwareAcceleration', v)} />
        </SettingItem>
        <SettingItem label="Max concurrent tasks" description="Limit simultaneous background tasks">
          <div className="flex items-center gap-3">
            <input type="range" min="1" max="8" step="1" value={settings.maxConcurrentTasks} onChange={(e) => onChange('maxConcurrentTasks', parseInt(e.target.value))} className="flex-1 accent-[#496957]" />
            <span className="text-sm font-mono text-[#2e4037] w-16">{settings.maxConcurrentTasks}</span>
          </div>
        </SettingItem>
        <SettingItem label="Memory limit" description="Maximum RAM for AuraOS processes">
          <select className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
            <option value="2">2 GB</option>
            <option value="4">4 GB</option>
            <option value="8">8 GB</option>
            <option value="16">16 GB</option>
            <option value="unlimited">Unlimited</option>
          </select>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Network">
        <SettingItem label="Proxy settings" description="Configure network proxy">
          <button className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors">Configure</button>
        </SettingItem>
        <SettingItem label="Offline mode" description="Disable all network connections">
          <Toggle checked={false} onChange={() => {}} />
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Reset & Recovery" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="Export settings" description="Save all settings to a file">
          <button className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors flex items-center gap-1.5">
            <Download className="w-4 h-4" /> Export
          </button>
        </SettingItem>
        <SettingItem label="Import settings" description="Load settings from a file">
          <button className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors flex items-center gap-1.5">
            <Upload className="w-4 h-4" /> Import
          </button>
        </SettingItem>
        <SettingItem label="Reset to defaults" description="Restore all settings to factory values">
          <button className="px-4 py-2 text-sm font-medium text-[#ef4444] bg-white border border-[#ef4444]/30 rounded-lg hover:bg-[#ef4444]/10 transition-colors flex items-center gap-1.5">
            <RefreshCw className="w-4 h-4" /> Reset All
          </button>
        </SettingItem>
      </SettingGroup>
    </SettingsSection>
  );
}

function SettingsSection({ children }: { children: React.ReactNode }) {
  return <div className="space-y-6">{children}</div>;
}

function SettingGroup({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h4 className="text-[11px] font-semibold text-[#7d8d82] uppercase tracking-wider mb-4">{title}</h4>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function SettingItem({ label, description, children }: { label: string; description: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="flex-1 min-w-0">
        <label className="block text-sm font-medium text-[#2e4037]">{label}</label>
        {description && <p className="text-[12px] text-[#7d8d82] mt-0.5">{description}</p>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <button
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className={`relative w-11 h-6 rounded-full transition-colors flex items-center px-1 ${
        checked ? 'bg-[#496957]' : 'bg-[#d7dfd6]'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-80'}`}
      aria-pressed={checked}
      aria-label={checked ? 'On' : 'Off'}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-sm transition-transform" style={{ transform: checked ? 'translateX(5px)' : 'translateX(0)' }} />
    </button>
  );
}

function getAccentColor(name: string): string {
  const colors: Record<string, string> = {
    sage: '#496957',
    blue: '#3b82f6',
    purple: '#8b5cf6',
    orange: '#f59e0b',
    red: '#ef4444',
    teal: '#14b8a6',
  };
  return colors[name] || colors.sage;
}