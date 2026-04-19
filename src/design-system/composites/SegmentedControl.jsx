import React from 'react';

/**
 * SegmentedControl — Figma 51:5972, adapted for dynamic segments array.
 * No modifications to visual spec; only Figma's static label1-5 props
 * replaced with a dynamic `segments` array.
 *
 * @param {Array<{value: string, label: string}>} segments
 * @param {string}   value      currently selected value
 * @param {function} onChange   called with new value on click
 * @param {string}   className  extra classes on container
 * @param {boolean}  overDark   true when floating over a dark bg (Spark / Hero)
 *                              switches to white-glass appearance for legibility
 */
export default function SegmentedControl({
  segments = [],
  value,
  onChange,
  className = '',
  overDark = false,
}) {
  return (
    <div
      className={`flex h-[36px] items-center justify-center overflow-clip px-[8px] py-[4px] relative rounded-[100px] ${className}`}
      style={overDark ? {
        background: 'rgba(255,255,255,0.16)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      } : {
        background: 'rgba(118,118,128,0.12)',
      }}
    >
      {segments.map((seg, i) => {
        const active     = seg.value === value;
        const prevActive = i > 0 && segments[i - 1].value === value;
        const showSep    = i > 0 && !active && !prevActive;

        return (
          <React.Fragment key={seg.value}>
            {/* Separator — hidden when adjacent to selected (Figma spec) */}
            {showSep && (
              <div
                className="h-full opacity-30 rounded-[0.5px] shrink-0 w-px"
                style={{ background: overDark ? 'rgba(255,255,255,0.6)' : '#8e8e93' }}
              />
            )}

            <button
              role="tab"
              aria-selected={active}
              onClick={() => onChange?.(seg.value)}
              className={`content-stretch flex flex-[1_0_0] h-full items-center min-w-px px-[10px] py-[3px] relative cursor-pointer ${active ? 'rounded-[7px]' : ''}`}
            >
              {/* Selected fill pill */}
              {active && (
                <div
                  className="absolute inset-[0_-4px] rounded-[20px] shadow-[0px_2px_20px_0px_rgba(0,0,0,0.06)]"
                  style={{ background: overDark ? 'rgba(255,255,255,0.92)' : 'var(--miscellaneous\\/segmented-control---selected-fill, white)' }}
                />
              )}

              {/* Label */}
              <p
                className={`flex-[1_0_0] h-[18px] leading-[18px] min-w-px overflow-hidden relative text-[14px] text-center text-ellipsis tracking-[-0.08px] whitespace-nowrap ${active ? 'font-semibold' : 'font-medium'}`}
                style={{
                  color: overDark
                    ? (active ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.85)')
                    : 'var(--labels\\/primary, black)',
                }}
              >
                {seg.label}
              </p>
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
