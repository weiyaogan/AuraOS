import * as React from 'react';
import { ReactNode, useState, useRef, useEffect, useCallback } from 'react';

interface TooltipProps {
  children: ReactNode;
  content: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  disabled?: boolean;
}

export function Tooltip({ children, content, position = 'top', disabled = false }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const triggerRef = useRef<HTMLElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const showTooltip = useCallback(() => {
    if (!disabled) setIsVisible(true);
  }, [disabled]);

  const hideTooltip = useCallback(() => {
    setIsVisible(false);
  }, []);

  // Position tooltip relative to trigger
  useEffect(() => {
    if (!isVisible || !triggerRef.current || !tooltipRef.current) return;

    const updatePosition = () => {
      const trigger = triggerRef.current!;
      const tooltip = tooltipRef.current!;
      const rect = trigger.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();

      let top = 0, left = 0;

      switch (position) {
        case 'top':
          left = rect.left + rect.width / 2 - tooltipRect.width / 2;
          top = rect.top - tooltipRect.height - 8;
          break;
        case 'bottom':
          left = rect.left + rect.width / 2 - tooltipRect.width / 2;
          top = rect.bottom + 8;
          break;
        case 'left':
          left = rect.left - tooltipRect.width - 8;
          top = rect.top + rect.height / 2 - tooltipRect.height / 2;
          break;
        case 'right':
          left = rect.right + 8;
          top = rect.top + rect.height / 2 - tooltipRect.height / 2;
          break;
      }

      // Keep tooltip in viewport
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      if (left < 8) left = 8;
      if (left + tooltipRect.width > viewportWidth - 8) left = viewportWidth - tooltipRect.width - 8;
      if (top < 8) top = 8;
      if (top + tooltipRect.height > viewportHeight - 8) top = viewportHeight - tooltipRect.height - 8;

      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isVisible, position]);

  // Clone child and add event listeners
  const childWithProps = React.isValidElement(children)
    ? React.cloneElement(children as React.ReactElement, {
        ref: triggerRef,
        onMouseEnter: showTooltip,
        onMouseLeave: hideTooltip,
        onFocus: showTooltip,
        onBlur: hideTooltip,
      })
    : children;

  if (disabled) return childWithProps;

  // Position tooltip using CSS transform
  const getTransform = () => {
    switch (position) {
      case 'top': return 'translate(-50%, calc(-100% - 8px))';
      case 'bottom': return 'translate(-50%, 8px)';
      case 'left': return 'translate(calc(-100% - 8px), -50%)';
      case 'right': return 'translate(8px, -50%)';
    }
  };

  if (disabled) return childWithProps;

  return (
    <>
      {childWithProps}
      {isVisible && (
        <div
          ref={tooltipRef}
          className="fixed z-50 px-2 py-1 text-[10px] font-medium text-white bg-[#2e4037] rounded shadow-lg pointer-events-none animate-fade-in"
          role="tooltip"
          style={{
            left: '0px',
            top: '0px',
            transform: getTransform(),
          }}
        >
          {content}
        </div>
      )}
    </>
  );
}

export function DisabledButton({
  children,
  title,
  className = '',
  ...props
}: {
  children: ReactNode;
  title: string;
  className?: string;
  onClick?: never;
  disabled?: never;
  [key: string]: any;
}) {
  return (
    <Tooltip content={title} position="top">
      <button
        {...props}
        disabled
        className={`opacity-50 cursor-not-allowed ${className}`}
        aria-disabled="true"
        title={title}
      >
        {children}
      </button>
    </Tooltip>
  );
}