import React, { useState, useRef, useEffect } from 'react';

/**
 * Tooltip — visionOS-style glass tooltip
 *
 * Wraps children and shows a liquid-glass-clear tooltip on hover.
 * Auto-positions above the trigger with center alignment.
 *
 * @param {React.ReactNode} children - Trigger element
 * @param {string} content - Tooltip text
 * @param {'top'|'bottom'} position - Tooltip position (default: top)
 * @param {number} delay - Show delay in ms (default: 400)
 * @param {string} className - Additional classes on the wrapper
 */
export default function Tooltip({
  children,
  content,
  position = 'top',
  delay = 400,
  className = '',
}) {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef(null);

  const show = () => {
    timerRef.current = setTimeout(() => setVisible(true), delay);
  };

  const hide = () => {
    clearTimeout(timerRef.current);
    setVisible(false);
  };

  useEffect(() => {
    return () => clearTimeout(timerRef.current);
  }, []);

  if (!content) return children;

  const tooltipPos = position === 'bottom'
    ? 'top-full mt-2'
    : 'bottom-full mb-2';

  return (
    <div
      className={`relative inline-flex ${className}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {visible && (
        <div
          role="tooltip"
          className={`
            absolute ${tooltipPos} left-1/2 -translate-x-1/2
            liquid-glass-clear rounded-lg
            px-3 py-1.5 text-xs font-medium text-label
            whitespace-nowrap pointer-events-none z-50
          `}
          style={{
            animation: 'tooltipFadeIn 0.15s ease-out',
          }}
        >
          {content}
        </div>
      )}
    </div>
  );
}
