import { ReactNode } from 'react';

export function PageTransition({ children, isActive, className = '' }: { children: ReactNode; isActive: boolean; className?: string }) {
  if (!isActive) return null;

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
      aria-hidden={!isActive}
    >
      {children}
    </div>
  );
}