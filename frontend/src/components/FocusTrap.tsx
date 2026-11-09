import { ReactNode, useEffect, useRef } from 'react';

interface FocusTrapProps {
  children: ReactNode;
  active: boolean;
  onEscape?: () => void;
  onDeactivate?: () => void;
}

export function FocusTrap({ children, active, onEscape, onDeactivate }: FocusTrapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!active) return;

    previousActiveElement.current = document.activeElement as HTMLElement;
    const container = containerRef.current;
    
    if (container) {
      // Find first focusable element
      const focusableElements = container.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusableElements.length > 0) {
        focusableElements[0].focus();
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onEscape) {
        e.preventDefault();
        onEscape();
      }
      
      if (e.key === 'Tab') {
        const focusableElements = containerRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        
        if (focusableElements && focusableElements.length > 0) {
          const firstElement = focusableElements[0];
          const lastElement = focusableElements[focusableElements.length - 1];
          
          if (e.shiftKey && document.activeElement === firstElement) {
            e.preventDefault();
            lastElement.focus();
          } else if (!e.shiftKey && document.activeElement === lastElement) {
            e.preventDefault();
            firstElement.focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    
    return () => {
      console.log('[FocusTrap] cleanup: removing keydown listener, restoring focus');
      document.removeEventListener('keydown', handleKeyDown);
      if (previousActiveElement.current) {
        console.log('[FocusTrap] cleanup: calling focus() on previous element');
        previousActiveElement.current.focus();
      }
    };
  }, [active, onEscape]);

  useEffect(() => {
    if (!active && onDeactivate) {
      onDeactivate();
    }
  }, [active, onDeactivate]);

  return (
    <div ref={containerRef} tabIndex={-1}>
      {children}
    </div>
  );
}