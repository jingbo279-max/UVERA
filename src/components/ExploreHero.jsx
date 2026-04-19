import React from 'react';
import { Sparkle, Play } from '@phosphor-icons/react';
import { getMainPaddingLeft } from '../hooks/useSidebarState';

/**
 * ExploreHero V1 — Explore home landing hero
 * Figma: TODO (Uvera Design System → Hero → ExploreHero-V1)
 *
 * Pure gradient + eyebrow + title + description + two CTAs.
 * No carousel, no autoplay, no video — Cloudflare Stream hero (V2) will
 * be a separate iteration once assets land.
 *
 * iOS 26 alignment:
 *   - Gradient uses --gradient-hero-explore (token, auto light/dark)
 *   - Typography uses --color-label / --color-label-secondary
 *   - Primary CTA: iOS .filled (violet gradient)
 *   - Secondary CTA: iOS .bordered capsule (glass over hero)
 *
 * @param {string} sidebarMode - Sidebar state for padding calculation
 * @param {boolean} isSmallScreen - Mobile breakpoint flag
 * @param {(label: 'explore-spark' | 'start-creating') => void} onCtaClick
 */
export default function ExploreHero({ sidebarMode, isSmallScreen, onCtaClick }) {
  return (
    <section
      className="relative w-full overflow-hidden"
      style={{ minHeight: isSmallScreen ? '56vh' : '64vh' }}
    >
      {/* ── Gradient backdrop — token-driven, theme-responsive ── */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{ background: 'var(--gradient-hero-explore)' }}
      />

      {/* ── Fade to page background at the bottom (seamless handoff to MasonryGrid) ── */}
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-24 -z-10"
        style={{
          background: 'linear-gradient(to bottom, transparent, var(--color-background))',
        }}
      />

      {/* ── Content ── */}
      <div
        className={`${getMainPaddingLeft(sidebarMode)} h-full flex items-end`}
        style={{
          minHeight: isSmallScreen ? '56vh' : '64vh',
          paddingTop: isSmallScreen ? '96px' : '120px',
          paddingBottom: isSmallScreen ? '48px' : '64px',
          paddingLeft: isSmallScreen ? '20px' : undefined,
          paddingRight: isSmallScreen ? '20px' : '32px',
        }}
      >
        <div className="max-w-2xl">
          <p
            className="uppercase mb-3 text-label-secondary"
            style={{ fontSize: '12px', fontWeight: 600, letterSpacing: '0.2em' }}
          >
            AI-native music &amp; video platform
          </p>
          <h1
            className="font-semibold text-label leading-[1.05] mb-4"
            style={{
              fontSize: isSmallScreen ? '2.5rem' : '4.25rem',
              letterSpacing: '-0.02em',
            }}
          >
            Create without limits
          </h1>
          <p
            className="text-label-secondary mb-8"
            style={{
              fontSize: isSmallScreen ? '1rem' : '1.125rem',
              maxWidth: '32rem',
              lineHeight: 1.5,
            }}
          >
            Your ideas. Your music. Your story — fully produced by AI.
          </p>

          <div className="flex flex-wrap gap-3">
            {/* Primary CTA — iOS .filled (violet gradient, white label) */}
            <button
              type="button"
              onClick={() => onCtaClick?.('explore-spark')}
              className="flex items-center gap-2 rounded-full cursor-pointer transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
              style={{
                padding: '12px 22px',
                fontSize: '15px',
                fontWeight: 600,
                color: '#fff',
                background:
                  'linear-gradient(135deg, var(--color-raw-violet-600) 0%, #9333ea 100%)',
                boxShadow: '0 8px 24px rgba(124, 58, 237, 0.28)',
                border: '1px solid rgba(255,255,255,0.12)',
              }}
            >
              <Sparkle size={16} weight="fill" />
              Explore Spark
            </button>

            {/* Secondary CTA — iOS .bordered capsule w/ glass over hero */}
            <button
              type="button"
              onClick={() => onCtaClick?.('start-creating')}
              className="liquid-glass-clear flex items-center gap-2 rounded-full cursor-pointer transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
              style={{
                padding: '12px 22px',
                fontSize: '15px',
                fontWeight: 600,
                color: 'var(--color-label)',
              }}
            >
              <Play size={16} weight="fill" />
              Start Creating
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
