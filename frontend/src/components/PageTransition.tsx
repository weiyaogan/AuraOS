import { ReactNode } from 'react';

export function PageTransition({ children, isActive, className = '' }: { children: ReactNode; isActive: boolean; className?: string }) {
  if (!isActive) return null;

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
      }}
      aria-hidden={!isActive}
    >
      {children}
    </div>
  );
}