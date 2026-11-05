import * as React from 'react';
import { ReactNode, useState, useRef } from 'react';

interface TooltipProps {
  children: ReactNode;
  content: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
  disabled?: boolean;
}

export function Tooltip({ children, content, position = 'top', disabled = false }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const childRef = useRef<HTMLElement>(null);

  const showTooltip = () => {
    if (!disabled) setIsVisible(true);
  };
  const hideTooltip = () => setIsVisible(false);

  // Clone child and add event listeners
  const childWithProps = React.isValidElement(children)
    ? React.cloneElement(children as React.ReactElement, {
        ref: childRef,
        onMouseEnter: showTooltip,
        onMouseLeave: hideTooltip,
        onFocus: showTooltip,
        onBlur: hideTooltip,
      })
    : children;

  if (!isVisible || disabled) return childWithProps;

  return (
    <>
      {childWithProps}
      <div
        className="fixed z-50 px-2 py-1 text-[10px] font-medium text-white bg-[#2e4037] rounded shadow-lg pointer-events-none animate-fade-in"
        style={{
          transform: getTransform(position),
        }}
      >
        {content}
      </div>
    </>
  );
}

function getTransform(position: string): string {
  switch (position) {
    case 'top': return 'translate(-50%, calc(-100% - 8px))';
    case 'bottom': return 'translate(-50%, 8px)';
    case 'left': return 'translate(calc(-100% - 8px), -50%)';
    case 'right': return 'translate(8px, -50%)';
    default: return 'translate(-50%, calc(-100% - 8px))';
  }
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