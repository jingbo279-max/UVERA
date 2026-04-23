import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  CaretLeft, CaretRight, Heart, BookmarkSimple, ShareNetwork,
  DotsThreeVertical, Scissors, FilmStrip, SpeakerHigh, SpeakerSlash,
  Play, Pause, UserCircle, X, CornersOut, CornersIn, ArrowUp,
} from '@phosphor-icons/react';
import { Stream } from '@cloudflare/stream-react';
import { formatCompactNumber } from '../utils/formatNumber';
import { getMainPaddingLeft } from '../hooks/useSidebarState';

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
  onFullscreenChange,  // (bool) => void — mobile fullscreen toggle
  onAuthorProfile,     // (item) => void — left-swipe navigate to author
}) {
  /* ── Feed ─────────────────────────────────────────────────────────────── */
  const feed = useMemo(() => {
    const videos = allItems.filter((i) => i.video);
    const vertical = videos.filter((i) => i.aspectRatio === '9/16');
    const others   = videos.filter((i) => i.aspectRatio !== '9/16');
    return [...vertical, ...others].slice(0, 20);
  }, [allItems]);

  /* ── Shared state ─────────────────────────────────────────────────────── */
  const [index,       setIndex]       = useState(0);
  const [isPlaying,   setIsPlaying]   = useState(true);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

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
  const canPrev = index > 0;
  const canNext = index < feed.length - 1;

  const isLiked = item && likedItems?.has(item.id);
  const isSaved = item && savedItems?.has(item.id);

  const mockTags = ['#Trailer', '#AI-Generated', '#SciFi'];
  const mockDesc = 'An AI-generated film trailer — three minutes through space and time.';

  /* ── Fullscreen notify ────────────────────────────────────────────────── */
  useEffect(() => { onFullscreenChange?.(isFullscreen); }, [isFullscreen, onFullscreenChange]);
  useEffect(() => () => { onFullscreenChange?.(false); }, []); // eslint-disable-line

  /* currentTime=0 和 play/pause 拆两个 effect：
   *  - item.id 变时 reset 到开头（换视频）
   *  - isPlaying 变时只 play/pause，不动 currentTime（保留当前进度）
   *  合在一个 effect 会导致"每次 tap pause 视频回零"。 */

  /* ── Desktop: reset on video change ──────────────────────────────────── */
  useEffect(() => {
    if (isSmallScreen || !videoRef.current) return;
    videoRef.current.currentTime = 0;
  }, [item?.id, isSmallScreen]);

  /* ── Desktop: play / pause ──────────────────────────────────────────── */
  useEffect(() => {
    if (isSmallScreen || !videoRef.current) return;
    if (isPlaying) videoRef.current.play().catch(() => {});
    else videoRef.current.pause();
  }, [isPlaying, item?.id, isSmallScreen]);

  /* ── Mobile: reset on video change ───────────────────────────────────── */
  const mobileVideoRef = useRef(null);
  useEffect(() => {
    if (!isSmallScreen || !mobileVideoRef.current) return;
    mobileVideoRef.current.currentTime = 0;
  }, [item?.id, isSmallScreen]);

  /* ── Mobile: play / pause — snap 结束后生效 ──────────────────────────── */
  useEffect(() => {
    if (!isSmallScreen || !mobileVideoRef.current) return;
    if (isPlaying) mobileVideoRef.current.play().catch(() => {});
    else mobileVideoRef.current.pause();
  }, [isPlaying, item?.id, isSmallScreen]);

  /* ══════════════════════════════════════════════════════════════════════
     iOS Safari `<video>` 的 object-fit:cover 不可靠 — Runtime cover-scale
     ──────────────────────────────────────────────────────────────────────
     Leon 2026-04-22 真机反馈：横屏素材在竖屏 9:16 slot 里先是"高度 fill"
     （cover 正解），短促一闪后回到"宽度 fill 上下黑边"（contain 行为）。
     HeroCard 视频无此 bug → 巧合：Hero 容器 16:9 与视频 16:9 AR 相同，
     cover/contain 视觉等价。WebKit 在 <video> 上确认不稳定地 honour
     object-fit:cover（autoplay 限制路径 / 加载过渡态会短暂退化成 contain）。

     对策：不依赖 object-fit。运行时算 cover 尺寸 → 给 <video> / Stream
     wrapper 直接套 px width/height + translate(-50%,-50%) 居中。

       scale = max(slotW/videoW, slotH/videoH)
       W_css = videoW * scale
       H_css = videoH * scale
       （W_css >= slotW 且 H_css >= slotH，元素超出部分靠 slot overflow:hidden 剪裁）

     Initial dims 来自 item.aspectRatio（"16/9" / "9/16" / "3/4" / "1/1"），
     元素挂载同步可用 → 无首帧 flash。真实 videoWidth/Height 到位后
     （native onLoadedMetadata / Stream onResize）再用实测值覆盖，应对
     "标称 16:9 实际 1920x1088"之类的 AR 误差。
     ══════════════════════════════════════════════════════════════════════ */
  const [measuredDims, setMeasuredDims] = useState(null);

  const computeCoverDims = useCallback((vW, vH) => {
    if (!vW || !vH) return null;
    const slotW = typeof window !== 'undefined' ? window.innerWidth : 390;
    const slotH = screenH.current || (typeof window !== 'undefined' ? window.innerHeight : 812);
    const scale = Math.max(slotW / vW, slotH / vH);
    return { w: Math.ceil(vW * scale), h: Math.ceil(vH * scale) };
  }, []);

  /* 启动值：直接用 item.aspectRatio 字符串同步算，避免 <video> metadata
   * 到达前那 1–2 帧的"contain flash"。normalizeRecommended 保证所有 feed
   * item 都有 aspectRatio（走 TYPE_MAP 兜底），这里拿不到就退回 null，
   * 渲染端会回到旧的 inset:0 + object-fit:cover（兼容性兜底）。 */
  const initialDims = useMemo(() => {
    const ar = item?.aspectRatio;
    if (!ar || typeof ar !== 'string') return null;
    const [w, h] = ar.split('/').map(Number);
    return computeCoverDims(w, h);
  }, [item?.aspectRatio, computeCoverDims]);

  /* 切 index 时清掉旧实测值（防止上一条的尺寸残留到新 slot） */
  useEffect(() => { setMeasuredDims(null); }, [index]);

  const videoDims = measuredDims || initialDims;

  const handleVideoMetadata = useCallback(() => {
    const v = mobileVideoRef.current;
    if (!v?.videoWidth || !v?.videoHeight) return;
    const dims = computeCoverDims(v.videoWidth, v.videoHeight);
    if (dims) setMeasuredDims(dims);
  }, [computeCoverDims]);

  const handleStreamResize = useCallback(() => {
    /* Stream SDK onResize 触发时 streamRef.current 是 API 对象，
     * 带 .videoWidth / .videoHeight（见 node_modules/@cloudflare/stream-react
     * /dist/stream-react.esm.js:272–283） */
    const s = mobileVideoRef.current;
    if (!s?.videoWidth || !s?.videoHeight) return;
    const dims = computeCoverDims(s.videoWidth, s.videoHeight);
    if (dims) setMeasuredDims(dims);
  }, [computeCoverDims]);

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

  /* ── Navigation helpers ───────────────────────────────────────────────── */
  const togglePlay  = useCallback(() => setIsPlaying((v) => !v), []);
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

    /* macOS trackpad / 现代滚轮在手势结束后仍 fire ~1s 的 inertia wheel 事件。
     * 用 idle-gap 检测：commit 后进 suppressed 态，必须 150ms 内完全不来新
     * wheel event 才解除 — 覆盖整段 inertia，再快甩也不会"一下翻两条"。
     * 状态放 ref 里避免 effect 重跑时清零。 */
    const WHEEL_THRESHOLD = 60;
    const WHEEL_IDLE_MS   = 150;
    const accumRef      = { v: 0 };
    const suppressedRef = { v: false };
    let   idleTimer = null;

    const armIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        suppressedRef.v = false;
        accumRef.v = 0;
      }, WHEEL_IDLE_MS);
    };

    const onWheel = (e) => {
      e.preventDefault();
      if (isSnapping.current) { armIdleTimer(); return; }

      if (suppressedRef.v) {
        /* 吃掉 inertia 余震，不累计 — 每个事件都重置 idle 计时，
         * 只有用户真正停手 150ms 后才解除 suppressed。 */
        armIdleTimer();
        return;
      }

      accumRef.v += e.deltaY;

      if (accumRef.v > WHEEL_THRESHOLD) {
        commitSnapRef.current?.(1);
        accumRef.v = 0;
        suppressedRef.v = true;
      } else if (accumRef.v < -WHEEL_THRESHOLD) {
        commitSnapRef.current?.(-1);
        accumRef.v = 0;
        suppressedRef.v = true;
      }

      armIdleTimer();
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      clearTimeout(idleTimer);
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
     EMPTY STATE
     ══════════════════════════════════════════════════════════════════════ */
  if (!item) {
    return (
      <div className={`flex-1 min-h-0 flex items-center justify-center text-label-secondary ${getMainPaddingLeft(sidebarMode)}`}>
        <p>No videos to play</p>
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════
     MOBILE — TikTok-style 3-slot track
     ══════════════════════════════════════════════════════════════════════ */
  if (isSmallScreen) {
    const SH = screenH.current;
    const BOTTOM_PAD = 'calc(88px + env(safe-area-inset-bottom, 0px))';

    /* Three feed items to render as slots: [prev, current, next] */
    const slotItems = [
      index > 0              ? feed[index - 1] : null,
      item,
      index < feed.length - 1 ? feed[index + 1] : null,
    ];

    return (
      <div
        ref={containerRef}
        style={{
          position: 'fixed', inset: 0, zIndex: 30,
          background: '#000', overflow: 'hidden',
          touchAction: 'none',        /* let JS handle all gestures */
          userSelect: 'none',
          overscrollBehavior: 'contain', /* 阻 scroll chaining 到祖先 */
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onMouseDown={handleMouseDown}
        onClick={(e) => {
          /* Desktop mobile-emulation fallback — 真机 tap 后浏览器合成的 click
           * 500ms 内抑制，避免双触发。passthrough 目标（Like / Follow / Save）
           * 走自己的 button click，不劫持。 */
          if (Date.now() - lastTouchEndTs.current < 500) return;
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
                style={{ position: 'relative', height: SH, background: '#111', overflow: 'hidden' }}
              >
                {slotItem ? (
                  <>
                    {/* Gradient fallback (always visible as base layer) */}
                    <div style={{
                      position: 'absolute', inset: 0,
                      background: `linear-gradient(135deg, ${(slotItem.color || 'from-violet-900').replace(/^from-/, '#').replace(/-\d+$/, '')} 0%, #0c0c1d 100%)`,
                    }} />

                    {/* Poster image */}
                    {slotItem.cover && (
                      <img
                        src={slotItem.cover}
                        alt=""
                        draggable={false}
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    )}

                    {isActive && slotItem.video && (() => {
                      const isCF = slotItem.video.includes('videodelivery.net');
                      const cfUid = isCF ? slotItem.video.split('/').pop() : null;

                      /* Runtime cover-scale：给出精确 px 尺寸 + 居中定位，绕开
                       * iOS Safari <video> object-fit:cover 不稳定的问题。
                       * videoDims 初值来自 item.aspectRatio（挂载即有），实测
                       * 视频尺寸到位后覆盖（见组件顶部 handleVideoMetadata /
                       * handleStreamResize）。videoDims 万一为 null（AR 字段
                       * 缺失或异常），退回旧的 inset:0 + object-fit:cover。 */
                      const coverStyle = videoDims
                        ? {
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            width: `${videoDims.w}px`,
                            height: `${videoDims.h}px`,
                            transform: 'translate(-50%, -50%)',
                          }
                        : {
                            position: 'absolute',
                            inset: 0,
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          };

                      if (isCF) {
                        /* CF Stream：iframe 不接受外层 style，所以在外面套一个
                         * 按 coverStyle sized 的 wrapper div；Stream 里面的
                         * Container + iframe 由 spark.css `.spark-stream-cover
                         * > .spark-stream-fill` 规则强制 inset:0 100%×100%
                         * 填满 wrapper。
                         *
                         * pointer-events:none 仍然作用在 iframe 上（见
                         * spark.css），确保 CF player "An unknown error" 弹窗
                         * 不会吞掉外层 swipe 手势。 */
                        return (
                          <div className="spark-stream-cover" style={coverStyle}>
                            <Stream
                              streamRef={mobileVideoRef}
                              key={`vid-${slotItem.id}`}
                              src={cfUid}
                              poster={slotItem.cover}
                              controls={false}
                              preload="auto"
                              autoplay={isPlaying}
                              loop
                              muted={isMuted}
                              onResize={handleStreamResize}
                              className="spark-stream-fill"
                            />
                          </div>
                        );
                      }
                      /* Native <video>：不用 poster 属性（兄弟 <img> 已经处理
                       * 了封面），onLoadedMetadata 一到立刻用实测尺寸 refine
                       * cover dims，覆盖 aspectRatio 字段可能的误差（如标称
                       * 16:9 实际 1920x1088）。 */
                      return (
                        <video
                          ref={mobileVideoRef}
                          key={`vid-${slotItem.id}`}
                          src={slotItem.video}
                          playsInline
                          autoPlay={isPlaying}
                          loop
                          muted={isMuted}
                          onLoadedMetadata={handleVideoMetadata}
                          style={coverStyle}
                        />
                      );
                    })()}
                  </>
                ) : (
                  /* Empty slot at boundary */
                  <div style={{ position: 'absolute', inset: 0, background: '#000' }} />
                )}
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

        {/* ── Play / Pause center indicator ────────────────────────────── */}
        {!isPlaying && (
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
              <Play size={28} weight="fill" style={{ color: 'white', marginLeft: 3 }} />
            </div>
          </div>
        )}

        {/* ── Overlay UI ────────────────────────────────────────────────
         *   fullscreen 只隐藏 author/counter/hint，right action column
         *   常驻 DOM：5 个辅助按钮用 wrapper 包住切 visibility:hidden 保住
         *   列宽，Full/Exit 作为同一 slot 最末元素按 isFullscreen 切图标/
         *   handler，Exit 中心天然 = Full 中心。 */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 2, pointerEvents: 'none' }}>
          {!isFullscreen && (
            <>
              {/* ─ Bottom-left: author + title + tags ──────────────────── */}
              <div style={{
                position: 'absolute', bottom: 0, left: 0, right: 72,
                paddingLeft: 16, paddingRight: 8,
                paddingBottom: BOTTOM_PAD,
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
                  <span style={{
                    color: 'rgba(255,255,255,0.92)', fontSize: 14, fontWeight: 600,
                    flexShrink: 0, maxWidth: 130,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {item.artist ?? 'Creator'}
                  </span>
                  <button
                    onClick={() => setIsFollowing((v) => !v)}
                    style={{
                      height: 24, padding: '0 10px', borderRadius: 12,
                      background: 'transparent',
                      border: `1.5px solid ${isFollowing ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.95)'}`,
                      color: 'white',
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

                {/* Tags — hint: swipe ← for author profile */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                  {mockTags.map((tag) => (
                    <span key={tag} style={{ color: 'rgba(255,255,255,0.70)', fontSize: 13, fontWeight: 500 }}>
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* ─ Item counter (top-right, below header) ──────────────── */}
              <div style={{
                position: 'absolute', top: 60, right: 16,
                color: 'rgba(255,255,255,0.50)', fontSize: 12, fontWeight: 500,
                pointerEvents: 'none',
              }}>
                {index + 1} / {feed.length}
              </div>

              {/* ─ Swipe-up hint ───────────────────────────────────────── */}
              {canNext && (
                <div style={{
                  position: 'absolute',
                  bottom: 'calc(100px + env(safe-area-inset-bottom, 0px))',
                  left: '50%', transform: 'translateX(-50%)',
                  opacity: 0.35, pointerEvents: 'none',
                }}>
                  <ArrowUp size={16} weight="bold" style={{ color: 'white' }} />
                </div>
              )}
            </>
          )}

          {/* ─ Right action column（常驻：保证 Exit 中心 = Full 中心） ─── */}
          <div style={{
            position: 'absolute', right: 12, bottom: 0,
            paddingBottom: BOTTOM_PAD,
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
            pointerEvents: 'auto',
          }}>
            {/* 5 个辅助按钮 — fullscreen 下 visibility:hidden 保住列宽 */}
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
              visibility: isFullscreen ? 'hidden' : 'visible',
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
                icon={<DotsThreeVertical size={26} weight="bold" style={{ color: 'white' }} />}
                label="More"
              />
            </div>
            {/* Full / Exit — 同一 slot，切图标 + label + handler */}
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
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════
     DESKTOP — 6:4 split layout (unchanged)
     ══════════════════════════════════════════════════════════════════════ */
  return (
    <div className={`flex-1 min-h-0 overflow-hidden ${getMainPaddingLeft(sidebarMode)} pt-20 pb-6`}>
      <div className="h-full w-full flex gap-4 px-4">
        {/* ── Left: Video pane (60%) ────────────────────────────────── */}
        <div className="flex-[6] relative rounded-2xl overflow-hidden bg-black">
          {(() => {
            const isCF = item.video.includes('videodelivery.net');
            const cfUid = isCF ? item.video.split('/').pop() : null;
            const commonProps = {
              className: "absolute inset-0 w-full h-full object-contain",
              loop: true,
              muted: isMuted,
            };
            if (isCF) {
              return (
                <div onClick={togglePlay} className="absolute inset-0 z-0">
                  <Stream
                    streamRef={videoRef}
                    key={item.id}
                    src={cfUid}
                    poster={item.cover}
                    controls={false}
                    preload="auto"
                    autoplay={isPlaying}
                    {...commonProps}
                  />
                </div>
              );
            }
            return (
              <video
                ref={videoRef}
                key={item.id}
                src={item.video}
                poster={item.cover}
                playsInline
                autoPlay={isPlaying}
                onClick={togglePlay}
                {...commonProps}
              />
            );
          })()}

          {onBack && (
            <button
              onClick={onBack}
              className="absolute top-4 left-4 z-10 w-10 h-10 rounded-full liquid-glass-prominent flex items-center justify-center cursor-pointer opacity-40 hover:opacity-100 hover:scale-[1.05] transition-all duration-200"
              aria-label="Close Spark"
            >
              <X size={18} weight="bold" className="text-white" />
            </button>
          )}

          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-40 pointer-events-none"
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.6), transparent)' }}
          />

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

          <button
            onClick={() => canPrev && setIndex((i) => i - 1)}
            disabled={!canPrev}
            className={`absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full liquid-glass-prominent flex items-center justify-center transition-all ${
              canPrev ? 'hover:scale-105 cursor-pointer opacity-100' : 'opacity-30 cursor-not-allowed'
            }`}
            aria-label="Previous"
          >
            <CaretLeft size={20} weight="bold" className="text-white" />
          </button>
          <button
            onClick={() => canNext && setIndex((i) => i + 1)}
            disabled={!canNext}
            className={`absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full liquid-glass-prominent flex items-center justify-center transition-all ${
              canNext ? 'hover:scale-105 cursor-pointer opacity-100' : 'opacity-30 cursor-not-allowed'
            }`}
            aria-label="Next"
          >
            <CaretRight size={20} weight="bold" className="text-white" />
          </button>

          <div className="absolute left-4 right-4 bottom-4 flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="w-10 h-10 rounded-full liquid-glass-prominent flex items-center justify-center cursor-pointer"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying
                ? <Pause size={18} weight="fill" className="text-white" />
                : <Play  size={18} weight="fill" className="text-white ml-0.5" />}
            </button>
            <button
              onClick={() => setIsMuted?.(!isMuted)}
              className="w-10 h-10 rounded-full liquid-glass-prominent flex items-center justify-center cursor-pointer"
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted
                ? <SpeakerSlash size={18} weight="regular" className="text-white" />
                : <SpeakerHigh  size={18} weight="regular" className="text-white" />}
            </button>
            <div className="flex-1" />
            <span className="text-xs font-medium text-white/80 tabular-nums">
              {index + 1} / {feed.length}
            </span>
          </div>
        </div>

        {/* ── Right: Info / Actions pane (40%) ─────────────────────── */}
        <aside className="flex-[4] flex flex-col min-w-0 overflow-y-auto rounded-2xl liquid-glass p-6">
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

          <h2 className="text-2xl font-semibold text-label mb-2 leading-tight">{item.title}</h2>
          <p className="text-sm text-label-secondary leading-relaxed mb-4">{mockDesc}</p>

          <div className="flex flex-wrap gap-2 mb-8">
            {mockTags.map((tag) => (
              <span key={tag} className="h-7 px-3 rounded-full bg-background-secondary text-label-secondary text-xs font-medium flex items-center">
                {tag}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 mb-6">
            <button className="h-12 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors">
              <Scissors size={18} weight="bold" /> Cast Me
            </button>
            <button className="h-12 rounded-full liquid-glass-prominent text-label text-[15px] font-semibold flex items-center justify-center gap-2 cursor-pointer">
              <FilmStrip size={18} weight="bold" /> Remix
            </button>
          </div>

          <div className="flex items-center justify-around py-3 border-t border-background-tertiary">
            <DesktopActionBtn Icon={Heart}          active={isLiked} activeColor="text-red-500"  label={item.likesCount > 0 ? formatCompactNumber(item.likesCount) : (isLiked ? 'Liked' : 'Like')}   onClick={() => toggleLike?.(item.id)} />
            <DesktopActionBtn Icon={BookmarkSimple} active={isSaved} activeColor="text-amber-400" label={item.savesCount > 0 ? formatCompactNumber(item.savesCount) : (isSaved ? 'Saved' : 'Save')}   onClick={() => toggleSave?.(item.id)} />
            <DesktopActionBtn Icon={ShareNetwork}   label="Share" />
            <DesktopActionBtn Icon={DotsThreeVertical} label="More" />
          </div>

          <div className="flex-1" />
          <p className="text-xs text-label-tertiary text-center mt-4">
            Arrow keys to switch · Click video to play/pause
          </p>
        </aside>
      </div>
    </div>
  );
}

/* ── Desktop secondary action button ───────────────────────────────────── */
function DesktopActionBtn({ Icon, active = false, activeColor = 'text-label', label, onClick }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1 px-3 py-1 cursor-pointer group">
      <div className="w-10 h-10 rounded-full flex items-center justify-center group-hover:bg-background-secondary transition-colors">
        <Icon size={22} weight={active ? 'fill' : 'regular'}
          className={active ? activeColor : 'text-label-secondary group-hover:text-label'} />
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
