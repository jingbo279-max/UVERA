import React, { useRef, useEffect, useState } from 'react';
import {
  Play, Pause, SkipForward, SkipBack,
  SpeakerHigh, SpeakerSlash, Heart, ShareNetwork, DotsThreeVertical, Queue,
  Monitor, SquaresFour,
} from '@phosphor-icons/react';
import { SIDEBAR_MODE } from '../hooks/useSidebarState';

/* ── Shared glass button style (mirrors LightboxPlayer) ── */
const ctrlBtn = {
  width: '40px',
  height: '40px',
  borderRadius: '50%',
  backgroundColor: 'rgba(255,255,255,0.10)',
  border: 'none',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  transition: 'background 0.2s linear',
  flexShrink: 0,
};
const hi = (e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.28)'; };
const lo = (e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.10)'; };

/* Fallback gradient when no channel color is available */
const DEFAULT_GRADIENT = 'linear-gradient(135deg, #7C3AED 0%, #9333EA 50%, #4338CA 100%)';

/* Format seconds → "M:SS" */
const fmt = (s) =>
  !isFinite(s) || s < 0
    ? '─:──'
    : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* Skip button: dimmed + non-interactive when disabled */
const skipBtn = (enabled) => ({
  ...ctrlBtn,
  opacity: enabled ? 1 : 0.3,
  cursor: enabled ? 'pointer' : 'default',
});

