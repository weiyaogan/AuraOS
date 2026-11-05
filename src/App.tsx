import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { Sidebar } from './components/Sidebar';
import { HomePage } from './pages/HomePage';
import { ChatPage } from './pages/ChatPage';
import { ComputerPage } from './pages/ComputerPage';
import { FilesPage } from './pages/FilesPage';
import { TasksPage } from './pages/TasksPage';
import { SettingsPage } from './pages/SettingsPage';
import { PageTransition } from './components/PageTransition';
import { useState, useEffect } from 'react';

function AppContent() {
  const { currentPage, isTransitioning } = useNavigation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Update CSS custom property for sidebar width
  useEffect(() => {
    const desktop = document.querySelector('.desktop') as HTMLElement;
    if (desktop) {
      desktop.style.setProperty('--sidebar-width', sidebarCollapsed ? '64px' : '208px');
    }
  }, [sidebarCollapsed]);

  const renderPage = () => {
    switch (currentPage) {
      case 'home':
        return <HomePage />;
      case 'chat':
        return <ChatPage />;
      case 'computer':
        return <ComputerPage />;
      case 'files':
        return <FilesPage />;
      case 'tasks':
        return <TasksPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="desktop" role="application" aria-label="AuraOS Desktop Interface">
      <Sidebar isCollapsed={sidebarCollapsed} onToggleCollapse={setSidebarCollapsed} />
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <PageTransition isActive={!isTransitioning} className="flex-1">
          {renderPage()}
        </PageTransition>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <NavigationProvider>
      <AppContent />
    </NavigationProvider>
  );
}