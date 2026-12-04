/**
 * ApplicationPickerModal
 *
 * Searchable application picker for the Home dashboard "Open Application"
 * quick action. Loads the installed application catalogue from the backend
 * via Tauri IPC and launches the selected application.
 *
 * Matches AuraOS design system (colors, typography, focus management).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Search, X, Loader2, Play, AlertCircle, CheckCircle2 } from 'lucide-react';
import { FocusTrap } from '../components/FocusTrap';
import { Tooltip } from '../components/Tooltip';

interface AppSummary {
  id: string;
  name: string;
  iconBase64?: string | null;
  iconMimeType?: string | null;
  publisher?: string | null;
  category?: string | null;
}

interface LaunchResult {
  status: string;
  message: string;
  application?: AppSummary;
}

interface ApplicationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplicationLaunched?: (appName: string) => void;
}

const BASE64_DATA_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

function getAppIconSource(app: AppSummary): string | null {
  const base64 = app.iconBase64;
  const mime = app.iconMimeType;
  if (!base64 || !mime || mime !== 'image/png') return null;
  if (!BASE64_DATA_PATTERN.test(base64)) return null;
  return `data:${mime};base64,${base64}`;
}

function getAppFallbackTone(app: AppSummary): {
  backgroundColor: string;
  borderColor: string;
  color: string;
  label: string;
} {
  const category = app.category?.trim().toLowerCase() ?? '';
  let palette = {
    backgroundColor: '#eef2ed',
    borderColor: '#cbd8ce',
    color: '#496957',
  };

  if (/(game|play|arcade)/.test(category)) {
    palette = { backgroundColor: '#efeaf5', borderColor: '#d8cbe8', color: '#6d5a8c' };
  } else if (/(browser|internet|network|web)/.test(category)) {
    palette = { backgroundColor: '#eaf1f7', borderColor: '#cbdcea', color: '#436d8e' };
  } else if (/(system|admin|utility|tool|settings)/.test(category)) {
    palette = { backgroundColor: '#f7f1e5', borderColor: '#e6d8bb', color: '#8a6d2f' };
  } else if (/(media|audio|video|photo|design|graphics)/.test(category)) {
    palette = { backgroundColor: '#f7ecee', borderColor: '#e9d0d5', color: '#965a67' };
  }

  return {
    ...palette,
    label: app.name.trim().charAt(0).toUpperCase() || 'A',
  };
}

export function ApplicationPickerModal({
  isOpen,
  onClose,
  onApplicationLaunched,
}: ApplicationPickerModalProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [applications, setApplications] = useState<AppSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [launchMessage, setLaunchMessage] = useState<string | null>(null);

  const loadApplications = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const apps = await invoke<AppSummary[]>('get_all_applications');
      setApplications(apps);
    } catch (err) {
      console.error('[ApplicationPickerModal] Failed to load applications:', err);
      setError('AuraOS could not load the application list. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    loadApplications();
    // Focus the search input when the modal opens.
    const timer = setTimeout(() => searchInputRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [isOpen, loadApplications]);

  const filteredApps = applications.filter((app) => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    return app.name.toLowerCase().includes(query);
  });

  const launchApplication = async (appId: string, appName: string) => {
    setLaunchingId(appId);
    setLaunchMessage('Launching...');
    try {
      const result = await invoke<LaunchResult>('launch_application_by_id', {
        id: appId,
      });
      if (result.status === 'launched') {
        setLaunchMessage(result.message || 'Launched successfully');
        onApplicationLaunched?.(appName);
        // Close after a short delay so the user sees the success message.
        setTimeout(() => {
          setLaunchingId(null);
          setLaunchMessage(null);
          onClose();
        }, 800);
        return;
      }
      setLaunchMessage(result.message || 'Failed to launch');
    } catch (err) {
      console.error('[ApplicationPickerModal] Failed to launch application:', err);
      setLaunchMessage('Failed to launch application');
    }
    // Clear the launching state after a delay so the error is visible.
    setTimeout(() => {
      setLaunchingId(null);
      setLaunchMessage(null);
    }, 1500);
  };

  if (!isOpen) return null;

  const isLaunching = (id: string) => launchingId === id;

  return (
    <FocusTrap active={true} onEscape={onClose}>
      <div
        className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="application-picker-title"
        onClick={(e) => {
          // Close when clicking the backdrop (not the modal content).
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="relative w-full max-w-2xl mx-auto my-auto bg-white rounded-xl shadow-xl" style={{ maxHeight: '90vh' }}>
          <div className="flex items-center justify-between p-5 border-b border-[#d7dfd6] sticky top-0 bg-white">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 bg-[#eff6ff] text-[#3b82f6]">
                <Play className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 id="application-picker-title" className="text-lg font-semibold text-[#2e4037]">
                  Open Application
                </h3>
                <p className="text-[11px] text-[#7d8d82]">Search and launch an installed application</p>
              </div>
            </div>
            <Tooltip content="Close" position="top">
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors"
                aria-label="Close application picker"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </Tooltip>
          </div>

          <div className="p-5 space-y-5 max-h-[70vh] overflow-y-auto">
            {/* Search bar */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#7d8d82]" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search applications..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 border border-[#d7dfd6] rounded-lg text-[#2e4037] text-sm focus:outline-none focus:ring-2 focus:ring-[#496957]/60 transition-colors"
                autoComplete="off"
                aria-label="Search applications"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#7d8d82] hover:text-[#2e4037] rounded hover:bg-[#e8ebe5] transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Error state */}
            {error && (
              <div className="p-3 rounded-lg border border-[#ef4444]/20 bg-[#fef2f2] text-[#b45454] text-sm">
                <AlertCircle className="w-4 h-4 inline-block mr-2" aria-hidden="true" />
                {error}
              </div>
            )}

            {/* Loading state */}
            {isLoading && !error && (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-[#496957]" aria-hidden="true" />
                <span className="ml-2 text-sm text-[#7d8d82]">Loading applications…</span>
              </div>
            )}

            {/* Empty state */}
            {!isLoading && !error && filteredApps.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="w-12 h-12 rounded-full bg-[#e8ebe5] flex items-center justify-center mb-3 text-[#7d8d82]">
                  <Search className="w-6 h-6" aria-hidden="true" />
                </div>
                <p className="text-sm text-[#7d8d82]">
                  {searchQuery ? 'No applications match your search.' : 'No applications found.'}
                </p>
              </div>
            )}

            {/* Application grid */}
            {!isLoading && !error && filteredApps.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredApps.map((app) => {
                  const isLaunchingApp = isLaunching(app.id);
                  const tone = getAppFallbackTone(app);
                  const iconSrc = getAppIconSource(app);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => launchApplication(app.id, app.name)}
                      disabled={isLaunchingApp}
                      className={`group flex flex-col items-start gap-2 rounded-lg border p-3 transition-colors hover:border-[#496957]/50 hover:bg-[#f8f9f5] active:bg-[#e9ede5] disabled:opacity-60 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 ${
                        isLaunchingApp ? 'border-[#496957]/50 bg-[#eff6ff]' : `border-transparent bg-[${tone.backgroundColor}]`
                      }`}
                      aria-label={`Launch ${app.name}`}
                    >
                      <div className="w-full flex items-start gap-3">
                        {iconSrc ? (
                          <img
                            src={iconSrc}
                            alt=""
                            className="w-10 h-10 rounded-md object-cover border border-white flex-shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <div
                            className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 text-sm font-bold`}
                            style={{
                              backgroundColor: tone.borderColor,
                              color: tone.color,
                            }}
                          >
                            {tone.label}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-[#2e4037] text-sm leading-tight truncate group-hover:text-[#496957]">
                            {app.name}
                          </h4>
                          {app.category && (
                            <p className="text-[10px] text-[#7d8d82] truncate mt-0.5 uppercase tracking-wider">
                              {app.category}
                            </p>
                          )}
                        </div>
                      </div>
                      {isLaunchingApp ? (
                        <div className="mt-2 flex items-center gap-1 w-full">
                          <Loader2 className="w-3 h-3 animate-spin text-[#496957]" aria-hidden="true" />
                          <span className="text-[10px] text-[#496957] font-medium">{launchMessage}</span>
                        </div>
                      ) : (
                        <div className="mt-2 w-full flex items-center justify-between">
                          <Play className="w-3.5 h-3.5 text-[#496957] opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />
                          <span className="text-[10px] text-[#7d8d82]">Launch</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Success confirmation */}
          {launchMessage && !isLoading && (
            <div className="p-4 border-t border-[#d7dfd6] bg-[#f0fdf4]">
              <div className="flex items-center gap-2 p-2 rounded-lg">
                <CheckCircle2 className="w-4 h-4 text-[#10b981]" aria-hidden="true" />
                <span className="text-sm text-[#10b981] font-medium">{launchMessage}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </FocusTrap>
  );
}