export default function GridPlayer({
  isSmallScreen,
  sidebar,
  item,               /* current active media item (from gridPlayerItem in index.jsx) */
  channel,            /* current channel config (for thumbnail gradient) */
  isPlaying,
  setIsPlaying,
  isMuted,
  setIsMuted,
  likedItems,
  toggleLike,
  onSwitchToLightbox, /* () => void — switches to Lightbox view for current item */
  onPrev,             /* () => void | null */
  onNext,             /* () => void | null */
}) {
  /* ── Media refs (hidden: audio only, no display area) ── */
  const videoRef = useRef(null);
  const audioRef = useRef(null);

  /* ── Playback state ── */
  const [currentTime, setCurrentTime] = useState(0);
  const [duration,    setDuration]    = useState(0);
  const [volume,      setVolume]      = useState(0.8);

  /* ── Bar refs for drag-to-seek / drag-to-volume ── */
  const progressRef  = useRef(null);
  const volumeBarRef = useRef(null);

  /* Sync play / pause — same pattern as LightboxPlayer */
  useEffect(() => {
    const el = videoRef.current || audioRef.current;
    if (!el) return;
    if (isPlaying) el.play().catch(() => {});
    else           el.pause();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, item?.id]);

  /* Reset time display on item change */
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
  }, [item?.id]);

  /* Sync volume + mute */
  useEffect(() => {
    const sync = (el) => { if (el) { el.volume = volume; el.muted = isMuted; } };
    sync(videoRef.current);
    sync(audioRef.current);
  }, [volume, isMuted]);

  /* Track playback time; seeds volume/mute on freshly-mounted elements */
  useEffect(() => {
    const el = videoRef.current || audioRef.current;
    if (!el) return;
    el.volume = volume;
    el.muted  = isMuted;
    const onTime = () => setCurrentTime(el.currentTime);
    const onMeta = () => setDuration(el.duration);
    el.addEventListener('timeupdate',     onTime);
    el.addEventListener('loadedmetadata', onMeta);
    return () => {
      el.removeEventListener('timeupdate',     onTime);
      el.removeEventListener('loadedmetadata', onMeta);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  /* Pause on unmount */
  useEffect(() => () => {
    videoRef.current?.pause();
    audioRef.current?.pause();
  }, []);

  /* Seek to a 0-1 fraction of total duration */
  const seek = (pct) => {
    if (!duration) return;
    const t = pct * duration;
    const el = videoRef.current || audioRef.current;
    if (el) el.currentTime = t;
    setCurrentTime(t);
  };

  /* Set volume (0-1); auto-unmutes above 0, auto-mutes at 0 */
  const changeVolume = (pct) => {
    setVolume(pct);
    if (pct > 0 && isMuted) setIsMuted(false);
    if (pct === 0)           setIsMuted(true);
  };

  /* Drag factory — fires cb(0..1) on mousedown then on every mousemove */
  const makeDrag = (ref, cb) => (e) => {
    e.preventDefault();
    const pct = (ev) => {
      const r = ref.current.getBoundingClientRect();
      return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
    };
    cb(pct(e));
    const mv = (ev) => cb(pct(ev));
    const up = () => {
      document.removeEventListener('mousemove', mv);
      document.removeEventListener('mouseup',   up);
    };
    document.addEventListener('mousemove', mv);
    document.addEventListener('mouseup',   up);
  };

  /* Derived values */
  const progress  = duration ? Math.min(1, currentTime / duration) : 0;
  const volPct    = isMuted ? 0 : volume;
  const isLiked   = item ? likedItems.has(item.id) : false;
  const thumbnailGradient = channel?.hero?.gradient ?? DEFAULT_GRADIENT;

  /* Left offset mirrors getMainPaddingLeft: FULL=240px / MINI=64px / OVERLAY=0 */
  const leftOffset =
    sidebar.mode === SIDEBAR_MODE.FULL    ? '240px'
    : sidebar.mode === SIDEBAR_MODE.MINI  ? '64px'
    : '0';

  return (
    <div
      className={`fixed z-50 transition-all duration-500 ${
        isSmallScreen ? 'bottom-4 px-4' : 'bottom-8 px-6'
      }`}
      style={{ left: leftOffset, right: '0' }}
    >
      {/* ── Hidden media elements (audio-only playback, no display area) ── */}
      {item?.video && (
        <video
          key={item.id}
          ref={videoRef}
          src={item.video}
          loop
          playsInline
          style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden', opacity: 0 }}
        />
      )}
      {item?.audio && (
        <audio
          key={item.id}
          ref={audioRef}
          src={item.audio}
          loop
          style={{ display: 'none' }}
        />
      )}

      <div className="max-w-[896px] mx-auto">
        <div
          className={`glass-overlay ${
            isSmallScreen ? 'rounded-2xl' : 'rounded-3xl'
          } shadow-2xl overflow-hidden`}
        >
          <div className={isSmallScreen ? 'px-4 py-3' : 'px-6 py-4'}>

            {/* ── Row 1: Now Playing ── */}
            <div className={`flex items-center justify-between ${isSmallScreen ? 'mb-3' : 'mb-4'}`}>
              {/* Thumbnail + track info */}
              <div className={`flex items-center ${isSmallScreen ? 'gap-3' : 'gap-4'} min-w-0 flex-1`}>
                <div
                  className={`${isSmallScreen ? 'w-10 h-10' : 'w-12 h-12'} rounded-xl flex-shrink-0 shadow-lg overflow-hidden`}
                  style={{ background: thumbnailGradient }}
                >
                  {item?.cover && (
                    <img src={item.cover} alt={item.title} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4
                    className="font-semibold text-white text-sm truncate"
                    style={{ fontFamily: "'Crimson Pro', 'Georgia', serif" }}
                  >
                    {item?.title ?? channel?.label ?? '—'}
                  </h4>
                  <p className="text-xs text-white/60 truncate">
                    {item?.artist ?? 'Hover a card to preview'}
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className={`flex items-center gap-2 flex-shrink-0 ${isSmallScreen ? 'ml-2' : 'ml-4'}`}>
                <button
                  onClick={() => item && toggleLike(item.id)}
                  className="w-9 h-9 rounded-full glass-icon-muted flex items-center justify-center transition-all duration-300 cursor-pointer"
                >
                  <Heart
                    size={16}
                    weight={isLiked ? 'fill' : 'regular'}
                    className={`transition-transform ${
                      isLiked ? 'text-red-400 scale-110' : 'text-white'
                    }`}
                  />
                </button>
                {!isSmallScreen && (
                  <>
                    <button className="w-9 h-9 rounded-full glass-icon-muted flex items-center justify-center transition-all duration-300 cursor-pointer">
                      <ShareNetwork size={16} className="text-white" />
                    </button>
                    <button className="w-9 h-9 rounded-full glass-icon-muted flex items-center justify-center transition-all duration-300 cursor-pointer">
                      <DotsThreeVertical size={16} className="text-white" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* ── Row 2: Progress bar ── */}
            <div className={isSmallScreen ? 'mb-3' : 'mb-4'}>
              <div className="flex items-center gap-3">
                <span className="text-xs text-white/50 font-medium tabular-nums flex-shrink-0 w-8 text-right">
                  {fmt(currentTime)}
                </span>
                <div
                  ref={progressRef}
                  className="flex-1 h-1 bg-white/10 rounded-full relative cursor-pointer group"
                  onMouseDown={item ? makeDrag(progressRef, seek) : undefined}
                >
                  <div
                    className="h-full bg-white/80 group-hover:bg-white rounded-full transition-colors pointer-events-none"
                    style={{ width: `${progress * 100}%` }}
                  />
                  <div
                    className="absolute top-1/2 w-3 h-3 bg-white rounded-full shadow-lg pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity"
                    style={{ left: `${progress * 100}%`, transform: 'translate(-50%, -50%)' }}
                  />
                </div>
                <span className="text-xs text-white/50 font-medium tabular-nums flex-shrink-0 w-8">
                  {fmt(duration)}
                </span>
              </div>
            </div>

            {/* ── Row 3: Playback controls ── */}
            <div className="flex items-center justify-between">

              {/* Volume */}
              <div className="flex items-center gap-3 flex-shrink-0">
                <button
                  onClick={() => setIsMuted(!isMuted)}
                  style={ctrlBtn}
                  onMouseEnter={hi}
                  onMouseLeave={lo}
                >
                  {isMuted
                    ? <SpeakerSlash size={20} className="text-white" />
                    : <SpeakerHigh  size={20} className="text-white" />}
                </button>
                {!isSmallScreen && (
                  <div
                    ref={volumeBarRef}
                    className="w-20 h-1 bg-white/10 rounded-full relative cursor-pointer group"
                    onMouseDown={makeDrag(volumeBarRef, changeVolume)}
                  >
                    <div
                      className="h-full bg-white/60 group-hover:bg-white/80 rounded-full transition-colors pointer-events-none"
                      style={{ width: `${volPct * 100}%` }}
                    />
                    <div
                      className="absolute top-1/2 w-3 h-3 bg-white rounded-full shadow-lg pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ left: `${volPct * 100}%`, transform: 'translate(-50%, -50%)' }}
                    />
                  </div>
                )}
              </div>

              {/* Skip / Play / Skip */}
              <div className="flex items-center gap-3">
                <button
                  style={skipBtn(!!onPrev && !!item)}
                  onMouseEnter={onPrev && item ? hi : undefined}
                  onMouseLeave={onPrev && item ? lo : undefined}
                  onClick={onPrev && item ? onPrev : undefined}
                >
                  <SkipBack size={20} weight="fill" className="text-white" />
                </button>
                <button
                  onClick={() => item && setIsPlaying(p => !p)}
                  style={ctrlBtn}
                  onMouseEnter={hi}
                  onMouseLeave={lo}
                >
                  {isPlaying && item
                    ? <Pause size={20} weight="fill" className="text-white" />
                    : <Play  size={20} weight="fill" className="text-white ml-0.5" />}
                </button>
                <button
                  style={skipBtn(!!onNext && !!item)}
                  onMouseEnter={onNext && item ? hi : undefined}
                  onMouseLeave={onNext && item ? lo : undefined}
                  onClick={onNext && item ? onNext : undefined}
                >
                  <SkipForward size={20} weight="fill" className="text-white" />
                </button>
              </div>

              {/* Right section: View Toggle (视图切换) + Playlist */}
              <div className={`${isSmallScreen ? 'w-10' : 'w-[120px]'} flex-shrink-0 flex items-center justify-end gap-2`}>
                {/* Horizontal segmented View Toggle
                    Left  = Grid View   (current, active/highlighted)
                    Right = Lightbox View (click to switch) */}
                <div
                  className="flex items-center gap-0.5 p-1 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.08)' }}
                >
                  {/* Grid View — active (current mode) */}
                  <button
                    title="Grid View"
                    style={{
                      ...ctrlBtn,
                      width: '30px', height: '30px',
                      backgroundColor: 'rgba(255,255,255,0.20)',
                      borderRadius: '6px',
                    }}
                  >
                    <SquaresFour size={16} className="text-white" />
                  </button>
                  {/* Lightbox View — click to switch */}
                  <button
                    title="Lightbox View"
                    onClick={() => item && onSwitchToLightbox?.()}
                    style={{
                      ...ctrlBtn,
                      width: '30px', height: '30px',
                      backgroundColor: 'transparent',
                      borderRadius: '6px',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.12)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                  >
                    <Monitor size={16} className="text-white/50" />
                  </button>
                </div>
                {!isSmallScreen && (
                  <button style={ctrlBtn} onMouseEnter={hi} onMouseLeave={lo} title="播放列表">
                    <Queue size={20} className="text-white" />
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
