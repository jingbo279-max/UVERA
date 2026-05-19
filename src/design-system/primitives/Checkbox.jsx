import React from 'react';

/**
 * Checkbox — visionOS spec (Figma node 137:9566)
 *
 * Figma authoritative spec (REST API depth-fetch 5 + effects):
 *
 *   Unchecked Idle:
 *     fill:   rgba(0, 0, 0, 0.10) blend=LINEAR_BURN
 *     effect: inner-shadow rgba(0, 0, 0, 0.08) offset(1, 1.5) blur 4
 *     effect: inner-shadow rgba(255, 255, 255, 0.30) offset(0, -0.5) blur 1
 *     corner: 100 (full circle)
 *
 *   Unchecked Hover:
 *     同 Idle +
 *     Gaze Glow child:  32×32 ellipse, white, LAYER_BLUR 18px
 *
 *   Checked Idle:
 *     fill:   rgba(0, 145, 255, 1.0)  = #0091FF
 *     effect: BACKGROUND_BLUR 40px (backdrop-filter blur)
 *     child:  checkmark `􀆅` (SF Symbols) white opacity 0.96
 *
 *   Checked Hover:
 *     fill 1: rgba(10, 132, 255, 1.0) = #0A84FF (solid base)
 *     fill 2: GRADIENT_RADIAL  blend=NORMAL
 *             handles: center (0.5, 1.0) → top (0.505, 0.0)
 *             stops: 0% white 0.07 → 55.59% white 0.00
 *     fill 3: GRADIENT_RADIAL  blend=COLOR_DODGE
 *             同 handles
 *             stops: 0% rgba(94,94,94,0.14) → 73.85% rgba(94,94,94,0.00)
 *     Gaze Glow child + checkmark
 *
 * CSS approximation 取舍:
 *   - LINEAR_BURN blend on Unchecked fill — CSS 无精确等价,
 *     bg-black/10 + inner shadow stack 视觉等效 ("recessed" 凹陷感)
 *   - BACKGROUND_BLUR on Checked Idle — CSS backdrop-filter 实现
 *   - COLOR_DODGE blend on Hover gradient 2 — CSS background-blend-mode
 *     原生支持
 *   - Gaze Glow LAYER_BLUR 18 — CSS filter: blur(18px) on absolute
 *     positioned 32×32 white circle,溢出 4px (32-28=4)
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
      className={`group relative inline-flex items-center justify-center select-none ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${className}`.trim()}
      style={{ width: 28, height: 28 }}
      {...rest}
    >
      {/* Hidden native input — form submission + a11y tree */}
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

      {/* Main checkbox circle 28×28.
        * Unchecked spec (Leon 5/19 round-41,Figma node 137:9574 CSS panel
        * verbatim,State 1 lock-in):
        *   border-radius: 100px              (= rounded-full on 28×28)
        *   background: rgba(0, 0, 0, 0.10)
        *   background-blend-mode: plus-darker  (WebKit only,Chrome fallback)
        *   box-shadow:
        *     0 -0.5px 1px 0 rgba(255,255,255,0.30) inset,   ← white 高光 on top
        *     1px 1.5px 4px 0 rgba(0,0,0,0.08) inset           ← black 阴影 under
        *
        * 2026-05-19 round-42 — overflow:hidden 让 inside Gaze Glow (Hover
        * state 子 child) clip 到圆角 (Figma SVG clip-path rx=14)。 */}
      <span
        aria-hidden
        className="relative rounded-full flex items-center justify-center transition-colors overflow-hidden"
        style={{
          width: 28,
          height: 28,
          background: checked ? '#0091FF' : 'rgba(0, 0, 0, 0.10)',
          backgroundBlendMode: !checked ? 'plus-darker' : undefined,
          // round-43 (Leon, Figma node 137:9570 CSS panel verbatim):
          // backdrop-filter: blur(20px). Figma BACKGROUND_BLUR radius=40
          // → CSS blur(20px) via 2:1 conversion(跟 LAYER_BLUR 同 pattern)
          backdropFilter: checked ? 'blur(20px)' : undefined,
          WebkitBackdropFilter: checked ? 'blur(20px)' : undefined,
          boxShadow: !checked
            ? 'inset 0 -0.5px 1px rgba(255, 255, 255, 0.30), inset 1px 1.5px 4px rgba(0, 0, 0, 0.08)'
            : 'none',
        }}
      >
        {/* State 2 Hover Unchecked — Inside Gaze Glow (Figma node 137:9572
          * SVG verbatim,Leon round-42):
          *   <circle cx="21" cy="21" r="16" fill="white"/>   = 32×32 圆中
          *      心在(21,21)= box 右下偏移
          *   feGaussianBlur stdDeviation="9"   = CSS filter:blur(9px)
          *   opacity="0.15"                    = 15% group opacity
          *   mix-blend-mode: plus-lighter      = CSS standard,跨 browser ✓
          *   clipPath rect rx=14               = parent overflow:hidden 实现
          * Only Hover Unchecked,所以 !checked && group-hover trigger。 */}
        {!checked && (
          <span
            aria-hidden
            className={`absolute pointer-events-none transition-opacity duration-150 ${
              disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-[0.15]'
            }`}
            style={{
              width: 32,
              height: 32,
              left: 5,
              top: 5,
              borderRadius: '50%',
              background: 'rgb(255, 255, 255)',
              filter: 'blur(9px)',
              mixBlendMode: 'plus-lighter',
            }}
          />
        )}
        {/* State 4 Hover Checked overlay (Leon 5/19 round-44, Figma node
          * 137:9567 CSS panel verbatim):
          *   background:
          *     radial-gradient(101.08% 100% at 50% 100%,
          *       rgba(94, 94, 94, 0.14) 0%, rgba(94, 94, 94, 0.00) 73.85%),
          *     radial-gradient(100.02% 100% at 50% 100%,
          *       rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.00) 55.59%),
          *     #0A84FF;
          *   background-blend-mode: color-dodge, normal, normal;
          * Hover 时 fade-in (overlay 整个 swap idle blue to hover gloss)。 */}
        {checked && (
          <span
            aria-hidden
            className={`absolute inset-0 rounded-full pointer-events-none transition-opacity duration-150 ${
              disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
            }`}
            style={{
              background: 'radial-gradient(101.08% 100% at 50% 100%, rgba(94, 94, 94, 0.14) 0%, rgba(94, 94, 94, 0.00) 73.85%), radial-gradient(100.02% 100% at 50% 100%, rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.00) 55.59%), #0A84FF',
              backgroundBlendMode: 'color-dodge, normal, normal',
            }}
          />
        )}

        {/* State 4 Hover Checked Gaze Glow (Leon 5/19 round-45,Figma node
          * 137:9568 SVG verbatim):
          *   <circle cx="21" cy="21" r="16" fill="white"/>   = 32×32 同 State 2
          *   feGaussianBlur stdDeviation="9"                = CSS blur(9px)
          *   opacity="0.3"                                  = 30% (跟 State 2
          *      Unchecked 0.15 翻倍,checked 加亮 2×)
          *   mix-blend-mode: plus-lighter
          * 跟 State 2 spec 完全一致除 opacity (0.15 vs 0.30)。Position / size /
          * blur / blend 同源。 */}
        {checked && (
          <span
            aria-hidden
            className={`absolute pointer-events-none transition-opacity duration-150 ${
              disabled ? 'opacity-0' : 'opacity-0 group-hover:opacity-[0.3]'
            }`}
            style={{
              width: 32,
              height: 32,
              left: 5,
              top: 5,
              borderRadius: '50%',
              background: 'rgb(255, 255, 255)',
              filter: 'blur(9px)',
              mixBlendMode: 'plus-lighter',
            }}
          />
        )}

        {/* Checkmark — Figma `􀆅` SF Symbols glyph 跨平台 fallback 用 SVG path。
          * relative z-10 让它在 hover overlay 之上。 */}
        {checked && (
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden
            className="relative z-10"
          >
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
