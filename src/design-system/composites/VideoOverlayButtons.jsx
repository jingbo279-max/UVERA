import React from 'react';
import { ArrowCounterClockwise } from '@phosphor-icons/react';

/**
 * VideoOverlayButtons — shared end-of-playback / video-pane buttons used by
 * both SparkMode (immerse) and Library work-detail modal.
 *
 * 2026-05-17 Leon — created so the same recipe lives in one place. Modify
 * here and all video-overlay buttons stay visually identical.
 *
 * NOT here (intentional):
 *   - Back button: use the existing <OverlayCtrlBtn> composite from this
 *     same folder (already shared, already T-1a glass). The CaretLeft icon
 *     is passed as children.
 *   - SparkMode desktop end-overlay (line ~1817) uses a smaller "subtle"
 *     variant with glass-liquid-hero class. That variant is intentionally
 *     different (per 2026-05-06 Leon's End-of-play 布局重组 spec). When/if
 *     we unify desktop too, accept a `variant="subtle"` prop on the two
 *     components below.
 */

/* ── VideoReplayButton ────────────────────────────────────────────────
 * 64×64 glass-circle with counter-clockwise arrow.
 * Spec: rgba(0,0,0,0.52) + blur(8px), no border, ArrowCounterClockwise
 *       size 28 weight bold white.
 * Mounted as the primary "play again from start" hero CTA when video ends.
 */
export function VideoReplayButton({ onClick, ariaLabel = 'Replay', className = '', style }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`flex items-center justify-center cursor-pointer transition-colors ${className}`}
      style={{
        width: 64, height: 64, borderRadius: '50%',
        background: 'rgba(0,0,0,0.52)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        border: 'none', padding: 0,
        ...style,
      }}
    >
      <ArrowCounterClockwise size={28} weight="bold" style={{ color: 'white' }} />
    </button>
  );
}

/* ── VideoEndCTAButton ────────────────────────────────────────────────
 * h-38 glass-pill, icon + label. Used as the secondary CTA next to Replay.
 * Spec: rgba(255,255,255,0.14) + blur(12px), border rgba(255,255,255,0.28),
 *       font 14 600, gap-8, padding 0/18.
 * Caller provides icon (Phosphor component) + label children.
 *   - Spark immerse: icon={TreeStructure}, label="Branch"
 *   - Library work-detail: icon={MagicWand}, label="Continue this story"
 */
export function VideoEndCTAButton({ onClick, icon: Icon, children, ariaLabel, className = '', style }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`cursor-pointer ${className}`}
      style={{
        height: 38, padding: '0 18px', borderRadius: 19,
        background: 'rgba(255,255,255,0.14)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        color: 'white', fontSize: 14, fontWeight: 600,
        border: '1px solid rgba(255,255,255,0.28)',
        display: 'inline-flex', alignItems: 'center', gap: 8,
        ...style,
      }}
    >
      {Icon && <Icon size={16} weight="bold" />}
      {children}
    </button>
  );
}
