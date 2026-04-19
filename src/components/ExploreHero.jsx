import React from 'react';
import { Sparkle, Play } from '@phosphor-icons/react';
import { getMainPaddingLeft } from '../hooks/useSidebarState';

/**
 * ExploreHero V1 — Explore home landing hero
 * Figma: TODO (Uvera Design System → Hero → ExploreHero-V1)
 *
 * Bounded gradient card sized to match the MasonryGrid content width.
 * No carousel, no autoplay, no video — Cloudflare Stream hero (V2) will
 * be a separate iteration once assets land.
 *
 * iOS 26 alignment:
 *   - Gradient uses --gradient-hero-explore (token, auto light/dark)
 *   - Typography uses --color-label / --color-label-secondary
 *   - Primary CTA: iOS .filled (violet gradient)
 *   - Secondary CTA: iOS .bordered capsule (glass over hero)
 *   - Layout padding mirrors MasonryGrid.section (pl 92 / pr 56 desktop, px 16 mobile)
 *   - Content is center-aligned (block axis + text-align)
 *
 * @param {string} sidebarMode - Sidebar state for padding calculation
 * @param {boolean} isSmallScreen - Mobile breakpoint flag
 * @param {(label: 'explore-spark' | 'start-creating') => void} onCtaClick
 */
const HERO_HEIGHT_DESKTOP = 240;
const HERO_HEIGHT_MOBILE  = 220;

export default function ExploreHero({ sidebarMode, isSmallScreen, onCtaClick }) {
  const height = isSmallScreen ? HERO_HEIGHT_MOBILE : HERO_HEIGHT_DESKTOP;

  return (
    /* Outer wrapper inherits the sidebar offset so left edge aligns with MasonryGrid.
       Top padding clears the fixed NavigationBar (same value the masonry used pre-Hero). */
    <div
      className={getMainPaddingLeft(sidebarMode)}
      style={{
        paddingTop: isSmallScreen ? '80px' : '96px',
      }}
    >
      {/* Inner container: mirrors MasonryGrid.section horizontal padding */}
      <div
        style={{
          paddingLeft:  isSmallScreen ? '16px' : '92px',
          paddingRight: isSmallScreen ? '16px' : '56px',
        }}
      >
        <section
          className="relative overflow-hidden rounded-3xl"
          style={{
            height,
            background: 'var(--gradient-hero-explore)',
          }}
        >
          {/* ── Content — center-aligned (block + text) ── */}
          <div
            className="h-full flex flex-col items-center justify-center text-center"
            style={{
              padding: isSmallScreen ? '24px' : '40px 48px',
            }}
          >
            <div className="max-w-xl mx-auto">
              <p
                className="uppercase mb-2 text-label-secondary"
                style={{ fontSize: '11px', fontWeight: 600, letterSpacing: '0.2em' }}
              >
                AI-native music &amp; video platform
              </p>
              <h1
                className="font-semibold text-label leading-[1.05] mb-2"
                style={{
                  fontSize: isSmallScreen ? '1.75rem' : '2.25rem',
                  letterSpacing: '-0.02em',
                }}
              >
                Create without limits
              </h1>
              <p
                className="text-label-secondary mb-4"
                style={{
                  fontSize: isSmallScreen ? '0.875rem' : '0.9375rem',
                  lineHeight: 1.45,
                }}
              >
                Your ideas. Your music. Your story — fully produced by AI.
              </p>

              <div className="flex flex-wrap gap-2 justify-center">
                {/* Primary CTA — iOS .filled */}
                <button
                  type="button"
                  onClick={() => onCtaClick?.('explore-spark')}
                  className="flex items-center gap-2 rounded-full cursor-pointer transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
                  style={{
                    padding: '10px 18px',
                    fontSize: '14px',
                    fontWeight: 600,
                    color: '#fff',
                    background:
                      'linear-gradient(135deg, var(--color-raw-violet-600) 0%, #9333ea 100%)',
                    boxShadow: '0 6px 20px rgba(124, 58, 237, 0.28)',
                    border: '1px solid rgba(255,255,255,0.12)',
                  }}
                >
                  <Sparkle size={14} weight="fill" />
                  Explore Spark
                </button>

                {/* Secondary CTA — iOS .bordered capsule w/ glass */}
                <button
                  type="button"
                  onClick={() => onCtaClick?.('start-creating')}
                  className="liquid-glass-clear flex items-center gap-2 rounded-full cursor-pointer transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
                  style={{
                    padding: '10px 18px',
                    fontSize: '14px',
                    fontWeight: 600,
                    color: 'var(--color-label)',
                  }}
                >
                  <Play size={14} weight="fill" />
                  Start Creating
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
