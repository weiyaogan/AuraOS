import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { Sidebar } from './components/Sidebar';
import { HomePage } from './pages/HomePage';
import { ChatPage } from './pages/ChatPage';
import { ComputerPage } from './pages/ComputerPage';
import { FilesPage } from './pages/FilesPage';
import { TasksPage } from './pages/TasksPage';
import { SettingsPage } from './pages/SettingsPage';
import { PageTransition } from './components/PageTransition';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WelcomeModal } from './components/WelcomeModal';
import { isWelcomeCompleted, markWelcomeCompleted } from './services/welcome';
import { useState, useEffect } from 'react';

function AppContent() {
  const { currentPage } = useNavigation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  console.log('[AppContent] render', { showWelcome, currentPage, sidebarCollapsed });

  // Check if welcome should be shown on first launch
  useEffect(() => {
    console.log('[AppContent] useEffect: checking welcome state', {
      isWelcomeCompleted: isWelcomeCompleted(),
    });
    if (!isWelcomeCompleted()) {
      // Small delay to ensure app is fully rendered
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

  return (
    <>
      <WelcomeModal
        isOpen={showWelcome}
        onClose={handleWelcomeSkip}
        onComplete={handleWelcomeComplete}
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
            </div>
          </main>
        </div>
      </ErrorBoundary>
    </>
  );
}

export default function App() {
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
        <AppContent />
      </NavigationProvider>
    </ErrorBoundary>
  );
}