import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { AuthProvider, useAuth, useIsAuthenticated, useIsAuthInitialized } from './context/AuthContext';
import { Sidebar } from './components/Sidebar';
import { HomePage } from './pages/HomePage';
import { ChatPage } from './pages/ChatPage';
import { ComputerPage } from './pages/ComputerPage';
import { FilesPage } from './pages/FilesPage';
import { TasksPage } from './pages/TasksPage';
import { SettingsPage } from './pages/SettingsPage';
import { SessionsPage } from './pages/SessionsPage';
import { CodingWorkspacePage } from './pages/CodingWorkspacePage';
import { GroupsWorkspacePage } from './pages/GroupsWorkspacePage';
import { LoginPage } from './pages/AuthPage';
import { PageTransition } from './components/PageTransition';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WelcomeModal } from './components/WelcomeModal';
import { CommandPalette } from './components/CommandPalette';
import { isWelcomeCompleted, markWelcomeCompleted } from './services/welcome';
import { useState, useEffect, useCallback } from 'react';

declare global {
  interface Window {
    __AURAOS_REACT_MOUNTED__?: boolean;
    __AURAOS_REACT_MOUNT_TIME__?: number;
    __AURAOS_BOOT__?: {
      html_injected?: boolean;
      js_injected?: boolean;
      root_exists?: boolean;
      root_innerHTML_len?: number;
      root_sample?: string;
      react_mounted?: boolean;
      react_mount_time?: number | null;
      errors?: string[];
      unhandled_rejections?: string[];
      root_check_error?: string;
    };
  }
}

function AppContent() {
  const { currentPage } = useNavigation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const { isInitialized } = useAuth();
  const isAuthenticated = useIsAuthenticated();
  const isAuthInitialized = useIsAuthInitialized();

  console.log('[AppContent] render', { showWelcome, currentPage, sidebarCollapsed, isAuthenticated, isInitialized });

  // Global keyboard listener for Command Palette (Ctrl+K)
  const handleGlobalKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      setCommandPaletteOpen(true);
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [handleGlobalKeyDown]);

  // Check if welcome should be shown on first launch
  useEffect(() => {
    console.log('[AppContent] useEffect: checking welcome state', {
      isWelcomeCompleted: isWelcomeCompleted(),
    });
    if (!isWelcomeCompleted()) {
      const timer = setTimeout(() => {
        console.log('[AppContent] timeout: showing welcome modal');
        setShowWelcome(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleWelcomeComplete = () => {
    console.log('[AppContent] handleWelcomeComplete called');
    markWelcomeCompleted();
    console.log('[AppContent] markWelcomeCompleted done, setting showWelcome=false');
    setShowWelcome(false);
  };

  const handleWelcomeSkip = () => {
    console.log('[AppContent] handleWelcomeSkip called');
    markWelcomeCompleted();
    console.log('[AppContent] markWelcomeCompleted done, setting showWelcome=false');
    setShowWelcome(false);
  };

  // Update CSS custom property for sidebar width
  useEffect(() => {
    const desktop = document.querySelector('.desktop') as HTMLElement;
    if (desktop) {
      desktop.style.setProperty('--sidebar-width', sidebarCollapsed ? '64px' : '208px');
    }
  }, [sidebarCollapsed]);

  // Show loading state while auth initializes
  if (!isAuthInitialized) {
    return (
      <div className="desktop flex items-center justify-center bg-[#f2f4ef]">
        <div className="flex flex-col items-center justify-center">
          <div className="w-16 h-16 rounded-full border-4 border-[#496957]/20 border-t-[#496957] animate-spin mb-4" />
          <p className="text-[#7d8d82]">Initializing AuraOS...</p>
        </div>
      </div>
    );
  }

  // Show login page if not authenticated
  if (!isAuthenticated) {
    return (
      <ErrorBoundary
        onError={(error, errorInfo) => {
          console.error(
            '[App] Uncaught error in login UI:',
            error,
            errorInfo?.componentStack || 'No stack trace available',
          );
        }}
      >
        <LoginPage />
      </ErrorBoundary>
      );
    }

  return (
    <>
      <WelcomeModal
        isOpen={showWelcome}
        onClose={handleWelcomeSkip}
        onComplete={handleWelcomeComplete}
      />
      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
      />
      <ErrorBoundary
        onError={(error, errorInfo) => {
          console.error(
            '[App] Uncaught error in main application UI:',
            error,
            errorInfo?.componentStack || 'No stack trace available',
          );
        }}
      >
        <div className="desktop" role="application" aria-label="AuraOS Desktop Interface">
          <Sidebar isCollapsed={sidebarCollapsed} onToggleCollapse={setSidebarCollapsed} />
          <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
            <div className="flex-1 relative min-h-0 overflow-hidden">
              {/* All pages are mounted persistently; only the active one is visible */}
              <div className={`absolute inset-0 ${currentPage === 'home' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'home'} className="h-full">
                  <ErrorBoundary>
                    <HomePage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'chat' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'chat'} className="h-full">
                  <ErrorBoundary>
                    <ChatPage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'computer' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'computer'} className="h-full">
                  <ErrorBoundary>
                    <ComputerPage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'files' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'files'} className="h-full">
                  <ErrorBoundary>
                    <FilesPage isActive={currentPage === 'files'} />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'tasks' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'tasks'} className="h-full">
                  <ErrorBoundary>
                    <TasksPage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'settings' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'settings'} className="h-full">
                  <ErrorBoundary>
                    <SettingsPage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'sessions' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'sessions'} className="h-full">
                  <ErrorBoundary>
                    <SessionsPage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'coding' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'coding'} className="h-full">
                  <ErrorBoundary>
                    <CodingWorkspacePage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
              <div className={`absolute inset-0 ${currentPage === 'groups' ? 'block' : 'hidden'}`}>
                <PageTransition isActive={currentPage === 'groups'} className="h-full">
                  <ErrorBoundary>
                    <GroupsWorkspacePage />
                  </ErrorBoundary>
                </PageTransition>
              </div>
            </div>
          </main>
        </div>
      </ErrorBoundary>
    </>
  );
}

export default function App() {
  // Genuine React mount marker - set when React commits its first render.
  // This is the definitive signal that React has mounted into #root.
  useEffect(() => {
    window.__AURAOS_REACT_MOUNTED__ = true;
    window.__AURAOS_REACT_MOUNT_TIME__ = Date.now();
    console.log('[App] React mounted at', window.__AURAOS_REACT_MOUNT_TIME__);
  }, []);

  return (
    <ErrorBoundary
      onError={(error, errorInfo) => {
        console.error(
          '[App] Top-level ErrorBoundary caught error:',
          error,
          errorInfo?.componentStack || 'No stack trace available',
        );
      }}
    >
      <NavigationProvider>
        <AuthProvider>
          <AppContent />
        </AuthProvider>
      </NavigationProvider>
    </ErrorBoundary>
  );
}