import * as React from 'react';
import { ReactNode, useState, useRef, useEffect, useCallback, useId } from 'react';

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
  const tooltipId = useId();

  const showTooltip = useCallback(() => {
    if (!disabled) setIsVisible(true);
  }, [disabled]);

  const hideTooltip = useCallback(() => {
    setIsVisible(false);
  }, []);

  // Position tooltip relative to trigger using only CSS transform (no absolute left/top)
  useEffect(() => {
    if (!isVisible || !triggerRef.current || !tooltipRef.current) return;

    const updatePosition = () => {
      const trigger = triggerRef.current!;
      const tooltip = tooltipRef.current!;
      const rect = trigger.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();

      let transform = '';

      switch (position) {
        case 'top':
          transform = `translate(-50%, calc(-100% - 8px))`;
          break;
        case 'bottom':
          transform = `translate(-50%, 8px)`;
          break;
        case 'left':
          transform = `translate(calc(-100% - 8px), -50%)`;
          break;
        case 'right':
          transform = `translate(8px, -50%)`;
          break;
      }

      // Keep tooltip in viewport by adjusting transform
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      // Calculate where the tooltip would be with the base transform
      let left = 0, top = 0;
      const triggerCenterX = rect.left + rect.width / 2;
      const triggerCenterY = rect.top + rect.height / 2;

      switch (position) {
        case 'top':
          left = triggerCenterX - tooltipRect.width / 2;
          top = rect.top - tooltipRect.height - 8;
          break;
        case 'bottom':
          left = triggerCenterX - tooltipRect.width / 2;
          top = rect.bottom + 8;
          break;
        case 'left':
          left = rect.left - tooltipRect.width - 8;
          top = triggerCenterY - tooltipRect.height / 2;
          break;
        case 'right':
          left = rect.right + 8;
          top = triggerCenterY - tooltipRect.height / 2;
          break;
      }

      // Apply viewport constraints
      if (left < 8) left = 8;
      if (left + tooltipRect.width > viewportWidth - 8) left = viewportWidth - tooltipRect.width - 8;
      if (top < 8) top = 8;
      if (top + tooltipRect.height > viewportHeight - 8) top = viewportHeight - tooltipRect.height - 8;

      // Convert constrained position to transform
      // The tooltip is positioned at (0,0) with transform-origin center, so we need to calculate the delta
      const baseLeft = triggerCenterX - tooltipRect.width / 2;
      const baseTop = position === 'top' ? rect.top - tooltipRect.height - 8 : rect.bottom + 8;
      
      const deltaX = left - baseLeft;
      const deltaY = top - baseTop;

      if (deltaX !== 0 || deltaY !== 0) {
        transform += ` translate(${deltaX}px, ${deltaY}px)`;
      }

      tooltip.style.transform = transform;
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);

    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isVisible, position]);

  // Clone child and add event listeners while preserving existing ones
  const childWithProps = React.isValidElement(children)
    ? React.cloneElement(children as React.ReactElement, {
        ref: triggerRef,
        onMouseEnter: (e: React.MouseEvent) => {
          children.props?.onMouseEnter?.(e);
          showTooltip();
        },
        onMouseLeave: (e: React.MouseEvent) => {
          children.props?.onMouseLeave?.(e);
          hideTooltip();
        },
        onFocus: (e: React.FocusEvent) => {
          children.props?.onFocus?.(e);
          showTooltip();
        },
        onBlur: (e: React.FocusEvent) => {
          children.props?.onBlur?.(e);
          hideTooltip();
        },
        'aria-describedby': isVisible ? tooltipId : undefined,
      })
    : children;

  if (disabled) return childWithProps;

  return (
    <>
      {childWithProps}
      {isVisible && (
        <div
          ref={tooltipRef}
          id={tooltipId}
          className="fixed z-50 px-2 py-1 text-[10px] font-medium text-white bg-[#2e4037] rounded shadow-lg pointer-events-none animate-fade-in"
          role="tooltip"
          style={{
            left: '0px',
            top: '0px',
            transformOrigin: 'center',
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