import React, { useState } from 'react';
import { Sparkle, Play } from '@phosphor-icons/react';
import { getMainPaddingLeft } from '../hooks/useSidebarState';

/* Same compressed hero background as AuthPage (public/videos/hero-bg.mp4) */
const HERO_VIDEO  = '/videos/hero-bg.mp4';
const HERO_POSTER = '/videos/hero-bg-poster.jpg';

/**
 * ExploreHero V1 — Explore home landing hero
 * Figma: TODO (Uvera Design System → Hero → ExploreHero-V1)
 *
 * Bounded card sized to match the MasonryGrid content width.
 * Plays the shared /videos/hero-bg.mp4 (same asset as AuthPage) as an
 * ambient background, with a gradient fallback if the video fails.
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
const HERO_HEIGHT_DESKTOP = 320;
const HERO_HEIGHT_MOBILE  = 280;

export default function ExploreHero({ sidebarMode, isSmallScreen, onCtaClick }) {
  const height = isSmallScreen ? HERO_HEIGHT_MOBILE : HERO_HEIGHT_DESKTOP;
  const [videoError, setVideoError] = useState(false);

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
          {/* ── Ambient video background (muted, looping, falls back to gradient on error) ── */}
          {!videoError && (
            <video
              autoPlay loop muted playsInline
              poster={HERO_POSTER}
              onError={() => setVideoError(true)}
              className="absolute inset-0 w-full h-full object-cover"
              style={{ objectPosition: 'center 30%' }}
              src={HERO_VIDEO}
              aria-hidden
            />
          )}

          {/* Readability scrim — dark overlay so center-aligned text stays legible */}
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.35) 100%)',
            }}
          />

          {/* ── Content — center-aligned, white text on video + scrim ── */}
          <div
            className="relative h-full flex flex-col items-center justify-center text-center"
            style={{
              padding: isSmallScreen ? '20px 16px' : '40px 48px',
            }}
          >
            <div className="max-w-xl mx-auto">
              <p
                className="uppercase mb-2"
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  letterSpacing: '0.2em',
                  color: 'rgba(255,255,255,0.75)',
                }}
              >
                AI-native worldbuilding
              </p>
              <h1
                className="font-semibold leading-[1.05] mb-2"
                style={{
                  fontSize: isSmallScreen ? '1.75rem' : '2.5rem',
                  letterSpacing: '-0.02em',
                  color: '#fff',
                  textShadow: '0 2px 16px rgba(0,0,0,0.35)',
                }}
              >
                Parallel Worlds, Second Life
              </h1>
              <p
                className="mb-4"
                style={{
                  fontSize: isSmallScreen ? '0.8125rem' : '0.9375rem',
                  lineHeight: 1.45,
                  color: 'rgba(255,255,255,0.85)',
                  textShadow: '0 1px 8px rgba(0,0,0,0.3)',
                }}
              >
                New worlds. New stories. New selves — crafted by AI, lived by you.
              </p>

              <div className="flex flex-nowrap gap-2 justify-center">
                {/* Primary CTA — iOS .filled */}
                <button
                  type="button"
                  onClick={() => onCtaClick?.('explore-spark')}
                  className="flex items-center gap-2 rounded-full cursor-pointer whitespace-nowrap shrink-0 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
                  style={{
                    padding: isSmallScreen ? '9px 14px' : '10px 18px',
                    fontSize: isSmallScreen ? '13px' : '14px',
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

                {/* Secondary CTA — iOS .bordered capsule w/ glass (over-dark chrome) */}
                <button
                  type="button"
                  onClick={() => onCtaClick?.('start-creating')}
                  className="liquid-glass-prominent flex items-center gap-2 rounded-full cursor-pointer whitespace-nowrap shrink-0 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
                  style={{
                    padding: isSmallScreen ? '9px 14px' : '10px 18px',
                    fontSize: isSmallScreen ? '13px' : '14px',
                    fontWeight: 600,
                    color: '#fff',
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
