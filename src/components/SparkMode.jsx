import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  CaretLeft, CaretRight, Heart, BookmarkSimple, ShareNetwork,
  DotsThreeVertical, Scissors, FilmStrip, SpeakerHigh, SpeakerSlash,
  Play, Pause, UserCircle, X, CornersOut, CornersIn, ArrowUp,
} from '@phosphor-icons/react';
import { getMainPaddingLeft } from '../hooks/useSidebarState';

/*
 * SparkMode — IA-v2 §4.1 "火花"
 *
 * Desktop layout (6:4 split):
 *   ┌──────────────────────────┬───────────────────────────┐
 *   │                          │  author row (avatar + 关注) │
 *   │     (video 60%)          │  title · description       │
 *   │  [<] navigate [>]        │  #tags                     │
 *   │                          │  [出镜 ✂️]   [接龙 🎬]       │
 *   │                          │  Like · Save · Share · …   │
 *   └──────────────────────────┴───────────────────────────┘
 *
 * Mobile layout (TikTok-style):
 *   - Video fills the entire screen (position:fixed, object-fit:cover)
 *   - Overlays: author+title+tags (bottom-left), actions (right column)
 *   - Swipe up/down to navigate; action overlays clear the BottomTabBar
 *   - Tap video → play/pause; fullscreen button → hide Header + BottomTabBar
 *
 * Controlled via `allItems` prop (parent passes shuffled media feed).
 */
