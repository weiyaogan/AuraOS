import { PageTransition } from '../components/PageTransition';
import { Settings as SettingsIcon, Palette, Bell, Shield, HardDrive, Cpu, Save, RefreshCcw, RotateCcw, Trash2, User, LogOut, Copy, Check, Brain, WifiOff, AlertTriangle, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { useState, useCallback, useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Tooltip } from '../components/Tooltip';
import { FocusTrap } from '../components/FocusTrap';
import { UserAvatar } from '../components/UserAvatar';
import {
  isWelcomeCompleted,
  resetWelcome
} from '../services/welcome';
import { useUserName } from '../hooks/useUserName';
import { useAuth, useIsAuthenticated } from '../context/AuthContext';

interface SettingSection {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  component: React.ReactNode;
}

const DEFAULT_SETTINGS = {
  // General
  language: 'en',
  autoStart: true,
  checkUpdates: true,
  telemetry: false,
  confirmClose: true,
  minimizeToTray: true,
  // Appearance
  theme: 'system' as 'light' | 'dark' | 'system',
  accentColor: 'sage',
  fontSize: 'medium',
  compactMode: false,
  animations: true,
  // Notifications
  desktopNotifications: true,
  soundNotifications: false,
  notificationDuration: '10',
  quietHours: true,
  quietStart: '22:00',
  quietEnd: '08:00',
  // Privacy
  localFirst: true,
  dataCollection: false,
  crashReports: true,
  historyRetention: 30,
  conversationHistory: true,
  // Permissions
  microphoneAccess: true,
  screenRecording: false,
  fileSystemAccess: true,
  // Storage - cross-platform defaults
  dataPath: '',
  maxCacheSize: 2,
  autoBackup: true,
  backupInterval: 24,
  backupLocation: '',
  // Advanced
  developerMode: false,
  logLevel: 'info',
  showDebugPanel: false,
  hardwareAcceleration: true,
  maxConcurrentTasks: 4,
  memoryLimit: '8',
  // Network
  proxySettings: '',
  offlineMode: false,
};

type Settings = typeof DEFAULT_SETTINGS;

function loadSettings(): Settings {
  try {
    const stored = localStorage.getItem('auraos-settings');
    if (stored) {
      const parsed = JSON.parse(stored);
      // Ensure cross-platform defaults for paths
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        dataPath: parsed.dataPath || '',
        backupLocation: parsed.backupLocation || '',
      };
    }
  } catch {}
  return DEFAULT_SETTINGS;
}

function saveSettings(settings: Settings): boolean {
  try {
    localStorage.setItem('auraos-settings', JSON.stringify(settings));
    return true;
  } catch (e) {
    console.error('Failed to save settings:', e);
    return false;
  }
}

