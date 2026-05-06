import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  CaretUp, CaretDown, Heart, BookmarkSimple, ShareNetwork,
  FilmStrip, SpeakerHigh, SpeakerSlash,
  Play, Pause, UserCircle, CornersOut, CornersIn, ArrowCounterClockwise,
  UserSwitch, TreeStructure, DeviceRotate, CircleNotch,
  PictureInPicture, Shuffle, ArrowsOut, ArrowsIn, SquaresFour,
} from '@phosphor-icons/react';
import { Stream } from '@cloudflare/stream-react';
import { formatCompactNumber } from '../utils/formatNumber';
import { getMainPaddingLeft } from '../hooks/useSidebarState';
import { supabase } from '../api/supabaseClient';
import { normalizeRecommendedList } from '../utils/normalizeRecommended';
import { markAsWatched } from '../utils/watchedHistory';

/*
 * SparkMode — IA-v2 §4.1 "火花"
 *
 * Desktop: 6:4 split layout.
 *
 * Mobile TikTok-style:
 *   - 3-slot vertical track (prev / current / next) follows finger in real-time
 *   - Release past 28% screen height → snap to next/prev with easing
 *   - Release below threshold → elastic snap-back
 *   - Boundary rubber-band (20% resistance when no more items)
 *   - Swipe LEFT on video → navigate to author profile (onAuthorProfile prop)
 *   - Tap video → play/pause
 *   - Fullscreen button → hide Header + BottomTabBar (onFullscreenChange prop)
 *
 * touch-action:none on the container handles scroll conflict at the browser level;
 * no e.preventDefault() needed.
 */

