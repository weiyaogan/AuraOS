import { ReactNode, useEffect, useState } from 'react';

interface PageTransitionProps {
  children: ReactNode;
  isActive: boolean;
  className?: string;
}

export function PageTransition({ children, isActive, className = '' }: PageTransitionProps) {
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (isActive) {
      setIsExiting(false);
    } else {
      setIsExiting(true);
    }
  }, [isActive]);

  return (
    <div
      className={`${className} transition-all duration-200 ease-out ${
        isExiting
          ? 'opacity-0 scale-95 pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
      style={{ 
        willChange: 'opacity, transform',
        position: isActive ? 'relative' : 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
      }}
      hidden={!isActive && !isExiting}
      aria-hidden={!isActive}
    >
      {children}
    </div>
  );
}