/**
 * Welcome/Onboarding Modal
 *
 * First-time setup experience for AuraOS.
 * Introduces the application and its features.
 */

import { useState, useEffect, useRef } from 'react';
import { 
  MessageSquare, Cpu, FolderOpen, CheckSquare, Settings, 
  ChevronRight, ChevronLeft, User 
} from 'lucide-react';
import { FocusTrap } from './FocusTrap';
import { Tooltip } from './Tooltip';
import { setUserName } from '../services/userName';

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

interface Feature {
  id: number;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  color: string;
  bg: string;
}

const FEATURES: Feature[] = [
  {
    id: 1,
    icon: MessageSquare,
    title: 'Chat',
    description: 'Communicate with AuraOS using natural language. Ask questions, give commands, or just chat. AuraOS responds locally for simple queries and can use AI providers when configured.',
    color: '#496957',
    bg: '#ecfdf5',
  },
  {
    id: 2,
    icon: Cpu,
    title: 'Computer',
    description: 'View detailed system specifications including CPU, memory, storage, GPU, and network information. Monitor resource usage in real-time.',
    color: '#3b82f6',
    bg: '#eff6ff',
  },
  {
    id: 3,
    icon: FolderOpen,
    title: 'Files',
    description: 'Browse your local filesystem through My Files. Import files and folders into Workspace for AuraOS to use during tasks. Drag and drop or use the upload button.',
    color: '#8b5cf6',
    bg: '#faf5ff',
  },
  {
    id: 4,
    icon: CheckSquare,
    title: 'Tasks',
    description: 'View supported tasks and their progress. Track activity history of what AuraOS has done. Filter by status and source. Clear history when needed.',
    color: '#f59e0b',
    bg: '#fffbeb',
  },
  {
    id: 5,
    icon: Settings,
    title: 'Settings',
    description: 'Configure AuraOS to your preferences. Adjust appearance, notifications, privacy options, storage, and advanced developer settings.',
    color: '#6b7280',
    bg: '#f5f6f2',
  },
];

