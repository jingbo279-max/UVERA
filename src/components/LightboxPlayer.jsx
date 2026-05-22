import React, { useRef, useEffect, useState } from 'react';
import {
  Play, Pause, SkipForward, SkipBack,
  SpeakerHigh, SpeakerSlash, Heart, BookmarkSimple, ShareNetwork, DotsThreeVertical, ArrowLeft, CaretLeft, Queue,
  Monitor, SquaresFour, CircleNotch, TreeStructure, VideoCamera, Globe, Lock,
} from '@phosphor-icons/react';
import { Stream } from '@cloudflare/stream-react';
import { formatCompactNumber } from '../utils/formatNumber';
import { supabase } from '../api/supabaseClient';
import { normalizeRecommendedList } from '../utils/normalizeRecommended';
import { markAsWatched } from '../utils/watchedHistory';
import { isStreamUrl, extractStreamUid } from '../utils/streamUrl';
import { RECAST_ENABLED } from '../data/features';
import { togglePublishedStatus } from '../api/worksService';

/* Shared style for glass control buttons */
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
const hi  = (e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.28)'; };
const lo  = (e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.10)'; };

/*
 * mediaStyle(arStr, fallback?)
 * Returns CSS dimensions for a media element given its actual aspect ratio.
 *
 * Rules (per design spec):
 *   landscape (W > H) — 16:9, 4:3 → width fills container
 *   portrait  (W < H) — 9:16, 3:4 → height fills container (width follows AR)
 *   square    (W = H) — 1:1        → height fills container (same as portrait)
 *
 * arStr:   "W/H" string e.g. "1920/1080", or null while media is loading.
 * fallback: AR string used while arStr is null.
 */
const mediaStyle = (arStr, fallback) => {
  const ar = arStr ?? fallback ?? null;
  if (!ar) return { maxWidth: '100%', maxHeight: '100%' };
  const [w, h] = ar.split('/').map(Number);
  return w > h
    ? { aspectRatio: ar, width: '100%',  maxHeight: '100%' }   // landscape → fills width
    : { aspectRatio: ar, height: '100%'                    };   // portrait/square → fills height
};

