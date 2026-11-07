/**
 * Approval Modal Component
 *
 * Reusable modal for requesting user approval before sensitive actions.
 * Matches AuraOS design system.
 */

import { ReactNode, useEffect, useRef } from 'react';
import { AlertTriangle, X, Check, Loader2, Info, AlertCircle } from 'lucide-react';
import { FocusTrap } from '../components/FocusTrap';
import { Tooltip } from '../components/Tooltip';
import { ApprovalRequest, ApprovalActionType } from '../services/approval';

interface ApprovalModalProps {
  approval: ApprovalRequest | null;
  onApprove: () => void;
  onCancel: () => void;
  isProcessing?: boolean;
}

const actionTypeIcons: Record<ApprovalActionType, ReactNode> = {
  delete_file: <AlertTriangle className="w-6 h-6" aria-hidden="true" />,
  delete_folder: <AlertTriangle className="w-6 h-6" aria-hidden="true" />,
  move_file: <Info className="w-6 h-6" aria-hidden="true" />,
  move_folder: <Info className="w-6 h-6" aria-hidden="true" />,
  copy_file: <Info className="w-6 h-6" aria-hidden="true" />,
  copy_folder: <Info className="w-6 h-6" aria-hidden="true" />,
  rename_file: <Info className="w-6 h-6" aria-hidden="true" />,
  rename_folder: <Info className="w-6 h-6" aria-hidden="true" />,
  create_folder: <Info className="w-6 h-6" aria-hidden="true" />,
  create_file: <Info className="w-6 h-6" aria-hidden="true" />,
  modify_permissions: <AlertTriangle className="w-6 h-6" aria-hidden="true" />,
  execute_command: <AlertCircle className="w-6 h-6" aria-hidden="true" />,
  launch_application: <Info className="w-6 h-6" aria-hidden="true" />,
  workspace_import: <Info className="w-6 h-6" aria-hidden="true" />,
  workspace_remove: <AlertTriangle className="w-6 h-6" aria-hidden="true" />,
  workspace_clear: <AlertTriangle className="w-6 h-6" aria-hidden="true" />,
  system_setting_change: <AlertCircle className="w-6 h-6" aria-hidden="true" />,
  custom: <Info className="w-6 h-6" aria-hidden="true" />,
};

const actionTypeColors: Record<ApprovalActionType, { bg: string; color: string }> = {
  delete_file: { bg: '#fef2f2', color: '#ef4444' },
  delete_folder: { bg: '#fef2f2', color: '#ef4444' },
  move_file: { bg: '#eff6ff', color: '#3b82f6' },
  move_folder: { bg: '#eff6ff', color: '#3b82f6' },
  copy_file: { bg: '#f0fdf4', color: '#10b981' },
  copy_folder: { bg: '#f0fdf4', color: '#10b981' },
  rename_file: { bg: '#fffbeb', color: '#f59e0b' },
  rename_folder: { bg: '#fffbeb', color: '#f59e0b' },
  create_folder: { bg: '#f0fdf4', color: '#10b981' },
  create_file: { bg: '#f0fdf4', color: '#10b981' },
  modify_permissions: { bg: '#fef2f2', color: '#ef4444' },
  execute_command: { bg: '#fef2f2', color: '#ef4444' },
  launch_application: { bg: '#eff6ff', color: '#3b82f6' },
  workspace_import: { bg: '#f0fdf4', color: '#10b981' },
  workspace_remove: { bg: '#fef2f2', color: '#ef4444' },
  workspace_clear: { bg: '#fef2f2', color: '#ef4444' },
  system_setting_change: { bg: '#fef2f2', color: '#ef4444' },
  custom: { bg: '#f5f6f2', color: '#7d8d82' },
};

export function ApprovalModal({ approval, onApprove, onCancel, isProcessing = false }: ApprovalModalProps) {
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const approveBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Focus the cancel button by default (safer default)
    setTimeout(() => cancelBtnRef.current?.focus(), 0);
  }, [approval]);

  if (!approval) return null;

  const { bg, color } = actionTypeColors[approval.type] ?? { bg: '#f5f6f2', color: '#7d8d82' };
  const Icon = actionTypeIcons[approval.type] ?? actionTypeIcons.custom;

  const timeRemaining = Math.max(0, Math.ceil((approval.expiresAt - Date.now()) / 1000));

  return (
    <FocusTrap active={true} onEscape={onCancel}>
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black/30 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="approval-title">
        <div className="relative w-full max-w-md mx-auto my-auto bg-white rounded-xl shadow-xl" style={{ maxHeight: '90vh' }}>
          <div className="flex items-center justify-between p-5 border-b border-[#d7dfd6] sticky top-0 bg-white">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0`} style={{ backgroundColor: bg, color }}>
                {Icon}
              </div>
              <div>
                <h3 id="approval-title" className="text-lg font-semibold text-[#2e4037]">Action Requires Approval</h3>
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-medium" style={{ backgroundColor: bg, color }}>
                  {approval.title}
                </span>
              </div>
            </div>
            <Tooltip content="Cancel and close" position="top">
              <button
                onClick={onCancel}
                className="p-2 rounded-lg text-[#7d8d82] hover:text-[#2e4037] hover:bg-[#d7dfd6] transition-colors"
                aria-label="Cancel approval request"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </Tooltip>
          </div>

          <div className="p-5 space-y-6 max-h-[60vh] overflow-y-auto">
            {/* Description */}
            <div>
              <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">What will happen</h4>
              <p className="text-[#2e4037]">{approval.description}</p>
            </div>

            {/* Details */}
            {Object.keys(approval.details).length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-[#7d8d82] uppercase tracking-wider mb-2">Details</h4>
                <div className="space-y-2">
                  {Object.entries(approval.details).map(([key, value]) => (
                    <div key={key} className="flex items-start gap-3 p-3 bg-[#f5f6f2] border border-[#d7dfd6] rounded-lg">
                      <span className="text-[11px] text-[#7d8d82] uppercase tracking-wider font-medium min-w-[100px]">
                        {key.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())}
                      </span>
                      <span className="font-mono text-[12px] text-[#2e4037] break-all flex-1">
                        {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Warning */}
            <div className="flex items-start gap-3 p-3 bg-[#fef2f2] border border-[#ef4444]/20 rounded-lg">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-[#ef4444]/10 text-[#ef4444]">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-[#b45454]">This action may be permanent</p>
                <p className="text-[12px] text-[#b45454]/80 mt-1">
                  Please review carefully before approving. This action cannot be easily undone.
                </p>
              </div>
            </div>

            {/* Countdown timer */}
            {timeRemaining > 0 && timeRemaining <= 30 && (
              <div className="flex items-center justify-center gap-2 text-[12px] font-medium" style={{ color }}>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Request expires in {timeRemaining}s</span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 p-5 border-t border-[#d7dfd6] bg-white rounded-b-xl sticky bottom-0">
            <Tooltip content="Cancel - do not perform this action" position="top">
              <button
                ref={cancelBtnRef}
                onClick={onCancel}
                disabled={isProcessing}
                className="px-5 py-2.5 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
              >
                Cancel
              </button>
            </Tooltip>
            <Tooltip content="Approve - perform this action" position="top">
              <button
                ref={approveBtnRef}
                onClick={onApprove}
                disabled={isProcessing}
                className="px-5 py-2.5 text-sm font-medium text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
                style={{ backgroundColor: isProcessing ? '#9ca3af' : color }}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" aria-hidden="true" />
                    Processing...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4 inline mr-2" aria-hidden="true" />
                    Approve
                  </>
                )}
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
    </FocusTrap>
  );
}