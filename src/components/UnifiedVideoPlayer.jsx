import React, { forwardRef, useRef, useEffect, useState } from 'react';
import { isStreamUrl, extractStreamUid, streamUidToHlsUrl, canPlayHlsNatively } from '../utils/streamUrl';
import { PlayerActionBar } from '../design-system/primitives/PlayerActionBar';

/* §2026-05-27 fei — video quality selector helpers.
 *
 *   Maps an HLS level's `height` to a user-facing label. We use raw
 *   resolution numbers (1080p / 720p / 480p) instead of tiered Chinese
 *   labels (超清/高清/标清) because:
 *     · YouTube, Vimeo, CF Stream's own player, all major Western video
 *       platforms use raw resolution — it's the universal mental model
 *     · International users see English unambiguously
 *     · Power users can tell the actual quality at a glance
 *
 *   Auto stays the default — hls.js ABR picks the best level for the
 *   user's bandwidth in real time.
 *
 *   Edge cases:
 *     · Height present → `${h}p` (e.g. "1080p", "720p", "480p", "360p")
 *     · No height (audio-only level) → fallback to bitrate kbps string
 */
export function labelForLevel(level) {
  const h = level?.height;
  if (!h) {
    const kbps = Math.round((level?.bitrate || 0) / 1000);
    return kbps ? `${kbps}kbps` : 'Unknown';
  }
  return `${h}p`;
}

// §2026-05-23 fei: lazy-load hls.js (~500KB).
//   Before: static `import Hls from 'hls.js'` pulled it into whatever bundle
//     this component lived in. Once Hero/MasonryGrid/LightboxPlayer migrated
//     to UnifiedVideoPlayer (all eager-loaded by Explore page), hls.js
//     leaked into the main bundle and made it ~500KB heavier — for users
//     who'd never even open SparkMode.
//   Now: cached module-level promise, fetched on first need. Safari users
//     never download it (they use native HLS). Other browsers fetch once
//     and reuse the same import for the lifetime of the page.
let _hlsPromise = null;
function loadHls() {
  if (!_hlsPromise) {
    _hlsPromise = import('hls.js').then(m => m.default);
  }
  return _hlsPromise;
}

/**
 * UnifiedVideoPlayer — §2026-05-22 fei
 *
 * One <video> element, one rendering path, every browser.
 *
 * Background:
 *   Before this, we had TWO players coexisting:
 *     · <Stream> iframe (cloudflare-stream-react) — for CF Stream videos
 *     · native <video>  — for direct .mp4 URLs (R2, OSS, etc)
 *   Two players = two failure modes. iOS Safari swipe-back on the iframe
 *   variant caused 1-3s black screens (iframe mount cost). AI-gen videos
 *   (R2 .mp4 → native <video>) worked fine. User-uploaded (CF Stream →
 *   iframe) didn't.
 *
 *   fei 决定: 把所有视频统一迁到 CF Stream + 播放器也统一。
 *
 * Strategy (this component):
 *   ALWAYS render a native <video>. For Stream URLs:
 *     · Safari (iOS + macOS): native HLS in <video src={hls.m3u8}>
 *     · Other browsers: hls.js attaches HLS-via-MSE to the same <video>
 *   Either way, the React tree contains a single <video> element. No
 *   iframe ever. Same lifecycle, same events, same ref. iOS swipe-back
 *   stays smooth because the <video> is just a DOM element React can
 *   reconcile cleanly.
 *
 * Props passed through:
 *   src, poster, controls, autoPlay, muted, loop, playsInline, preload,
 *   className, style, onEnded, onLoadedMetadata, onTimeUpdate, onPlay,
 *   onError, onVolumeChange
 *
 * Ref: forwarded to the underlying <video> in all cases.
 */