export default function LightboxPlayer({
  item,
  onClose,
  onPrev,
  onNext,
  onAutoPlayBranch,
  isPlaying,
  setIsPlaying,
  isMuted,
  setIsMuted,
  isSmallScreen,
  likedItems,
  toggleLike,
  savedItems,
  toggleSave,
  onSwitchToGrid, /* () => void — switches to Grid View, navigates to item's channel */
  onMakeYours,    /* () => void — navigates to Create Music page (Single only) */
  onBranchClick,  /* (seriesId, rootId) => void */
}) {
  const videoRef = useRef(null);
  const audioRef = useRef(null);

  /* Runtime aspect ratios — detected from actual media pixels, not item.aspectRatio.
     Both reset to null on item change so stale values never bleed through.           */
  const [videoAR, setVideoAR] = useState(null);  // set by <video> onLoadedMetadata
  const [coverAR, setCoverAR] = useState(null);  // set by <img>  onLoad

  /* Playback state */
  const [currentTime, setCurrentTime] = useState(0);
  const [duration,    setDuration]    = useState(0);
  const [volume,      setVolume]      = useState(0.8);
  const [isVideoEnded, setIsVideoEnded] = useState(false);

  const handleBranch = () => {
    if (!item) return;
    const seriesTag = (item.tags || []).find(t => typeof t === 'string' && t.startsWith('#Series:'));
    const seriesId = seriesTag ? seriesTag.split(':')[1] : item.id;
    const parentId = item.id;

    if (onBranchClick) {
      onBranchClick(seriesId, item.id);
    } else {
      localStorage.setItem('uvera_story_draft', JSON.stringify({ 
        transcript: `[续集故事] 前情提要：${item.title}。请紧接着前情继续发展下一集的剧情。`, 
        referenceVideoUrl: item.video,
        sequelTitle: item.title,
        isSequel: true,
        seriesId: seriesId,
        parentId: parentId,
        step: 0
      }));
      window.location.href = '/create';
    }
  };

  const [isLoadingBranch, setIsLoadingBranch] = useState(false);

  const handleEnded = async () => {
    if (!item) return;
    setIsLoadingBranch(true);

    try {
      const { data: branches, error } = await supabase
        .from('recommended_content')
        .select('*')
        .contains('tags', [`#Parent:${item.id}`]);

      if (!error && branches && branches.length > 0) {
        const nextBranch = branches[Math.floor(Math.random() * branches.length)];
        const normalizedList = normalizeRecommendedList([nextBranch]);
        if (normalizedList.length > 0) {
          const normalized = normalizedList[0];
          setTimeout(() => {
            setIsVideoEnded(false);
            if (onAutoPlayBranch) {
              onAutoPlayBranch(normalized);
            }
            setIsLoadingBranch(false);
          }, 800);
          return;
        }
      }
    } catch (err) {
      console.error('Failed to auto-play branch:', err);
    }
    
    // Fallback: no branch or error
    setIsLoadingBranch(false);
    setIsVideoEnded(true);
    markAsWatched(item.id);
    setIsPlaying(false);
  };

  /* Bar refs for drag-to-seek / drag-to-volume */
  const progressRef  = useRef(null);
  const volumeBarRef = useRef(null);

  /* Auto-play when item mounts; reset all transient playback state */
  useEffect(() => {
    setIsPlaying(true);
    setVideoAR(null);
    setCoverAR(null);
    setCurrentTime(0);
    setDuration(0);
    setIsVideoEnded(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  /* Sync play / pause declaratively for native elements if needed, but we now prefer autoPlay props.
     We still keep this to handle pause/play button toggles safely. */
  useEffect(() => {
    const el = videoRef.current || audioRef.current;
    if (!el) return;
    try {
      if (isPlaying) { 
        if (isVideoEnded) setIsVideoEnded(false);
        if (typeof el.play === 'function') el.play().catch(() => {}); 
      }
      else           { if (typeof el.pause === 'function') el.pause(); }
    } catch(e) {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, item?.id]);

  /* Sync volume + mute */
  useEffect(() => {
    const sync = (el) => { if (el) { el.volume = volume; el.muted = isMuted; } };
    sync(videoRef.current);
    sync(audioRef.current);
  }, [volume, isMuted]);

  /* Track playback time natively via component props rather than manual DOM listeners */

  /* Keyboard navigation: ← prev · → next · Space play/pause */
  const onPrevRef = useRef(onPrev);
  const onNextRef = useRef(onNext);
  onPrevRef.current = onPrev;
  onNextRef.current = onNext;

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft')  { e.preventDefault(); onPrevRef.current?.(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); onNextRef.current?.(); }
      if (e.key === ' ')          { e.preventDefault(); setIsPlaying(p => !p);  }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Pause on unmount */
  useEffect(() => () => {
    videoRef.current?.pause();
    audioRef.current?.pause();
  }, []);

  const isLiked = likedItems.has(item.id);
  const isSaved = savedItems?.has(item.id) || false;

  /* Privacy toggle (own works only) — owner sees a Public/Private chip
   * and can flip recommended_content.published. RLS enforces ownership
   * server-side; we ALSO gate the UI client-side to avoid showing a
   * button that would just throw 403 to non-owners. currentUserId is
   * fetched once on mount from the active session. */
  const [currentUserId, setCurrentUserId] = useState(null);
  const [publishedState, setPublishedState] = useState(null); // null = unknown, true/false = synced
  const [privacyToggling, setPrivacyToggling] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setCurrentUserId(session?.user?.id || null);
    });
  }, []);
  useEffect(() => {
    // item.published comes from normalize layer; default to true if undefined
    // (legacy data that pre-dates the published column was always visible).
    setPublishedState(item?.published === false ? false : true);
  }, [item?.id, item?.published]);
  const isOwnWork = currentUserId && item?.artist && currentUserId === item.artist;
  const handleTogglePrivacy = async (e) => {
    e.stopPropagation();
    if (privacyToggling) return;
    const next = !publishedState;
    // Optimistic update
    setPublishedState(next);
    setPrivacyToggling(true);
    try {
      const r = await togglePublishedStatus(item.id, next);
      setPublishedState(r.published);
    } catch (err) {
      // Revert + surface error
      setPublishedState(!next);
      alert(`Failed to update visibility: ${err.message}`);
    } finally {
      setPrivacyToggling(false);
    }
  };

  /* Format seconds → "M:SS" */
  const fmt = (s) =>
    !isFinite(s) || s < 0
      ? '─:──'
      : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  /* Seek to a 0-1 fraction of total duration */
  const seek = (pct) => {
    if (!duration) return;
    const t = pct * duration;
    const el = videoRef.current || audioRef.current;
    try { if (el) el.currentTime = t; } catch(e) {}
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

  /* Derived display values */
  const progress = duration ? Math.min(1, currentTime / duration) : 0;
  const volPct   = isMuted ? 0 : volume;

  /* Skip button style — dimmed + non-interactive when at boundary */
  const skipBtn = (enabled) => ({
    ...ctrlBtn,
    opacity: enabled ? 1 : 0.3,
    cursor:  enabled ? 'pointer' : 'default',
  });

  return (
    <div className="flex flex-col h-full">

      {/* ══════════════════════════════════════════
          Media display area  (flex-1, fills space)
          pt-4  → clears header's 88px blur zone
          px-6/4 → same horizontal margin as controls
         ══════════════════════════════════════════ */}
      <div className={`flex-1 min-h-0 relative flex items-center justify-center overflow-hidden pt-4 ${isSmallScreen ? 'px-4' : 'px-6'}`}>

        {/* Close button — top-4/left-6 mirrors container padding so it
            sits flush with the media edge at sidebar-top height         */}
        <button
          onClick={onClose}
          className="absolute z-20 w-10 h-10 rounded-full glass-icon-ghost flex items-center justify-center transition-all duration-200 cursor-pointer"
          style={{ top: '80px', left: '24px' }}
          title="Back"
        >
          <CaretLeft size={22} weight="bold" className="text-label-secondary" />
        </button>

        {/* ── Media ── sizing via mediaStyle():
            landscape (W>H)  16:9 / 4:3  → width  fills container
            portrait  (W<H)  9:16 / 3:4  → height fills container
            square    (W=H)  1:1          → height fills container
            AR is measured from actual pixel dims, not item.aspectRatio
            (which is the masonry card display crop, not the file's ratio). */}

        {item.video ? (
          /* ── Video (clip / MV / story / film / live / parallel) ──
             Defaults to 16:9 wrapper while metadata is in flight;
             snaps to true AR the moment the browser reads the header.  */
          <div
            className="rounded-2xl shadow-2xl overflow-hidden flex-shrink-0"
            style={mediaStyle(videoAR || item.aspectRatio, '16/9')}
          >
            {(() => {
              // Detection now matches both URL forms; see src/utils/streamUrl.js.
              // Pre-fix this only matched videodelivery.net, which broke
              // playback for the iframe.cloudflarestream.com URLs that
              // /api/admin/user-videos/review and /api/series/publish write.
              const isCF = isStreamUrl(item.video);
              const cfUid = isCF ? extractStreamUid(item.video) : null;
              const className = "w-full h-full object-cover";

              if (isCF && cfUid) {
                return (
                  <Stream
                    streamRef={videoRef}
                    src={cfUid}
                    className={className}
                    controls={false}
                    muted={isMuted}
                    preload="auto"
                    autoplay={isPlaying}
                    onEnded={() => { setIsVideoEnded(true); setIsPlaying(false); }}
                    onTimeUpdate={() => {
                      if (videoRef.current && typeof videoRef.current.currentTime === 'number') {
                        setCurrentTime(videoRef.current.currentTime);
                        if (typeof videoRef.current.duration === 'number' && videoRef.current.duration > 0 && videoRef.current.duration !== duration) {
                          setDuration(videoRef.current.duration);
                        }
                      }
                    }}
                  />
                );
              }

              return (
                  <video
                  ref={videoRef}
                  src={item.video}
                  playsInline
                  autoPlay={isPlaying}
                  muted={isMuted}
                  className={className}
                  onEnded={() => { setIsVideoEnded(true); setIsPlaying(false); }}
                  onLoadedMetadata={(e) => {
                    setVideoAR(`${e.target.videoWidth}/${e.target.videoHeight}`);
                    setDuration(e.target.duration);
                  }}
                  onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)}
                />
              );
            })()}
          </div>

        ) : item.audio ? (
          /* ── Audio-only: hidden player + cover art ──
             Cover uses mediaStyle() — same landscape/portrait/square rules
             as video; AR detected from natural pixel dims via onLoad.     */
          <>
            <audio 
              ref={audioRef} 
              src={item.audio} 
              loop 
              muted={isMuted} 
              autoPlay={isPlaying}
              onLoadedMetadata={(e) => setDuration(e.target.duration)}
              onTimeUpdate={(e) => setCurrentTime(e.target.currentTime)}
            />
            {item.cover ? (
              <img
                src={item.cover}
                alt={item.title}
                className="rounded-2xl shadow-2xl flex-shrink-0"
                style={mediaStyle(coverAR)}
                onLoad={(e) => {
                  const { naturalWidth: w, naturalHeight: h } = e.target;
                  if (w && h) setCoverAR(`${w}/${h}`);
                }}
              />
            ) : (
              /* Fallback: no cover art */
              <div
                className={`rounded-2xl shadow-2xl bg-gradient-to-br ${item.color} flex-shrink-0`}
                style={{ width: isSmallScreen ? '200px' : '280px', height: isSmallScreen ? '200px' : '280px' }}
              />
            )}
          </>

        ) : item.cover ? (
          /* ── Image only (no audio, no video) — same mediaStyle rules ── */
          <img
            src={item.cover}
            alt={item.title}
            className="rounded-2xl shadow-2xl flex-shrink-0"
            style={mediaStyle(coverAR)}
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.target;
              if (w && h) setCoverAR(`${w}/${h}`);
            }}
          />

        ) : (
          /* ── Colour gradient fallback ── */
          <div
            className={`rounded-2xl shadow-2xl bg-gradient-to-br ${item.color} flex-shrink-0`}
            style={{ width: isSmallScreen ? '200px' : '280px', height: isSmallScreen ? '200px' : '280px' }}
          />
        )}

        {/* ── End-of-playback CTA Overlay ── */}
        {isVideoEnded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-[30] pointer-events-auto">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm pointer-events-none" />
            <button
              onClick={() => setIsPlaying(true)}
              aria-label="Replay"
              className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center cursor-pointer hover:bg-black/80 transition-colors relative z-10"
            >
              <ArrowLeft size={28} weight="bold" className="text-white transform rotate-[180deg]" /> 
            </button>
            <button
              onClick={handleBranch}
              className="px-6 h-10 rounded-full text-white text-[15px] font-semibold cursor-pointer shadow-lg relative z-10 flex items-center gap-2"
              style={{
                background: 'rgba(255,255,255,0.2)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(255,255,255,0.3)',
              }}
            >
              <TreeStructure size={16} weight="bold" />
              Branch
            </button>
          </div>
        )}

        {/* ── Loading Branch Indicator ── */}
        {isLoadingBranch && (
          <div className="absolute z-[40] bottom-6 right-6 flex items-center gap-2 bg-black/70 backdrop-blur-md px-4 py-2.5 rounded-full border border-white/20 animate-fade-in shadow-2xl">
            <CircleNotch size={18} className="text-white animate-spin" />
            <span className="text-white text-sm font-medium tracking-wide">下段视频加载中...</span>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════
          Embedded Remote controls  (fixed height)
         ══════════════════════════════════════════ */}
      <div className={`flex-shrink-0 ${isSmallScreen ? 'px-4 pb-4 pt-2' : 'px-6 pb-6 pt-2'}`}>
        <div
          className={`glass-overlay ${
            isSmallScreen ? 'rounded-2xl' : 'rounded-3xl'
          } shadow-2xl overflow-hidden`}
        >
          <div className={isSmallScreen ? 'px-4 py-3' : 'px-6 py-4'}>

            {/* Row 1 — Now Playing */}
            <div className={`flex items-center justify-between ${isSmallScreen ? 'mb-3' : 'mb-4'}`}>
              {/* Thumbnail + track info */}
              <div className={`flex items-center ${isSmallScreen ? 'gap-3' : 'gap-4'} min-w-0 flex-1`}>
                {item.cover ? (
                  <img
                    src={item.cover}
                    alt={item.title}
                    className={`${isSmallScreen ? 'w-10 h-10' : 'w-12 h-12'} rounded-xl object-cover flex-shrink-0 shadow-lg`}
                  />
                ) : (
                  <div
                    className={`${isSmallScreen ? 'w-10 h-10' : 'w-12 h-12'} rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 flex-shrink-0 shadow-lg`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <h4
                    className="font-semibold text-white text-sm truncate"
                    style={{ fontFamily: "'Crimson Pro', 'Georgia', serif" }}
                  >
                    {item.title}
                  </h4>
                  <p className="text-xs text-white/60 truncate">{item.artist}</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className={`flex items-center gap-2 flex-shrink-0 ${isSmallScreen ? 'ml-2' : 'ml-4'}`}>
                {/* "Make Yours" CTA removed 2026-04-23 — depended on dead `type==='single'` slug
                 * from retired Sound channel. If future music-making CTA returns, gate on
                 * explicit tag (e.g. #Single) rather than reintroducing legacy slug check. */}
                {/* Privacy toggle — owner only. Lets the creator flip
                    recommended_content.published right from the detail view
                    without leaving the player. Public = visible everywhere;
                    Private = hidden from Discover/Search but still in
                    owner's profile/library. */}
                {isOwnWork && publishedState !== null && (
                  <button
                    onClick={handleTogglePrivacy}
                    disabled={privacyToggling}
                    className={`h-9 px-3 rounded-full flex items-center justify-center gap-1.5 transition-all duration-300 cursor-pointer border disabled:opacity-50 ${
                      publishedState
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-zinc-500/20 border-zinc-400/40 text-zinc-200 hover:bg-zinc-500/30'
                    }`}
                    title={publishedState ? 'Public — click to make private' : 'Private — click to make public'}
                  >
                    {publishedState
                      ? <Globe size={16} weight="fill" />
                      : <Lock size={16} weight="fill" />}
                    {!isSmallScreen && (
                      <span className="text-[12px] font-medium">
                        {publishedState ? 'Public' : 'Private'}
                      </span>
                    )}
                  </button>
                )}

                {/* Recast Button — only when creator opted in at publish time
                    (recommended_content.allow_recast=true → normalizes to
                    item.allowRecast). Hides for everyone if disabled, including
                    the original creator — they can re-enable via edit-work
                    flow if they want to recast their own work. */}
                {RECAST_ENABLED && item.allowRecast && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      localStorage.setItem('uvera_story_draft', JSON.stringify({
                        transcript: `[重铸出镜] 原作：${item.title}。请维持原剧本的故事情节、镜头和节奏，仅仅将出场的主角替换为新的角色设定。`,
                        referenceVideoUrl: item.video,
                        isRecast: true,
                        step: 0,
                        videoType: 'vlog'
                      }));
                      window.location.href = '/create';
                    }}
                    className="h-9 px-3.5 rounded-full bg-accent/20 border border-accent/40 text-accent hover:bg-accent/30 flex items-center justify-center gap-1.5 transition-all duration-300 cursor-pointer"
                    title="Recast with your Avatar"
                  >
                    <VideoCamera size={16} />
                    {!isSmallScreen && <span className="text-[12px] font-medium">Recast</span>}
                  </button>
                )}
                
                <button
                  onClick={(e) => { e.stopPropagation(); toggleLike(item.id); }}
                  className="h-9 px-3 rounded-full glass-icon-muted flex items-center justify-center gap-1.5 transition-all duration-300 cursor-pointer"
                  title={isLiked ? 'Unlike' : 'Like'}
                >
                  <Heart
                    size={16}
                    weight={isLiked ? 'fill' : 'regular'}
                    className={`transition-transform flex-shrink-0 ${
                      isLiked ? 'text-red-400 scale-110' : 'text-white'
                    }`}
                  />
                  {item.likesCount > 0 && (
                    <span className="text-[12px] font-medium text-white/90 tabular-nums">{formatCompactNumber(item.likesCount)}</span>
                  )}
                </button>
                {/* Save (bookmark) — parallel to Like. Shows saves_count
                    aggregate when > 0. Both counts are auto-maintained by
                    DB triggers on user_likes / user_saves (migration
                    20260511_likes_saves_count_triggers). */}
                {toggleSave && (
                  <button
                    onClick={(e) => { e.stopPropagation(); toggleSave(item.id); }}
                    className="h-9 px-3 rounded-full glass-icon-muted flex items-center justify-center gap-1.5 transition-all duration-300 cursor-pointer"
                    title={isSaved ? 'Remove from saved' : 'Save'}
                  >
                    <BookmarkSimple
                      size={16}
                      weight={isSaved ? 'fill' : 'regular'}
                      className={`transition-transform flex-shrink-0 ${
                        isSaved ? 'text-amber-300 scale-110' : 'text-white'
                      }`}
                    />
                    {item.savesCount > 0 && (
                      <span className="text-[12px] font-medium text-white/90 tabular-nums">{formatCompactNumber(item.savesCount)}</span>
                    )}
                  </button>
                )}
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

            {/* Row 2 — Progress bar */}
            <div className={isSmallScreen ? 'mb-3' : 'mb-4'}>
              <div className="flex items-center gap-3">
                <span className="text-xs text-white/50 font-medium tabular-nums flex-shrink-0 w-8 text-right">
                  {fmt(currentTime)}
                </span>
                <div
                  ref={progressRef}
                  className="flex-1 h-1 bg-white/10 rounded-full relative cursor-pointer group"
                  onMouseDown={makeDrag(progressRef, seek)}
                >
                  {/* Filled track */}
                  <div
                    className="h-full bg-white/80 group-hover:bg-white rounded-full transition-colors pointer-events-none"
                    style={{ width: `${progress * 100}%` }}
                  />
                  {/* Scrub thumb */}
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

            {/* Row 3 — Playback controls */}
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
                    {/* Filled track */}
                    <div
                      className="h-full bg-white/60 group-hover:bg-white/80 rounded-full transition-colors pointer-events-none"
                      style={{ width: `${volPct * 100}%` }}
                    />
                    {/* Scrub thumb */}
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
                  style={skipBtn(!!onPrev)}
                  onMouseEnter={onPrev ? hi : undefined}
                  onMouseLeave={onPrev ? lo : undefined}
                  onClick={onPrev || undefined}
                >
                  <SkipBack size={20} weight="fill" className="text-white" />
                </button>
                <button
                  onClick={() => setIsPlaying(!isPlaying)}
                  style={ctrlBtn}
                  onMouseEnter={hi}
                  onMouseLeave={lo}
                >
                  {isPlaying
                    ? <Pause size={20} weight="fill" className="text-white" />
                    : <Play  size={20} weight="fill" className="text-white ml-0.5" />}
                </button>
                <button
                  style={skipBtn(!!onNext)}
                  onMouseEnter={onNext ? hi : undefined}
                  onMouseLeave={onNext ? lo : undefined}
                  onClick={onNext || undefined}
                >
                  <SkipForward size={20} weight="fill" className="text-white" />
                </button>
              </div>

              {/* Right section: View Toggle (视图切换) + Playlist */}
              <div className={`${isSmallScreen ? 'w-10' : 'w-[120px]'} flex-shrink-0 flex items-center justify-end gap-2`}>
                {/* Horizontal segmented View Toggle
                    Left  = Grid View   (click to switch)
                    Right = Lightbox View (current, active/highlighted) */}
                <div
                  className="flex items-center gap-0.5 p-1 rounded-lg"
                  style={{ background: 'rgba(255,255,255,0.08)' }}
                >
                  {/* Grid View — click to switch */}
                  <button
                    title="Grid View"
                    onClick={onSwitchToGrid}
                    style={{
                      ...ctrlBtn,
                      width: '30px', height: '30px',
                      backgroundColor: 'transparent',
                      borderRadius: '6px',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.12)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                  >
                    <SquaresFour size={16} className="text-white/50" />
                  </button>
                  {/* Lightbox View — active (current mode) */}
                  <button
                    title="Lightbox View"
                    style={{
                      ...ctrlBtn,
                      width: '30px', height: '30px',
                      backgroundColor: 'rgba(255,255,255,0.20)',
                      borderRadius: '6px',
                    }}
                  >
                    <Monitor size={16} className="text-white" />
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
