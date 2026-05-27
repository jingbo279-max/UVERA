import React, { useEffect, useRef, useState, useCallback, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Play, Pause,
  SpeakerHigh, SpeakerLow, SpeakerSlash,
  CornersOut, CornersIn,
  Infinity as InfinityIcon,
  Check, CaretDown,
} from '@phosphor-icons/react';
import { Tooltip } from './Tooltip';

/**
 * PlayerActionBar — unified custom video controls overlay (visionOS spec)
 *
 * 2026-05-27 round-81 (Leon):
 *   全站 video player action bar 统一。UnifiedVideoPlayer / GridPlayer /
 *   LightboxPlayer 都复用这个 primitive,native <video controls> 在 desktop
 *   path 弃用,自建底栏统一 UX:
 *     · Volume btn — hover-expand 向左滑出 slider + click toggle mute
 *     · Resolution dropdown — Speed 左侧,hls.js levels[] 映射 (auto + 各档)
 *     · Speed dropdown — 0.5×/0.75×/1×/1.25×/1.5×/2×
 *     · Autoplay toggle — Phosphor Infinity icon + Tooltip "Autoplay"
 *       (loop 视频结尾自动重播)
 *     · Fullscreen — CornersOut(idle) / CornersIn(active) icon swap
 *     · Play/Pause + 进度条 + 时间显示 (replace native HTML5 controls)
 *
 * Mobile (pointer:coarse) 不渲染:caller 用 native <video controls> 保留
 * 触屏优化的浏览器默认控件 (大按钮 + auto-hide + 系统级 fullscreen)。
 *
 * State 自管理 (caller 只传 videoRef + containerRef + 可选 hls.js levels):
 *   - play/pause、currentTime、duration、volume、muted 全从 video 元素事件读
 *   - speed (playbackRate)、loop (autoplay) 写回 video 元素
 *   - fullscreen 在 containerRef.current 触发 (含 webkit prefix 兼容旧 Safari)
 *
 * Props:
 *   videoRef        — RefObject<HTMLVideoElement> 底层 video 元素 ref
 *   containerRef    — RefObject<HTMLElement> 全屏 target (一般包 video + bar 的 wrapper)
 *   levels          — hls.js 层级数组 [{index,height,width,bitrate}] (可选)
 *   currentLevel    — 当前层级 index (-1=auto)
 *   onResolutionChange(idx) — caller 调 hls.currentLevel = idx
 *   className       — 追加到 outer overlay container
 *   onAutoplayChange(bool) — 可选 caller hook (loop state 仍内部驱动)
 */