const UnifiedVideoPlayer = forwardRef(function UnifiedVideoPlayer(props, ref) {
  const {
    src,
    poster,
    controls,
    autoPlay,
    muted,
    loop,
    playsInline = true,
    preload,
    className,
    style,
    onEnded,
    onLoadedMetadata,
    onTimeUpdate,
    onPlay,
    onError,
    onVolumeChange,
    /* §2026-05-25 fei — content-protection defaults.
     *
     * Suppress the browser-native download UI by default everywhere:
     *   · controlsList="nodownload"  — hides Chrome's overflow-menu
     *     "Download" item next to fullscreen + PiP
     *   · onContextMenu preventDefault — disables right-click "Save
     *     Video As..." (the other obvious save path)
     *   · disablePictureInPicture — closes the PiP capture vector
     *
     * Opt-in via allowDownload={true} for admin / preview surfaces
     * that legitimately need the native save flow.
     *
     * Users still have the per-work Download button in Library for
     * their OWN content (separate dedicated downloadVideo.js blob flow),
     * which is fine — they own that work. */
    allowDownload = false,
    /* §2026-05-27 fei — quality selector visibility override.
     *
     * Default behavior: selector shows when `controls={true}` AND the
     * HLS manifest has > 1 level. Callers with custom control bars
     * (LibraryPage, etc.) pass `controls={false}` to hide native
     * controls, which also unintentionally hid the quality pill.
     * Pass `showQualitySelector={true}` to force-enable it regardless
     * of `controls`. Hero / MasonryGrid thumbnails stay clean (they
     * never opt in, no clutter on tiny previews). */
    showQualitySelector: showQualitySelectorProp,
    /* §2026-05-27 fei — caller-driven quality picker (controlled).
     *
     * Three optional hooks for callers that have their OWN controls bar
     * and want to render a quality button inline with their other buttons
     * (LibraryPage). The internal pill is independent; callers using these
     * hooks typically also leave `showQualitySelector` unset so only the
     * inline UI appears.
     *
     *   onLevelsChange(levels) — fires with the level list when the HLS
     *     manifest parses; fires with [] on unmount / src change. Same
     *     shape as the internal `levels` state ({index, height, width,
     *     bitrate}). Caller decides how to render.
     *
     *   onLevelChange(idx) — fires with -1 (auto/ABR) or numeric level
     *     index on every LEVEL_SWITCHED event. Caller mirrors into local
     *     state to highlight the active option.
     *
     *   qualityLevel — controlled level. When this prop changes, we
     *     write it to hls.currentLevel. -1 = auto, N = specific. Pass
     *     undefined to leave control entirely internal.
     *
     * Side effect: if `onLevelsChange` is provided, hls.js is forced even
     * on Safari (native HLS doesn't expose levels). Without this opt-in
     * Safari users would silently see an empty picker. */
    onLevelsChange,
    onLevelChange,
    qualityLevel,
    /* §2026-05-27 Leon round-81 — customControls opt-in.
     *
     * Default false → native HTML5 <video controls> + fei quality popover
     * (现有行为不变,保护其他 caller)。
     *
     * true + pointer:fine (desktop) → 渲染 PlayerActionBar primitive overlay,
     * 关闭 native controls。统一 UX:Volume hover-expand / Resolution dropdown /
     * Speed / Autoplay (Infinity) / Fullscreen (CornersOut/In)。
     *
     * true + pointer:coarse (mobile) → 仍走 native controls (PlayerActionBar
     * 内部 isPointerFine 检测,mobile 返回 null)。Mobile 浏览器原生控件触屏
     * 优化好,自建不一定改善体验。
     *
     * 跟 fei 的 onLevelsChange/onLevelChange/qualityLevel controlled-mode 互补:
     * fei's path = caller 自渲染 quality picker UI (LibraryPage 等);
     * Leon's path = PlayerActionBar 内置 resolution dropdown 全套自渲染。 */
    customControls = false,
  } = props;

  // Internal ref for hls.js attachment. We expose the same element via
  //   the forwarded ref (caller can still call .play() / .pause() / read
  //   .currentTime), AND keep an internal handle for hls.js teardown.
  const internalRef = useRef(null);
  const hlsInstanceRef = useRef(null);
  /* §2026-05-27 Leon round-81 — customControls wrapper ref。
   * PlayerActionBar fullscreen target = wrapper(包 video + bar 一起 enter fs)。
   * 单 video.requestFullscreen() 会丢失 bar overlay。 */
  const containerRef = useRef(null);

  /* §2026-05-27 Leon round-81 — pointer:fine 分路。
   * customControls 仅在 desktop (mouse/trackpad) 生效;mobile (touch) 保留
   * native controls (浏览器触屏优化好,自建未必更佳)。 */
  const [isPointerFine, setIsPointerFine] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(pointer: fine)');
    setIsPointerFine(mq.matches);
    const h = (e) => setIsPointerFine(e.matches);
    if (mq.addEventListener) mq.addEventListener('change', h);
    else mq.addListener(h);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', h);
      else mq.removeListener(h);
    };
  }, []);
  const useCustomControls = customControls && isPointerFine;

  /* §2026-05-27 fei — quality selector state.
   *
   *   levels[]: hls.js exposes per-level metadata (height, width, bitrate).
   *     Populated on MANIFEST_PARSED; reset on unmount / src change.
   *   currentLevel: -1 = auto (ABR drives), 0..N = manual pick.
   *     Two-way bound: writing to hls.currentLevel actually changes the
   *     active level; LEVEL_SWITCHED event mirrors back so the popover
   *     reflects what's actually playing (useful when caller flipped Auto
   *     and ABR decided to switch).
   *   showMenu: popover toggle. Click-outside dismisses (handled inline). */
  const [levels, setLevels] = useState([]);
  const [currentLevel, setCurrentLevel] = useState(-1);
  const [showMenu, setShowMenu] = useState(false);
  /* §2026-05-27 fei — intrinsic video resolution (videoHeight from the
   * <video> element's decoded frames). Fallback display when no HLS levels
   * are available (direct .mp4, Safari native HLS, single-level Stream).
   * Updates on loadedmetadata + resize so portrait/landscape orientation
   * changes are reflected. */
  const [videoIntrinsicHeight, setVideoIntrinsicHeight] = useState(0);

  /* Show pill when:
   *   - explicit prop (showQualitySelector={true}) — used by callers with
   *     custom control bars who still want the pill (LibraryPage)
   *   - OR controls={true} (native browser controls) — original default
   *   AND
   *   - NOT useCustomControls (Leon round-81): PlayerActionBar 内置自己的
   *     resolution dropdown,fei popover 让位避免双 picker 重复。
   *
   * §2026-05-27 fei round 2 — DROPPED the `levels.length > 1` gate.
   *   Discover content is mixed: most newer videos run on CF Stream HLS
   *   (multi-level → picker), older R2 .mp4 direct links have no HLS
   *   (no levels), and short CF Stream encodes sometimes produce only
   *   one rendition. The previous gate hid the pill silently in 2 out
   *   of 3 cases → users on Discover reported "看不到分辨率选择".
   *
   *   New behavior: pill is ALWAYS shown when caller opts in.
   *     · ≥ 2 levels → clickable, opens menu (Auto + level list)
   *     · 1 level    → read-only badge, shows that level's resolution
   *     · 0 levels   → read-only badge, falls back to videoIntrinsicHeight
   *     · No metadata yet → pill suppressed (avoids "...")
   *   This is consistent with YouTube / Vimeo where the gear is always
   *   visible and the quality submenu reflects what's actually available.
   *
   * Hidden on: Hero / MasonryGrid thumbnails (they don't opt in), AND
   *   surfaces using Leon's PlayerActionBar (it has its own picker). */
  const wantsQualitySelector = showQualitySelectorProp !== undefined
    ? showQualitySelectorProp
    : !!controls;
  const canPickQuality = levels.length > 1;
  // pill text source — labelForLevel for HLS data, raw videoHeight otherwise.
  const pillResolutionLabel = (() => {
    if (canPickQuality) {
      return currentLevel === -1 ? 'Auto' : (labelForLevel(levels[currentLevel]) || 'Auto');
    }
    if (levels.length === 1) {
      return labelForLevel(levels[0]) || (videoIntrinsicHeight ? `${videoIntrinsicHeight}p` : '');
    }
    return videoIntrinsicHeight ? `${videoIntrinsicHeight}p` : '';
  })();
  /* §2026-05-27 fei round 3 — CRITICAL: wrapper presence is decided by the
   * caller's INTENT (wantsQualitySelector), NOT by whether label is ready yet.
   *
   * The previous gate `... && pillResolutionLabel !== ''` had a fatal flow:
   *   1. First render: label is '' → showQualitySelector=false → return bare <video>
   *   2. hls.js attaches to that <video>, manifest parses → setLevels → re-render
   *   3. label now "Auto" → showQualitySelector=true → return wrapped <div><video></div>
   *   4. React sees root type change <video>→<div> → UNMOUNTS old video, MOUNTS new
   *   5. hls.js still pointing at the destroyed DOM node → black screen / no playback
   *   6. New <video> has src=undefined (hls.js MSE path), nothing ever plays
   *   7. videoIntrinsicHeight never updates from new video → pill stays empty too
   *
   * Symptom fei reported: "在发现首页播放器中还是没有分辨率选择" + black playback.
   *
   * Fix: decide wrapper presence at mount time and never change it. Button
   * visibility (`showPillButton`) gates rendering of the button JSX itself,
   * not the wrapper. Wrapper presence = caller's opt-in flag, period. */
  const showQualitySelector = wantsQualitySelector && !useCustomControls;
  const showPillButton = showQualitySelector && pillResolutionLabel !== '';

  // Resolve which URL to feed the <video> element + whether we need hls.js
  const isStream = src && isStreamUrl(src);
  const cfUid = isStream ? extractStreamUid(src) : null;
  const hlsUrl = isStream && cfUid ? streamUidToHlsUrl(cfUid) : null;

  /* §2026-05-27 fei — when to actually use hls.js.
   *
   *   Safari (iOS + macOS) has native HLS in <video src={m3u8}>. That path
   *   is dramatically faster than hls.js:
   *     · Native: browser decodes directly, no JS in the playback path,
   *       ~50ms first-frame.
   *     · hls.js: lazy-load ~500KB JS → parse manifest → fetch first .ts
   *       via fetch() → MSE → decoder. ~500-1000ms first-frame, plus
   *       initial bundle download on first request.
   *
   *   fei round 5 (2026-05-27) — REVERTED force-hls-on-Safari. An earlier
   *   change (rounds 1-4) forced hls.js when wantsQualitySelector or
   *   onLevelsChange was set, so Safari users could see a clickable
   *   multi-level picker. But CF Stream playback got noticeably slow on
   *   Safari (all Discover content is on Stream — verified prod, 20/20
   *   recent items are videodelivery.net), and fei reported "视频加载很慢".
   *
   *   New behavior:
   *     · Safari → native HLS (fast). Quality pill shows current playback
   *       resolution as a read-only badge (videoIntrinsicHeight fallback).
   *       User can't manually pick — Safari's adaptive HLS handles bitrate
   *       internally and there's no JS API to hook into it.
   *     · Chrome / Firefox / Edge → hls.js (no native HLS available). Full
   *       picker works as designed.
   *
   *   For surfaces with caller-driven pickers (Library / Spark bar):
   *   Safari users will see no Quality button (videoLevels stays empty).
   *   They still get ABR auto. Trade accepted in favor of playback speed. */
  const useHlsJs = isStream && hlsUrl && !canPlayHlsNatively();

  // Final video src:
  //   · Direct URL (mp4/webm/etc) — use as-is
  //   · Stream URL going through hls.js → undefined (hls.js attaches via MSE)
  //   · Stream URL on Safari native HLS path → use hlsUrl directly
  const videoSrc = !isStream
    ? src
    : useHlsJs
      ? undefined  // hls.js will set the source via MSE
      : hlsUrl;    // Safari native HLS

  /* §2026-05-25 fei — mobile fullscreen landscape rotation.
   *
   *   When user enters fullscreen on a landscape video (videoWidth >
   *   videoHeight) on a mobile device, ask the screen to lock to
   *   landscape orientation. Browser-native fullscreen on Android Chrome
   *   doesn't auto-rotate (you have to manually turn the phone); iOS
   *   Safari does it natively when you tap the fullscreen icon and we
   *   leave its native flow alone.
   *
   *   screen.orientation.lock requires:
   *     · HTTPS (we are)
   *     · fullscreen API active (we check via fullscreenElement)
   *     · API support (Safari iOS lacks .lock; gracefully fail)
   *
   *   On exit, unlock to let user return to natural rotation. */
  useEffect(() => {
    const video = internalRef.current;
    if (!video) return;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    if (!isMobile) return;

    const onFsChange = async () => {
      const isInFs = document.fullscreenElement === video
                  || video.webkitDisplayingFullscreen;
      if (isInFs) {
        const w = video.videoWidth, h = video.videoHeight;
        const isLandscape = w && h && w > h;
        if (isLandscape && screen.orientation && typeof screen.orientation.lock === 'function') {
          try {
            await screen.orientation.lock('landscape');
          } catch (e) {
            // Common: NotSupportedError on iOS, AbortError if user already rotated.
            // Both harmless — fullscreen still works, just no auto-rotate.
            console.debug('[UnifiedVideoPlayer] orientation lock skipped:', e?.name || e?.message);
          }
        }
      } else {
        if (screen.orientation && typeof screen.orientation.unlock === 'function') {
          try { screen.orientation.unlock(); } catch (_) { /* harmless */ }
        }
      }
    };

    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);  // older Safari / iOS
    video.addEventListener('webkitbeginfullscreen', onFsChange);
    video.addEventListener('webkitendfullscreen', onFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      video.removeEventListener('webkitbeginfullscreen', onFsChange);
      video.removeEventListener('webkitendfullscreen', onFsChange);
    };
  }, []);

  // §2026-05-22 fei: hls.js attach effect.
  //   Runs when `useHlsJs` resolves true — i.e. either the browser lacks
  //   native HLS (Chrome/Firefox/Android Chrome/Edge), or the caller asked
  //   for the quality selector (forces hls.js on Safari too — see useHlsJs
  //   comment above for why).
  //   hls.js attaches to the <video> element, fetches HLS manifest,
  //   processes chunks via Media Source Extensions, feeds them to <video>.
  //   From React's perspective the <video> is just a normal element —
  //   same reconciliation, same swipe-friendly behavior.
  useEffect(() => {
    if (!useHlsJs) return;

    let cancelled = false;
    loadHls().then((Hls) => {
      if (cancelled) return;
      if (!Hls.isSupported()) {
        console.warn('[UnifiedVideoPlayer] hls.js not supported in this browser, video may not play');
        return;
      }
      const video = internalRef.current;
      if (!video) return;

      const hls = new Hls({
        // §2026-05-23 fei: swipe-smoothness tuning.
        maxBufferLength: 30,      // 30s ahead buffer (default 30)
        maxMaxBufferLength: 60,   // hard ceiling
        enableWorker: true,       // off-main-thread parsing
        // Fetch first fragment immediately on attach — don't wait for
        // play() to be called. Critical for SparkMode pre-rendered next
        // slot: when user swipes, the slot's <video> already has data
        // buffered, so play() can start frame decode immediately instead
        // of round-tripping for the first segment first.
        startFragPrefetch: true,
        // Lower buffer-start threshold so we play sooner (default 10s).
        maxBufferHole: 0.5,
        // Don't wait for an extra-large buffer to start playback —
        // half a segment is enough.
        startLevel: -1,           // auto-pick initial bitrate by bandwidth
        // §2026-05-23: be aggressive about back-buffer eviction to free
        // memory on iOS where multiple pre-rendered slots compete for the
        // ~4-6 simultaneous decoder slots.
        backBufferLength: 10,
      });
      hlsInstanceRef.current = hls;
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);

      /* §2026-05-27 fei — wire quality-selector state to hls.js events.
       *   MANIFEST_PARSED fires once after the master manifest + all level
       *     manifests are loaded → `hls.levels` is fully populated.
       *   LEVEL_SWITCHED fires every time the active level changes (ABR
       *     auto-switching or user manual pick) → mirror into React state
       *     so the popover always reflects what's actually playing. */
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (cancelled) return;
        const ls = (hls.levels || []).map((l, i) => ({
          index: i,
          height: l.height,
          width: l.width,
          bitrate: l.bitrate,
        }));
        setLevels(ls);
        // currentLevel may already have switched by the time manifest fires;
        // sync once now in addition to the LEVEL_SWITCHED listener below.
        const initial = hls.currentLevel ?? -1;
        setCurrentLevel(initial);
        // Notify caller (LibraryPage custom controls bar etc.)
        if (typeof onLevelsChange === 'function') onLevelsChange(ls);
        if (typeof onLevelChange === 'function') onLevelChange(initial);
      });
      hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => {
        if (cancelled) return;
        // hls.currentLevel returns -1 only when user explicitly set it to
        // -1 (auto). Once ABR resolves, hls.currentLevel returns the
        // actual numeric level, even though `hls.autoLevelEnabled` is true.
        // Use autoLevelEnabled to know whether user picked Auto vs manual.
        const lv = hls.autoLevelEnabled ? -1 : data.level;
        setCurrentLevel(lv);
        if (typeof onLevelChange === 'function') onLevelChange(lv);
      });
    });

    return () => {
      cancelled = true;
      if (hlsInstanceRef.current) {
        hlsInstanceRef.current.destroy();
        hlsInstanceRef.current = null;
      }
      // Reset selector state so next src change starts clean (no stale
      // levels from previous video flashing in the popover before new
      // manifest parses).
      setLevels([]);
      setCurrentLevel(-1);
      setShowMenu(false);
      // Tell external picker the levels list went away (so it can hide
      // / disable its button while between videos).
      if (typeof onLevelsChange === 'function') onLevelsChange([]);
    };
  }, [hlsUrl, useHlsJs]);

  /* §2026-05-27 fei — apply caller-controlled qualityLevel prop.
   *
   * When the parent (e.g. LibraryPage) changes its picker selection,
   * `qualityLevel` flips through this effect and we mirror it into
   * hls.currentLevel. The LEVEL_SWITCHED handler will then echo back
   * through onLevelChange — caller's state stays in sync without a
   * setState loop because the value matches.
   *
   * Guard: skip when uncontrolled (undefined) or when no hls.js instance
   * (Safari native HLS path doesn't expose level switching anyway). */
  useEffect(() => {
    if (qualityLevel === undefined) return;
    const hls = hlsInstanceRef.current;
    if (!hls) return;
    if (hls.currentLevel !== qualityLevel) {
      hls.currentLevel = qualityLevel;
    }
  }, [qualityLevel]);

  /* §2026-05-27 fei — apply level switch to hls.js when user picks.
   *
   *   -1 → hls.currentLevel = -1 AND hls.nextLevel = -1, plus we'd want
   *     hls.loadLevel = -1, but the canonical "enable auto" toggle is
   *     `hls.currentLevel = -1` which hls.js then translates internally.
   *   N  → hls.currentLevel = N. Takes effect at the next segment boundary
   *     (usually within 2-6s, depending on segment duration). The video
   *     keeps playing during the switch — no rebuffer. */
  const applyLevelChoice = (idx) => {
    const hls = hlsInstanceRef.current;
    if (!hls) return;
    hls.currentLevel = idx;  // -1 for auto, N for manual
    setCurrentLevel(idx);
    setShowMenu(false);
  };

  // §2026-05-23 fei: the play/pause-state-after-mount fix.
  //   Browsers IGNORE `autoPlay` attribute changes after mount — once a
  //   <video> is rendered with autoPlay={false}, flipping it to autoPlay={true}
  //   in a later render does NOT start playback (and vice-versa). Without
  //   this effect, our SparkMode 3-slot pre-render bug:
  //     · slot[2] (pos=2, isActive=false) mounts <video autoPlay={false} muted>.
  //     · User swipes; slot[2] becomes slot[1] (pos=1, isActive=true). React
  //       reconciles the SAME DOM node — autoPlay attribute changes false→true,
  //       but the browser sees no event, video stays paused. SparkMode's
  //       retry-play effect (line ~441) catches this for the ACTIVE slot only.
  //     · The OLD slot[1] (now slot[0], isActive=false) was playing — autoPlay
  //       flip true→false does nothing, video keeps playing in the background,
  //       muted but consuming a decoder + buffering segments.
  //   After 5-6 swipes on iOS Safari (which caps simultaneous <video>
  //   decoders at ~4-6), the decoder pool is exhausted and new plays fail.
  //
  //   This effect explicitly drives play/pause from the autoPlay prop, so
  //   non-active slots are paused immediately and active slots resume play
  //   even when the DOM node was reconciled rather than freshly mounted.
  useEffect(() => {
    const v = internalRef.current;
    if (!v) return;
    if (autoPlay) {
      // §2026-05-23 fei: iOS Safari unmuted-autoplay handling.
      //   Safari rejects v.play() with NotAllowedError if the call isn't
      //   inside a user-gesture handler chain AND the video is unmuted.
      //   In SparkMode, the swipe handler defers setIndex by 330ms (snap
      //   animation), so by the time this useEffect runs, the user-gesture
      //   token is gone. SparkMode also pre-plays the target slot inside
      //   the touch handler (correct fix), but as defense for any other
      //   caller, we fall back to muted play() so the user at least sees
      //   something play. They can tap the volume button to restore sound.
      const tryPlay = (forceMute) => {
        if (forceMute) v.muted = true;
        const p = v.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            if (err?.name === 'NotAllowedError' && !forceMute && !v.muted) {
              tryPlay(true);
            }
          });
        }
      };
      tryPlay(false);
    } else {
      if (!v.paused) v.pause();
    }
  }, [autoPlay]);

  // Forward ref to internal video element
  const setRefs = (el) => {
    internalRef.current = el;
    if (typeof ref === 'function') ref(el);
    else if (ref) ref.current = el;
  };

  /* §2026-05-27 fei round 2 — track intrinsic videoHeight for the
   *   read-only pill fallback (direct mp4 / single-level Stream cases).
   *   Listens to loadedmetadata + resize. Resize fires when the actual
   *   playback resolution changes (e.g. CF Stream ABR ladder switch
   *   happens on native Safari HLS) — without it the badge would be
   *   frozen at first-load value. */
  useEffect(() => {
    const v = internalRef.current;
    if (!v) return;
    const update = () => {
      const h = v.videoHeight || 0;
      if (h > 0) setVideoIntrinsicHeight(h);
    };
    update();  // first-paint capture (metadata may already be there)
    v.addEventListener('loadedmetadata', update);
    v.addEventListener('resize', update);
    return () => {
      v.removeEventListener('loadedmetadata', update);
      v.removeEventListener('resize', update);
    };
  }, [src]);

  // §2026-05-23 fei: render `poster` as a CSS background-image on the
  //   <video> element itself. Why not just use the native `poster` attr?
  //     · Browsers clear the poster the moment they commit a `src` change
  //       or MSE attaches (hls.js path). For our Chrome users with the
  //       lazy hls.js dynamic-import (~50-300ms) + manifest fetch + first
  //       segment decode, there's a 0.5-1s window where the poster is
  //       gone but no video frame has been painted yet → black flash.
  //     · CSS background-image stays drawn on the element box until a
  //       child paints over it. The <video>'s rendered content (the first
  //       decoded frame) paints over the bg the instant it arrives, so
  //       the user never sees black between poster and first frame.
  //   Caveat: only kicks in when caller passed `poster`. For callers that
  //   don't (e.g. admin preview), behavior is unchanged.
  //
  // §2026-05-26 Leon round-79 — backgroundSize 跟 video object-fit 对齐:
  //   caller className 含 `object-contain` 时,bg 也 contain (跟 video frame
  //   比例一致,letterbox black 区跟 bg 黑底匹配,无错位);否则 cover (fei
  //   原默认)。SparkMode 是 contain consumer,之前 bg 错位在 video 上下黑
  //   边显示封面图被拉伸 (Leon 报"视频下出现静态封面图做背景")。
  const isObjectContain = typeof className === 'string' && /\bobject-contain\b/.test(className);
  const styleWithPosterBg = poster ? {
    backgroundImage: `url("${poster.replace(/"/g, '\\"')}")`,
    backgroundSize: isObjectContain ? 'contain' : 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
    backgroundColor: 'black',
    ...style,
  } : style;

  /* §2026-05-27 Leon round-81 — wrapped 路径条件:fei quality selector OR
   * customControls。两者都需要 PlayerActionBar/popover overlay 跟 video 共存
   * 在一个 wrapper 里。 */
  const isWrapped = showQualitySelector || useCustomControls;

  const videoElement = (
    <video
      ref={setRefs}
      src={videoSrc}
      poster={poster}
      /* customControls 走 PlayerActionBar overlay,native controls 必须关
       * (否则双层控件叠加难用)。 */
      controls={controls && !useCustomControls}
      autoPlay={autoPlay}
      muted={muted}
      loop={loop}
      playsInline={playsInline}
      preload={preload}
      // When wrapped (quality selector mounted), className lives on the
      // wrapper div and the video fills it. Otherwise className stays on
      // the video so single-element callers are unaffected.
      className={isWrapped ? 'w-full h-full' : className}
      style={isWrapped ? undefined : styleWithPosterBg}
      onEnded={onEnded}
      onLoadedMetadata={onLoadedMetadata}
      onTimeUpdate={onTimeUpdate ? (e) => onTimeUpdate(e.currentTarget.currentTime) : undefined}
      onPlay={onPlay}
      onError={onError}
      onVolumeChange={onVolumeChange}
      /* §2026-05-25 fei — block native download UI + right-click save
         unless caller explicitly opts in (allowDownload=true). */
      controlsList={allowDownload ? undefined : 'nodownload noremoteplayback'}
      disablePictureInPicture={!allowDownload}
      onContextMenu={allowDownload ? undefined : (e) => e.preventDefault()}
    />
  );

  /* §2026-05-27 fei — no quality selector path. Keep the bare <video> as
   *   the root element so existing callers (Hero/SparkMode/MasonryGrid
   *   thumbnails with custom layout assumptions) see zero behavioral
   *   change. Quality picker only mounts when:
   *     - controls={true} (caller wants a UI)
   *     - levels.length > 1 (HLS manifest has multiple bitrates)
   *   Direct mp4 + Safari native HLS + single-level Stream all stay bare.
   *
   * §2026-05-27 Leon round-81 — customControls 走 wrapped 路径 (即使无 HLS
   * levels) 因为 PlayerActionBar 自己也要 wrapper 容器 mount overlay。 */
  if (!isWrapped) return videoElement;

  /* §2026-05-27 Leon round-81 — customControls 路径 (desktop pointer:fine):
   *   wrapper div (containerRef) 包 video + PlayerActionBar。Fullscreen 目标 =
   *   wrapper (这样 bar overlay 也跟 enter fullscreen)。 */
  if (useCustomControls) {
    return (
      <div
        ref={containerRef}
        className={className}
        style={{ position: 'relative', ...styleWithPosterBg }}
      >
        {videoElement}
        <PlayerActionBar
          videoRef={internalRef}
          containerRef={containerRef}
          levels={levels}
          currentLevel={currentLevel}
          onResolutionChange={applyLevelChoice}
        />
      </div>
    );
  }

  /* §2026-05-27 fei — wrapped path: video + bottom-right quality popover.
   *
   *   Layout: wrapper takes caller's className/style (preserves aspect-
   *   ratio + bg + rounded corners from parent grids). Video fills wrapper.
   *   Button positioned absolute bottom-right with safe-area inset for the
   *   browser-native controls bar that sits across the bottom.
   *
   *   Why bottom-right not top-right: aligns with YouTube/Bilibili/Twitch
   *   convention. Above the native controls' fullscreen button so the
   *   user mental model is "settings near controls".
   *
   *   z-index reasoning: native controls render in a higher pseudo-element
   *   layer than DOM children, so on most browsers our button SHOULD be
   *   above them. But the popover menu must not get clipped by the video
   *   element's overflow:hidden — wrapper is overflow:visible by default. */
  return (
    <div
      className={className}
      style={{ position: 'relative', ...styleWithPosterBg }}
    >
      {videoElement}

      {/* Quality button — small pill at bottom-right. Click toggles popover.
          §2026-05-27 fei — position adapts to `controls`:
            · controls={true}  → bottom-12 (clear of native browser bar)
            · controls={false} → bottom-2  (no native bar, sit at edge)
          §2026-05-27 fei round 2 — pill always visible (with read-only
          fallback to videoIntrinsicHeight when no HLS levels). When
          read-only: no caret, no hover state, tooltip explains why.
          §2026-05-27 fei round 3 — gated on showPillButton (not the
          wrapper-presence flag) so the wrapper stays mounted while we
          wait for label data. Suppresses button only, never the wrapper. */}
      {showPillButton && (
      <button
        type="button"
        onClick={canPickQuality ? ((e) => { e.stopPropagation(); setShowMenu(s => !s); }) : undefined}
        disabled={!canPickQuality}
        title={canPickQuality
          ? 'Switch playback quality'
          : (levels.length === 1
              ? '此视频仅一档画质'
              : '原始上传未生成多档(单档播放)')}
        className={`absolute right-2 ${controls ? 'bottom-12' : 'bottom-2'} px-2.5 py-1 rounded-md bg-black/70 backdrop-blur-sm text-white text-[11px] font-medium ${canPickQuality ? 'hover:bg-black/85 cursor-pointer' : 'cursor-default opacity-80'} transition-colors flex items-center gap-1`}
        style={{ zIndex: 5 }}
        aria-label="Video quality"
        aria-expanded={canPickQuality ? showMenu : undefined}
      >
        {pillResolutionLabel}
        {canPickQuality && <span className="opacity-70">▾</span>}
      </button>
      )}

      {/* Popover menu — absolutely positioned just above the button.
          Click an option to switch + close. Click anywhere else closes
          via the backdrop overlay (invisible full-bleed div). */}
      {showMenu && (
        <>
          <div
            onClick={() => setShowMenu(false)}
            className="absolute inset-0"
            style={{ zIndex: 4 }}
          />
          <div
            className={`absolute right-2 min-w-[120px] rounded-lg bg-black/85 backdrop-blur-md text-white shadow-2xl border border-white/10 py-1 ${controls ? 'bottom-20' : 'bottom-10'}`}
            style={{ zIndex: 6 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => applyLevelChoice(-1)}
              className={`w-full text-left px-3 py-1.5 text-[12px] hover:bg-white/10 ${currentLevel === -1 ? 'text-accent font-medium' : ''}`}
            >
              {currentLevel === -1 ? '✓ ' : ''}Auto <span className="text-[10px] opacity-60">(Recommended)</span>
            </button>
            {/* Levels sorted high → low (4K/1080p first). hls.js returns them
                low → high by default — reverse so the menu reads like every
                other video app (best quality at top). */}
            {[...levels].sort((a, b) => (b.height || 0) - (a.height || 0)).map((lvl) => {
              const isActive = currentLevel === lvl.index;
              return (
                <button
                  key={lvl.index}
                  type="button"
                  onClick={() => applyLevelChoice(lvl.index)}
                  className={`w-full text-left px-3 py-1.5 text-[12px] hover:bg-white/10 ${isActive ? 'text-accent font-medium' : ''}`}
                >
                  {isActive ? '✓ ' : ''}{labelForLevel(lvl)}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
});

export default UnifiedVideoPlayer;
