import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  CaretLeft, CaretRight, Heart, BookmarkSimple, ShareNetwork,
  DotsThreeVertical, Scissors, FilmStrip, SpeakerHigh, SpeakerSlash,
  Play, Pause, UserCircle, X,
} from '@phosphor-icons/react';
import { getMainPaddingLeft } from '../hooks/useSidebarState';

/*
 * SparkMode — IA-v2 §4.1 "火花"
 *
 * First-pass desktop prototype (mobile deferred).
 *
 * Layout (6:4 split):
 *   ┌──────────────────────────┬───────────────────────────┐
 *   │                          │  author row (avatar + 关注) │
 *   │                          │                            │
 *   │     (video 60%)          │  title · description        │
 *   │                          │  #tags                      │
 *   │  [<] navigate [>]        │                            │
 *   │                          │  [出镜 ✂️]   [接龙 🎬]        │
 *   │                          │                            │
 *   │                          │  Like · Save · Share · …    │
 *   └──────────────────────────┴───────────────────────────┘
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

  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const videoRef = useRef(null);

  const item = feed[index] ?? null;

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

  const goPrev = () => canPrev && setIndex((i) => i - 1);
  const goNext = () => canNext && setIndex((i) => i + 1);
  const togglePlay = () => setIsPlaying((v) => !v);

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

          {/* Close button — top-left circular icon, exits Spark → 发现 Tab
           * Dim by default (opacity 40%) to avoid stealing focus from video;
           * brightens on hover. Uses X (not CaretLeft) to avoid clash with
           * the prev arrow on the left middle.                              */}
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
