import React, { forwardRef } from 'react';

/**
 * TextField — visionOS-style text input with glass background
 *
 * Provides a styled input/textarea with glass surface appearance,
 * focus ring using accent color, and Apple typography scale.
 *
 * @param {string} label - Optional label text (Apple caption style)
 * @param {boolean} multiline - Use textarea instead of input
 * @param {number} rows - Rows for textarea (default 4)
 * @param {string} error - Error message (shows destructive styling)
 * @param {string} className - Additional classes on the wrapper
 * @param {object} inputProps - Props passed to the input/textarea element
 */
const TextField = forwardRef(function TextField({
  label,
  multiline = false,
  rows = 4,
  error,
  className = '',
  ...inputProps
}, ref) {
  const baseCls = `
    w-full rounded-xl
    border border-background-tertiary bg-background
    px-4 py-3 text-sm text-label
    placeholder-label-quaternary
    focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50
    transition-all
  `;

  const errorCls = error
    ? 'border-destructive/50 focus:ring-destructive/30 focus:border-destructive/50'
    : '';

  const InputEl = multiline ? 'textarea' : 'input';

  return (
    <div className={className}>
      {label && (
        <label className="block text-xs font-medium text-label-tertiary mb-1.5">
          {label}
        </label>
      )}
      <InputEl
        ref={ref}
        className={`${baseCls} ${errorCls} ${multiline ? 'resize-none' : ''}`}
        {...(multiline ? { rows } : {})}
        {...inputProps}
      />
      {error && (
        <p className="mt-1.5 text-xs text-destructive">{error}</p>
      )}
    </div>
  );
});

export default TextField;