const SNAP_EASING = 'transform 0.32s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
const V_THRESHOLD_RATIO = 0.18; // 18% of screen height to trigger snap（对标 TikTok，原 0.28 偏粘）
const V_FLICK_VELOCITY  = 0.5;  // px/ms，≥ 此速度的 flick 即使距离短也翻页（2026-04-21 加入）
const V_FLICK_MIN_DRIFT = 20;   // flick 路径最少位移（px），防止 jitter 误判
const H_THRESHOLD       = 60;   // px horizontal to trigger author profile
const AXIS_LOCK_PX      = 12;   // px of movement before axis is locked
const RUBBER_COEFF      = 0.18; // resistance coefficient at boundaries
const TAP_MAX_MS        = 300;  // finger lift-off within this window = tap
const TAP_MAX_DRIFT     = 14;   // total finger drift tolerance for a tap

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
  onFullscreenChange,    // (bool) => void — fullscreen toggle (mobile only)
  onChromeVisibleChange, // (bool) => void — derived: !isFullscreen || !isPlaying；驱动 Header / BottomTabBar
  onAuthorProfile,       // (item) => void — left-swipe navigate to author
  onBranchClick,         // (item) => void
  onTagFilter,           // (tag: string) => void — desktop right pane tag chip click → discover with filter applied
  onUserProfile,         // (userId: string) => void — desktop right pane avatar/username click → /u/:userId
  followingUsers,        // Set<userId> | undefined — current user's following set (UUIDs)
  onToggleFollow,        // (targetUserId: string) => void — toggle follow on target
  initialItemId,         // string | null — 进入 immerse 态的起点 item.id；不传则从 feed[0] 开始
}) {
  /* ── Feed ─────────────────────────────────────────────────────────────────
   * 2026-04-25: 含视频或封面的任意条目均入 immerse feed；纯图片条目显示 cover 静态
   * 帧（多图横滑的 carousel 为后续任务）。9:16 优先排前，保持 TikTok 视觉节奏。
   *
   * 2026-04-27: 修 bug — slice(0, 20) 把不在前 20 的 item 排除掉，导致 click 那条
   * 卡如果原始位置 > 20 时 findIndex 返回 -1 → 落回 feed[0]，看起来像"所有卡都
   * 播 Born Pink"。改为先把 initialItemId 提到 feed[0]，后面 19 个跟随排序。 */
  const baseFeed = useMemo(() => {
    const playable = allItems.filter((i) => i.video || i.cover);
    if (!initialItemId) {
      const vertical = playable.filter((i) => i.aspectRatio === '9/16');
      const others   = playable.filter((i) => i.aspectRatio !== '9/16');
      return [...vertical, ...others].slice(0, 20);
    }
    // 有 initialItemId：lift 到 feed[0]，rest 9/16 优先
    const clicked = playable.find((x) => x.id === initialItemId);
    const rest = playable.filter((x) => x.id !== initialItemId);
    const vertical = rest.filter((i) => i.aspectRatio === '9/16');
    const others   = rest.filter((i) => i.aspectRatio !== '9/16');
    const restSorted = [...vertical, ...others];
    return clicked ? [clicked, ...restSorted].slice(0, 20) : restSorted.slice(0, 20);
  }, [allItems, initialItemId]);

  const [feed, setFeed] = useState([]);
  useEffect(() => { setFeed(baseFeed); }, [baseFeed]);

  /* ── Shared state ─────────────────────────────────────────────────────── */
  const [index,       setIndex]       = useState(0);
  const [isPlaying,   setIsPlaying]   = useState(true);
  // isFollowing now derived from `followingUsers` Set (passed from IndexPage,
  // sourced from public.follows table). Local state removed — kept persistent
  // across navigation + browser refresh.
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLoadingBranch, setIsLoadingBranch] = useState(false);

  /* Desktop control bar 显隐（2026-04-28 Phase 1）：
   * - paused 持续显
   * - playing 3s 无操作 fade
   * - 鼠标在视频区移动 → 重置 timer
   * AutoPlay state 是 placeholder，Phase 2 与费对齐后再接 handleEnded 行为。 */
  const [showControls, setShowControls] = useState(true);
  const [autoPlayEnabled, setAutoPlayEnabled] = useState(true); // placeholder, no behavior wired
  const [speedPopupOpen, setSpeedPopupOpen] = useState(false);
  const speedWrapperRef = useRef(null);
  // 2026-05-03 Leon — Quality popup 取消暴露：audit 显示 prod 全 35 条视频
  // 都是 single-MP4（asset.uvera.ai），无 CF Stream / HLS 支持，
  // multi-quality 切换无底层数据。CF Stream 迁移完成后再 cherry-pick 回
  // commit 08d6929 即可。决策见 docs/decisions/2026-05-03-cf-stream-
  // multi-quality-pending.md。

  // 2026-05-06 Leon — Right pane comment input state（Phase 1 UI shell;
  // 真实 comments 表 / API / RLS Phase 2 高危需费对齐）。
  const [commentDraft, setCommentDraft] = useState('');
  const [commentExpanded, setCommentExpanded] = useState(false);
  const idleTimerRef = useRef(null);

  /* P2-1: Browser fullscreen ─────────────────────────────────────────────
   * 视频 pane wrapper 调 requestFullscreen() — 视频独占屏幕。
   * 监听 fullscreenchange + webkit-prefixed 兼容旧 Safari，
   * 用户 ESC 退出也能正确同步 state */
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(false);
  const videoPaneRef = useRef(null);
  const fullscreenSupported = typeof document !== 'undefined' &&
    (document.fullscreenEnabled || document.webkitFullscreenEnabled);

  const toggleBrowserFullscreen = useCallback(() => {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      exit?.call(document);
    } else {
      const el = videoPaneRef.current;
      if (!el) return;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      req?.call(el).catch((err) => console.warn('Fullscreen request failed:', err));
    }
  }, []);

  useEffect(() => {
    const handler = () => {
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      setIsBrowserFullscreen(!!fsEl);
    };
    document.addEventListener('fullscreenchange', handler);
    document.addEventListener('webkitfullscreenchange', handler);
    return () => {
      document.removeEventListener('fullscreenchange', handler);
      document.removeEventListener('webkitfullscreenchange', handler);
    };
  }, []);

  /* P2-2 PiP state — 注意：isCurrentVideoCF / 关联 effect 引用 item，
   * 必须在 `const item = feed[index] ?? null` 之后才能 derive。state 本身
   * 不依赖 item 可以放这里；derive + effect 移到 item 声明之后。 */
  const [isPipActive, setIsPipActive] = useState(false);
  const togglePiP = useCallback(async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (videoRef.current && videoRef.current.requestPictureInPicture) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (e) {
      console.warn('PiP toggle failed:', e);
    }
  }, []);

  /* Speed popup 点击 outside 关闭 */
  useEffect(() => {
    if (!speedPopupOpen) return;
    const handler = (e) => {
      if (speedWrapperRef.current && !speedWrapperRef.current.contains(e.target)) {
        setSpeedPopupOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [speedPopupOpen]);

  /* 控件自动隐藏延时 — 单一 source of truth，所有绑 showControls 的元素
   * （控件 bar / prev-next / close 按钮）共享此值。Leon 2026-04-29 改 3000→2000。 */
  const IDLE_HIDE_MS = 2000;

  const showControlsBriefly = useCallback(() => {
    setShowControls(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (isPlaying) {
      idleTimerRef.current = setTimeout(() => setShowControls(false), IDLE_HIDE_MS);
    }
  }, [isPlaying]);

  useEffect(() => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (!isPlaying) {
      setShowControls(true);
      return;
    }
    idleTimerRef.current = setTimeout(() => setShowControls(false), IDLE_HIDE_MS);
    return () => { if (idleTimerRef.current) clearTimeout(idleTimerRef.current); };
  }, [isPlaying]);

  /* ── Video chrome state (fullscreen-paused control panel) ────────────────
   * 设计：fullscreen + playing → 全部 chrome 隐藏（沉浸态）；fullscreen + paused
   * → Header / Sound+Full / 底部视频控件（标题 / 进度条 / 时长 / 倍速 / 横屏提示）
   * 全部出现。tap 视频切 isPlaying，自动驱动整套 chrome 显隐。 */
  const [currentTime,  setCurrentTime]  = useState(0);
  const [duration,     setDuration]     = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const PLAYBACK_RATES = [1, 1.25, 1.5, 2, 0.75];
  const cyclePlaybackRate = useCallback(() => {
    setPlaybackRate((rate) => {
      const idx = PLAYBACK_RATES.indexOf(rate);
      return PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    });
  }, []);
  const formatVideoTime = (s) => {
    if (!s || !isFinite(s)) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
  };

  // Relative-time formatter for right pane post timestamp. Returns null
  // if input is missing/invalid so caller can conditionally skip render.
  const formatPostTime = (iso) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    const diff = Date.now() - d.getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1)   return 'Just now';
    if (min < 60)  return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24)   return `${hr}h ago`;
    const day = Math.floor(hr / 24);
    if (day < 7)   return `${day}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  /* initialIndexRef：记录进入 immerse 态的起点 index。
   * 用户从瀑布流点某条进来 → 该条为起点；沿用户决策"以该条为 index 0 继续下刷"，
   * 向下可刷任意条，回滑到该条即停（canPrev 在此边界内变 false）。*/
  const initialIndexRef = useRef(null);
  useEffect(() => {
    if (!feed.length) return;
    if (initialIndexRef.current !== null) return;
    const i = initialItemId ? feed.findIndex((x) => x.id === initialItemId) : 0;
    const resolved = i >= 0 ? i : 0;
    initialIndexRef.current = resolved;
    setIndex(resolved);
  }, [feed, initialItemId]);

  /* ── End-of-playback 接龙 / 重播 ─────────────────────────────────────────
   * endedIds：播完过的 item.id 集合 — 进入"然后呢？/重播"结束态
   * positionMap：item.id → 最后 currentTime，切换 item 后滑回可恢复播放位置
   * 设计：每次播完都停（不 loop），滑走/滑回保持停/播位置。接龙后端由费实现，
   *       这里先保留 onContinue placeholder，等 API 就位再接线。*/
  const [endedIds, setEndedIds] = useState(() => new Set());
  const positionMap = useRef(new Map());

  /* ── Desktop video ref ────────────────────────────────────────────────── */
  const videoRef = useRef(null);

  /* ── Mobile swipe state (all refs — no re-render during drag) ─────────── */
  const screenH        = useRef(typeof window !== 'undefined' ? window.innerHeight : 812);
  const [trackY,       setTrackY]         = useState(() => -(typeof window !== 'undefined' ? window.innerHeight : 812));
  const [trackTrans,   setTrackTrans]      = useState('none');
  const isSnapping     = useRef(false);
  const dragAxis       = useRef(null);    // 'v' | 'h' | null — locked on first move
  const touchStart     = useRef({ x: 0, y: 0 });
  const touchCurr      = useRef({ x: 0, y: 0 });
  const touchStartTime = useRef(0);
  const dragStartTrack = useRef(0);
  /* passthrough：touch 起点落在 button / link / [data-spark-passthrough] 内时置 true
   * → 整条 touch 流程跳过手势解析，native click 正常触发 Like/Follow/Save 等
   * 修复：手机上点 Like/Follow 会同时触发 play/pause（外层 onTouchEnd 把所有 tap
   * 都当成 toggle play）。参考 DEFERRED-DECISIONS 无此条目 — 属 bugfix 不留挂起。 */
  const passthrough    = useRef(false);

  /* lastTouchEndTs：记录最近一次 touchEnd 时间。desktop 浏览器模拟 mobile 时
   * 若 DevTools 未开 touch emulation，只发 mouse 事件，touch handler 不触发
   * → togglePlay 永不执行。加个 onClick fallback 解决开发调试问题；真机 tap
   * 后浏览器会合成 click ~300ms 内，用时间戳抑制双触发。*/
  const lastTouchEndTs = useRef(0);

  /* isMouseDown：desktop DevTools 未开 touch emulation 时只发 mouse 事件，
   * 鼠标上下拖动无法翻页（touch handler 不触发）。mouse 事件没有 native
   * pressed-state，需要自己 track 下/上/leave 三态。 */
  const isMouseDown = useRef(false);

  /* containerRef：wheel 事件 React 默认 passive，preventDefault 无效
   * → 需要 useEffect + addEventListener 手动绑定 { passive: false }，
   * 否则 wheel 冒泡到上层把 Segment Control 横向滚走。 */
  const containerRef = useRef(null);

  const item    = feed[index] ?? null;
  /* canPrev 边界：不允许回滑到进入 immerse 的起点之前（TikTok/IG Reels 风），
   * initialIndexRef 未就绪时退化为普通首项约束。*/
  const canPrev = index > (initialIndexRef.current ?? 0);
  const canNext = index < feed.length - 1;

  const isLiked = item && likedItems?.has(item.id);
  const isSaved = item && savedItems?.has(item.id);

  /* P2-2 PiP — derive 部分（依赖 item）+ effect（依赖 item.id）。
   * CF Stream iframe 不暴露 video element → 不支持 PiP，disabled fallback。 */
  const isCurrentVideoCF = item?.video?.includes('videodelivery.net');
  const pipSupported = typeof document !== 'undefined' &&
    document.pictureInPictureEnabled && !isCurrentVideoCF;

  useEffect(() => {
    if (isSmallScreen) return;
    const video = videoRef.current;
    if (!video || !video.addEventListener) return;
    const onEnter = () => setIsPipActive(true);
    const onLeave = () => setIsPipActive(false);
    video.addEventListener('enterpictureinpicture', onEnter);
    video.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnter);
      video.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, [isSmallScreen, item?.id]);

  /* 2026-04-28 Phase D: 用真实 item.tags（DB 字段）。
   * description 暂无 DB 列，desktop 那行 <p>{mockDesc}</p> 一并去掉，等 schema
   * 加 description 列再复活。 */
  const itemTags = Array.isArray(item?.tags) ? item.tags : [];

  /* ── Fullscreen notify ────────────────────────────────────────────────── */
  useEffect(() => { onFullscreenChange?.(isFullscreen); }, [isFullscreen, onFullscreenChange]);
  useEffect(() => () => { onFullscreenChange?.(false); }, []); // eslint-disable-line

  /* ── Chrome visibility derivation + propagate ────────────────────────────
   * chromeVisible = 任何"非沉浸播放"态。fullscreen 才参与判定；非 fullscreen
   * 永远 true（原生 chrome 始终可见）。父层（index.jsx）据此切 Header/BottomTabBar。 */
  const chromeVisible = !isFullscreen || !isPlaying;
  useEffect(() => { onChromeVisibleChange?.(chromeVisible); }, [chromeVisible, onChromeVisibleChange]);
  useEffect(() => () => { onChromeVisibleChange?.(true); }, []); // eslint-disable-line

  /* ── Apply playback rate to active video on rate / item change ─────────── */
  useEffect(() => {
    const ref = isSmallScreen ? mobileVideoRef.current : videoRef.current;
    if (!ref) return;
    try { ref.playbackRate = playbackRate; } catch { /* CF Stream 偶发 */ }
  }, [playbackRate, isSmallScreen, item?.id]);

  /* ── Reset video time / duration / playback rate on item change ────────── */
  useEffect(() => {
    setCurrentTime(0);
    setDuration(0);
    setPlaybackRate(1); // 倍速不跨 item 持久（Leon 2026-04-25）
    setIsPlaying(true); // 保证切换视频时自动播放
  }, [item?.id]);

  /* ── Scrubbing (drag progress bar to seek) ─────────────────────────────── */
  const progressBarRef = useRef(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const computeScrubFraction = useCallback((clientX) => {
    const el = progressBarRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    return rect.width > 0 ? x / rect.width : 0;
  }, []);
  const seekToFraction = useCallback((fraction) => {
    if (!duration || !isFinite(duration)) return;
    const newTime = Math.max(0, Math.min(duration, duration * fraction));
    const ref = isSmallScreen ? mobileVideoRef.current : videoRef.current;
    if (ref) {
      try { ref.currentTime = newTime; } catch { /* CF Stream 偶发 */ }
    }
    setCurrentTime(newTime);
  }, [duration, isSmallScreen]);
  const handleScrubStart = useCallback((e) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsScrubbing(true);
    seekToFraction(computeScrubFraction(e.clientX));
  }, [computeScrubFraction, seekToFraction]);
  const handleScrubMove = useCallback((e) => {
    if (!isScrubbing) return;
    e.stopPropagation();
    seekToFraction(computeScrubFraction(e.clientX));
  }, [isScrubbing, computeScrubFraction, seekToFraction]);
  const handleScrubEnd = useCallback((e) => {
    if (!isScrubbing) return;
    e.stopPropagation();
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    setIsScrubbing(false);
  }, [isScrubbing]);

  /* currentTime=0 和 play/pause 拆两个 effect：
   *  - item.id 变时 reset 到开头（换视频）
   *  - isPlaying 变时只 play/pause，不动 currentTime（保留当前进度）
   *  合在一个 effect 会导致"每次 tap pause 视频回零"。 */

  /* ── Desktop: restore position / reset on video change ──────────────── */
  useEffect(() => {
    if (isSmallScreen || !videoRef.current || !item) return;
    const saved = positionMap.current.get(item.id);
    try { videoRef.current.currentTime = saved ?? 0; } catch { /* noop */ }
  }, [item?.id, isSmallScreen]);

  /* ── Desktop: play / pause (ended 时不 auto-play，等用户选「重播/接龙」) */
  useEffect(() => {
    if (isSmallScreen || !videoRef.current) return;
    if (isPlaying && !endedIds.has(item?.id)) videoRef.current.play().catch(() => {});
    else videoRef.current.pause();
  }, [isPlaying, item?.id, isSmallScreen, endedIds]);

  /* ── Mobile: restore position / reset on video change ────────────────── */
  const mobileVideoRef = useRef(null);
  useEffect(() => {
    if (!isSmallScreen || !mobileVideoRef.current || !item) return;
    const saved = positionMap.current.get(item.id);
    try { mobileVideoRef.current.currentTime = saved ?? 0; } catch { /* noop */ }
  }, [item?.id, isSmallScreen]);

  /* ── Mobile: play / pause — snap 结束后生效 ──────────────────────────── */
  /* 2026-04-28 fix: CF Stream iframe 的 streamRef 回调通过 postMessage 异步绑定，
   * 在 slot 切换后可能延迟 200-800ms 才就绪。仅靠 3 次 rAF (~50ms) 远远不够。
   * 改为混合策略：先 rAF 快速尝试（覆盖 native <video> 的快速 mount），
   * 然后 setTimeout 150ms 间隔持续重试最长 2s（覆盖 CF Stream 慢绑定）。
   * pause 路径保持同步（ref 存在就立即 pause，不存在也无所谓）。 */
  useEffect(() => {
    if (!isSmallScreen) return;
    if (!isPlaying || endedIds.has(item?.id)) {
      mobileVideoRef.current?.pause();
      return;
    }
    let cancelled = false;
    let attempt = 0;
    const MAX_ATTEMPTS = 15;        // 3 rAF (~50ms) + 12 × 150ms (~1.8s)
    const POLL_INTERVAL = 150;      // ms between setTimeout retries

    const tryPlay = () => {
      if (cancelled) return;
      const el = mobileVideoRef.current;
      if (el) {
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            // play() rejected (e.g. element not ready yet) — schedule retry
            if (!cancelled && attempt < MAX_ATTEMPTS) {
              attempt++;
              setTimeout(tryPlay, POLL_INTERVAL);
            }
          });
        }
      } else if (attempt < MAX_ATTEMPTS) {
        // ref not bound yet — keep polling
        attempt++;
        if (attempt <= 3) {
          requestAnimationFrame(tryPlay);   // fast path for native <video>
        } else {
          setTimeout(tryPlay, POLL_INTERVAL); // slow path for CF Stream
        }
      }
    };
    // First attempt: one rAF delay so React can commit the new element
    requestAnimationFrame(tryPlay);
    return () => { cancelled = true; };
  }, [isPlaying, item?.id, isSmallScreen, endedIds]);

  /* ── 保持 screenH / trackY 与实际 viewport 同步 ─────────────────────────
   * 第一次以为这里是"两个 slot 半重叠 + 中间黑带"的根因（URL bar 延迟收缩
   * 导致 screenH 采样偏小），Leon 2026-04-21 真机验证后反馈**该 fix 未解决
   * 问题**，且 Hero 视频无此 bug、feed 其它视频有。真正根因见下方视频渲染
   * 块注释：CF Stream Container `padding-top` AR hack 把 iframe 压缩到顶部
   * 一段 + native <video> 的 poster 属性在 iOS 未 autoplay 时不尊重 object-fit。
   *
   * 本段 resize listener 保留作为 iOS URL bar 抖动的 defense-in-depth（真
   * 机上仍可能在切换 URL bar 时出现 1 帧的 slot 尺寸不一致），开销可忽略。 */
  useEffect(() => {
    if (!isSmallScreen) return;

    const readH = () => Math.round(window.visualViewport?.height ?? window.innerHeight);

    const sync = () => {
      if (isSnapping.current) return;                    // 避免打断翻页动画
      if (dragAxis.current !== null) return;             // 用户拖动中不要打断
      const h = readH();
      if (h === screenH.current) return;                 // 无变化则跳过（避免多余 re-render）
      screenH.current = h;
      setTrackTrans('none');
      setTrackY(-h);
    };

    sync();                                              // 初次挂载同步一次（覆盖 useState 可能采到的 stale 值）

    window.addEventListener('resize', sync);
    window.visualViewport?.addEventListener('resize', sync);
    window.visualViewport?.addEventListener('scroll', sync);  // iOS URL bar 收缩会 fire scroll
    return () => {
      window.removeEventListener('resize', sync);
      window.visualViewport?.removeEventListener('resize', sync);
      window.visualViewport?.removeEventListener('scroll', sync);
    };
  }, [isSmallScreen]);

  const prefetchSet = useRef(new Set());
  const [prefetchedBranch, setPrefetchedBranch] = useState(null);

  const handlePrefetchBranch = useCallback(async (itemId) => {
    if (prefetchSet.current.has(itemId)) return;
    prefetchSet.current.add(itemId);
    setIsLoadingBranch(true);

    try {
      const { data: branches, error } = await supabase
        .from('recommended_content')
        .select('*')
        .contains('tags', [`#Parent:${itemId}`]);

      if (!error && branches && branches.length > 0) {
        const nextBranch = branches[Math.floor(Math.random() * branches.length)];
        const normalizedList = normalizeRecommendedList([nextBranch]);
        if (normalizedList.length > 0) {
          setPrefetchedBranch({ parentId: itemId, branch: normalizedList[0] });
        }
      }
    } catch (err) {
      console.error('Failed to pre-fetch branch:', err);
    } finally {
      setIsLoadingBranch(false);
    }
  }, []);

  const handleEnded = useCallback(async () => {
    if (!item) return;

    if (prefetchedBranch && prefetchedBranch.parentId === item.id) {
      const nextBranch = prefetchedBranch.branch;
      setPrefetchedBranch(null);
      markAsWatched(item.id);
      setFeed(prev => {
        const newFeed = [...prev];
        newFeed[index] = nextBranch;
        return newFeed;
      });
      setIsPlaying(true);
      setIsLoadingBranch(false);
      return;
    }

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
          markAsWatched(item.id);
          setFeed(prev => {
            const newFeed = [...prev];
            newFeed[index] = normalized;
            return newFeed;
          });
          setIsPlaying(true);
          setIsLoadingBranch(false);
          return;
        }
      }
    } catch (err) {
      console.error('Failed to auto-play branch:', err);
    }
    
    // Fallback: no branch or error
    setIsLoadingBranch(false);
    setEndedIds((s) => { const n = new Set(s); n.add(item.id); return n; });
    markAsWatched(item.id);
    setIsPlaying(false);
  }, [item, index, feed, isSmallScreen, prefetchedBranch]);

  const handleUnifiedTimeUpdate = useCallback((t, sourceRef) => {
    if (!item) return;
    positionMap.current.set(item.id, t);
    setCurrentTime(t);
    const d = sourceRef.current?.duration;
    if (d && isFinite(d)) {
      setDuration((prev) => prev === d ? prev : d);
      if (d - t <= 1.5 && !prefetchSet.current.has(item.id)) {
        handlePrefetchBranch(item.id);
      }
    }
  }, [item, index, handlePrefetchBranch]);

  const handleQuickBranch = useCallback(() => {
    if (!item) return;
    const seriesTag = (item.tags || []).find(t => typeof t === 'string' && t.startsWith('#Series:'));
    const seriesId = seriesTag ? seriesTag.split(':')[1] : item.id;
    const by = item.artist ? ` by ${item.artist}` : '';
    const parentId = item.id;
    localStorage.setItem('uvera_story_draft', JSON.stringify({
      transcript: `[Branch] Based on "${item.title}"${by}. Continue the story in a new direction while keeping the established style, setting, and characters.`,
      referenceVideoUrl: item.video,
      continuationTitle: item.title,
      isContinuation: true,
      isBranch: true,
      sourceWorkId: item.id,
      seriesId: seriesId,
      parentId: parentId,
      step: 0,
    }));
    window.location.href = '/create';
  }, [item]);

  const handleViewBranchTree = useCallback(() => {
    if (!item) return;
    const seriesTag = (item.tags || []).find(t => typeof t === 'string' && t.startsWith('#Series:'));
    const seriesId = seriesTag ? seriesTag.split(':')[1] : item.id;
    
    if (onBranchClick) {
      onBranchClick(seriesId, item.id);
    } else {
      handleQuickBranch();
    }
  }, [item, onBranchClick, handleQuickBranch]);

  const handleRecast = useCallback(() => {
    if (!item) return;
    localStorage.setItem('uvera_story_draft', JSON.stringify({
      transcript: `[重铸出镜] 原作：${item.title}。请维持原剧本的故事情节、镜头和节奏，仅仅将出场的主角替换为新的角色设定。`,
      referenceVideoUrl: item.video,
      isRecast: true,
      step: 0,
      videoType: 'vlog'
    }));
    window.location.href = '/create';
  }, [item]);

  /* 2026-05-06 Leon — Share 真实化。canonical URL 用 immerse permalink
   * (/discover/s/:id) 这样接收方点击会打开同一条视频的 immerse 态。
   * Web Share API 优先（mobile + supported desktop）→ 系统原生 share 表
   * fallback clipboard + alert（IE/旧 Safari/桌面无 share）— mirror
   * LibraryPage handleShare 模式（line 238-258）。 */
  const [shareToast, setShareToast] = useState(null);
  const handleShare = useCallback(async () => {
    if (!item) return;
    const shareUrl = `${window.location.origin}/discover/s/${item.id}`;
    const shareTitle = item.title || 'Uvera';
    const shareText = `Check out this video on Uvera: ${shareTitle}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText, url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareToast('Link copied to clipboard');
        setTimeout(() => setShareToast(null), 2000);
      } else {
        // Last resort fallback
        prompt('Copy this link:', shareUrl);
      }
    } catch (err) {
      // AbortError = user dismissed share sheet — silent. Other errors log only.
      if (err && err.name !== 'AbortError') console.warn('Share failed:', err);
    }
  }, [item]);

  /* ── Navigation helpers ───────────────────────────────────────────────── */
  /* togglePlay：若当前 item 已 ended → 走"重播"路径（清 ended、reset currentTime、play）；
   * 否则走普通 toggle。让 tap 视频在 ended 态等价于点中央"重播"按钮（Primary）。*/
  const togglePlay = useCallback(() => {
    if (item && endedIds.has(item.id)) {
      setEndedIds((prev) => { const n = new Set(prev); n.delete(item.id); return n; });
      positionMap.current.delete(item.id);
      const ref = isSmallScreen ? mobileVideoRef.current : videoRef.current;
      if (ref) {
        try { ref.currentTime = 0; } catch { /* CF Stream 偶发抛错，忽略 */ }
        ref.play?.().catch(() => {});
      }
      setIsPlaying(true);
      return;
    }
    setIsPlaying((v) => !v);
  }, [item?.id, endedIds, isSmallScreen]);
  const goPrev = useCallback(() => canPrev && setIndex((i) => i - 1), [canPrev]);
  const goNext = useCallback(() => canNext && setIndex((i) => i + 1), [canNext]);

  /* ══════════════════════════════════════════════════════════════════════
     MOBILE TOUCH HANDLERS
     ══════════════════════════════════════════════════════════════════════ */

  const handleTouchStart = useCallback((e) => {
    if (isSnapping.current) return;

    /* 若 touch 起点落在交互控件内（button/link/role=button/data-spark-passthrough），
     * 整条 gesture 流程让路给 native click — 避免 tap Like/Follow 的同时被外层
     * touchEnd 判定为 tap→togglePlay 的双重副作用。 */
    if (e.target.closest?.('button, a, [role="button"], [data-spark-passthrough]')) {
      passthrough.current = true;
      return;
    }
    passthrough.current = false;

    screenH.current = window.innerHeight;
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
    touchCurr.current  = { x: t.clientX, y: t.clientY };
    touchStartTime.current = Date.now();
    dragAxis.current   = null;
    dragStartTrack.current = trackY; // capture current track position
    setTrackTrans('none');           // disable transition during drag
  }, [trackY]);

  const handleTouchMove = useCallback((e) => {
    if (passthrough.current) return;
    if (isSnapping.current) return;
    const t = e.touches[0];
    touchCurr.current = { x: t.clientX, y: t.clientY };

    const dx = t.clientX - touchStart.current.x;
    const dy = t.clientY - touchStart.current.y;

    /* Lock axis after AXIS_LOCK_PX px of movement */
    if (!dragAxis.current) {
      if (Math.abs(dx) > AXIS_LOCK_PX || Math.abs(dy) > AXIS_LOCK_PX) {
        dragAxis.current = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
      }
      return;
    }

    if (dragAxis.current === 'v') {
      const SH = screenH.current;
      let newY = dragStartTrack.current + dy;

      /* Rubber-band at top boundary (no prev) */
      if (newY > -SH) {
        const over = newY - (-SH);
        newY = -SH + over * (canPrev ? 1 : RUBBER_COEFF);
        if (!canPrev) newY = Math.min(newY, -SH + SH * 0.3);
      }
      /* Rubber-band at bottom boundary (no next) */
      if (newY < -SH) {
        const under = newY - (-SH);
        newY = -SH + under * (canNext ? 1 : RUBBER_COEFF);
        if (!canNext) newY = Math.max(newY, -SH - SH * 0.3);
      }
      setTrackY(newY);
    }
    /* Horizontal drag: no visual feedback needed (just detected on release) */
  }, [canPrev, canNext]);

  const handleTouchEnd = useCallback(() => {
    if (passthrough.current) { passthrough.current = false; return; }
    if (isSnapping.current) return;

    const SH = screenH.current;
    const axis = dragAxis.current;
    dragAxis.current = null;

    /* ── Tap detection (takes precedence over swipe) ─────────────────────
     * Treat the gesture as a tap when either:
     *   (a) touch was released quickly (< TAP_MAX_MS) AND finger barely moved
     *       (< TAP_MAX_DRIFT px) — generous upper bound for fat-finger taps
     *   (b) axis was never locked AND drift stayed below the old threshold
     *       (kept as fallback so a very slow, still touch still toggles)
     * Tap always snaps the track back to current slot and toggles play. */
    const duration = Date.now() - touchStartTime.current;
    const adx = Math.abs(touchCurr.current.x - touchStart.current.x);
    const ady = Math.abs(touchCurr.current.y - touchStart.current.y);
    const fastTap  = duration < TAP_MAX_MS && adx < TAP_MAX_DRIFT && ady < TAP_MAX_DRIFT;
    const stillTap = axis === null && adx < 8 && ady < 8;
    if (fastTap || stillTap) {
      /* Snap the track back to the current slot in case a short vertical
       * drag was in progress (axis locked to 'v' but within TAP_MAX_DRIFT). */
      if (trackY !== -SH) {
        setTrackTrans(SNAP_EASING);
        setTrackY(-SH);
      }
      togglePlay();
      lastTouchEndTs.current = Date.now();
      return;
    }
    lastTouchEndTs.current = Date.now();

    if (axis === 'h') {
      const dx = touchCurr.current.x - touchStart.current.x;
      const dy = Math.abs(touchCurr.current.y - touchStart.current.y);
      /* Only trigger if horizontal is dominant and left-swipe */
      if (dx < -H_THRESHOLD && Math.abs(dx) > dy) {
        onAuthorProfile?.(item);
      }
      return;
    }

    if (axis === 'v') {
      const delta = trackY - dragStartTrack.current;
      /* Flick 速度判定：总位移 / 总时长 ≥ V_FLICK_VELOCITY → 快滑，与 iOS scroll 体感一致
       * 两种 commit 条件任一命中就翻页：
       *   (a) 位移 ≥ 18% 屏高（慢拖但走得远）
       *   (b) flick velocity ≥ 0.5 px/ms 且位移 ≥ 20px（快甩） */
      const velocity = duration > 0 ? Math.abs(delta) / duration : 0;
      const isFlick  = velocity >= V_FLICK_VELOCITY && Math.abs(delta) >= V_FLICK_MIN_DRIFT;

      const commitNext = (delta < -(SH * V_THRESHOLD_RATIO) || (isFlick && delta < 0)) && canNext;
      const commitPrev = (delta >   SH * V_THRESHOLD_RATIO  || (isFlick && delta > 0)) && canPrev;

      if (commitNext) {
        /* ─ Snap to NEXT ─ */
        isSnapping.current = true;
        setTrackTrans(SNAP_EASING);
        setTrackY(-2 * SH);
        setTimeout(() => {
          setIndex((i) => i + 1);
          setTrackTrans('none');
          setTrackY(-SH);
          isSnapping.current = false;
        }, 330);

      } else if (commitPrev) {
        /* ─ Snap to PREV ─ */
        isSnapping.current = true;
        setTrackTrans(SNAP_EASING);
        setTrackY(0);
        setTimeout(() => {
          setIndex((i) => i - 1);
          setTrackTrans('none');
          setTrackY(-SH);
          isSnapping.current = false;
        }, 330);

      } else {
        /* ─ Snap back ─ */
        setTrackTrans(SNAP_EASING);
        setTrackY(-SH);
      }
    }
    /* Tap handling moved to the top of this function — see fastTap/stillTap */
  }, [trackY, canPrev, canNext, item, onAuthorProfile, togglePlay]);

  const handleTouchCancel = useCallback(() => {
    if (passthrough.current) { passthrough.current = false; return; }
    if (isSnapping.current) return;
    dragAxis.current = null;
    setTrackTrans(SNAP_EASING);
    setTrackY(-screenH.current);
  }, []);

  /* commitSnap：抽出的翻页动画（给 wheel handler 复用，touch 路径里仍就地
   * inline 不变，避免节外生枝） */
  const commitSnap = useCallback((direction) => {
    if (isSnapping.current) return;
    if (direction > 0 && !canNext) return;
    if (direction < 0 && !canPrev) return;
    const SH = screenH.current;
    isSnapping.current = true;
    setTrackTrans(SNAP_EASING);
    setTrackY(direction > 0 ? -2 * SH : 0);
    setTimeout(() => {
      setIndex((i) => i + direction);
      setTrackTrans('none');
      setTrackY(-SH);
      isSnapping.current = false;
    }, 330);
  }, [canNext, canPrev]);

  /* ══════════════════════════════════════════════════════════════════════
     WHEEL HANDLER — trackpad / mouse wheel feed 切换
     ──────────────────────────────────────────────────────────────────────
     桌面浏览器 mobile emulation 下，trackpad 两指滑 / 滚轮 fire wheel 事件，
     而非 mousemove。没处理时 wheel 冒泡到上层 Segment Control 把它横向
     滚走。方案：
     1. useEffect + addEventListener 以 { passive: false } 绑定 wheel
        （React 的 onWheel 默认 passive，preventDefault 不生效）
     2. preventDefault 阻止上层 scroll
     3. deltaY 累加过阈值 → commitSnap 翻页，300ms 内不重复触发
     ══════════════════════════════════════════════════════════════════════ */
  /* commitSnap 依赖 canNext/canPrev，每翻一页就重建 → 若放在 wheel useEffect
   * 的依赖里，翻完第一页 listener 会被清理重绑，closure 里的 suppressed 从
   * true 重置为 false → 第二波 inertia wheel 又被当新手势触发第二次翻页。
   * 用 ref 保住最新 commitSnap，listener 只在挂载时绑一次。 */
  const commitSnapRef = useRef(commitSnap);
  useEffect(() => { commitSnapRef.current = commitSnap; }, [commitSnap]);

  useEffect(() => {
    if (!isSmallScreen) return;
    const el = containerRef.current;
    if (!el) return;

    /* 2026-04-28 hybrid suppression（修两类 bug）：
     *
     * Bug A (前 idle-gap 版): 桌面持续 wheel 事件密集 50-100ms 一个，idle timer
     *   不断 re-arm → suppression 永不解除 → 用户"鼠标滚动无效，需多次滚"
     * Bug B (前 fixed 400ms 版): trackpad inertia tail 超过 400ms 窗口，accum
     *   从 0 重新累积过阈值 → 一次手势触发 2 次翻页
     *
     * Hybrid 策略：
     * - SUPPRESS_MIN_MS=400  commitSnap 后至少抑制 400ms（覆盖 snap 动画 330ms）
     * - SUPPRESS_EXTEND_MS=80 期间每个 wheel event 把 suppressedUntil 推到
     *   Date.now()+80（吃 inertia 尾巴：用户停手 80ms 后才解除）
     * - SUPPRESS_MAX_MS=1200 兜底硬上限：从 commit 起最多抑制 1.2s（防止
     *   inertia 无限延长把用户锁死）
     *
     * 行为：
     * - 单次手势 → 1 次翻页（含 inertia tail 全在 suppression 内）✓
     * - 用户停手 → 80ms 后解除 → 下次手势立即翻 ✓
     * - 极长 inertia → 1.2s 后强制解除 → 用户最多等 1.2s 第二次翻 ✓
     */
    const WHEEL_THRESHOLD    = 60;
    const SUPPRESS_MIN_MS    = 400;
    const SUPPRESS_EXTEND_MS = 80;
    const SUPPRESS_MAX_MS    = 1200;
    const accumRef           = { v: 0 };
    let   suppressionStart   = 0;
    let   suppressedUntil    = 0;

    const onWheel = (e) => {
      e.preventDefault();
      if (isSnapping.current) return;

      if (Date.now() < suppressedUntil) {
        // 仍在抑制 — 延长 suppressedUntil（吃 inertia），但不超过硬上限
        const cap = suppressionStart + SUPPRESS_MAX_MS;
        suppressedUntil = Math.min(cap, Date.now() + SUPPRESS_EXTEND_MS);
        return;
      }

      accumRef.v += e.deltaY;

      if (accumRef.v > WHEEL_THRESHOLD) {
        commitSnapRef.current?.(1);
        accumRef.v = 0;
        suppressionStart = Date.now();
        suppressedUntil  = suppressionStart + SUPPRESS_MIN_MS;
      } else if (accumRef.v < -WHEEL_THRESHOLD) {
        commitSnapRef.current?.(-1);
        accumRef.v = 0;
        suppressionStart = Date.now();
        suppressedUntil  = suppressionStart + SUPPRESS_MIN_MS;
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
    /* !!item：feed 首次异步加载到、empty-state 早返回切回 mobile 分支时，
     * containerRef 才挂上真实 DOM 节点 → 此时 effect 必须重跑一次才能绑 listener。
     * 用 boolean 而不是 item 本身：item 每翻一页都变，会触发 listener rebind
     * 把 suppressed 重置掉（就是我们要避免的）。 */
  }, [isSmallScreen, !!item]);

  /* ══════════════════════════════════════════════════════════════════════
     MOUSE HANDLERS — desktop DevTools mobile emulation fallback
     ──────────────────────────────────────────────────────────────────────
     React 的 onMouseMove/onMouseUp 只在元素边界内触发，鼠标拖出 div 就断流
     → handleTouchCancel 吞掉本应 commit 的滑动。解法：mousedown 时挂 document
     级 move/up listener，拖拽期间全局跟随，抬起再清理。
     ══════════════════════════════════════════════════════════════════════ */
  const handleMouseDown = useCallback((e) => {
    if (e.button !== 0) return; // 仅左键
    e.preventDefault();         // 阻止原生 text selection / image drag
    isMouseDown.current = true;
    handleTouchStart({
      target: e.target,
      touches: [{ clientX: e.clientX, clientY: e.clientY }],
    });

    const onMove = (ev) => {
      if (!isMouseDown.current) return;
      handleTouchMove({
        touches: [{ clientX: ev.clientX, clientY: ev.clientY }],
      });
    };
    const onUp = () => {
      if (!isMouseDown.current) return;
      isMouseDown.current = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      handleTouchEnd();
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }, [handleTouchStart, handleTouchMove, handleTouchEnd]);

  /* ══════════════════════════════════════════════════════════════════════
     EMPTY / LOADING STATE
     2026-05-03 Leon — 占位用 logo 居中（替代原 "No videos to play" 文案）。
     后续换成 loading 动画（spinner / 呼吸 / morphing logo 等，待设计）。
     w-full h-full（不用 flex-1）— 父 modal wrapper 是 fixed inset 0
     非 flex 容器，flex-1 在此塌缩导致垂直不居中。
     ══════════════════════════════════════════════════════════════════════ */
  if (!item) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <img
          src="/brand/uvera-logo.png"
          alt="UVERA"
          className="w-12 h-12"
          style={{
            filter: 'drop-shadow(0 8px 24px rgba(99,102,241,0.35)) drop-shadow(0 2px 8px rgba(0,0,0,0.40))',
          }}
        />
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════
     MOBILE — TikTok-style 3-slot track
     ══════════════════════════════════════════════════════════════════════ */
  if (isSmallScreen) {
    const SH = screenH.current;
    const BOTTOM_PAD = 'calc(88px + env(safe-area-inset-bottom, 0px))';
    /* TABBAR_OFFSET = BottomTabBar 可视上边缘高度（safe + 64px）。进度条
     * bottom 设这个值 → 进度条正好坐在 BottomTabBar 上边缘 = #tag 块底部
     * 之间。沉浸态模态盖住了 BottomTabBar，但用户视觉上仍预期"进度条在
     * tabbar 之上"。 */
    const TABBAR_OFFSET = 'calc(env(safe-area-inset-bottom, 0px) + 64px)';

    /* Three feed items to render as slots: [prev, current, next] */
    const slotItems = [
      index > 0              ? feed[index - 1] : null,
      item,
      index < feed.length - 1 ? feed[index + 1] : null,
    ];

    return (
      <div
        ref={containerRef}
        className="spark-immersive"
        style={{
          /* 2026-04-27 修：SparkMode 现在是 modal wrapper（fixed inset 0）的子元素，
           * 之前用 position:fixed inset:0 嵌套 fixed → 某些 iOS 版本 viewport
           * 计算异常，video element dimension 错误，表现为切视频后全黑。
           * 改 absolute fill parent（modal wrapper 已经是 viewport-size fixed），
           * 等价于 fill viewport，但消除嵌套 fixed 的副作用。
           * 同时把 inset 改成 4 边显式声明（绕开 Tailwind v4 inset-0 calc 在
           * iOS 16.7 silent-drop，本组件用 inline style 不受影响但保持一致）。 */
          position: 'absolute',
          top: 0, right: 0, bottom: 0, left: 0,
          zIndex: 30,
          /* 2026-04-28 Phase C: bg 由外层 modal wrapper（index.jsx）提供 #0B0E15
           * 这里去掉重复，省一次 paint。slot div 自身 bg 兜底 letterbox。 */
          overflow: 'hidden',
          touchAction: 'none',        /* let JS handle all gestures */
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
          overscrollBehavior: 'contain', /* 阻 scroll chaining 到祖先 */
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onMouseDown={handleMouseDown}
        onClick={(e) => {
          /* Desktop mobile-emulation fallback — 真机 tap 后浏览器合成的 click
           * 抑制窗口。passthrough 目标（Like/Follow/Save）走 button 自己的 click。
           *
           * 2026-04-25 iPhone 16 Pro Safari bug：tap 后视频"短暂播放后自动暂停"
           * 根因：track snap 动画 320ms 期间 iOS 把合成 click 排队等动画结束才 fire，
           * 实测 600-800ms 后才到，500ms 阈值漏掉它 → click 触发第二次 togglePlay
           * 把 isPlaying 翻回去。提到 800ms 覆盖此 case；真实用户 800ms 内双击不可能。 */
          if (Date.now() - lastTouchEndTs.current < 800) return;
          if (e.target.closest?.('button, a, [role="button"], [data-spark-passthrough]')) return;
          togglePlay();
        }}
      >
        {/* ── Video track: 3 slots stacked vertically ─────────────────
         *  Normal position: translateY(-SH) shows middle slot = current.
         *  Drag shifts the whole track; snap animation settles at 0, -SH,
         *  or -2*SH then index updates + track resets to -SH instantly. */}
        <div
          style={{
            position: 'absolute',
            top: 0, left: 0, right: 0,
            height: 3 * SH,
            transform: `translateY(${trackY}px)`,
            transition: trackTrans,
            willChange: 'transform',
          }}
        >
          {slotItems.map((slotItem, pos) => {
            const isActive = pos === 1;
            /* Key by feed index so React reuses DOM nodes when scrolling */
            const feedIdx = index - 1 + pos;
            return (
              <div
                key={feedIdx}
                style={{ position: 'relative', height: SH, background: '#0B0E15', overflow: 'hidden' }}
              >
                {/* 图片条目（无 video，仅 cover）静态显示 — 多图横滑 carousel 为后续任务。
                 * 与 video 分支互斥：有 video 走下面的 CF/native branch；纯图片走此处。 */}
                {slotItem && !slotItem.video && slotItem.cover && (
                  <img
                    src={slotItem.cover}
                    alt=""
                    className="absolute inset-0 w-full h-full"
                    style={{ objectFit: 'cover', objectPosition: 'center' }}
                    draggable={false}
                  />
                )}
                {/* Render active slot + next slot (pos===2) for preload；prev (pos===0) 跳过以省带宽。
                 * non-active slot：autoplay=false、muted、无 ref/onEnded/onTimeUpdate，让浏览器仅下载不播放。 */}
                {slotItem && slotItem.video && (isActive || pos === 2) && (() => {
                  const isCF = slotItem.video.includes('videodelivery.net');
                  const cfUid = isCF ? slotItem.video.split('/').pop() : null;

                  /* ════════════════════════════════════════════════════════
                   * Hybrid fit policy (Leon 2026-04-23)：
                   *   portrait video (arW ≤ arH) → 高度撑满 (cover-style，两侧溢出剪裁)
                   *   landscape video (arW  > arH) → 宽度撑满 (contain-style，上下 dark 留白)
                   * slot 底色 #0B0E15 已在外层 div，letterbox 自然呈现，不需要再铺 cover IMG。
                   *
                   * 不用 CSS object-fit 的原因：CF Stream 是 iframe，iframe 不支持
                   * object-fit；必须给 wrapper 直接算 px 尺寸再让 .spark-stream-fill
                   * 规则把 Container + iframe 铺满。native <video> 同方案直接套 px
                   * 尺寸，绕开 iOS Safari object-fit:cover 不稳定的老问题。
                   * ════════════════════════════════════════════════════════ */
                  const ar = slotItem.aspectRatio || '9/16';
                  const [arW, arH] = ar.split('/').map(Number);
                  const slotW = typeof window !== 'undefined' ? window.innerWidth : 390;
                  const slotH = SH;
                  const isLandscape = arW > arH;
                  const boxW = isLandscape ? slotW : (slotH * arW) / arH;
                  const boxH = isLandscape ? (slotW * arH) / arW : slotH;
                  const boxStyle = {
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    width: `${boxW}px`,
                    height: `${boxH}px`,
                    transform: 'translate(-50%, -50%)',
                  };

                  if (isCF) {
                    return (
                      <div className="spark-stream-cover" style={boxStyle}>
                        <Stream
                          streamRef={isActive ? mobileVideoRef : undefined}
                          src={cfUid}
                          poster={slotItem.cover}
                          controls={false}
                          /* 2026-04-28 带宽优化：active full preload；next 只 metadata
                           * 避免 3+ video 同时下载导致 active 卡。Branch swap 时再 buffer */
                          preload={isActive ? 'auto' : 'metadata'}
                          autoplay={isActive && isPlaying}
                          onEnded={isActive ? handleEnded : undefined}
                          onTimeUpdate={isActive ? ((t) => handleUnifiedTimeUpdate(t, mobileVideoRef)) : undefined}
                          muted={isActive ? isMuted : true}
                          className="spark-stream-fill"
                        />
                        {isActive && prefetchedBranch && prefetchedBranch.parentId === slotItem.id && prefetchedBranch.branch.video && (
                          <div style={{ display: 'none' }}>
                            {/* prefetched branch：metadata only，不抢带宽。Branch CTA 触发后再 full buffer */}
                            {prefetchedBranch.branch.video.includes('cloudflare') || prefetchedBranch.branch.video.length === 32 ? (
                              <Stream src={prefetchedBranch.branch.video.split('/').pop()} preload="metadata" controls={false} />
                            ) : (
                              <video src={prefetchedBranch.branch.video} preload="metadata" />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }
                  return (
                    <>
                      <video
                        ref={isActive ? mobileVideoRef : undefined}
                        src={slotItem.video}
                        poster={slotItem.cover}
                        playsInline
                        autoPlay={isActive && isPlaying}
                        onEnded={isActive ? handleEnded : undefined}
                        onLoadedMetadata={isActive ? ((e) => {
                          const d = e.currentTarget.duration;
                          if (d && isFinite(d)) setDuration(d);
                        }) : undefined}
                        onTimeUpdate={isActive ? ((e) => handleUnifiedTimeUpdate(e.currentTarget.currentTime, mobileVideoRef)) : undefined}
                        muted={isActive ? isMuted : true}
                        /* 2026-04-28 带宽优化：active full preload；next 只 metadata */
                        preload={isActive ? 'auto' : 'metadata'}
                        style={{ ...boxStyle, objectFit: 'cover' }}
                      />
                      {isActive && prefetchedBranch && prefetchedBranch.parentId === slotItem.id && prefetchedBranch.branch.video && (
                        <div style={{ display: 'none' }}>
                          {/* prefetched branch：metadata only，不抢带宽 */}
                          {prefetchedBranch.branch.video.includes('cloudflare') || prefetchedBranch.branch.video.length === 32 ? (
                            <Stream src={prefetchedBranch.branch.video.split('/').pop()} preload="metadata" controls={false} />
                          ) : (
                            <video src={prefetchedBranch.branch.video} preload="metadata" />
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            );
          })}
        </div>

        {/* ── Gradient vignette (over track, not affected by drag) ─────── */}
        <div
          aria-hidden
          style={{
            position: 'absolute', inset: 0, zIndex: 1,
            background: 'linear-gradient(to top, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.18) 30%, transparent 55%)',
            pointerEvents: 'none',
          }}
        />

        {/* ── Play / Pause center indicator（ended 态让位给「重播/接龙」） */}
        {!isPlaying && !endedIds.has(item?.id) && (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 2,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            pointerEvents: 'none',
          }}>
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: 'rgba(0,0,0,0.52)', backdropFilter: 'blur(8px)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Play size={28} weight="fill" style={{ color: 'white', marginLeft: 2 }} />
            </div>
          </div>
        )}

        {/* End-of-playback CTAs: Replay (primary) + Branch this story (secondary) + social proof */}
        {endedIds.has(item?.id) && (() => {
          const branchCount = item?.branchCount ?? 0;
          const proof = branchCount > 0
            ? `${branchCount} branch${branchCount === 1 ? '' : 'es'} so far`
            : 'Be the first to branch';
          return (
            <div
              data-spark-passthrough
              style={{
                position: 'absolute', inset: 0, zIndex: 3,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: 14,
                userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
                /* 2026-04-28 修：wrapper 不吃点击，让下层 close/prev-next/控件 bar
                 * 仍可交互。inner buttons 显式 pointerEvents:auto 自己接收点击。 */
                pointerEvents: 'none',
              }}
            >
              <button
                onClick={togglePlay}
                aria-label="Replay"
                style={{
                  width: 64, height: 64, borderRadius: '50%',
                  background: 'rgba(0,0,0,0.52)', backdropFilter: 'blur(8px)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: 'none', padding: 0, cursor: 'pointer',
                  pointerEvents: 'auto',
                }}
              >
                <ArrowCounterClockwise size={28} weight="bold" style={{ color: 'white' }} />
              </button>
              <button
                onClick={handleViewBranchTree}
                style={{
                  height: 38, padding: '0 18px', borderRadius: 19,
                  background: 'rgba(255,255,255,0.14)', backdropFilter: 'blur(12px)',
                  color: 'white', fontSize: 14, fontWeight: 600,
                  border: '1px solid rgba(255,255,255,0.28)',
                  display: 'inline-flex', alignItems: 'center', gap: 8,
                  cursor: 'pointer',
                  pointerEvents: 'auto',
                }}
              >
                <TreeStructure size={16} weight="bold" />
                Branch of the story
              </button>
              <span
                style={{
                  color: 'rgba(255,255,255,0.72)',
                  fontSize: 12, fontWeight: 500,
                  textShadow: '0 1px 3px rgba(0,0,0,0.55)',
                }}
              >
                {proof}
              </span>
            </div>
          );
        })()}

        {/* ── Overlay UI ────────────────────────────────────────────────
         *   状态机（mobile fullscreen 行为 — 2026-04-25 设计）:
         *     非 fullscreen          → 全部 chrome 可见
         *     fullscreen + playing   → 全部 chrome 隐藏（沉浸态）
         *     fullscreen + paused    → Header / Sound+Full / 视频控件 panel 显示
         *
         *   chromeVisible = !isFullscreen || !isPlaying（驱动 Sound+Full 簇）
         *   Header / BottomTabBar 通过 onChromeVisibleChange 上报 index.jsx 切显隐
         *
         *   right action column 双簇：
         *     - 上簇 social actions — fullscreen 下 visibility:hidden（保列宽）
         *     - 下簇 media chrome (Sound + Full) — 跟随 chromeVisible 切显隐
         *   底部 video controls panel — fullscreen + paused 才出现 */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}>
          {!isFullscreen && (
            <>
              {/* ─ Bottom-left: author + title + tags ──────────────────── */}
              <div style={{
                position: 'absolute', bottom: 0, left: 0, right: 72,
                paddingLeft: 16, paddingRight: 8,
                paddingBottom: BOTTOM_PAD,
                pointerEvents: 'auto',
                userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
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
                  <span style={{
                    color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: 600,
                    flexShrink: 0, maxWidth: 130,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {item.artist ?? 'Creator'}
                  </span>
                  {/* 2026-05-06 Leon — Follow 持久化（同 desktop right pane）。 */}
                  {(() => {
                    const isFollowing = item.artistId && followingUsers?.has(item.artistId);
                    const canFollow = !!(item.artistId && onToggleFollow);
                    return (
                      <button
                        onClick={() => canFollow && onToggleFollow(item.artistId)}
                        disabled={!canFollow}
                        style={{
                          height: 24, padding: '0 10px', borderRadius: 12,
                          background: 'transparent',
                          border: `1.5px solid ${isFollowing ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.95)'}`,
                          color: 'white',
                          fontSize: 12, fontWeight: 600,
                          cursor: canFollow ? 'pointer' : 'default',
                          opacity: canFollow ? 1 : 0.5,
                          flexShrink: 0,
                        }}
                      >
                        {isFollowing ? 'Following' : '+ Follow'}
                      </button>
                    );
                  })()}
                </div>

                {/* Title */}
                <p style={{ color: 'white', fontSize: 15, fontWeight: 600, marginBottom: 6, lineHeight: 1.35 }}>
                  {item.title}
                </p>

                {/* Tags — hint: swipe ← for author profile */}
                {itemTags.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                    {itemTags.map((tag) => (
                      <span key={tag} style={{ color: 'rgba(255,255,255,0.70)', fontSize: 13, fontWeight: 500 }}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Swipe-up hint 已移除 (Leon 2026-04-28) — 用户已熟悉 TikTok 风
               * 上滑下一条手势，提示反而成视觉噪音。 */}
            </>
          )}

          {/* ─ Right action column（常驻：保证 Exit 中心 = Full 中心） ─── */}
          <div style={{
            position: 'absolute', right: 12, bottom: 0,
            paddingBottom: BOTTOM_PAD,
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
            pointerEvents: 'auto',
            userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
          }}>
            {/* Social actions cluster — fullscreen 下 visibility:hidden 保住列宽 */}
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
              visibility: isFullscreen ? 'hidden' : 'visible',
            }}>
              <MobileActionBtn
                onClick={() => toggleLike?.(item.id)}
                icon={<Heart size={28} weight={isLiked ? 'fill' : 'regular'} style={{ color: isLiked ? '#ff4d4f' : 'white' }} />}
                label={item.likesCount > 0 ? formatCompactNumber(item.likesCount) : (isLiked ? 'Liked' : 'Like')}
              />
              <MobileActionBtn
                onClick={() => toggleSave?.(item.id)}
                icon={<BookmarkSimple size={26} weight={isSaved ? 'fill' : 'regular'} style={{ color: isSaved ? '#fbbf24' : 'white' }} />}
                label={item.savesCount > 0 ? formatCompactNumber(item.savesCount) : (isSaved ? 'Saved' : 'Save')}
              />
              <MobileActionBtn
                icon={<ShareNetwork size={26} weight="regular" style={{ color: 'white' }} />}
                label="Share"
              />
              <MobileActionBtn
                onClick={handleRecast}
                icon={<UserSwitch size={26} weight="regular" style={{ color: 'white' }} />}
                label="Recast"
              />
            </div>
            {/* Media chrome cluster (Sound + Full) — fullscreen + playing 时隐藏（同
             * 沉浸态规则）；fullscreen + paused / 非 fullscreen 时可见。 */}
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
              visibility: chromeVisible ? 'visible' : 'hidden',
            }}>
              <MobileActionBtn
                onClick={() => setIsMuted?.(!isMuted)}
                icon={
                  isMuted
                    ? <SpeakerSlash size={26} weight="fill" style={{ color: 'white' }} />
                    : <SpeakerHigh  size={26} weight="fill" style={{ color: 'white' }} />
                }
                label={isMuted ? 'Muted' : 'Sound'}
              />
              <MobileActionBtn
                onClick={() => setIsFullscreen((v) => !v)}
                icon={
                  isFullscreen
                    ? <CornersIn  size={22} weight="bold" style={{ color: 'white' }} />
                    : <CornersOut size={22} weight="bold" style={{ color: 'white' }} />
                }
                label={isFullscreen ? 'Exit' : 'Full'}
              />
            </div>
          </div>

          {/* ─ Standalone progress bar — 任何 paused 状态都显示，横贯视频宽度
           *   2026-04-27 Leon 调整：从 fullscreen-only panel 中抽出来独立。
           *   bottom = TABBAR_OFFSET（坐在 BottomTabBar 上边缘 = #tag 块底部之间）。
           *   hit area 32px（HIG 触控目标 ≥ 32px，舒适 scrub）。
           *   visual 3px 细线（scrub 时 5px），垂直居中在 hit area 内。
           *   data-spark-passthrough 防止外层 touchEnd 把 scrub 误判为 togglePlay。 */}
          {!isPlaying && item && (
            <div
              data-spark-passthrough
              ref={progressBarRef}
              onPointerDown={handleScrubStart}
              onPointerMove={handleScrubMove}
              onPointerUp={handleScrubEnd}
              onPointerCancel={handleScrubEnd}
              style={{
                position: 'absolute',
                left: 0, right: 0,
                bottom: TABBAR_OFFSET,
                height: 32,
                cursor: 'pointer',
                touchAction: 'none',
                pointerEvents: 'auto',
                zIndex: 4,
              }}
            >
              <div style={{
                position: 'absolute', top: '50%', left: 0, right: 0,
                height: isScrubbing ? 5 : 3,
                transform: 'translateY(-50%)',
                background: 'rgba(255,255,255,0.25)',
                borderRadius: 3,
                transition: 'height 0.12s ease-out',
              }}>
                <div style={{
                  height: '100%',
                  width: duration > 0 ? `${Math.min(100, (currentTime / duration) * 100)}%` : '0%',
                  background: 'rgba(255,255,255,0.95)',
                  borderRadius: 3,
                  transition: isScrubbing ? 'none' : 'width 0.2s linear',
                }} />
              </div>
              {duration > 0 && (
                <div style={{
                  position: 'absolute', top: '50%',
                  left: `${Math.min(100, (currentTime / duration) * 100)}%`,
                  transform: `translate(-50%, -50%) scale(${isScrubbing ? 1 : 0})`,
                  width: 14, height: 14, borderRadius: '50%',
                  background: 'white',
                  pointerEvents: 'none',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                  transition: 'transform 0.12s ease-out',
                }} />
              )}
            </div>
          )}

          {/* ─ Fullscreen + paused video controls panel ─────────────────────
           * fullscreen + 暂停时出现：title + time / duration + 倍速 + 横屏 hint。
           * 进度条已抽到上方 standalone（任何 paused 都显），此处不再含进度条。
           * data-spark-passthrough 让 touchEnd 不把 panel 内 tap 误判为 togglePlay。 */}
          {isFullscreen && !isPlaying && item && (
            <div
              data-spark-passthrough
              style={{
                position: 'absolute',
                /* bottom 抬到 progress bar 之上（TABBAR_OFFSET + 32 hit area + 8px 间距）*/
                bottom: `calc(${TABBAR_OFFSET} + 40px)`,
                left: 0, right: 80,
                paddingLeft: 16, paddingRight: 8,
                paddingTop: 32,
                paddingBottom: 12,
                pointerEvents: 'auto',
                background: 'linear-gradient(to top, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.4) 60%, transparent 100%)',
                zIndex: 3,
              }}
            >
              <p style={{
                color: 'white', fontSize: 15, fontWeight: 600,
                marginBottom: 10, lineHeight: 1.35,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {item.title}
              </p>

              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              }}>
                <span style={{
                  color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: 500,
                  fontVariantNumeric: 'tabular-nums',
                }}>
                  {formatVideoTime(currentTime)} / {formatVideoTime(duration)}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    onClick={cyclePlaybackRate}
                    style={{
                      height: 28, padding: '0 12px', borderRadius: 14,
                      background: 'rgba(255,255,255,0.16)',
                      border: '1px solid rgba(255,255,255,0.30)',
                      color: 'white', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                    aria-label={`Playback speed ${playbackRate}x`}
                  >
                    {playbackRate}x
                  </button>
                  {(() => {
                    const ar = item.aspectRatio || '9/16';
                    const [w, h] = ar.split('/').map(Number);
                    if (!(w > h)) return null;
                    return (
                      <button
                        onClick={async () => {
                          // 尝试 browser fullscreen + orientation lock。iOS Safari
                          // 不支持，静默失败 — icon 仍作为视觉提示让用户手动横屏。
                          try {
                            const el = document.documentElement;
                            if (el.requestFullscreen) await el.requestFullscreen();
                            if (screen.orientation?.lock) {
                              await screen.orientation.lock('landscape').catch(() => {});
                            }
                          } catch { /* graceful */ }
                        }}
                        style={{
                          width: 28, height: 28, borderRadius: '50%',
                          background: 'rgba(255,255,255,0.16)',
                          border: '1px solid rgba(255,255,255,0.30)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                        aria-label="Rotate to landscape"
                      >
                        <DeviceRotate size={16} weight="bold" style={{ color: 'white' }} />
                      </button>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════
     DESKTOP — 视频填左侧剩余空间 + 440px 右信息栏（2026-04-28 Leon 调整）
     ══════════════════════════════════════════════════════════════════════
     之前：6:4 flex split + getMainPaddingLeft 给 sidebar 让位。
     现在：modal 已覆盖 sidebar，无需让位 → 移除 padding-left；右栏固定
     440px；左侧 flex-1 fill viewport，video object-contain 适配 AR
     letterbox。 */
  return (
    /* h-full + w-full：父级（modal wrapper）是 fixed inset 0 viewport-size，
     * 子元素拿 100% 显式撑开。p-8 = 32 四边留白。
     * 旧的 flex-1 min-h-0 是 SparkMode 还在 main flex 里时的写法，modal 包了
     * 之后那俩 class 失效 — 故改 h-full w-full。 */
    <div className="h-full w-full overflow-hidden p-8">
      <div className="h-full w-full flex gap-8">
        {/* ── Left: Video pane (fills remaining width, AR-fitted) ──────
         * videoPaneRef 用于 requestFullscreen(); browser 进入 fullscreen
         * 时只有这个 div 独占屏幕，info pane 在 fullscreen 状态下隐藏。 */}
        <div
          ref={videoPaneRef}
          onMouseMove={showControlsBriefly}
          className="flex-1 min-w-0 relative overflow-hidden bg-black"
          style={{
            // A1 (2026-04-29) — Desktop visionOS 风 video container frame:
            // 圆角 20px、极淡 specular border 营造漂浮感。
            // 2026-05-06 Leon — #4 黑色 ambient shadow 在 dark bg 上不可见
            // 移除（节约 GPU compositing），specular border 单层支持 lift 信号
            // 已足够。如果后续视觉太平，加回 indigo accent halo: '0 4px 40px
            // rgba(99,102,241,0.10)'（与 brand accent + modal halo 同色系）。
            // fullscreen 状态下 border 也归零，避免全屏视图出现内嵌矩形边框。
            borderRadius: isBrowserFullscreen ? 0 : 20,
            border: isBrowserFullscreen ? 'none' : '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          {(() => {
            /* 图片条目（无 video）静态显示；多图 carousel 为后续任务。 */
            if (!item.video && item.cover) {
              return (
                <img
                  src={item.cover}
                  alt=""
                  className="absolute inset-0 w-full h-full"
                  style={{ objectFit: 'contain' }}
                  draggable={false}
                />
              );
            }
            if (!item.video) return null;
            const isCF = item.video.includes('videodelivery.net');
            const cfUid = isCF ? item.video.split('/').pop() : null;
            const commonProps = {
              className: "absolute inset-0 w-full h-full object-contain",
              muted: isMuted,
            };
            if (isCF) {
              return (
                <div onClick={togglePlay} className="absolute inset-0 z-0">
                  <Stream
                    streamRef={videoRef}
                    src={cfUid}
                    poster={item.cover}
                    controls={false}
                    preload="auto"
                    autoplay={isPlaying}
                    onEnded={handleEnded}
                    onTimeUpdate={(t) => handleUnifiedTimeUpdate(t, videoRef)}
                    {...commonProps}
                  />
                  {prefetchedBranch && prefetchedBranch.parentId === item.id && prefetchedBranch.branch.video && (
                    <div style={{ display: 'none' }}>
                      {/* 2026-04-28 prefetched branch metadata only — Branch CTA 触发后再 buffer */}
                      {prefetchedBranch.branch.video.includes('cloudflare') || prefetchedBranch.branch.video.length === 32 ? (
                        <Stream src={prefetchedBranch.branch.video.split('/').pop()} preload="metadata" controls={false} />
                      ) : (
                        <video src={prefetchedBranch.branch.video} preload="metadata" />
                      )}
                    </div>
                  )}
                </div>
              );
            }
            return (
              <>
                <video
                  ref={videoRef}
                  src={item.video}
                  poster={item.cover}
                  playsInline
                  autoPlay={isPlaying}
                  onClick={togglePlay}
                  onEnded={handleEnded}
                  onTimeUpdate={(e) => handleUnifiedTimeUpdate(e.currentTarget.currentTime, videoRef)}
                  {...commonProps}
                />
                {prefetchedBranch && prefetchedBranch.parentId === item.id && prefetchedBranch.branch.video && (
                  <div style={{ display: 'none' }}>
                    {/* 2026-04-28 prefetched branch metadata only */}
                    {prefetchedBranch.branch.video.includes('cloudflare') || prefetchedBranch.branch.video.length === 32 ? (
                      <Stream src={prefetchedBranch.branch.video.split('/').pop()} preload="metadata" controls={false} />
                    ) : (
                      <video src={prefetchedBranch.branch.video} preload="metadata" />
                    )}
                  </div>
                )}
              </>
            );
          })()}

          {/* Desktop close button — SquaresFour 在视频 pane 左上角。
           * 2026-04-29 Leon：与 prev/next + 控件 bar 同步绑 showControls，
           * 一起 fade（playing 2s 无操作）。
           * 2026-05-03 Leon — Tier Q2: Close 用 T-1a (.glass-frosted-edge)。 */}
          {onBack && (
            <button
              onClick={onBack}
              className="glass-frosted-edge absolute top-4 left-4 z-10 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 hover:scale-[1.05]"
              style={{
                opacity: showControls ? 1 : 0,
                pointerEvents: showControls ? 'auto' : 'none',
                transition: 'opacity 0.2s ease, transform 0.2s ease',
              }}
              aria-label="Close Spark"
            >
              <SquaresFour size={18} weight="bold" className="text-white" />
            </button>
          )}

          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-40 pointer-events-none"
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.6), transparent)' }}
          />

          {!isPlaying && !endedIds.has(item?.id) && (
            <button
              onClick={togglePlay}
              className="absolute inset-0 flex items-center justify-center cursor-pointer"
              aria-label="Play"
            >
              {/* T2 v3 (2026-05-03) — Center Play 单独保留 T2 增强 spec（其他
               * 5 LG 控件保 T1）作为 production 改进，即使未达 T0 hero 级
               * Liquid Glass。多轮 CSS-only 尝试（T2 v1/v2/v3）后挂起进一步
               * 打磨；T3 canvas 路线（liquid-glass-react）等空闲档期。
               * 详见 docs/decisions/2026-05-03-liquid-glass-fidelity-deferral.md。
               * 4 层 background：
               *   (a) 主高光点（radial 28%/22%，紧 25% 半径）
               *   (b) 次高光点（radial 72%/78%，模拟二次反射）
               *   (c) Meniscus 折射环（窄 dark band 在 89-92% 半径）
               *   (d) 极弱 base tint（near-transparent，让背景透过）
               *   (e) Specular 165° 弧光 stroke（border-box）
               * Backdrop blur 4px（薄玻璃）+ saturate 1.5 + brightness/
               * contrast 1.04 微调 vibrancy。Crisp 1px white@55 outer rim。*/}
              <div
                className="w-20 h-20 rounded-full flex items-center justify-center"
                style={{
                  border: '1px solid transparent',
                  background: [
                    'radial-gradient(circle at 28% 22%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.15) 12%, transparent 25%) padding-box',
                    'radial-gradient(circle at 72% 78%, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.05) 8%, transparent 18%) padding-box',
                    'radial-gradient(circle at 50% 50%, transparent 0%, transparent 84%, rgba(0,0,0,0.20) 89%, rgba(0,0,0,0.28) 92%, rgba(0,0,0,0.10) 96%, transparent 100%) padding-box',
                    'linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.06) 100%) padding-box',
                    'linear-gradient(165deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.30) 25%, rgba(255,255,255,0.05) 60%, rgba(255,255,255,0.45) 100%) border-box',
                  ].join(', '),
                  backdropFilter: 'blur(4px) saturate(1.5) brightness(1.04) contrast(1.04)',
                  WebkitBackdropFilter: 'blur(4px) saturate(1.5) brightness(1.04) contrast(1.04)',
                  boxShadow: [
                    '0 8px 28px rgba(0, 0, 0, 0.35)',
                    '0 0 0 1px rgba(255, 255, 255, 0.55)',
                    'inset 0 2px 4px rgba(255, 255, 255, 0.30)',
                    'inset 0 -8px 16px rgba(0, 0, 0, 0.18)',
                  ].join(', '),
                }}
              >
                <Play size={32} weight="fill" className="text-white ml-[3px]" />
              </div>
            </button>
          )}

          {/* End-of-playback CTAs: Replay (primary) + Branch this story (secondary) + social proof */}
          {endedIds.has(item?.id) && (() => {
            const branchCount = item?.branchCount ?? 0;
            const proof = branchCount > 0
              ? `${branchCount} branch${branchCount === 1 ? '' : 'es'} so far`
              : 'Be the first to branch';
            return (
            /* 2026-04-28 修：wrapper pointer-events:none 让下层 close/prev-next/
             * 控件 bar 仍可交互。inner buttons 显式 pointer-events:auto。
             * 2026-05-06 Leon — End-of-play 布局重组：
             * (a) Replay (T0 hero) 单独 group，与下方拉开间距 (gap-7 = 28px)
             * (b) Branch CTA + proof text 成组（紧凑 gap-2 = 8px）
             * (c) Branch CTA spec 收紧（更"次级"）— h 40→32, font 14→13, icon
             *     16→14, padding 5→4, bg @14→@10, border @28→@20, blur 12→10 */
            <div
              className="absolute inset-0 flex flex-col items-center justify-center gap-7 z-10"
              style={{ pointerEvents: 'none' }}
            >
              {/* Group 1: Replay hero (alone) */}
              <button
                onClick={togglePlay}
                aria-label="Replay"
                className="w-20 h-20 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  // 2026-05-03 Leon — Tier system Q1: Replay 同 Center Play
                  // 升 T0（T2 v3 hero spec），primary action 视觉一致。
                  border: '1px solid transparent',
                  background: [
                    'radial-gradient(circle at 28% 22%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.15) 12%, transparent 25%) padding-box',
                    'radial-gradient(circle at 72% 78%, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.05) 8%, transparent 18%) padding-box',
                    'radial-gradient(circle at 50% 50%, transparent 0%, transparent 84%, rgba(0,0,0,0.20) 89%, rgba(0,0,0,0.28) 92%, rgba(0,0,0,0.10) 96%, transparent 100%) padding-box',
                    'linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.06) 100%) padding-box',
                    'linear-gradient(165deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.30) 25%, rgba(255,255,255,0.05) 60%, rgba(255,255,255,0.45) 100%) border-box',
                  ].join(', '),
                  backdropFilter: 'blur(4px) saturate(1.5) brightness(1.04) contrast(1.04)',
                  WebkitBackdropFilter: 'blur(4px) saturate(1.5) brightness(1.04) contrast(1.04)',
                  boxShadow: [
                    '0 8px 28px rgba(0, 0, 0, 0.35)',
                    '0 0 0 1px rgba(255, 255, 255, 0.55)',
                    'inset 0 2px 4px rgba(255, 255, 255, 0.30)',
                    'inset 0 -8px 16px rgba(0, 0, 0, 0.18)',
                  ].join(', '),
                  pointerEvents: 'auto',
                }}
              >
                <ArrowCounterClockwise size={32} weight="bold" className="text-white" />
              </button>

              {/* Group 2: Branch CTA + proof text (bound, secondary) */}
              <div className="flex flex-col items-center gap-2">
                <button
                  onClick={handleViewBranchTree}
                  className="px-4 h-8 rounded-full text-white text-[13px] font-medium cursor-pointer inline-flex items-center gap-1.5"
                  style={{
                    background: 'rgba(255,255,255,0.10)',
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255,255,255,0.20)',
                    pointerEvents: 'auto',
                  }}
                >
                  <TreeStructure size={14} weight="bold" />
                  Branch of the story
                </button>
                {/* 2026-05-06 Leon — proof text 加 subtle chip bg + visionOS
                 * Tertiary 文字（@25）— 比 loading text (@55) 再低一档，
                 * 反映其纯 metadata 角色（非状态信息）。 */}
                <span
                  className="text-xs font-medium px-2.5 py-1 rounded-full text-vision-tertiary"
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    textShadow: '0 1px 3px rgba(0,0,0,0.55)',
                  }}
                >
                  {proof}
                </span>
              </div>
            </div>
            );
          })()}

          {/* Prev/Next 切换 — 上下两个按钮叠在视频右侧（2026-04-29 Leon 调整）。
           * 因 SparkMode feed 是垂直 navigation（上=prev、下=next 心智匹配），
           * 改 CaretUp / CaretDown 图标 + flex-col 容器右侧 vertically 居中。
           * 显隐：同 control bar 的 showControls — paused 持续显，playing 3s
           * 无操作 fade，鼠标移动重置 timer。两者绑同一 state，未来改 timing
           * 只动 useEffect (line ~150) 一处自动同步。 */}
          {/* 2026-05-03 Leon — Tier Q2 A/B 测试结论：Prev + Next 统一 T-1a
           * (.glass-frosted-edge) — frosted with edge 在 floating ctrl 角色
           * 上读起来更像"按钮"，T-1b 无边版暂无 SparkMode 应用（class 留作
           * 未来 panel-tier 复用）。形状保持 horizontal capsule (64×40)。 */}
          {(() => {
            const sizeStyle = { width: 64, height: 40, borderRadius: 9999 };
            return (
              <div
                className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-3"
                style={{
                  opacity: showControls ? 1 : 0,
                  pointerEvents: showControls ? 'auto' : 'none',
                  transition: 'opacity 0.2s ease',
                }}
              >
                <button
                  onClick={() => canPrev && setIndex((i) => i - 1)}
                  disabled={!canPrev}
                  className={`glass-frosted-edge flex items-center justify-center transition-all ${
                    canPrev ? 'hover:scale-105 cursor-pointer opacity-100' : 'opacity-30 cursor-not-allowed'
                  }`}
                  style={sizeStyle}
                  aria-label="Previous"
                >
                  <CaretUp size={20} weight="bold" className="text-white" />
                </button>
                <button
                  onClick={() => canNext && setIndex((i) => i + 1)}
                  disabled={!canNext}
                  className={`glass-frosted-edge flex items-center justify-center transition-all ${
                    canNext ? 'hover:scale-105 cursor-pointer opacity-100' : 'opacity-30 cursor-not-allowed'
                  }`}
                  style={sizeStyle}
                  aria-label="Next"
                >
                  <CaretDown size={20} weight="bold" className="text-white" />
                </button>
              </div>
            );
          })()}

          {/* ── Control overlay (2026-04-28 Phase 1) ─────────────────────────
           * AppleTV 风：current LEFT / progress 中间 / total RIGHT
           * Below: control row 8 项（部分 placeholder，Phase 2 接逻辑）
           * 显隐：paused 持续显；playing 3s 无操作 fade；鼠标移动重置 timer
           * 视觉 (2026-04-30 Leon)：light frosted（Figma spec）— Fill #fff 10%
           * + Background Blur Uniform 92（Figma 单位换算 CSS = /2 → blur 46px）。
           * 仍不加 border / inset / 外阴影 — 控件 bar 锚视频底部，保持简洁不抢戏。*/}
          <div
            data-spark-passthrough
            className="absolute left-4 right-4 bottom-4 rounded-2xl px-4 py-3"
            style={{
              background: 'rgba(255, 255, 255, 0.10)',
              backdropFilter: 'blur(46px)',
              WebkitBackdropFilter: 'blur(46px)',
              opacity: showControls ? 1 : 0,
              pointerEvents: showControls ? 'auto' : 'none',
              transition: 'opacity 0.2s ease',
            }}
          >
            {/* Row 1: time-left + progress + time-right (AppleTV style) */}
            <div className="flex items-center gap-3 mb-3">
              <span className="text-xs font-medium text-white/85 tabular-nums w-12 text-right">
                {formatVideoTime(currentTime)}
              </span>
              <div
                ref={progressBarRef}
                onPointerDown={handleScrubStart}
                onPointerMove={handleScrubMove}
                onPointerUp={handleScrubEnd}
                onPointerCancel={handleScrubEnd}
                style={{
                  position: 'relative',
                  flex: 1,
                  height: 16,
                  cursor: 'pointer',
                  touchAction: 'none',
                }}
              >
                <div style={{
                  position: 'absolute', top: '50%', left: 0, right: 0,
                  height: isScrubbing ? 5 : 3,
                  transform: 'translateY(-50%)',
                  background: 'rgba(255,255,255,0.25)',
                  borderRadius: 3,
                  transition: 'height 0.12s ease-out',
                }}>
                  <div style={{
                    height: '100%',
                    width: duration > 0 ? `${Math.min(100, (currentTime / duration) * 100)}%` : '0%',
                    background: 'rgba(255,255,255,0.95)',
                    borderRadius: 3,
                    transition: isScrubbing ? 'none' : 'width 0.2s linear',
                  }} />
                </div>
                {duration > 0 && (
                  <div style={{
                    position: 'absolute', top: '50%',
                    left: `${Math.min(100, (currentTime / duration) * 100)}%`,
                    transform: `translate(-50%, -50%) scale(${isScrubbing ? 1 : 0})`,
                    width: 14, height: 14, borderRadius: '50%',
                    background: 'white',
                    pointerEvents: 'none',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                    transition: 'transform 0.12s ease-out',
                  }} />
                )}
              </div>
              <span className="text-xs font-medium text-white/85 tabular-nums w-12">
                {formatVideoTime(duration)}
              </span>
            </div>

            {/* Row 2: control buttons */}
            <div className="flex items-center gap-2">
              {/* Play/Pause — 2026-04-30 Leon：视频中心已有 80x80 主 Play overlay
               * 承担 primary 交互，control bar 里这个去掉永久 white/15 底色，
               * 与同 row 的 Mute / PiP / Fullscreen 统一为 hover-only 底色。 */}
              <button
                onClick={togglePlay}
                className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying
                  ? <Pause size={18} weight="fill" className="text-white" />
                  : <Play  size={18} weight="fill" className="text-white ml-0.5" />}
              </button>

              {/* Quality 控件已取消暴露（2026-05-03 Leon）— audit 显示 prod
               * 视频全是 single-MP4，无 multi-quality 底层支持。CF Stream
               * 迁移完成后从 git 历史 cherry-pick commit 08d6929 加回。 */}

              {/* Speed — 点击向上弹出胶囊形状选择器 */}
              <div ref={speedWrapperRef} className="relative">
                <button
                  onClick={() => setSpeedPopupOpen(v => !v)}
                  className="px-3 h-9 rounded-full hover:bg-white/15 text-white text-xs font-semibold cursor-pointer transition-colors tabular-nums"
                  aria-label={`Playback speed ${playbackRate}x`}
                  aria-expanded={speedPopupOpen}
                >
                  {playbackRate}x
                </button>
                {speedPopupOpen && (
                  <div
                    className="glass-frosted-edge absolute left-1/2 -translate-x-1/2 flex flex-col"
                    style={{
                      // 2026-05-03 Leon — Tier Q3=A: Speed popup 用 T-1a
                      // (.glass-frosted-edge)，归 supporting tier，不再 LG 级。
                      // 位置（+56）/形状（rounded 20）/padding/minWidth 保留。
                      bottom: 'calc(100% + 56px)',
                      borderRadius: 20,
                      padding: '8px',
                      minWidth: 72,
                    }}
                  >
                    {/* 高 → 低排列（用户视觉自上而下扫描）*/}
                    {[...PLAYBACK_RATES].sort((a, b) => b - a).map((rate) => {
                      const active = rate === playbackRate;
                      return (
                        <button
                          key={rate}
                          onClick={() => {
                            setPlaybackRate(rate);
                            setSpeedPopupOpen(false);
                          }}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer tabular-nums transition-colors ${active ? 'text-vision-primary' : 'text-vision-secondary'}`}
                          style={{
                            // 2026-04-30 Leon — 容器回 dark frost 后，dark well
                            // active 视觉对比丢失（dark-on-dark），改回 light pill
                            // on dark frost 经典模式。
                            // 2026-05-06: 文字 color 转 vision-* tokens。
                            background: active ? 'rgba(255,255,255,0.20)' : 'transparent',
                          }}
                          onMouseEnter={(e) => {
                            if (!active) e.currentTarget.style.background = 'rgba(255,255,255,0.10)';
                          }}
                          onMouseLeave={(e) => {
                            if (!active) e.currentTarget.style.background = 'transparent';
                          }}
                        >
                          {rate}x
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* AutoPlay toggle (placeholder — Phase 2 接 handleEnded)
               * 2026-05-06: on → vision-primary, off → vision-tertiary */}
              <button
                onClick={() => setAutoPlayEnabled(v => !v)}
                className={`px-3 h-9 rounded-full hover:bg-white/15 text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5 ${autoPlayEnabled ? 'text-vision-primary' : 'text-vision-tertiary'}`}
                title={`AutoPlay ${autoPlayEnabled ? 'on' : 'off'} (Phase 2 wires actual behavior)`}
              >
                <Shuffle size={14} weight="bold" />
                AutoPlay
              </button>

              {/* 2026-05-06 Leon — 加载状态 inline 在 spacer 居中显示，
               * 替代原右下浮动 indicator (mobile 仍用 floating)。
               * 文字层级用 visionOS Text Secondary（text-vision-secondary @55）—
               * 比 iOS Labels Secondary 略低，适配 dark glass vibrancy。*/}
              <div className="flex-1 flex items-center justify-center min-w-0">
                {isLoadingBranch && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium truncate text-vision-secondary">
                    <CircleNotch size={12} className="animate-spin flex-shrink-0" />
                    下段视频加载中...
                  </span>
                )}
              </div>

              {/* Recast — 2026-05-06 Leon: 从 right pane 迁到这里。Mute 左侧。
               * 唯一 accent 着色按钮（indigo），signal 主创作动作。 */}
              <button
                onClick={handleRecast}
                className="px-3 h-9 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5"
                aria-label="Recast"
              >
                <UserSwitch size={14} weight="bold" />
                Recast
              </button>

              {/* Mute */}
              <button
                onClick={() => setIsMuted?.(!isMuted)}
                className="w-10 h-10 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer transition-colors"
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted
                  ? <SpeakerSlash size={18} weight="regular" className="text-white" />
                  : <SpeakerHigh  size={18} weight="regular" className="text-white" />}
              </button>

              {/* PiP (P2-2: Picture-in-Picture API) */}
              <button
                onClick={pipSupported ? togglePiP : undefined}
                disabled={!pipSupported}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  pipSupported
                    ? 'hover:bg-white/15 cursor-pointer text-white'
                    : 'cursor-not-allowed text-white/40'
                }`}
                title={
                  !pipSupported
                    ? (isCurrentVideoCF
                        ? 'PiP not supported for CF Stream videos'
                        : 'PiP not supported by this browser')
                    : (isPipActive ? 'Exit Picture-in-Picture' : 'Picture-in-Picture')
                }
                aria-label={isPipActive ? 'Exit PiP' : 'Picture-in-Picture'}
              >
                <PictureInPicture size={18} weight={isPipActive ? 'fill' : 'regular'} />
              </button>

              {/* Fullscreen (P2-1: requestFullscreen API) */}
              <button
                onClick={fullscreenSupported ? toggleBrowserFullscreen : undefined}
                disabled={!fullscreenSupported}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  fullscreenSupported
                    ? 'hover:bg-white/15 cursor-pointer text-white'
                    : 'cursor-not-allowed text-white/40'
                }`}
                title={isBrowserFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                aria-label={isBrowserFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              >
                {isBrowserFullscreen
                  ? <ArrowsIn  size={18} weight="bold" />
                  : <ArrowsOut size={18} weight="bold" />}
              </button>
            </div>
          </div>
        </div>

        {/* ── Right: Info / Actions pane (固定 440px, Figma node 139:23912) ── */}
        {/* Specular gradient border: top highlight → mid → bottom shade   */}
        {/* via padding-box/border-box double background trick.            */}
        <aside
          className="flex-shrink-0 flex flex-col relative overflow-hidden"
          style={{
            width: 440,
            borderRadius: 20,
            border: '1.4px solid transparent',
            // 2026-05-06 Leon — 背板顶部过亮 → 收弱 specular gradient 顶 stops
            // (white@85 → @50) + 收弱 top inset highlight (@45 → @20)。
            background: [
              'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0)) padding-box',
              'linear-gradient(170deg, rgba(255,255,255,0.50) 0%, rgba(255,255,255,0.28) 18%, rgba(255,255,255,0.12) 55%, rgba(255,255,255,0.08) 80%, rgba(255,255,255,0.20) 100%) border-box',
            ].join(', '),
            boxShadow: [
              '0px 2px 4px rgba(0, 0, 0, 0.10)',
              'inset 0 1px 0 rgba(255, 255, 255, 0.20)',
              'inset 0 -1px 0 rgba(0, 0, 0, 0.06)',
            ].join(', '),
            isolation: 'isolate',
          }}
        >
          {/* Glass background layer
           * 2026-05-06 Leon — 移除 mix-blend-luminosity（Figma swatch 原 spec
           * 含此项，但 spec 假设 backdrop 是局部纹理 + 全局均匀亮度的木纹；
           * 我们 prod backdrop 是 modal radial halo（顶 #131726 → 底 #0B0E15
           * 渐变），luminosity 直接放大此梯度 → 面板视觉与 Figma "平滑面板"
           * 完全不符。改用普通 translucent overlay，bg/blur 不变。
           * 牺牲：失去 "follow backdrop 局部颜色" 的 visionOS material 行为。 */}
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(128, 128, 128, 0.3)',
              backdropFilter: 'blur(50px)',
              WebkitBackdropFilter: 'blur(50px)',
              pointerEvents: 'none',
              zIndex: 0,
            }}
          />
          {/* 2026-05-06 Leon — Right pane 三段式 layout（XHS 风格）：
           *   [Header sticky 顶]   Avatar + Username + Follow
           *   [Scroll 中段]        Title + 时间 + Tags + Comments
           *   [Bottom sticky 底]   Comment input + Like/Save/Share counts
           * Comments 真实功能（schema/API/RLS）Phase 2 高危需费对齐 — 当前
           * 仅 UI shell + empty state placeholder。 */}
          <div className="relative z-[1] flex flex-col flex-1 min-h-0">

            {/* ── Header (sticky 顶) ─────────────────────────────────── */}
            <div className="flex-shrink-0 px-6 pt-5 pb-3">
              <div className="flex items-center gap-3">
                {/* 2026-05-06 Leon — Avatar + Username 可点击跳 user profile
                 * (/u/:userId)。仅当 item.artistId (UUID) 存在时生效；legacy
                 * 字符串作者无 profile 链路 → button 但 onClick noop。
                 * UserProfilePage 实际页面由 Session 3 (scope-3-profile.md)
                 * 后续实现 — 当前路由会 fallback 到 IndexPage discover。 */}
                <button
                  onClick={() => item.artistId && onUserProfile?.(item.artistId)}
                  disabled={!item.artistId || !onUserProfile}
                  className="flex items-center gap-3 flex-1 min-w-0 group cursor-pointer disabled:cursor-default text-left"
                  type="button"
                  aria-label={`View ${item.artist ?? 'creator'} profile`}
                >
                  {item.artistAvatarUrl ? (
                    <img
                      src={item.artistAvatarUrl}
                      alt={item.artist ?? 'avatar'}
                      className="w-10 h-10 rounded-full object-cover flex-shrink-0 bg-white/[0.06] group-hover:opacity-80 transition-opacity"
                      referrerPolicy="no-referrer"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center flex-shrink-0 group-hover:opacity-80 transition-opacity">
                      <UserCircle size={24} weight="fill" className="text-white" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-vision-primary truncate group-hover:underline underline-offset-2">
                      {item.artist ?? 'Anonymous Creator'}
                    </p>
                    <p className="text-xs text-vision-secondary truncate">
                      @{(item.artist ?? 'creator').toLowerCase().replace(/\s+/g, '')}
                    </p>
                  </div>
                </button>
                {/* 2026-05-06 Leon — Follow 持久化（migration 20260506_follows_table）。
                 * isFollowing 从 followingUsers Set 派生，不在本地维护。
                 * 仅当 item.artistId (UUID) 存在时按钮 enabled — legacy 字符串
                 * 作者无 auth.users FK 链路，无法 follow。 */}
                {(() => {
                  const isFollowing = item.artistId && followingUsers?.has(item.artistId);
                  const canFollow = !!(item.artistId && onToggleFollow);
                  return (
                    <button
                      onClick={() => canFollow && onToggleFollow(item.artistId)}
                      disabled={!canFollow}
                      className={`h-8 px-4 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:cursor-default disabled:opacity-50 ${
                        isFollowing
                          ? 'bg-white/[0.10] text-vision-secondary'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700'
                      }`}
                    >
                      {isFollowing ? 'Following' : '+ Follow'}
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* ── Scrollable 中段 (title + meta + tags + comments) ───── */}
            <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-3">
              <h2 className="text-lg font-semibold text-vision-primary mb-1.5 leading-snug">
                {item.title}
              </h2>
              {/* Post time meta — null 时不渲染 */}
              {formatPostTime(item.publishedAt) && (
                <p className="text-xs text-vision-tertiary mb-3">
                  {formatPostTime(item.publishedAt)}
                </p>
              )}

              {itemTags.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-5">
                  {itemTags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => onTagFilter?.(tag)}
                      disabled={!onTagFilter}
                      className="h-7 px-3 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-vision-secondary hover:text-vision-primary text-xs font-medium flex items-center transition-colors cursor-pointer disabled:cursor-default disabled:hover:bg-white/[0.06] disabled:hover:text-vision-secondary"
                      aria-label={`Filter by ${tag}`}
                      type="button"
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}

              {/* Comments section — Phase 2 接 backend 后渲染真实评论 */}
              <div className="border-t border-white/[0.08] pt-4">
                <p className="text-xs text-vision-secondary mb-4">Comments · 0</p>
                <div className="py-12 text-center text-vision-tertiary text-sm">
                  No comments yet.<br/>Be the first to comment.
                </div>
              </div>
            </div>

            {/* ── Bottom bar (sticky 底) ──────────────────────────────── */}
            <div className="flex-shrink-0 px-4 py-3 border-t border-white/[0.10]">
              {commentExpanded ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    autoFocus
                    value={commentDraft}
                    onChange={(e) => setCommentDraft(e.target.value)}
                    placeholder="Say something..."
                    className="w-full rounded-2xl px-4 py-2.5 text-sm text-vision-primary placeholder:text-vision-tertiary resize-none focus:outline-none transition-colors"
                    rows={3}
                    style={{
                      // 同 collapsed input 的下沉效果（visionOS carved-in 风）。
                      background: 'rgba(0, 0, 0, 0.18)',
                      boxShadow: [
                        'inset 0 2px 4px rgba(0, 0, 0, 0.30)',
                        'inset 0 -1px 0 rgba(255, 255, 255, 0.05)',
                      ].join(', '),
                      minHeight: 80,
                    }}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => { setCommentDraft(''); setCommentExpanded(false); }}
                      className="px-4 h-8 rounded-full text-vision-secondary text-xs font-medium hover:text-vision-primary transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => { /* Phase 2: post comment via API */ setCommentDraft(''); setCommentExpanded(false); }}
                      disabled={!commentDraft.trim()}
                      className="px-4 h-8 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Send
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCommentExpanded(true)}
                    className="flex-1 min-w-0 h-9 rounded-full px-3 text-left text-sm text-vision-tertiary transition-colors cursor-pointer"
                    style={{
                      // 2026-05-06 Leon — visionOS 风 "carved into surface"
                      // 下沉效果：暗 bg + 顶部内阴影（受压）+ 底部微高光（concave）。
                      background: 'rgba(0, 0, 0, 0.18)',
                      boxShadow: [
                        'inset 0 2px 4px rgba(0, 0, 0, 0.30)',
                        'inset 0 -1px 0 rgba(255, 255, 255, 0.05)',
                      ].join(', '),
                    }}
                    type="button"
                    aria-label="Open comment editor"
                  >
                    Say something...
                  </button>
                  {/* 2026-05-06 Leon — like/save 加 min-w 预留 count 数字变化
                   * 空间，避免 count 1→12→1.2K 时整行 layout 抖动。 */}
                  <button
                    onClick={() => toggleLike?.(item.id)}
                    className="flex items-center gap-1 px-1 py-1 cursor-pointer group min-w-[3rem]"
                    aria-label={isLiked ? 'Unlike' : 'Like'}
                  >
                    <Heart size={20} weight={isLiked ? 'fill' : 'regular'} className={isLiked ? 'text-red-500' : 'text-vision-secondary group-hover:text-vision-primary'} />
                    <span className="text-xs text-vision-secondary tabular-nums">
                      {item.likesCount > 0 ? formatCompactNumber(item.likesCount) : ''}
                    </span>
                  </button>
                  <button
                    onClick={() => toggleSave?.(item.id)}
                    className="flex items-center gap-1 px-1 py-1 cursor-pointer group min-w-[3rem]"
                    aria-label={isSaved ? 'Unsave' : 'Save'}
                  >
                    <BookmarkSimple size={20} weight={isSaved ? 'fill' : 'regular'} className={isSaved ? 'text-amber-400' : 'text-vision-secondary group-hover:text-vision-primary'} />
                    <span className="text-xs text-vision-secondary tabular-nums">
                      {item.savesCount > 0 ? formatCompactNumber(item.savesCount) : ''}
                    </span>
                  </button>
                  <button
                    onClick={handleShare}
                    className="flex items-center gap-1 px-1 py-1 cursor-pointer group"
                    aria-label="Share"
                  >
                    <ShareNetwork size={20} weight="regular" className="text-vision-secondary group-hover:text-vision-primary" />
                  </button>
                </div>
              )}
            </div>

          </div>
        </aside>
      </div>
      
      {/* Loading Branch Indicator — 2026-05-06 Leon: 改 mobile-only。
       * Desktop 改在 control bar AutoPlay-Mute 之间 inline 显示（line ~1982）。*/}
      {isLoadingBranch && isSmallScreen && (
        <div className="absolute z-[100] flex items-center gap-2 bg-black/70 backdrop-blur-md px-4 py-2.5 rounded-full border border-white/20 animate-fade-in shadow-2xl bottom-24 right-4">
          <CircleNotch size={18} className="text-white animate-spin" />
          <span className="text-white text-sm font-medium tracking-wide">下段视频加载中...</span>
        </div>
      )}

      {/* Share toast (2026-05-06) — clipboard fallback feedback when
       * navigator.share unavailable (most desktop browsers). Auto-dismiss 2s. */}
      {shareToast && (
        <div className="absolute z-[100] bottom-12 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-black/80 backdrop-blur-md text-white text-xs font-medium animate-fade-in shadow-2xl">
          {shareToast}
        </div>
      )}
    </div>
  );
}

/* DesktopActionBtn removed 2026-05-06 — Right pane bottom bar now inline
 * Like/Save/Share with horizontal counts (XHS-style). Component was used
 * only there. */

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
