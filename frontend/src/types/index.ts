export type PageName = 'home' | 'chat' | 'computer' | 'files' | 'tasks' | 'settings' | 'sessions' | 'coding' | 'groups';

export interface NavItem {
  id: PageName;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active?: boolean;
}

export interface PageProps {
  onNavigate?: (page: PageName) => void;
}