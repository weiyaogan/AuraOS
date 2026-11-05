import { createContext, useContext, useState, ReactNode, useCallback, useMemo } from 'react';
import type { PageName } from '../types';

interface NavigationContextType {
  currentPage: PageName;
  navigate: (page: PageName) => void;
  isTransitioning: boolean;
}

const NavigationContext = createContext<NavigationContextType | null>(null);

export function NavigationProvider({ children }: { children: ReactNode }) {
  const [currentPage, setCurrentPage] = useState<PageName>('home');
  const [isTransitioning, setIsTransitioning] = useState(false);

  const navigate = useCallback((page: PageName) => {
    if (page === currentPage) return;
    setIsTransitioning(true);
    setCurrentPage(page);
    // Brief transition delay
    setTimeout(() => setIsTransitioning(false), 150);
  }, [currentPage]);

  const value = useMemo(() => ({ currentPage, navigate, isTransitioning }), [currentPage, navigate, isTransitioning]);

  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
}

export function useNavigation() {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useNavigation must be used within a NavigationProvider');
  }
  return context;
}