export function WelcomeModal({ isOpen, onClose, onComplete }: WelcomeModalProps) {
  console.log('[WelcomeModal] render', { isOpen, currentStep: undefined });

  const [currentStep, setCurrentStep] = useState(0);
  const [showSkip, setShowSkip] = useState(true);
  const [userName, setUserNameInput] = useState('');
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const skipBtnRef = useRef<HTMLButtonElement>(null);
  const completeBtnRef = useRef<HTMLButtonElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  console.log('[WelcomeModal] mounted', { isOpen });

  // Focus management
  useEffect(() => {
    console.log('[WelcomeModal] focus effect', { isOpen, currentStep });
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (currentStep === 0) {
        nextBtnRef.current?.focus();
      } else if (currentStep === 1) {
        nameInputRef.current?.focus();
      } else if (currentStep === FEATURES.length + 2) {
        completeBtnRef.current?.focus();
      } else {
        nextBtnRef.current?.focus();
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [isOpen, currentStep]);

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' && currentStep < FEATURES.length + 2) {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft' && currentStep > 0) {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
        // Don't trigger on form inputs
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentStep]);

  const handleNext = () => {
    if (currentStep < FEATURES.length + 2) {
      setCurrentStep(currentStep + 1);
      if (currentStep === FEATURES.length + 1) {
        setShowSkip(false);
      }
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
      setShowSkip(true);
    }
  };

  const handleNameSubmit = () => {
    const trimmed = userName.trim();
    if (!trimmed) return;
    setUserName(trimmed);
    handleNext();
  };

  const handleComplete = () => {
    console.log('[WelcomeModal] handleComplete called');
    onComplete();
  };

  const handleSkip = () => {
    console.log('[WelcomeModal] handleSkip called');
    onComplete();
  };

  useEffect(() => {
    return () => {
      console.log('[WelcomeModal] unmounted');
    };
  }, []);

  if (!isOpen) return null;

  const isWelcomeStep = currentStep === 0;
  const isNameStep = currentStep === 1;
  const isFeatureStep = currentStep > 1 && currentStep <= FEATURES.length + 1;
  const isCompleteStep = currentStep === FEATURES.length + 2;
  const totalSteps = FEATURES.length + 3; // Welcome + Name + Features + Complete

  return (
    <FocusTrap active={isOpen} onEscape={onClose}>
      <div className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
        <div className="relative w-full max-w-2xl mx-auto my-auto bg-white rounded-xl shadow-xl" style={{ maxHeight: '90vh' }}>
          {/* Progress Indicator */}
          <div className="p-5 border-b border-[#d7dfd6] bg-[#f5f6f2] rounded-t-xl">
            <div className="flex items-center gap-2 mb-2">
              {Array.from({ length: totalSteps }, (_, i) => (
                <div key={i} className="flex-1 h-1.5 rounded-full transition-all" style={{
                  backgroundColor: i <= currentStep ? '#496957' : '#d7dfd6',
                  transition: 'background-color 0.3s ease',
                }} />
              ))}
            </div>
            <div className="flex justify-between text-[11px] text-[#7d8d82]">
              <span>Welcome</span>
              {isFeatureStep && <span>Feature {currentStep} of {FEATURES.length}</span>}
              {isCompleteStep && <span>Complete</span>}
            </div>
          </div>

          <div className="p-6 max-h-[65vh] overflow-y-auto">
            {/* Step 0: Welcome Screen */}
            {isWelcomeStep && (
              <div className="text-center">
                <div className="w-20 h-20 rounded-2xl bg-[#496957]/10 flex items-center justify-center mx-auto mb-6">
                  <svg
                    width={40}
                    height={40}
                    viewBox="0 0 100 100"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                    className="filter drop-shadow-[0_0_8px_rgba(73,105,87,0.3)]"
                  >
                    <rect x="6" y="6" width="88" height="88" rx="12" fill="#263a32" />
                    <path
                      d="M23 76 L46 27 Q50 18 55 27 L78 76 M37 62 Q50 55 64 62"
                      stroke="#d6e4d8"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <h1 id="welcome-title" className="text-2xl font-semibold text-[#2e4037] mb-3">Welcome to AuraOS</h1>
                <p className="text-lg text-[#7d8d87] mb-6 max-w-md mx-auto">
                  AuraOS is your local-first, open-source autonomous computer agent.
                  Designed to help you get things done while keeping your data private.
                </p>
                <div className="bg-[#f5f6f2] border border-[#d7dfd6] rounded-xl p-4 max-w-md mx-auto text-left">
                  <p className="text-sm font-medium text-[#2e4037] mb-2">What makes AuraOS different:</p>
                  <ul className="text-sm text-[#7d8d87] space-y-1">
                    <li className="flex items-center gap-2"><span className="w-5 h-5 rounded-full bg-[#496957]/10 text-[#496957] flex items-center justify-center">✓</span> Runs locally — no cloud required</li>
                    <li className="flex items-center gap-2"><span className="w-5 h-5 rounded-full bg-[#496957]/10 text-[#496957] flex items-center justify-center">✓</span> Open source — transparent and auditable</li>
                    <li className="flex items-center gap-2"><span className="w-5 h-5 rounded-full bg-[#496957]/10 text-[#496957] flex items-center justify-center">✓</span> You control your data and permissions</li>
                    <li className="flex items-center gap-2"><span className="w-5 h-5 rounded-full bg-[#496957]/10 text-[#496957] flex items-center justify-center">✓</span> Works offline for core features</li>
                  </ul>
                </div>
              </div>
            )}

            {/* Step 1: Name Entry */}
            {isNameStep && (
              <div className="text-center">
                <div className="w-16 h-16 rounded-2xl bg-[#496957]/10 flex items-center justify-center mx-auto mb-6">
                  <User className="w-8 h-8 text-[#496957]" aria-hidden="true" />
                </div>
                <h1 id="welcome-title" className="text-2xl font-semibold text-[#2e4037] mb-3">What should I call you?</h1>
                <p className="text-lg text-[#7d8d87] mb-8 max-w-md mx-auto">
                  This helps personalize your experience. You can change it later in Settings.
                </p>
                <div className="flex flex-col items-center gap-3 max-w-md mx-auto">
                  <div className="relative w-full">
                    <label htmlFor="welcome-name" className="block text-sm font-medium text-[#2e4037] mb-1">
                      Your name
                    </label>
                    <input
                      id="welcome-name"
                      ref={nameInputRef}
                      type="text"
                      value={userName}
                      onChange={(e) => setUserNameInput(e.target.value)}
                      placeholder="Enter your name"
                      className="w-full px-4 py-3 bg-white border border-[#d7dfd6] rounded-xl text-sm text-[#2e4037] focus:outline-none focus:border-[#496957] focus:ring-1 focus:ring-[#496957]/20"
                      maxLength={50}
                      autoFocus
                    />
                  </div>
                  <button
                    onClick={handleNameSubmit}
                    disabled={!userName.trim()}
                    className="px-6 py-2.5 text-sm font-medium text-white rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
                    style={{ backgroundColor: userName.trim() ? '#496957' : '#d7dfd6' }}
                    aria-label="Continue with name"
                  >
                    Continue
                  </button>
                  <button
                    onClick={handleSkip}
                    className="px-4 py-2 text-sm font-medium text-[#7d8d82] hover:text-[#2e4037] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
                    aria-label="Skip entering name"
                  >
                    Skip
                  </button>
                </div>
              </div>
            )}

            {/* Feature Steps */}
            {isFeatureStep && (() => {
              const feature = FEATURES[currentStep - 2];
              return (
                <div className="text-center" key={currentStep}>
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6`} style={{ backgroundColor: feature.bg, color: feature.color }}>
                    <feature.icon className="w-8 h-8" aria-hidden="true" />
                  </div>
                  <h2 className="text-xl font-semibold text-[#2e4037] mb-3">{feature.title}</h2>
                  <p className="text-[#7d8d87] max-w-md mx-auto leading-relaxed">{feature.description}</p>
                </div>
              );
            })()}

            {/* Complete Step */}
            {isCompleteStep && (
              <div className="text-center">
                <div className="w-16 h-16 rounded-2xl bg-[#10b981]/10 flex items-center justify-center mx-auto mb-6">
                  <CheckSquare className="w-8 h-8 text-[#10b981]" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-semibold text-[#2e4037] mb-3">You're all set!</h2>
                <p className="text-[#7d8d87] mb-6 max-w-md mx-auto">
                  AuraOS is ready to help. Start by exploring the sidebar navigation or try asking something in Chat.
                </p>
                <div className="bg-[#f5f6f2] border border-[#d7dfd6] rounded-xl p-4 max-w-md mx-auto text-left">
                  <p className="text-sm font-medium text-[#2e4037] mb-2">Quick tips:</p>
                  <ul className="text-sm text-[#7d8d87] space-y-1">
                    <li className="flex items-center gap-2"><kbd className="px-1.5 py-0.5 bg-white border border-[#d7dfd6] rounded text-[10px] font-mono">Ctrl</kbd> + <kbd className="px-1.5 py-0.5 bg-white border border-[#d7dfd6] rounded text-[10px] font-mono">K</kbd> Focus chat input</li>
                    <li className="flex items-center gap-2">Drag files to <span className="font-medium">Workspace</span> to import</li>
                    <li className="flex items-center gap-2">Right-click files for more options</li>
                    <li className="flex items-center gap-2">Visit <span className="font-medium">Settings</span> to customize</li>
                  </ul>
                </div>
              </div>
            )}
          </div>

          {/* Navigation Buttons */}
          <div className="flex items-center justify-between p-5 border-t border-[#d7dfd6] bg-white rounded-b-xl">
            {/* Previous / Skip */}
            <div className="flex items-center gap-3">
              {!isWelcomeStep && !isCompleteStep && (
                <button
                  ref={prevBtnRef}
                  onClick={handlePrev}
                  className="px-4 py-2 text-sm font-medium text-[#7d8d82] bg-white border border-[#d7dfd6] rounded-lg hover:bg-[#d7dfd6] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
                >
                  <ChevronLeft className="w-4 h-4 inline mr-1" aria-hidden="true" />
                  Back
                </button>
              )}
              {showSkip && (
                <Tooltip content="Skip the introduction and go directly to AuraOS" position="top">
                  <button
                    ref={skipBtnRef}
                    onClick={handleSkip}
                    className="px-4 py-2 text-sm font-medium text-[#7d8d82] hover:text-[#2e4037] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
                  >
                    Skip
                  </button>
                </Tooltip>
              )}
            </div>

            {/* Next / Complete */}
            <div className="flex items-center gap-3">
              {!isCompleteStep && (
                <button
                  ref={nextBtnRef}
                  onClick={handleNext}
                  className="px-5 py-2.5 text-sm font-medium text-white rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#496957]/60 focus-visible:ring-offset-2"
                  style={{ backgroundColor: '#496957' }}
                >
                  {isFeatureStep && currentStep < FEATURES.length ? (
                    <>
                      Next
                      <ChevronRight className="w-4 h-4 inline ml-1" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      Continue
                      <ChevronRight className="w-4 h-4 inline ml-1" aria-hidden="true" />
                    </>
                  )}
                </button>
              )}
              {isCompleteStep && (
                <button
                  ref={completeBtnRef}
                  onClick={handleComplete}
                  className="px-6 py-2.5 text-sm font-medium text-white rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10b981]/60 focus-visible:ring-offset-2"
                  style={{ backgroundColor: '#10b981' }}
                >
                  <CheckSquare className="w-4 h-4 inline mr-1" aria-hidden="true" />
                  Get Started
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </FocusTrap>
  );
}