export function PlayerActionBar({
  videoRef,
  containerRef,
  levels = [],
  currentLevel = -1,
  onResolutionChange,
  onAutoplayChange,
  className = '',
}) {
  // ─────────────────────────────────────────────────────────────────────
  // 平台分路:pointer:fine = mouse/trackpad,无此 media query 的 mobile
  // 返回 null caller fallback 到 native controls。
  // ─────────────────────────────────────────────────────────────────────
  const [isPointerFine, setIsPointerFine] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: fine)');
    setIsPointerFine(mq.matches);
    const handler = (e) => setIsPointerFine(e.matches);
    if (mq.addEventListener) mq.addEventListener('change', handler);
    else mq.addListener(handler);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', handler);
      else mq.removeListener(handler);
    };
  }, []);

  // ─────────────────────────────────────────────────────────────────────
  // Video state 自管理 — 监听 video 元素事件回写 React state
  // ─────────────────────────────────────────────────────────────────────
  const [isPlaying, setIsPlaying]   = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration]     = useState(0);
  const [volume, setVolume]         = useState(1);
  const [muted, setMuted]           = useState(false);
  const [speed, setSpeed]           = useState(1);
  const [loop, setLoop]             = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // popover/dropdown open state
  const [resMenuOpen, setResMenuOpen] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const resBtnRef = useRef(null);
  const speedBtnRef = useRef(null);
  const [resMenuRect, setResMenuRect] = useState(null);
  const [speedMenuRect, setSpeedMenuRect] = useState(null);

  // Sync video → React state via events
  useEffect(() => {
    const v = videoRef?.current;
    if (!v) return;
    const onPlay  = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTime  = () => setCurrentTime(v.currentTime || 0);
    const onMeta  = () => setDuration(v.duration || 0);
    const onVol   = () => { setVolume(v.volume); setMuted(v.muted); };
    const onRate  = () => setSpeed(v.playbackRate || 1);
    // initial sync
    setIsPlaying(!v.paused);
    setCurrentTime(v.currentTime || 0);
    setDuration(v.duration || 0);
    setVolume(v.volume);
    setMuted(v.muted);
    setSpeed(v.playbackRate || 1);
    setLoop(v.loop);

    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('loadedmetadata', onMeta);
    v.addEventListener('durationchange', onMeta);
    v.addEventListener('volumechange', onVol);
    v.addEventListener('ratechange', onRate);
    return () => {
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('loadedmetadata', onMeta);
      v.removeEventListener('durationchange', onMeta);
      v.removeEventListener('volumechange', onVol);
      v.removeEventListener('ratechange', onRate);
    };
  }, [videoRef]);

  // Sync fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      const c = containerRef?.current;
      setIsFullscreen(!!fsEl && (fsEl === c || (c && c.contains?.(fsEl))));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, [containerRef]);

  // Measure dropdown anchor rect for portal positioning
  useLayoutEffect(() => {
    if (resMenuOpen && resBtnRef.current) {
      const r = resBtnRef.current.getBoundingClientRect();
      setResMenuRect(r);
    }
  }, [resMenuOpen]);
  useLayoutEffect(() => {
    if (speedMenuOpen && speedBtnRef.current) {
      const r = speedBtnRef.current.getBoundingClientRect();
      setSpeedMenuRect(r);
    }
  }, [speedMenuOpen]);

  // ─────────────────────────────────────────────────────────────────────
  // Action handlers
  // ─────────────────────────────────────────────────────────────────────
  const togglePlay = () => {
    const v = videoRef?.current;
    if (!v) return;
    if (v.paused) v.play()?.catch(() => {});
    else v.pause();
  };

  const toggleMute = () => {
    const v = videoRef?.current;
    if (!v) return;
    v.muted = !v.muted;
  };

  const handleVolumeChange = (e) => {
    const v = videoRef?.current;
    if (!v) return;
    const val = Number(e.target.value);
    v.volume = val;
    if (val > 0 && v.muted) v.muted = false;
  };

  const handleSeek = (e) => {
    const v = videoRef?.current;
    if (!v || !duration) return;
    v.currentTime = Number(e.target.value);
  };

  const applySpeed = (rate) => {
    const v = videoRef?.current;
    if (!v) return;
    v.playbackRate = rate;
    setSpeedMenuOpen(false);
  };

  const applyResolution = (idx) => {
    onResolutionChange?.(idx);
    setResMenuOpen(false);
  };

  const toggleLoop = () => {
    const v = videoRef?.current;
    if (!v) return;
    const next = !v.loop;
    v.loop = next;
    setLoop(next);
    onAutoplayChange?.(next);
  };

  const toggleFullscreen = useCallback(() => {
    const c = containerRef?.current;
    if (!c) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      exit?.call(document).catch(() => {});
    } else {
      const req = c.requestFullscreen || c.webkitRequestFullscreen;
      req?.call(c).catch(() => {});
    }
  }, [containerRef]);

  // ─────────────────────────────────────────────────────────────────────
  // Helpers
  // ─────────────────────────────────────────────────────────────────────
  const fmtTime = (sec) => {
    if (!isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  // Volume icon swap by level (idle / low / mute)
  const VolIcon = muted || volume === 0
    ? SpeakerSlash
    : volume < 0.5 ? SpeakerLow : SpeakerHigh;

  // Resolution label — 复用 fei labelForLevel 风格 (3-tier 中文)
  const resLabel = (() => {
    if (currentLevel === -1) return 'Auto';
    const lvl = levels.find(l => l.index === currentLevel);
    if (!lvl) return 'Auto';
    const h = lvl.height || 0;
    if (h >= 1080) return `${h}p`;
    if (h >= 720)  return `${h}p`;
    if (h >= 480)  return `${h}p`;
    return h ? `${h}p` : 'Auto';
  })();

  // Don't render on mobile / coarse pointer — caller falls back to native controls
  if (!isPointerFine) return null;

  // Slider gradient (filled portion accent, rest semi-transparent track)
  const trackBg = (pct) => `linear-gradient(to right, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.85) ${pct}%, rgba(255,255,255,0.20) ${pct}%, rgba(255,255,255,0.20) 100%)`;
  const volPct = (muted ? 0 : volume) * 100;
  const seekPct = duration ? (currentTime / duration) * 100 : 0;

  // Common chip btn class — glass pill 24×24
  const chipBtn = 'w-7 h-7 flex items-center justify-center rounded-full text-white/95 hover:bg-white/15 cursor-pointer transition-colors';

  return (
    <div
      className={`absolute left-0 right-0 bottom-0 px-3 py-2 flex items-center gap-2 bg-gradient-to-t from-black/70 via-black/40 to-transparent ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      {/* ── Play / Pause ── */}
      <Tooltip content={isPlaying ? 'Pause' : 'Play'}>
        <button onClick={togglePlay} className={chipBtn} aria-label={isPlaying ? 'Pause' : 'Play'}>
          {isPlaying
            ? <Pause size={16} weight="fill" />
            : <Play size={16} weight="fill" className="ml-0.5" />}
        </button>
      </Tooltip>

      {/* ── Time elapsed ── */}
      <span className="text-[11px] text-white/80 tabular-nums shrink-0">{fmtTime(currentTime)}</span>

      {/* ── Seek bar ── */}
      <input
        type="range"
        min={0}
        max={duration || 0}
        step={0.01}
        value={currentTime}
        onChange={handleSeek}
        className="flex-1 h-1 rounded-full appearance-none cursor-pointer accent-white"
        style={{ background: trackBg(seekPct) }}
        aria-label="Seek"
      />

      {/* ── Total duration ── */}
      <span className="text-[11px] text-white/80 tabular-nums shrink-0">{fmtTime(duration)}</span>

      {/* ════════════════════════════════════════════════════════════
        * Right action group:
        *   [Volume(L)] [Resolution] [Speed] [Autoplay] [Fullscreen]
        * Volume 是 right-group 最左 item,hover 向左展开 slider
        * (Leon round-81 spec)。
        * ════════════════════════════════════════════════════════════ */}
      <div className="flex items-center gap-1 ml-1">

        {/* ── Volume (hover-expand 向左) ──
          * Default:仅 speaker icon (28×28)
          * Hover:slider 从 width 0 → 64px 从左侧滑出,opacity 0 → 1
          * Click speaker:toggle mute
          * Click slider:scrub 音量 */}
        <div className="group flex items-center">
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={handleVolumeChange}
            aria-label="Volume"
            className="h-1 rounded-full appearance-none cursor-pointer accent-white origin-right transition-all duration-200 w-0 opacity-0 group-hover:w-16 group-hover:opacity-100 group-hover:mr-2"
            style={{ background: trackBg(volPct) }}
          />
          <Tooltip content={muted ? 'Unmute' : 'Mute'}>
            <button onClick={toggleMute} className={chipBtn} aria-label={muted ? 'Unmute' : 'Mute'}>
              <VolIcon size={16} weight="fill" />
            </button>
          </Tooltip>
        </div>

        {/* ── Resolution dropdown (Speed 左侧) ──
          * 只有 hls.js 多 level 时显示。Auto 加各档 (1080p/720p/480p)。 */}
        {levels.length > 1 && (
          <Tooltip content="Resolution">
            <button
              ref={resBtnRef}
              onClick={() => setResMenuOpen(o => !o)}
              className={`${chipBtn} w-auto px-2 gap-0.5 text-[11px] font-medium`}
              aria-label="Resolution"
              aria-expanded={resMenuOpen}
            >
              {resLabel}
              <CaretDown size={10} weight="bold" className="opacity-70" />
            </button>
          </Tooltip>
        )}

        {/* ── Speed dropdown ── */}
        <Tooltip content="Playback speed">
          <button
            ref={speedBtnRef}
            onClick={() => setSpeedMenuOpen(o => !o)}
            className={`${chipBtn} w-auto px-2 gap-0.5 text-[11px] font-medium tabular-nums`}
            aria-label="Speed"
            aria-expanded={speedMenuOpen}
          >
            {speed}×
            <CaretDown size={10} weight="bold" className="opacity-70" />
          </button>
        </Tooltip>

        {/* ── Autoplay (Infinity loop) ──
          * Click toggles video.loop。Active state 用 bg-accent/30 区分。 */}
        <Tooltip content="Autoplay">
          <button
            onClick={toggleLoop}
            className={`${chipBtn} ${loop ? 'bg-accent/30 text-white' : ''}`}
            aria-label="Autoplay"
            aria-pressed={loop}
          >
            <InfinityIcon size={16} weight={loop ? 'bold' : 'regular'} />
          </button>
        </Tooltip>

        {/* ── Fullscreen ── */}
        <Tooltip content={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
          <button
            onClick={toggleFullscreen}
            className={chipBtn}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen
              ? <CornersIn size={16} weight="bold" />
              : <CornersOut size={16} weight="bold" />}
          </button>
        </Tooltip>
      </div>

      {/* ── Resolution dropdown portal ── */}
      {resMenuOpen && resMenuRect && createPortal(
        <>
          <div
            onClick={() => setResMenuOpen(false)}
            className="fixed inset-0 z-[9998]"
          />
          <div
            className="fixed z-[9999] min-w-[140px] rounded-xl bg-black/85 backdrop-blur-md text-white shadow-2xl border border-white/10 py-1"
            style={{
              left: Math.max(8, Math.min(resMenuRect.left, window.innerWidth - 148)),
              top: resMenuRect.top - 8,
              transform: 'translateY(-100%)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => applyResolution(-1)}
              className={`w-full text-left px-3 py-1.5 text-[12px] hover:bg-white/10 flex items-center gap-2 cursor-pointer ${currentLevel === -1 ? 'text-accent font-medium' : ''}`}
            >
              {currentLevel === -1 && <Check size={12} weight="bold" />}
              <span className={currentLevel === -1 ? '' : 'ml-4'}>Auto</span>
              <span className="ml-auto text-[10px] opacity-60">推荐</span>
            </button>
            {[...levels].sort((a, b) => (b.height || 0) - (a.height || 0)).map(lvl => {
              const active = currentLevel === lvl.index;
              return (
                <button
                  key={lvl.index}
                  onClick={() => applyResolution(lvl.index)}
                  className={`w-full text-left px-3 py-1.5 text-[12px] hover:bg-white/10 flex items-center gap-2 cursor-pointer ${active ? 'text-accent font-medium' : ''}`}
                >
                  {active && <Check size={12} weight="bold" />}
                  <span className={active ? '' : 'ml-4'}>{lvl.height ? `${lvl.height}p` : 'Unknown'}</span>
                </button>
              );
            })}
          </div>
        </>,
        document.body
      )}

      {/* ── Speed dropdown portal ── */}
      {speedMenuOpen && speedMenuRect && createPortal(
        <>
          <div
            onClick={() => setSpeedMenuOpen(false)}
            className="fixed inset-0 z-[9998]"
          />
          <div
            className="fixed z-[9999] min-w-[110px] rounded-xl bg-black/85 backdrop-blur-md text-white shadow-2xl border border-white/10 py-1"
            style={{
              left: Math.max(8, Math.min(speedMenuRect.left, window.innerWidth - 118)),
              top: speedMenuRect.top - 8,
              transform: 'translateY(-100%)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map(rate => {
              const active = speed === rate;
              return (
                <button
                  key={rate}
                  onClick={() => applySpeed(rate)}
                  className={`w-full text-left px-3 py-1.5 text-[12px] hover:bg-white/10 flex items-center gap-2 cursor-pointer tabular-nums ${active ? 'text-accent font-medium' : ''}`}
                >
                  {active && <Check size={12} weight="bold" />}
                  <span className={active ? '' : 'ml-4'}>{rate}×</span>
                </button>
              );
            })}
          </div>
        </>,
        document.body
      )}
    </div>
  );
}

export default PlayerActionBar;
