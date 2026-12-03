import {
  AlertCircle,
  ChevronRight,
  Eye,
  Loader2,
  Monitor,
  MousePointer,
  RefreshCw,
} from 'lucide-react';
import { Tooltip } from './Tooltip';
import { InspectionTree } from './InspectionTreeView';

const formatExeNameLocal = (path: string): string => {
  const parts = path.split('\\');
  return parts[parts.length - 1] || path;
};

/** Matches the backend ToolResult from computer_control_execute_tool. */
export interface ToolResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  requires_approval?: boolean;
  approval_id?: string;
}

/** Mirrors the Rust window info from desktop.list_windows. */
export interface InspectableWindow {
  title: string;
  handle: number;
  process_id: number;
  process_creation_time: string;
  executable_path: string;
  rect: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
}

/** Mirrors the Rust UI tree element from desktop.inspect_window.
 * Structure-only mode: name and help_text are NOT fetched from backend.
 * They are kept as optional for backward compatibility but will be undefined. */
export interface UIElement {
  control_type: string;
  automation_id?: string;
  class_name?: string;
  enabled: boolean;
  offscreen: boolean;
  is_password?: boolean;
  bounding_rect?: {
    left: number;
    top: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
  // Structure-only mode: name and help_text are NOT fetched from backend.
  // Kept as optional for backward compatibility - will be undefined.
  name?: never;
  help_text?: never;
  depth: number;
}

/** Inspection result from desktop.inspect_window. */
export interface InspectionResult {
  window: InspectableWindow;
  process: {
    process_id: number;
    executable_path: string;
  };
  ui_tree: UIElement[];
  element_count: number;
  max_depth_reached: number;
  truncated: boolean;
  truncation_reason: string | null;
}

interface InspectWindowTabProps {
  inspectableWindows: InspectableWindow[];
  isLoadingWindows: boolean;
  windowsError: string | null;
  selectedWindow: InspectableWindow | null;
  setSelectedWindow: (window: InspectableWindow | null) => void;
  onLoadWindows: () => Promise<void>;
  onInspect: (window: InspectableWindow) => Promise<void>;
  isInspecting: boolean;
  inspectError: string | null;
  inspectionResult: InspectionResult | null;
}

export function InspectWindowTab({
  inspectableWindows,
  isLoadingWindows,
  windowsError,
  selectedWindow,
  setSelectedWindow,
  onLoadWindows,
  onInspect,
  isInspecting,
  inspectError,
  inspectionResult,
}: InspectWindowTabProps) {
  return (
    <div className="max-w-6xl mx-auto h-full flex flex-col">
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#496957]/10 flex items-center justify-center">
              <Eye className="w-5 h-5 text-[#496957]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-[16px] font-semibold text-[#2e4037]">Inspect Window</h3>
              <p className="text-[11px] text-[#829087]">Select a window and inspect its accessible UI structure</p>
            </div>
          </div>
          <Tooltip content="Refresh window list" position="top">
            <button
              type="button"
              onClick={() => void onLoadWindows()}
              disabled={isLoadingWindows}
              aria-label="Refresh window list"
              className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#f5f6f2] transition-colors disabled:opacity-50 disabled:cursor-wait focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f6f2]"
            >
              <RefreshCw className={`w-5 h-5 ${isLoadingWindows ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </Tooltip>
        </div>

        {windowsError && (
          <div className="bg-white border border-[#b45454]/40 rounded-xl p-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0" aria-hidden="true" />
              <p className="text-[13px] text-[#2e4037]">{windowsError}</p>
            </div>
          </div>
        )}

        {inspectError && (
          <div className="bg-white border border-[#b45454]/40 rounded-xl p-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-[#b45454] flex-shrink-0" aria-hidden="true" />
              <p className="text-[13px] text-[#2e4037]">{inspectError}</p>
            </div>
          </div>
        )}

        <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between">
            <h4 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">
              Available Windows ({inspectableWindows.length})
            </h4>
            {isLoadingWindows && <Loader2 className="w-4 h-4 text-[#496957] animate-spin" aria-hidden="true" />}
          </div>
          <div className="divide-y divide-[#d7dfd6] max-h-[300px] overflow-auto">
            {inspectableWindows.length === 0 && !isLoadingWindows && (
              <div className="p-8 text-center text-[#829087]">
                <MousePointer className="w-12 h-12 mx-auto mb-3 text-[#c9d7cc]" aria-hidden="true" />
                <p className="text-sm font-medium text-[#7d8d82]">No inspectable windows found</p>
                <p className="text-xs text-[#829087] mt-1">Open an application like Notepad or Calculator, then click Refresh</p>
              </div>
            )}
            {inspectableWindows.map((window, index) => (
              <button
                key={`${window.handle}-${index}`}
                onClick={() => setSelectedWindow(window)}
                className={`w-full px-4 py-3 text-left hover:bg-[#f5f6f2] transition-colors ${
                  selectedWindow?.handle === window.handle
                    ? 'bg-[#eef2ed] border-l-2 border-[#496957]'
                    : ''
                }`}
                aria-current={selectedWindow?.handle === window.handle ? 'true' : 'false'}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#496957]/10 flex items-center justify-center flex-shrink-0">
                      <Monitor className="w-4 h-4 text-[#496957]" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[#2e4037] truncate" title={window.title}>
                        {window.title || 'Untitled Window'}
                      </p>
                      <p className="text-[11px] text-[#7d8d82] truncate">
                        PID: {window.process_id} · {formatExeNameLocal(window.executable_path || 'unknown')}
                      </p>
                    </div>
                  </div>
                  {selectedWindow?.handle === window.handle && (
                    <ChevronRight className="w-4 h-4 text-[#496957] flex-shrink-0" aria-hidden="true" />
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Tooltip content={selectedWindow ? `Inspect ${selectedWindow.title}` : 'Select a window first'} position="top">
              <button
                type="button"
                onClick={() => { if (selectedWindow) onInspect(selectedWindow); }}
                disabled={!selectedWindow || isInspecting}
                aria-label={selectedWindow ? `Inspect ${selectedWindow.title}` : 'Select a window to inspect'}
                className="flex items-center gap-2 px-4 py-2 bg-[#496957] text-white rounded-lg font-medium text-sm hover:bg-[#3d5a4a] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              >
                <Eye className="w-4 h-4" aria-hidden="true" />
                <span>{isInspecting ? 'Inspecting...' : 'Inspect Selected Window'}</span>
                {isInspecting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              </button>
            </Tooltip>
          </div>
          {selectedWindow && (
            <span className="text-[11px] text-[#7d8d82]">
              Ready to inspect: <span className="font-mono text-[#2e4037]">{selectedWindow.title}</span>
            </span>
          )}
        </div>

        {inspectionResult && (
          <div className="bg-white border border-[#d7dfd6] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#d7dfd6] bg-[#f5f6f2] flex items-center justify-between">
              <h4 className="text-[13px] font-semibold text-[#2e4037] uppercase tracking-wider">
                UI Tree ({inspectionResult.element_count} elements)
              </h4>
              <div className="flex items-center gap-3 text-[11px] text-[#7d8d82]">
                <span>Max depth: {inspectionResult.max_depth_reached}</span>
                {inspectionResult.truncated && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-[#fef3c7] text-[#92400e]">
                    Truncated: {inspectionResult.truncation_reason}
                  </span>
                )}
              </div>
            </div>
            <InspectionTree elements={inspectionResult.ui_tree} />
          </div>
        )}
      </div>
    </div>
  );
}

export default InspectWindowTab;