import * as React from 'react';
import { ReactNode, useState, useRef, useLayoutEffect, useCallback, useId } from 'react';

interface TooltipProps {
  children: ReactNode;
  content: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  disabled?: boolean;
}

type AnyRef = React.Ref<HTMLElement> | undefined;

function setRef(ref: AnyRef, node: HTMLElement | null) {
  if (!ref) return;
  if (typeof ref === 'function') {
    ref(node);
  } else {
    (ref as React.MutableRefObject<HTMLElement | null>).current = node;
  }
}

export function Tooltip({ children, content, position = 'top', disabled = false }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const tooltipId = useId();

  const showTooltip = useCallback(() => {
    if (!disabled) setIsVisible(true);
  }, [disabled]);

  const hideTooltip = useCallback(() => {
    setIsVisible(false);
  }, []);

  // Position the tooltip next to its trigger, clamped to the viewport.
  useLayoutEffect(() => {
    if (!isVisible) return;
    const trigger = triggerRef.current;
    const tooltip = tooltipRef.current;
    if (!trigger || !tooltip) return;

    const updatePosition = () => {
      const rect = trigger.getBoundingClientRect();
      const tooltipRect = tooltip.getBoundingClientRect();

      let top = 0;
      let left = 0;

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

      const margin = 8;
      const maxLeft = window.innerWidth - tooltipRect.width - margin;
      const maxTop = window.innerHeight - tooltipRect.height - margin;
      left = Math.min(Math.max(left, margin), Math.max(margin, maxLeft));
      top = Math.min(Math.max(top, margin), Math.max(margin, maxTop));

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
  }, [isVisible, position, content]);

  // Clone the child, preserving its own handlers and ref, and add tooltip behaviour.
  let childWithProps = children;
  if (React.isValidElement(children)) {
    const child = children as React.ReactElement & { ref?: AnyRef };
    const childProps = (child.props ?? {}) as {
      onMouseEnter?: React.MouseEventHandler;
      onMouseLeave?: React.MouseEventHandler;
      onFocus?: React.FocusEventHandler;
      onBlur?: React.FocusEventHandler;
      onKeyDown?: React.KeyboardEventHandler;
    };

    childWithProps = React.cloneElement(child as React.ReactElement<any>, {
      ref: (node: HTMLElement | null) => {
        triggerRef.current = node;
        setRef(child.ref, node);
      },
      onMouseEnter: (e: React.MouseEvent) => {
        childProps.onMouseEnter?.(e);
        showTooltip();
      },
      onMouseLeave: (e: React.MouseEvent) => {
        childProps.onMouseLeave?.(e);
        hideTooltip();
      },
      onFocus: (e: React.FocusEvent) => {
        childProps.onFocus?.(e);
        showTooltip();
      },
      onBlur: (e: React.FocusEvent) => {
        childProps.onBlur?.(e);
        hideTooltip();
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        childProps.onKeyDown?.(e);
        if (e.key === 'Escape') {
          hideTooltip();
        }
      },
      'aria-describedby': isVisible ? tooltipId : undefined,
    });
  }

  if (disabled) return <>{childWithProps}</>;

  return (
    <>
      {childWithProps}
      {isVisible && (
        <div
          ref={tooltipRef}
          id={tooltipId}
          className="fixed z-50 px-2 py-1 text-[10px] font-medium text-white bg-[#2e4037] rounded shadow-lg pointer-events-none"
          role="tooltip"
          style={{ left: '0px', top: '0px', maxWidth: 'calc(100vw - 16px)' }}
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
      <span className="inline-flex" tabIndex={0}>
        <button
          {...props}
          disabled
          className={`opacity-50 cursor-not-allowed ${className}`}
          aria-disabled="true"
          aria-label={title}
        >
          {children}
        </button>
      </span>
    </Tooltip>
  );
}
