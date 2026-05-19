import React from 'react';

/**
 * Checkbox — visionOS spec (Figma node 137:9566)
 *
 * Spec(Figma authoritative):
 *   · Size: 28×28 圆形(corner=100/full)
 *   · Selected(checked):
 *      - Idle:  bg `#0091FF` + 白 checkmark (opacity 0.96)
 *      - Hover: bg `#0A84FF` + 32×32 white "Gaze Glow" ellipse
 *   · Unselected(unchecked):
 *      - Idle:  bg `rgba(0,0,0,0.10)`
 *      - Hover: 同上 + 32×32 white Gaze Glow
 *
 * Desktop hover ≈ visionOS gaze hover (用 pointer hover 触发同 visual)。
 *
 * Implementation:实现 ARIA checkbox 模式(role="checkbox" + aria-checked),
 * 隐藏的 `<input type="checkbox">` 保留 form submission 行为。Space/Enter
 * 键盘触发 toggle,onChange callback 用 synthetic event 兼容 native input
 * 接口 `e.target.checked`。
 *
 * @param {object} props
 * @param {boolean} [props.checked=false]
 * @param {(e: { target: { checked: boolean } }) => void} [props.onChange]
 * @param {boolean} [props.disabled=false]
 * @param {string} [props.className] - 加在 wrapper 上(用于 layout/spacing 调整)
 * @param {string} [props.id] - 可选,用于关联外部 label
 * @param {string} [props.name] - 可选,form name
 */
export function Checkbox({
  checked = false,
  onChange,
  disabled = false,
  className = '',
  id,
  name,
  ...rest
}) {
  const toggle = () => {
    if (disabled) return;
    onChange?.({ target: { checked: !checked } });
  };
  const handleKeyDown = (e) => {
    if (disabled) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      toggle();
    }
  };

  return (
    <div
      role="checkbox"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : 0}
      onClick={toggle}
      onKeyDown={handleKeyDown}
      className={`group relative inline-flex items-center justify-center select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${className}`.trim()}
      {...rest}
    >
      {/* Hidden native input — 保留 form submission + accessibility tree */}
      <input
        type="checkbox"
        checked={checked}
        onChange={() => {}}
        disabled={disabled}
        id={id}
        name={name}
        tabIndex={-1}
        className="sr-only"
        aria-hidden
      />
      {/* visionOS Gaze Glow — 32×32 white ellipse 围绕 checkbox,hover 时显
        * 出现(Figma Hover variant 子元素)。pointer-events-none 让 hover
        * 仍触发在父 div 上。 */}
      <span
        aria-hidden
        className={`absolute w-8 h-8 rounded-full bg-white pointer-events-none transition-opacity ${
          disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
        }`}
      />
      {/* Main checkbox circle — 28×28 (w-7 h-7) */}
      <span
        aria-hidden
        className={`relative w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
          checked
            ? `bg-[#0091FF] ${disabled ? '' : 'group-hover:bg-[#0A84FF]'}`
            : `bg-black/10 ${disabled ? '' : 'group-hover:bg-black/15'}`
        }`}
      >
        {checked && (
          /* Checkmark — Figma 用 `􀆅` SF Symbols glyph,跨平台 fallback 用
           * SVG path。stroke white opacity 0.96 (Figma spec)。 */
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path
              d="M3.5 8.5L6.5 11.5L12.5 5.5"
              stroke="white"
              strokeOpacity="0.96"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
    </div>
  );
}

export default Checkbox;
