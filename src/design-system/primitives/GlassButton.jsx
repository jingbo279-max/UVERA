import React from 'react';

/**
 * GlassButton — iOS 26 HIG + visionOS-style glass icon button
 * Figma: TODO (Uvera Design System → Button → GlassButton)
 * iOS mapping: UIButtonConfiguration.filled / .bordered / .plain with glass material
 *
 * Wraps a single icon in a circular glass surface with hover feedback.
 * Maps to visionOS "Button - Symbol" (Mini/Small/Regular/Large/XL).
 *
 * @param {React.ReactNode} children - Icon element (e.g. <Moon size={20} />)
 * @param {'mini'|'small'|'regular'|'large'|'xl'} size - Button size preset
 * @param {'clear'|'prominent'|'tinted'} variant - Glass variant
 * @param {boolean} active - Whether button is in active/selected state
 * @param {string} className - Additional CSS classes
 * @param {object} props - Passed to <button>
 */

const SIZE_MAP = {
  mini:    'w-7 h-7',
  small:   'w-8 h-8',
  regular: 'w-10 h-10',
  large:   'w-12 h-12',
  xl:      'w-14 h-14',
};

export default function GlassButton({
  children,
  size = 'regular',
  variant = 'clear',
  active = false,
  className = '',
  ...props
}) {
  const glassCls = active
    ? 'glass-ctrl-on'
    : `glass-regular-${variant}`;

  return (
    <button
      className={`${SIZE_MAP[size]} rounded-full flex items-center justify-center cursor-pointer transition-all duration-300 ${glassCls} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
