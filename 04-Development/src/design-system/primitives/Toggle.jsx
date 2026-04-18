import React from 'react';

/**
 * Toggle — visionOS-style toggle switch
 *
 * Uses glass-ctrl-on / glass-ctrl-off for the track,
 * with a white knob that slides left/right.
 * Maps to visionOS/iOS Toggle (On/Off × Light/Dark).
 *
 * @param {boolean} on - Current toggle state
 * @param {function} onToggle - Called when toggled
 * @param {'regular'|'small'} size - Toggle size
 * @param {boolean} disabled - Disabled state
 * @param {string} className - Additional CSS classes
 */
export default function Toggle({
  on = false,
  onToggle,
  size = 'regular',
  disabled = false,
  className = '',
  ...props
}) {
  const isSmall = size === 'small';
  const trackW = isSmall ? 'w-9' : 'w-[51px]';
  const trackH = isSmall ? 'h-5' : 'h-[31px]';
  const knobSize = isSmall ? 'w-4 h-4' : 'w-[27px] h-[27px]';
  const knobTranslate = on
    ? (isSmall ? 'translate-x-4' : 'translate-x-5')
    : '';

  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => !disabled && onToggle?.(!on)}
      disabled={disabled}
      className={`
        relative ${trackW} ${trackH} rounded-full
        ${on ? 'glass-ctrl-on' : 'glass-ctrl-off'}
        transition-all duration-300 cursor-pointer
        disabled:opacity-40 disabled:cursor-not-allowed
        ${className}
      `}
      {...props}
    >
      <span
        className={`
          absolute top-[2px] left-[2px]
          ${knobSize} rounded-full bg-white shadow-sm
          transition-transform duration-300 ease-in-out
          ${knobTranslate}
        `}
      />
    </button>
  );
}
