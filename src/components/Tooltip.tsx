import * as React from 'react';
import { ReactNode, useState, useRef, useCallback } from 'react';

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

interface DisabledButtonProps {
  children: ReactNode;
  title: string;
  className?: string;
  onClick?: never;
  disabled?: never;
  [key: string]: any;
}

export function DisabledButton({
  children,
  title,
  className = '',
  ...props
}: DisabledButtonProps) {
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