export default function SparkMode({
  allItems = [],
  sidebarMode,
  isSmallScreen,
  likedItems,
  toggleLike,
  savedItems,
  toggleSave,
  isMuted,
  setIsMuted,
  onBack,
  onFullscreenChange,   // (isFullscreen: boolean) => void  — mobile only
}) {
  /* Feed: any video, prioritise 9:16 vertical but fall back to horizontal
   * when vertical pool is exhausted. object-contain + bg-black keeps all
   * aspect ratios visually acceptable.                                    */
  const feed = useMemo(() => {
    const videos = allItems.filter((i) => i.video);
    const vertical = videos.filter((i) => i.aspectRatio === '9/16');
    const others   = videos.filter((i) => i.aspectRatio !== '9/16');
    return [...vertical, ...others].slice(0, 20);
  }, [allItems]);

  const [index, setIndex]         = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);  // mobile-only fullscreen toggle
  const videoRef = useRef(null);

  /* Touch-swipe state (mobile navigation) */
  const touchStartY = useRef(null);

  const item = feed[index] ?? null;

  /* Notify parent when fullscreen changes (so it can hide Header/BottomTabBar) */
  useEffect(() => {
    onFullscreenChange?.(isFullscreen);
  }, [isFullscreen, onFullscreenChange]);

  /* Clear fullscreen on unmount (navigating away from Spark) */
  useEffect(() => {
    return () => { onFullscreenChange?.(false); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Auto-play on item change */
  useEffect(() => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = 0;
    if (isPlaying) {
      videoRef.current.play().catch(() => {});
    } else {
      videoRef.current.pause();
    }
  }, [index, isPlaying, item?.id]);

  const canPrev = index > 0;
  const canNext = index < feed.length - 1;

  const goPrev = useCallback(() => canPrev && setIndex((i) => i - 1), [canPrev]);
  const goNext = useCallback(() => canNext && setIndex((i) => i + 1), [canNext]);
  const togglePlay = useCallback(() => setIsPlaying((v) => !v), []);

  const isLiked = item && likedItems?.has(item.id);
  const isSaved = item && savedItems?.has(item.id);

  /* Mock tags and description (will be driven by data later) */
  const mockTags = ['#Trailer', '#AI-Generated', '#SciFi'];
  const mockDesc = 'An AI-generated film trailer — three minutes through space and time.';

  if (!item) {
    return (
      <div className={`flex-1 min-h-0 flex items-center justify-center text-label-secondary ${getMainPaddingLeft(sidebarMode)}`}>
        <p>No videos to play</p>
      </div>
    );
  }

  /* ════════════════════════════════════════════════════════════════════════
     MOBILE  — TikTok-style full-screen overlay
     ════════════════════════════════════════════════════════════════════════ */
  if (isSmallScreen) {
    /* Bottom padding so overlays don't overlap the BottomTabBar.
     * BottomTabBar: pt-[10px] + minHeight-50 + pb-max(safe-area,10px) ≈ 80px.
     * Add extra 8px breathing room → 88px + safe-area.                   */
    const OVERLAY_BOTTOM = 'calc(88px + env(safe-area-inset-bottom, 0px))';

    const handleTouchStart = (e) => {
      touchStartY.current = e.touches[0].clientY;
    };
    const handleTouchEnd = (e) => {
      if (touchStartY.current === null) return;
      const delta = touchStartY.current - e.changedTouches[0].clientY;
      touchStartY.current = null;
      if (delta > 60) goNext();
      else if (delta < -60) goPrev();
    };

    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 30,
          background: '#000',
          overflow: 'hidden',
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* ── Full-screen video ─────────────────────────────────────── */}
        <video
          ref={videoRef}
          key={item.id}
          src={item.video}
          poster={item.cover}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
          loop
          muted={isMuted}
          playsInline
          onClick={togglePlay}
        />

        {/* ── Gradient vignette ─────────────────────────────────────── */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0.25) 35%, transparent 60%)',
            pointerEvents: 'none',
          }}
        />

        {/* ── Play/Pause center indicator (when paused) ─────────────── */}
        {!isPlaying && (
          <div
            style={{
              position: 'absolute', inset: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              pointerEvents: 'none',
            }}
          >
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: 'rgba(0,0,0,0.50)', backdropFilter: 'blur(8px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Play size={28} weight="fill" style={{ color: 'white', marginLeft: 3 }} />
            </div>
          </div>
        )}

        {/* ── Overlay UI (hidden in true fullscreen) ─────────────────── */}
        {!isFullscreen && (
          <>
            {/* ─ Bottom-left: author + title + tags ──────────────────── */}
            <div style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 76,          // leave room for right action column
              paddingLeft: 16,
              paddingRight: 8,
              paddingBottom: OVERLAY_BOTTOM,
              pointerEvents: 'auto',
            }}>
              {/* Author row */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                  background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <UserCircle size={22} weight="fill" style={{ color: 'white' }} />
                </div>
                <span style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: 600, flexShrink: 0, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.artist ?? 'Creator'}
                </span>
                <button
                  onClick={() => setIsFollowing((v) => !v)}
                  style={{
                    height: 24, padding: '0 10px', borderRadius: 12, border: 'none',
                    background: isFollowing ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.88)',
                    color: isFollowing ? 'white' : '#111',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0,
                  }}
                >
                  {isFollowing ? 'Following' : '+ Follow'}
                </button>
              </div>

              {/* Title */}
              <p style={{ color: 'white', fontSize: 15, fontWeight: 600, marginBottom: 6, lineHeight: 1.35 }}>
                {item.title}
              </p>

              {/* Tags */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {mockTags.map((tag) => (
                  <span key={tag} style={{ color: 'rgba(255,255,255,0.72)', fontSize: 13, fontWeight: 500 }}>{tag}</span>
                ))}
              </div>
            </div>

            {/* ─ Right action column ─────────────────────────────────── */}
            <div style={{
              position: 'absolute',
              right: 12,
              bottom: 0,
              paddingBottom: OVERLAY_BOTTOM,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 20,
              pointerEvents: 'auto',
            }}>
              {/* Mute */}
              <MobileActionBtn
                onClick={() => setIsMuted?.(!isMuted)}
                icon={
                  isMuted
                    ? <SpeakerSlash size={26} weight="fill" style={{ color: 'white' }} />
                    : <SpeakerHigh  size={26} weight="fill" style={{ color: 'white' }} />
                }
                label={isMuted ? 'Muted' : 'Sound'}
              />

              {/* Like */}
              <MobileActionBtn
                onClick={() => toggleLike?.(item.id)}
                icon={<Heart size={28} weight={isLiked ? 'fill' : 'regular'} style={{ color: isLiked ? '#ff4d4f' : 'white' }} />}
                label={isLiked ? 'Liked' : 'Like'}
              />

              {/* Save */}
              <MobileActionBtn
                onClick={() => toggleSave?.(item.id)}
                icon={<BookmarkSimple size={26} weight={isSaved ? 'fill' : 'regular'} style={{ color: isSaved ? '#fbbf24' : 'white' }} />}
                label={isSaved ? 'Saved' : 'Save'}
              />

              {/* Share */}
              <MobileActionBtn
                icon={<ShareNetwork size={26} weight="regular" style={{ color: 'white' }} />}
                label="Share"
              />

              {/* More */}
              <MobileActionBtn
                icon={<DotsThreeVertical size={26} weight="bold" style={{ color: 'white' }} />}
                label="More"
              />

              {/* Enter fullscreen */}
              <MobileActionBtn
                onClick={() => setIsFullscreen(true)}
                icon={<CornersOut size={22} weight="bold" style={{ color: 'white' }} />}
                label="Full"
              />
            </div>

            {/* ─ Item counter ────────────────────────────────────────── */}
            <div style={{
              position: 'absolute',
              top: 60,       // below Header (≈52px)
              right: 16,
              color: 'rgba(255,255,255,0.55)',
              fontSize: 12, fontWeight: 500,
              pointerEvents: 'none',
            }}>
              {index + 1} / {feed.length}
            </div>

            {/* ─ Swipe-up hint (bottom-centre, just above BottomTabBar) ── */}
            {canNext && (
              <div style={{
                position: 'absolute',
                bottom: 'calc(100px + env(safe-area-inset-bottom, 0px))',
                left: '50%',
                transform: 'translateX(-50%)',
                pointerEvents: 'none',
                opacity: 0.38,
              }}>
                <ArrowUp size={16} weight="bold" style={{ color: 'white' }} />
              </div>
            )}
          </>
        )}

        {/* ── Fullscreen: exit button ────────────────────────────────── */}
        {isFullscreen && (
          <button
            onClick={() => setIsFullscreen(false)}
            style={{
              position: 'absolute',
              top: 'max(env(safe-area-inset-top, 0px), 16px)',
              right: 16,
              width: 36, height: 36, borderRadius: '50%',
              background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(8px)',
              border: 'none', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              zIndex: 31,
            }}
          >
            <CornersIn size={20} weight="bold" style={{ color: 'white' }} />
          </button>
        )}
      </div>
    );
  }

  /* ════════════════════════════════════════════════════════════════════════
     DESKTOP  — 6:4 split layout (unchanged)
     ════════════════════════════════════════════════════════════════════════ */
  return (
    <div className={`flex-1 min-h-0 overflow-hidden ${getMainPaddingLeft(sidebarMode)} pt-20 pb-6`}>
      <div className="h-full w-full flex gap-4 px-4">
        {/* ── Left: Video pane (60%) ───────────────────────────────
         * object-contain + bg-black lets any aspect ratio display
         * fully (no crop), with dark letterbox bars for immersion. */}
        <div className="flex-[6] relative rounded-2xl overflow-hidden bg-black">
          <video
            ref={videoRef}
            key={item.id}
            src={item.video}
            poster={item.cover}
            className="absolute inset-0 w-full h-full object-contain"
            loop
            muted={isMuted}
            playsInline
            onClick={togglePlay}
          />

          {/* Close button — top-left circular icon, exits Spark → 发现 Tab */}
          {onBack && (
            <button
              onClick={onBack}
              className="absolute top-4 left-4 z-10 w-10 h-10 rounded-full liquid-glass-prominent flex items-center justify-center cursor-pointer opacity-40 hover:opacity-100 hover:scale-[1.05] transition-all duration-200"
              aria-label="Close Spark"
            >
              <X size={18} weight="bold" className="text-white" />
            </button>
          )}

          {/* Gradient vignette at bottom for controls readability */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-40 pointer-events-none"
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.6), transparent)' }}
          />

          {/* Play/Pause center overlay when paused */}
          {!isPlaying && (
            <button
              onClick={togglePlay}
              className="absolute inset-0 flex items-center justify-center cursor-pointer"
              aria-label="Play"
            >
              <div className="w-20 h-20 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                <Play size={32} weight="fill" className="text-white ml-1" />
              </div>
            </button>
          )}

          {/* Prev/Next arrows */}
          <button
            onClick={goPrev}
            disabled={!canPrev}
            className={`absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full liquid-glass-prominent flex items-center justify-center transition-all ${
              canPrev ? 'hover:scale-105 cursor-pointer opacity-100' : 'opacity-30 cursor-not-allowed'
            }`}
            aria-label="Previous"
          >
            <CaretLeft size={20} weight="bold" className="text-white" />
          </button>
          <button
            onClick={goNext}
            disabled={!canNext}
            className={`absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full liquid-glass-prominent flex items-center justify-center transition-all ${
              canNext ? 'hover:scale-105 cursor-pointer opacity-100' : 'opacity-30 cursor-not-allowed'
            }`}
            aria-label="Next"
          >
            <CaretRight size={20} weight="bold" className="text-white" />
          </button>

          {/* Bottom controls: play/pause + mute + progress index */}
          <div className="absolute left-4 right-4 bottom-4 flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="w-10 h-10 rounded-full liquid-glass-prominent flex items-center justify-center cursor-pointer"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <Pause size={18} weight="fill" className="text-white" />
              ) : (
                <Play size={18} weight="fill" className="text-white ml-0.5" />
              )}
            </button>
            <button
              onClick={() => setIsMuted?.(!isMuted)}
              className="w-10 h-10 rounded-full liquid-glass-prominent flex items-center justify-center cursor-pointer"
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? (
                <SpeakerSlash size={18} weight="regular" className="text-white" />
              ) : (
                <SpeakerHigh size={18} weight="regular" className="text-white" />
              )}
            </button>
            <div className="flex-1" />
            <span className="text-xs font-medium text-white/80 tabular-nums">
              {index + 1} / {feed.length}
            </span>
          </div>
        </div>

        {/* ── Right: Info / Actions pane (40%) ─────────────────── */}
        <aside className="flex-[4] flex flex-col min-w-0 overflow-y-auto rounded-2xl liquid-glass p-6">
          {/* Author row */}
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center flex-shrink-0">
              <UserCircle size={28} weight="fill" className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-semibold text-label truncate">
                {item.artist ?? 'Anonymous Creator'}
              </p>
              <p className="text-xs text-label-secondary truncate">
                @{(item.artist ?? 'creator').toLowerCase().replace(/\s+/g, '')}
              </p>
            </div>
            <button
              onClick={() => setIsFollowing((v) => !v)}
              className={`h-9 px-4 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                isFollowing
                  ? 'bg-background-secondary text-label-secondary'
                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
              }`}
            >
              {isFollowing ? 'Following' : '+ Follow'}
            </button>
          </div>

          {/* Title */}
          <h2 className="text-2xl font-semibold text-label mb-2 leading-tight">
            {item.title}
          </h2>

          {/* Description */}
          <p className="text-sm text-label-secondary leading-relaxed mb-4">
            {mockDesc}
          </p>

          {/* Tags */}
          <div className="flex flex-wrap gap-2 mb-8">
            {mockTags.map((tag) => (
              <span
                key={tag}
                className="h-7 px-3 rounded-full bg-background-secondary text-label-secondary text-xs font-medium flex items-center"
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Primary CTAs — Cast-Me / Remix */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            <button
              className="h-12 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Scissors size={18} weight="bold" />
              Cast Me
            </button>
            <button
              className="h-12 rounded-full liquid-glass-prominent text-label text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FilmStrip size={18} weight="bold" />
              Remix
            </button>
          </div>

          {/* Secondary actions row */}
          <div className="flex items-center justify-around py-3 border-t border-background-tertiary">
            <ActionButton
              Icon={Heart}
              active={isLiked}
              activeColor="text-red-500"
              label={isLiked ? 'Liked' : 'Like'}
              onClick={() => toggleLike?.(item.id)}
            />
            <ActionButton
              Icon={BookmarkSimple}
              active={isSaved}
              activeColor="text-amber-400"
              label={isSaved ? 'Saved' : 'Save'}
              onClick={() => toggleSave?.(item.id)}
            />
            <ActionButton Icon={ShareNetwork} label="Share" />
            <ActionButton Icon={DotsThreeVertical} label="More" />
          </div>

          {/* Spacer */}
          <div className="flex-1" />

          {/* Bottom hint */}
          <p className="text-xs text-label-tertiary text-center mt-4">
            Arrow keys to switch · Click video to play/pause
          </p>
        </aside>
      </div>
    </div>
  );
}

/* ── Desktop secondary action button ───────────────────────────────────── */
function ActionButton({ Icon, active = false, activeColor = 'text-label', label, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1 px-3 py-1 cursor-pointer group"
    >
      <div className="w-10 h-10 rounded-full flex items-center justify-center group-hover:bg-background-secondary transition-colors">
        <Icon
          size={22}
          weight={active ? 'fill' : 'regular'}
          className={active ? activeColor : 'text-label-secondary group-hover:text-label'}
        />
      </div>
      <span className="text-[11px] text-label-tertiary">{label}</span>
    </button>
  );
}

/* ── Mobile TikTok-style action button ─────────────────────────────────── */
function MobileActionBtn({ icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
        background: 'none', border: 'none', cursor: 'pointer', padding: '4px 6px',
      }}
    >
      {icon}
      {label && (
        <span style={{ color: 'rgba(255,255,255,0.82)', fontSize: 11, fontWeight: 500, lineHeight: 1 }}>
          {label}
        </span>
      )}
    </button>
  );
}
