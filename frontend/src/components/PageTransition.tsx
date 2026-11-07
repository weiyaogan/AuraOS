import { ReactNode } from 'react';

export function PageTransition({ children, isActive, className = '' }: { children: ReactNode; isActive: boolean; className?: string }) {
  // Always render children to preserve component state and DOM.
  // The isActive prop controls transition CSS classes.
  const transitionClass = isActive ? 'page-enter' : 'page-exit';

  return (
    <div
      className={`${className} ${transitionClass}`}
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