export function SettingsPage() {
  const [activeSection, setActiveSection] = useState<'general' | 'appearance' | 'notifications' | 'privacy' | 'storage' | 'advanced' | 'account'>('general');
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const { user, logout, updateProfile } = useAuth();
  const isAuth = useIsAuthenticated();

  const clearStatusTimeout = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
  }, []);

  const handleChange = useCallback((key: string, value: any) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setHasUnsavedChanges(true);
    setSaveStatus('idle');
    setStatusMessage('');
  }, []);

  const handleSave = useCallback(() => {
    clearStatusTimeout();
    setSaveStatus('saving');
    const success = saveSettings(settings);
    if (success) {
      setSaveStatus('saved');
      setHasUnsavedChanges(false);
      setStatusMessage('Settings saved.');
    } else {
      setSaveStatus('error');
      setStatusMessage('Failed to save settings.');
    }
    saveTimeoutRef.current = setTimeout(() => setSaveStatus('idle'), 3000);
  }, [settings, clearStatusTimeout]);

  const handleReset = () => {
    let cleared = true;
    try {
      localStorage.removeItem('auraos-settings');
    } catch {
      cleared = false;
    }
    setSettings(DEFAULT_SETTINGS);
    setHasUnsavedChanges(false);
    if (cleared) {
      setSaveStatus('saved');
      setStatusMessage('Settings reset to defaults.');
    } else {
      setSaveStatus('error');
      setStatusMessage('Settings reset for this session, but saved settings could not be cleared.');
    }
    clearStatusTimeout();
    saveTimeoutRef.current = setTimeout(() => setSaveStatus('idle'), 3000);
  };

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  const isSaveDisabled = saveStatus === 'saving' || (!hasUnsavedChanges && saveStatus !== 'error');

  const sections: SettingSection[] = [
    { id: 'general', label: 'General', icon: SettingsIcon, component: <GeneralSettings settings={settings} onChange={handleChange} setStatusMessage={setStatusMessage} /> },
    { id: 'appearance', label: 'Appearance', icon: Palette, component: <AppearanceSettings settings={settings} onChange={handleChange} /> },
    { id: 'notifications', label: 'Notifications', icon: Bell, component: <NotificationSettings settings={settings} onChange={handleChange} /> },
    { id: 'privacy', label: 'Privacy & Security', icon: Shield, component: <PrivacySettings settings={settings} onChange={handleChange} /> },
    { id: 'ai', label: 'AI & Models', icon: Brain, component: <AIModelsSettings /> },
    { id: 'storage', label: 'Storage', icon: HardDrive, component: <StorageSettings settings={settings} onChange={handleChange} /> },
    { id: 'advanced', label: 'Advanced', icon: Cpu, component: <AdvancedSettings settings={settings} onChange={handleChange} /> },
  ];

  // Add account section only when authenticated
  const authenticatedSections: SettingSection[] = isAuth ? [
    ...sections,
    { id: 'account', label: 'Account', icon: User, component: <AccountSettings user={user!} logout={logout} updateProfile={updateProfile} /> },
  ] : sections;

  return (
    <PageTransition isActive={true} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 flex flex-col min-h-0 bg-[#f2f4ef]">
        {/* Header */}
        <div className="flex items-center justify-between px-[17px_16px] py-4 border-b border-[#d7dfd6] bg-[#f5f6f2] flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center ml-1.5">
              <SettingsIcon className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[#2e4037]">Settings</h2>
              <p className="text-[11px] text-[#829087]">Configure AuraOS preferences</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip content="Reset all settings to defaults" position="top">
              <button
                className="px-4 py-2 rounded-lg text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] hover:bg-[#d7dfd6] transition-colors flex items-center gap-2"
                onClick={() => setResetConfirm(true)}
              >
                <RefreshCcw className="w-4 h-4" aria-hidden="true" />
                Reset
              </button>
            </Tooltip>
            <Tooltip content={
              saveStatus === 'saved' ? 'Settings saved' :
              saveStatus === 'saving' ? 'Saving...' :
              saveStatus === 'error' ? 'Save failed' :
              hasUnsavedChanges ? 'Save changes' : 'No changes to save'
            } position="top">
              <button
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
                  saveStatus === 'saving'
                    ? 'bg-[#d7dfd6] text-[#7d8d82] cursor-wait'
                    : saveStatus === 'saved'
                    ? 'bg-[#10b981] text-white'
                    : saveStatus === 'error'
                    ? 'bg-[#ef4444] text-white'
                    : hasUnsavedChanges
                    ? 'bg-[#496957] text-white hover:bg-[#3d5a4b]'
                    : 'bg-[#d7dfd6] text-[#7d8d82] cursor-not-allowed'
                }`}
                onClick={isSaveDisabled ? undefined : handleSave}
                aria-disabled={isSaveDisabled}
                disabled={saveStatus === 'saving'}
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : saveStatus === 'error' ? 'Save failed' : 'Save Changes'}
              </button>
            </Tooltip>
            <span role="status" aria-live="polite" className="sr-only">
              {statusMessage}
            </span>
          </div>
        </div>

        {/* Reset Confirmation Modal */}
        {resetConfirm && (
          <FocusTrap active={true} onEscape={() => setResetConfirm(false)}>
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm p-4">
              <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6" role="dialog" aria-modal="true" aria-labelledby="reset-modal-title">
                <h3 id="reset-modal-title" className="text-lg font-semibold text-[#2e4037] mb-2">Reset all settings?</h3>
                <p className="text-[#7d8d82] mb-6">This will restore all settings to their default values. This action cannot be undone.</p>
                <div className="flex justify-end gap-3">
                  <button onClick={() => setResetConfirm(false)} className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors">
                    Cancel
                  </button>
                  <button onClick={() => { handleReset(); setResetConfirm(false); }} className="px-4 py-2 text-sm font-medium text-white bg-[#ef4444] rounded-lg hover:bg-[#dc2626] transition-colors">
                    Reset All
                  </button>
                </div>
              </div>
            </div>
          </FocusTrap>
        )}

        {/* Settings Layout */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Sidebar Navigation */}
          <aside className="w-56 bg-white border-r border-[#d7dfd6] flex flex-col flex-shrink-0 overflow-y-auto">
            <nav className="p-3 space-y-1" aria-label="Settings categories">
              {authenticatedSections.map((section) => {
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
              {authenticatedSections.find(s => s.id === activeSection)?.component}
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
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
      <span className="w-4 h-4 rounded-full bg-white shadow-sm transition-transform" style={{ transform: checked ? 'translateX(20px)' : 'translateX(0)' }} />
    </button>
  );
}

function GeneralSettings({ settings, onChange, setStatusMessage }: { settings: any; onChange: (key: string, value: any) => void; setStatusMessage: (msg: string) => void }) {
  const { name, setName, clearName } = useUserName();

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
        <SettingItem label="Your name" description="Personalize your greetings in AuraOS">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={name || ''}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              maxLength={50}
              className="flex-1 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
            />
            {name && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  clearName();
                  setStatusMessage('Name cleared.');
                }}
                className="px-3 py-1.5 text-sm font-medium text-[#ef4444] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#ef4444]/10 transition-colors"
                aria-label="Clear name"
                title="Clear name"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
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
          <Toggle checked={settings.confirmClose} onChange={(v) => onChange('confirmClose', v)} />
        </SettingItem>
        <SettingItem label="Minimize to tray" description="Keep running in background when window closed">
          <Toggle checked={settings.minimizeToTray} onChange={(v) => onChange('minimizeToTray', v)} />
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Onboarding">
        <SettingItem label="Show welcome screen again" description="Replay the first-time introduction">
          <Tooltip content="Reset and replay the first-time welcome experience" position="top">
            <button
              onClick={() => { resetWelcome(); setStatusMessage('Welcome screen reset. Restart AuraOS to see it again.'); }}
              className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors flex items-center gap-2"
              aria-label="Show welcome screen again"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Show Again
            </button>
          </Tooltip>
        </SettingItem>
        {isWelcomeCompleted() && (
          <SettingItem label="Welcome status" description="">
            <span className="inline-flex items-center gap-2 px-2 py-1 bg-[#10b981]/10 text-[#10b981] rounded-full text-[11px] font-medium">
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              Completed
            </span>
          </SettingItem>
        )}
      </SettingGroup>
    </SettingsSection>
  );
}

function AccountSettings({ user, logout, updateProfile }: { user: any; logout: () => Promise<void>; updateProfile: (data: Partial<any>) => Promise<any> }) {
  const isGuest = user?.isAnonymous ?? false;
  const [displayName, setDisplayName] = useState(user?.displayName || (isGuest ? 'Guest' : ''));
  const [email] = useState(user?.email || '');
  const [_showPassword, _setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [_error, _setError] = useState<string | null>(null);
  const [_success, _setSuccess] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  const handleCopyUid = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch (err) {
      console.error('Failed to copy UID:', err);
    }
  };

  const handleUpdateProfile = async () => {
    if (displayName === user.displayName) return;
    
    _setError(null);
    _setSuccess(null);
    setIsLoading(true);

    try {
      const result = await updateProfile({
        displayName: displayName || undefined,
      });

      if (result.success) {
        _setSuccess('Profile updated successfully');
        setDisplayName(user.displayName || '');
      } else {
        _setError(result.error || 'Failed to update profile');
      }
    } catch (err) {
      _setError('Failed to update profile');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoading(true);
    try {
      await logout();
    } catch (err) {
      console.error('Logout failed:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SettingsSection>
      <SettingGroup title="Profile">
        <SettingItem label="Display Name" description="How your name appears to others">
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={50}
            disabled={isGuest}
            className={`w-full max-w-md px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20 ${isGuest ? 'bg-[#f5f6f2] cursor-not-allowed' : ''}`}
          />
          {isGuest && (
            <p className="text-[11px] text-[#7d8d82] mt-1">Guest mode: display name cannot be changed</p>
          )}
        </SettingItem>
        <SettingItem label="Save Changes" description="Save your profile changes">
          <button
            onClick={handleUpdateProfile}
            disabled={isLoading || isGuest}
            className={`px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${isGuest ? 'bg-[#d7dfd6] cursor-not-allowed' : ''}`}
          >
            {isLoading ? 'Saving...' : isGuest ? 'Not available in guest mode' : 'Save'}
          </button>
        </SettingItem>
        <SettingItem label="Email" description="Your account email address">
          <input
            type="email"
            value={email || (isGuest ? 'Guest (no email)' : '')}
            readOnly
            className={`w-full max-w-md px-3 py-1.5 border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] font-mono ${isGuest ? 'bg-[#f5f6f2]' : 'bg-[#f5f6f2]'}`}
          />
        </SettingItem>
        <SettingItem label="Avatar" description="Your profile picture">
          <div className="flex items-center gap-3">
            <UserAvatar
              photoURL={user?.photoURL}
              displayName={user?.displayName}
              email={user?.email}
              size="md"
              alt={user?.displayName || 'User avatar'}
            />
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium text-[#2e4037]">{user?.displayName || (isGuest ? 'Guest' : 'No name set')}</p>
              <p className="text-[11px] text-[#7d8d82]">{user?.email || (isGuest ? 'Anonymous guest account' : 'No email')}</p>
              {isGuest && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#496957]/10 text-[#496957] rounded-full text-[10px] font-medium">
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  Guest (Anonymous)
                </span>
              )}
            </div>
          </div>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="My AuraOS ID" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="Your AuraOS ID" description="Share this ID with someone who wants to invite you to a Group Workspace">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={user?.uid || ''}
              readOnly
              className="flex-1 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] font-mono bg-[#f5f6f2]"
            />
            <Tooltip content={copiedUid ? 'Copied!' : 'Copy ID'} position="top">
              <button
                onClick={handleCopyUid}
                disabled={!user?.uid || isLoading}
                className={`px-3 py-1.5 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors flex items-center gap-1.5 ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}
                aria-label={copiedUid ? 'Copied to clipboard' : 'Copy AuraOS ID to clipboard'}
              >
                {copiedUid ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </Tooltip>
          </div>
          <p className="text-[11px] text-[#7d8d82] mt-1">
            This is your unique AuraOS identifier. Share it with others so they can invite you to Group Workspaces.
            {isGuest && ' Guest accounts cannot join cloud groups until linked to a permanent account.'}
          </p>
        </SettingItem>
      </SettingGroup>

      {!isGuest && (
        <SettingGroup title="Password & Security">
          <SettingItem label="Password Change" description="Password changes require signing out and using the password reset flow.">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#ef4444]" aria-hidden="true" />
                <span className="text-sm text-[#2e4037]">
                  Password changes are not yet supported in-app. Please sign out and use the password reset flow on the login screen.
                </span>
              </div>
              <button
                onClick={handleLogout}
                disabled={isLoading}
                className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors"
              >
                {isLoading ? 'Signing out...' : 'Sign Out'}
              </button>
            </div>
          </SettingItem>
        </SettingGroup>
      )}

      <SettingGroup title="Account Actions" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="Sign Out" description={isGuest ? 'End guest session (anonymous data will be preserved in Firebase)' : 'Sign out of your account (local data remains)'}>
          <button
            onClick={handleLogout}
            disabled={isLoading}
            className="px-4 py-2 text-sm font-medium text-[#ef4444] bg-white border border-[#ef4444]/30 rounded-lg hover:bg-[#ef4444]/10 transition-colors flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            {isGuest ? 'End Guest Session' : 'Sign Out'}
          </button>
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
          <select value={settings.notificationDuration} onChange={(e) => onChange('notificationDuration', e.target.value)} className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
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
        {[
          { id: 'taskCompleted', label: 'Task completed', defaultChecked: true },
          { id: 'taskFailed', label: 'Task failed', defaultChecked: true },
          { id: 'systemUpdates', label: 'System updates', defaultChecked: true },
          { id: 'securityAlerts', label: 'Security alerts', defaultChecked: true },
          { id: 'backupStatus', label: 'Backup status', defaultChecked: true },
        ].map((type) => (
          <SettingItem key={type.id} label={type.label} description="">
            <input type="checkbox" checked={true} onChange={() => {}} disabled className="w-4 h-4 accent-[#496957]" title="Notification type toggles will be implemented in Phase 3" />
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
        <SettingItem label="Allow cloud AI providers" description="Enable cloud AI providers for complex tasks (requires disabling local-first)">
          <Toggle checked={!settings.localFirst} onChange={(v) => onChange('localFirst', !v)} disabled={settings.localFirst} />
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
          <Toggle checked={settings.conversationHistory} onChange={(v) => onChange('conversationHistory', v)} />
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
          <input type="button" className="px-4 py-2 text-sm font-medium text-[#ef4444] bg-white border border-[#ef4444]/30 rounded-lg hover:bg-[#ef4444]/10 transition-colors" value="Clear History" disabled title="Clear history will be implemented in Phase 3" />
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Permissions">
        <SettingItem label="Microphone access" description="Allow voice input">
          <Toggle checked={settings.microphoneAccess} onChange={(v) => onChange('microphoneAccess', v)} />
        </SettingItem>
        <SettingItem label="Screen recording" description="Allow screen awareness for context">
          <Toggle checked={settings.screenRecording} onChange={(v) => onChange('screenRecording', v)} />
        </SettingItem>
        <SettingItem label="File system access" description="Allow reading and writing files">
          <Toggle checked={settings.fileSystemAccess} onChange={(v) => onChange('fileSystemAccess', v)} />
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
            <input type="text" value={settings.dataPath} placeholder="(not set)" readOnly className="flex-1 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] font-mono" />
            <button className="px-3 py-1.5 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors" disabled title="Changing data directory will be implemented in Phase 4">
              Change
            </button>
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
          <input type="button" className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors" value="Clear Cache" disabled title="Clear cache functionality will be implemented in Phase 4" />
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
          <input type="text" value={settings.backupLocation} placeholder="(not set)" readOnly className="flex-1 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] font-mono max-w-md" />
        </SettingItem>
        <div className="flex gap-3">
          <button className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors flex items-center gap-1.5" disabled title="Export backup functionality will be implemented in Phase 4">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Export Backup
          </button>
          <button className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors flex items-center gap-1.5" disabled title="Import backup functionality will be implemented in Phase 4">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg> Import Backup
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
            <Toggle checked={settings.showDebugPanel} onChange={(v) => onChange('showDebugPanel', v)} disabled={!settings.developerMode} />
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
          <select value={settings.memoryLimit} onChange={(e) => onChange('memoryLimit', e.target.value)} className="w-48 px-3 py-1.5 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] cursor-pointer">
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
          <input type="button" className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors" value="Configure" disabled title="Proxy configuration will be implemented in Phase 4" />
        </SettingItem>
        <SettingItem label="Offline mode" description="Disable all network connections">
          <Toggle checked={settings.offlineMode} onChange={(v) => onChange('offlineMode', v)} />
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Reset & Recovery" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="Export settings" description="Save all settings to a file">
          <input type="button" className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors" value="Export" disabled title="Export settings to file will be implemented in Phase 4" />
        </SettingItem>
        <SettingItem label="Import settings" description="Load settings from a file">
          <input type="button" className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors" value="Import" disabled title="Import settings from file will be implemented in Phase 4" />
        </SettingItem>
        <SettingItem label="Reset to defaults" description="Restore all settings to factory values">
          <input type="button" className="px-4 py-2 text-sm font-medium text-[#ef4444] bg-white border border-[#ef4444]/30 rounded-lg hover:bg-[#ef4444]/10 transition-colors" value="Reset All" disabled title="Reset all settings to factory defaults" />
        </SettingItem>
      </SettingGroup>
    </SettingsSection>
  );
}

// ============================================================================
// AI & Models Settings
// ============================================================================

interface ProviderStatus {
  provider_id: string;
  configured: boolean;
  masked_key?: string;
}

interface ModelInfo {
  id: string;
  name: string;
  isRecommended?: boolean;
}

function AIModelsSettings() {
  const { user } = useAuth();
  const userId = user?.uid ?? null;
  
  // OpenAI state
  const [openAIKey, setOpenAIKey] = useState('');
  const [openAIStatus, setOpenAIStatus] = useState<ProviderStatus | null>(null);
  const [openAIModels, setOpenAIModels] = useState<ModelInfo[]>([]);
  
  // OpenRouter state
  const [openRouterKey, setOpenRouterKey] = useState('');
  const [openRouterStatus, setOpenRouterStatus] = useState<ProviderStatus | null>(null);
  const [openRouterModels, setOpenRouterModels] = useState<ModelInfo[]>([]);
  
  // Selected provider/model state
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [selectedProviderId, setSelectedProviderId] = useState<string>('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const auraLMStatus = { available: false, message: 'Not integrated yet — local runtime is not available.' };

  useEffect(() => {
    if (!userId) return;
    
    const loadStatus = async () => {
      try {
        // Load OpenAI status
        const openAIStatusRes = await invoke<ProviderStatus>('ai_get_credential_status', { args: { providerId: 'openai' } });
        setOpenAIStatus(openAIStatusRes);
        
        if (openAIStatusRes.configured) {
          const models = await invoke<Array<{ id: string; name: string }>>('ai_get_openai_models', { args: { providerId: 'openai' } });
          setOpenAIModels(models.map(m => ({ id: m.id, name: m.name })));
        }
        
        // Load OpenRouter status
        const openRouterStatusRes = await invoke<ProviderStatus>('ai_get_credential_status', { args: { providerId: 'openrouter' } });
        setOpenRouterStatus(openRouterStatusRes);
        
        if (openRouterStatusRes.configured) {
          const models = await invoke<Array<{ id: string; name: string }>>('ai_openrouter_get_available_models', { args: { providerId: 'openrouter' } });
          setOpenRouterModels(models.map(m => ({ id: m.id, name: m.name })));
        }
        
        // Load selected provider/model from localStorage
        const stored = localStorage.getItem('auraos-selected-provider');
        if (stored) {
          try {
            const parsed = JSON.parse(stored);
            if (parsed.providerId && parsed.modelId) {
              setSelectedProviderId(parsed.providerId);
              setSelectedModel(parsed.modelId);
            }
          } catch {}
        }
      } catch (error) {
        console.error('[AuraOS] Failed to load AI status:', error);
      }
    };
    
    loadStatus();
  }, [userId]);

  const handleSaveOpenAIKey = async () => {
    if (!openAIKey.trim()) return;
    
    setSaving(true);
    setTestResult(null);
    
    try {
      await invoke('ai_save_credential', { args: { providerId: 'openai', apiKey: openAIKey.trim() } });
      setOpenAIKey('');
      setTestResult({ success: true, message: 'OpenAI API key saved successfully.' });
      
      const status = await invoke<ProviderStatus>('ai_get_credential_status', { args: { providerId: 'openai' } });
      setOpenAIStatus(status);
      
      if (status.configured) {
        const models = await invoke<Array<{ id: string; name: string }>>('ai_get_openai_models', { args: { providerId: 'openai' } });
        setOpenAIModels(models.map(m => ({ id: m.id, name: m.name })));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setTestResult({ success: false, message: `Failed to save: ${message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveOpenRouterKey = async () => {
    if (!openRouterKey.trim()) return;
    
    setSaving(true);
    setTestResult(null);
    
    try {
      await invoke('ai_save_credential', { args: { providerId: 'openrouter', apiKey: openRouterKey.trim() } });
      setOpenRouterKey('');
      setTestResult({ success: true, message: 'OpenRouter API key saved successfully.' });
      
      const status = await invoke<ProviderStatus>('ai_get_credential_status', { args: { providerId: 'openrouter' } });
      setOpenRouterStatus(status);
      
      if (status.configured) {
        const models = await invoke<Array<{ id: string; name: string }>>('ai_openrouter_get_available_models', { args: { providerId: 'openrouter' } });
        setOpenRouterModels(models.map(m => ({ id: m.id, name: m.name })));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setTestResult({ success: false, message: `Failed to save: ${message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveOpenAIKey = async () => {
    setSaving(true);
    setTestResult(null);
    
    try {
      await invoke('ai_delete_credential', { args: { providerId: 'openai' } });
      setOpenAIStatus({ provider_id: 'openai', configured: false });
      setOpenAIModels([]);
      if (selectedProviderId === 'openai') {
        setSelectedModel('');
        setSelectedProviderId('');
        localStorage.removeItem('auraos-selected-provider');
      }
      setTestResult({ success: true, message: 'OpenAI API key removed.' });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setTestResult({ success: false, message: `Failed to remove: ${message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveOpenRouterKey = async () => {
    setSaving(true);
    setTestResult(null);
    
    try {
      await invoke('ai_delete_credential', { args: { providerId: 'openrouter' } });
      setOpenRouterStatus({ provider_id: 'openrouter', configured: false });
      setOpenRouterModels([]);
      if (selectedProviderId === 'openrouter') {
        setSelectedModel('');
        setSelectedProviderId('');
        localStorage.removeItem('auraos-selected-provider');
      }
      setTestResult({ success: true, message: 'OpenRouter API key removed.' });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setTestResult({ success: false, message: `Failed to remove: ${message}` });
    } finally {
      setSaving(false);
    }
  };

  const handleTestOpenAIConnection = async () => {
    setTesting(true);
    setTestResult(null);
    
    try {
      const result = await invoke<{ success: boolean; message: string; model_count?: number; error_code?: string }>('ai_test_openai_connection', { providerId: 'openai' });
      setTestResult({ success: result.success, message: result.message });
      
      if (result.success) {
        const status = await invoke<ProviderStatus>('ai_get_credential_status', { providerId: 'openai' });
        setOpenAIStatus(status);
        const models = await invoke<Array<{ id: string; name: string }>>('ai_get_openai_models', { providerId: 'openai' });
        setOpenAIModels(models.map(m => ({ id: m.id, name: m.name })));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setTestResult({ success: false, message: `Connection test failed: ${message}` });
    } finally {
      setTesting(false);
    }
  };

  const handleTestOpenRouterConnection = async () => {
    setTesting(true);
    setTestResult(null);
    
    try {
      const result = await invoke<{ success: boolean; message: string; model_count?: number; error_code?: string }>('ai_openrouter_test_connection', { providerId: 'openrouter' });
      setTestResult({ success: result.success, message: result.message });
      
      if (result.success) {
        const status = await invoke<ProviderStatus>('ai_get_credential_status', { providerId: 'openrouter' });
        setOpenRouterStatus(status);
        const models = await invoke<Array<{ id: string; name: string }>>('ai_openrouter_get_available_models', { providerId: 'openrouter' });
        setOpenRouterModels(models.map(m => ({ id: m.id, name: m.name })));
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setTestResult({ success: false, message: `Connection test failed: ${message}` });
    } finally {
      setTesting(false);
    }
  };

  const handleModelSelect = (providerId: string, modelId: string) => {
    setSelectedProviderId(providerId);
    setSelectedModel(modelId);
    if ((providerId === 'openai' && openAIStatus?.configured) || (providerId === 'openrouter' && openRouterStatus?.configured)) {
      localStorage.setItem('auraos-selected-provider', JSON.stringify({ providerId, modelId }));
    }
  };

  const getSelectedProviderDisplay = () => {
    if (!selectedModel || !selectedProviderId) return null;
    if (selectedProviderId === 'openai' && openAIStatus?.configured) {
      const model = openAIModels.find(m => m.id === selectedModel);
      return { name: `OpenAI: ${model?.name || selectedModel}`, provider: 'openai' };
    }
    if (selectedProviderId === 'openrouter' && openRouterStatus?.configured) {
      const model = openRouterModels.find(m => m.id === selectedModel);
      return { name: `OpenRouter: ${model?.name || selectedModel}`, provider: 'openrouter' };
    }
    return null;
  };

  return (
    <SettingsSection>
      <SettingGroup title="Preferred Model">
        <SettingItem label="Active Provider" description="The AI provider currently selected for chat">
          <div className="flex items-center gap-3">
            {(() => {
              const selected = getSelectedProviderDisplay();
              if (selected) {
                return (
                  <>
                    <div className="flex items-center gap-2 px-3 py-2 bg-[#496957]/10 border border-[#496957]/30 rounded-lg">
                      <Sparkles className="w-4 h-4 text-[#496957]" />
                      <span className="text-sm font-medium text-[#496957]">{selected.name}</span>
                    </div>
                    <span className="text-[11px] text-[#7d8d82]">Configured in {selected.provider === 'openai' ? 'OpenAI' : 'OpenRouter'} section below</span>
                  </>
                );
              }
              return <span className="text-[#7d8d82] italic">No AI provider selected. Configure OpenAI or OpenRouter below and choose a model.</span>;
            })()}
          </div>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="OpenRouter" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="API Key" description="Your OpenRouter API key (stored securely in Windows Credential Manager)">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={openRouterKey}
                onChange={(e) => setOpenRouterKey(e.target.value)}
                placeholder="sk-or-v1-..."
                className="flex-1 px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                disabled={saving || testing}
              />
              <button
                onClick={handleSaveOpenRouterKey}
                disabled={saving || testing || !openRouterKey.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
              {openRouterStatus?.configured && (
                <button
                  onClick={handleRemoveOpenRouterKey}
                  disabled={saving || testing}
                  className="px-4 py-2 text-sm font-medium text-[#ef4444] bg-white border border-[#ef4444]/30 rounded-lg hover:bg-[#ef4444]/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Remove
                </button>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={handleTestOpenRouterConnection}
                disabled={saving || testing || !openRouterStatus?.configured}
                className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {testing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Testing...
                  </>
                ) : (
                  <>
                    <WifiOff className="w-4 h-4" />
                    Test Connection
                  </>
                )}
              </button>
              
              {openRouterStatus?.configured && openRouterModels.length > 0 && (
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-[#7d8d82] mb-1">Default Model</label>
                  <select
                    value={selectedProviderId === 'openrouter' ? selectedModel : ''}
                    onChange={(e) => handleModelSelect('openrouter', e.target.value)}
                    disabled={!openRouterStatus.configured}
                    className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                  >
                    <option value="">Select a model...</option>
                    {openRouterModels.map(model => (
                      <option key={model.id} value={model.id}>
                        {model.name} {model.isRecommended && '(Recommended)'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            
            {testResult && (
              <div className={`flex items-center gap-2 p-3 rounded-lg ${testResult.success ? 'bg-[#10b981]/10 text-[#10b981]' : 'bg-[#ef4444]/10 text-[#ef4444]'} border ${testResult.success ? 'border-[#10b981]/30' : 'border-[#ef4444]/30'}`}>
                {testResult.success ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                <span className="text-sm">{testResult.message}</span>
              </div>
            )}
            
            {openRouterStatus?.configured && (
              <p className="text-[11px] text-[#10b981] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                API key configured and stored securely in Windows Credential Manager
              </p>
            )}
            
            {!openRouterStatus?.configured && (
              <p className="text-[11px] text-[#7d8d82]">
                Get your API key from <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="text-[#496957] underline hover:text-[#3d5a4b]">OpenRouter Keys</a>. 
                Keys are never stored in plaintext or sent to AuraOS servers.
              </p>
            )}
          </div>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="OpenAI" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="API Key" description="Your OpenAI API key (stored securely in Windows Credential Manager)">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={openAIKey}
                onChange={(e) => setOpenAIKey(e.target.value)}
                placeholder="sk-..."
                className="flex-1 px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                disabled={saving || testing}
              />
              <button
                onClick={handleSaveOpenAIKey}
                disabled={saving || testing || !openAIKey.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-[#496957] rounded-lg hover:bg-[#3d5a4b] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
              {openAIStatus?.configured && (
                <button
                  onClick={handleRemoveOpenAIKey}
                  disabled={saving || testing}
                  className="px-4 py-2 text-sm font-medium text-[#ef4444] bg-white border border-[#ef4444]/30 rounded-lg hover:bg-[#ef4444]/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Remove
                </button>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={handleTestOpenAIConnection}
                disabled={saving || testing || !openAIStatus?.configured}
                className="px-4 py-2 text-sm font-medium text-[#496957] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#496957]/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {testing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Testing...
                  </>
                ) : (
                  <>
                    <WifiOff className="w-4 h-4" />
                    Test Connection
                  </>
                )}
              </button>
              
              {openAIStatus?.configured && openAIModels.length > 0 && (
                <div className="flex-1">
                  <label className="block text-[11px] font-medium text-[#7d8d82] mb-1">Default Model</label>
                  <select
                    value={selectedProviderId === 'openai' ? selectedModel : ''}
                    onChange={(e) => handleModelSelect('openai', e.target.value)}
                    disabled={!openAIStatus.configured}
                    className="w-full px-3 py-2 bg-white border border-[#d7dfd6] rounded-lg text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                  >
                    <option value="">Select a model...</option>
                    {openAIModels.map(model => (
                      <option key={model.id} value={model.id}>
                        {model.name} {model.isRecommended && '(Recommended)'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            
            {openAIStatus?.configured && (
              <p className="text-[11px] text-[#10b981] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                API key configured and stored securely in Windows Credential Manager
              </p>
            )}
            
            {!openAIStatus?.configured && (
              <p className="text-[11px] text-[#7d8d82]">
                Get your API key from <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-[#496957] underline hover:text-[#3d5a4b]">OpenAI Platform</a>. 
                Keys are never stored in plaintext or sent to AuraOS servers.
              </p>
            )}
          </div>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="AuraLM Local" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="Local Inference" description="Run AI models entirely on your computer">
          <div className="flex items-center gap-3 p-3 bg-[#f5f6f2] rounded-lg border border-[#d7dfd6]">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0">
              <Brain className="w-5 h-5 text-[#496957]" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-[#2e4037]">AuraLM Local</p>
              <p className="text-[11px] text-[#7d8d82] mt-0.5">{auraLMStatus.message}</p>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-[#ef4444]/10 text-[#ef4444] rounded-full text-[10px] font-medium">
              <AlertTriangle className="w-3 h-3" />
              Not Available
            </span>
          </div>
        </SettingItem>
        
        <SettingItem label="About AuraLM" description="Planned local AI runtime">
          <div className="space-y-2 text-[12px] text-[#7d8d82]">
            <p>• Runs entirely offline on your hardware</p>
            <p>• No data leaves your computer</p>
            <p>• Supports quantized GGUF models</p>
            <p>• Integration planned for Phase 2</p>
          </div>
        </SettingItem>
      </SettingGroup>

      <SettingGroup title="Privacy & Data" className="border-t border-[#d7dfd6] pt-4">
        <SettingItem label="OpenAI (Cloud)" description="Data sent to OpenAI when using cloud models">
          <div className="space-y-1 text-[12px] text-[#7d8d82]">
            <p>• Requests are sent directly to OpenAI API</p>
            <p>• Billed to your OpenAI account per token usage</p>
            <p>• Subject to OpenAI's privacy policy</p>
            <p>• No conversation data stored by AuraOS</p>
          </div>
        </SettingItem>
        <SettingItem label="AuraLM Local (Planned)" description="Data stays on your computer">
          <div className="space-y-1 text-[12px] text-[#7d8d82]">
            <p>• All inference runs locally</p>
            <p>• No network requests for model execution</p>
            <p>• Full data sovereignty</p>
            <p>• No ongoing costs</p>
          </div>
        </SettingItem>
      </SettingGroup>
    </SettingsSection>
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