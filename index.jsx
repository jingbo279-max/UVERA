import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { ArrowLineUp, UserCircle } from '@phosphor-icons/react';

import { useSidebarState, getMainPaddingLeft, SIDEBAR_MODE } from './src/hooks/useSidebarState';
import { useMediaQuery } from './src/hooks/useMediaQuery';
import { supabase } from './src/api/supabaseClient';
import AdminLogin        from './src/pages/admin/AdminLogin';
import AdminDashboard    from './src/pages/admin/AdminDashboard';
import { checkAdminAuth, fetchRecommendedContent } from './src/api/adminService';
import { normalizeRecommendedList } from './src/utils/normalizeRecommended';
import { CHANNELS, TYPE_LABEL, LABEL_TYPE } from './src/data/channels';


import Header         from './src/components/Header';
import { fetchUserInteractions, toggleLikeStatus, toggleSaveStatus } from './src/api/interactionService';
import Sidebar        from './src/components/Sidebar';
import Hero, { HeroBackdrop, HeroContent } from './src/components/Hero';
// ExploreHero 已下线 — Hero 现由 MasonryGrid 内置 HeroCard 渲染（pinned=true && pin_order=1 的 DB 记录）
import MasonryGrid    from './src/components/MasonryGrid';
import LightboxPlayer from './src/components/LightboxPlayer';
import StudioPage        from './src/components/StudioPage';
import SearchResults     from './src/components/SearchResults';
import SubscriptionPage  from './src/pages/SubscriptionPage';
import AuthPage          from './src/pages/AuthPage';
// SegmentedControl now rendered inside NavigationBar (Header) for both mobile & desktop
import BottomTabBar      from './src/design-system/composites/BottomTabBar';
import SettingsPage      from './src/pages/SettingsPage';
import MobileProfilePage from './src/pages/MobileProfilePage';
import VersionUpdater    from './src/components/VersionUpdater';

/* GridPlayer is lazy-loaded: not needed on the home landing page */
const GridPlayer = lazy(() => import('./src/components/GridPlayer'));

/* CreateMusicPage is lazy-loaded */
const StoryGeneratorPage = lazy(() => import('./src/components/StoryGeneratorPage'));

/* Library + Spark — new pages per IA-v2 (2026-04-17) */
const LibraryPage = lazy(() => import('./src/components/LibraryPage'));
const SparkMode   = lazy(() => import('./src/components/SparkMode'));

/* Explore page filter chips (IA-v2 §7: #tag system, 6 new categories)
 * MVP: labels only, filter logic treats these as no-op until data has tags. */
const HOME_CHIPS = ['#All', '#Trailer', '#Vlog', '#MV', '#TVC', '#Promo', '#ShortDrama'];

/* Explore top-level Tab — IA-v2 §4.1 (Follow / Discover / Spark) */
const EXPLORE_TABS = [
  { value: 'follow',   label: 'Follow'   },
  { value: 'discover', label: 'Discover' },
  { value: 'spark',    label: 'Spark'    },
];

/* Background channel mapping: activeSection → background theme key */
const BG_CHANNEL = {
  'explore':      'explore',
  'clip-flow':    'clips',
  'story':        'story',
  'sound':        'sound',
  'live':         'live',
  'create':       'create',
  'create-music': 'create',
};

function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/* Find the channel sectionId that contains a given media type */
const findChannelForItem = (item) =>
  item
    ? (Object.entries(CHANNELS).find(([, ch]) => ch.types.includes(item.type))?.[0] ?? null)
    : null;

/* ── Auth gate wrapper — keeps all hooks inside IndexPage unconditional ── */
function AdminPortal() {
  const [adminView, setAdminView] = useState(checkAdminAuth() ? 'dashboard' : 'login');
  return adminView === 'dashboard'
    ? <AdminDashboard onLogout={() => setAdminView('login')} />
    : <AdminLogin     onLogin={() => setAdminView('dashboard')} />;
}

export default function App() {
  if (window.location.pathname.startsWith('/admin')) return <AdminPortal />;

  /* DEV-only bypass: http://127.0.0.1:5176/?preview — skipped in production build */
  const devPreview = import.meta.env.DEV &&
    new URLSearchParams(window.location.search).has('preview');

  const [authChecked,     setAuthChecked]    = useState(devPreview);
  const [isAuthenticated, setIsAuthenticated] = useState(devPreview);

  useEffect(() => {
    if (devPreview) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsAuthenticated(!!session);
      setAuthChecked(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  if (!authChecked) return <div className="fixed inset-0" style={{ background: '#0c0c1d' }} />;
  if (!isAuthenticated) return <AuthPage onLogin={() => setIsAuthenticated(true)} />;
  return <IndexPage />;
}

function IndexPage() {
  const location = useLocation();
  const pathSection = location.pathname.split('/')[1]; // e.g., "create" from "/create"
  const defaultSection = ['explore', 'create', 'create-story', 'library', 'studio', 'spark'].includes(pathSection) 
    ? pathSection 
    : 'explore';

  /* ── Shared UI state ── */
  const [isPlaying,      setIsPlaying]     = useState(false);
  const [activeSection,  setActiveSection]  = useState(location.state?.activeSection || defaultSection);
  const [likedItems,     setLikedItems]    = useState(new Set());
  const [savedItems,     setSavedItems]    = useState(new Set());

  /* SPA URL → activeSection 同步（2026-04-21）
   * 过去只在初始挂载读 pathname；useNavigate('/create') 改 URL 但 state 不跟，
   * 结果 HeroCard / 任意卡片 CTA 调 navigate('/create') 看起来"点了没反应"。
   * 此处让 pathname 变化时同步 activeSection，一次根治所有 SPA 内部路由。
   * 白名单复用 defaultSection 的验证集；未命中路径（如 '/'）忽略不覆盖。 */
  useEffect(() => {
    const next = location.pathname.split('/')[1];
    if (['explore', 'create', 'create-story', 'library', 'studio', 'spark'].includes(next)) {
      setActiveSection(prev => (prev === next ? prev : next));
    }
  }, [location.pathname]);

  /* ── Load persistent user interactions eagerly ── */
  useEffect(() => {
    fetchUserInteractions().then(({ likedItems: initialLikes, savedItems: initialSaves }) => {
      setLikedItems(initialLikes);
      setSavedItems(initialSaves);
    }).catch(console.warn);
  }, []);

  const [hoveredCard,    setHoveredCard]   = useState(null);
  const [visibleCards,   setVisibleCards]  = useState(new Set());
  const [activeFilter,   setActiveFilter]  = useState(null);
  const [darkMode,       setDarkMode]      = useState(() => {
    /* Theme preference persistence — restore from localStorage on mount.
       Key: 'uvera-theme-preference'   Values: 'true' | 'false' | 'system' */
    try {
      const stored = localStorage.getItem('uvera-theme-preference');
      if (stored === 'true')   return true;
      if (stored === 'false')  return false;
      if (stored === 'system') return 'system';
    } catch {}
    return 'system';
  }); // 'system' | false | true
  const [isMuted,        setIsMuted]       = useState(false);
  const [searchQuery,    setSearchQuery]   = useState(null);   // null = not searching, string = active search
  const [heroSlide,      setHeroSlide]    = useState(0);      // carousel slide index (Explore home)
  const [exploreTab,     setExploreTab]   = useState(() =>
    window.innerWidth <= 791 ? 'spark' : 'discover'
  ); // mobile defaults to Spark; desktop defaults to Discover
  const [scrollToTabsPending, setScrollToTabsPending] = useState(false); // on Spark→discover return
  const [backToTopVisible,    setBackToTopVisible]    = useState(false); // floating FAB on Explore grid
  const [chainSource,         setChainSource]         = useState(null);  // item that triggered "然后呢？"
  const [sparkFullscreen,     setSparkFullscreen]     = useState(false); // mobile Spark true-fullscreen (hides Header+TabBar)

  /* ── Clear player when navigating to non-playback pages ── */
  const NO_PLAYER_SECTIONS = new Set(['subscription', 'studio', 'library', 'create-story', 'create', 'profile', 'wallet', 'settings', 'preferences', 'help', 'legal', 'logout']);
  useEffect(() => {
    if (NO_PLAYER_SECTIONS.has(activeSection) && lightboxItem) {
      setLightboxItem(null);
      setIsPlaying(false);
    }
  }, [activeSection]);

  /* ── Perform Supabase Auth Logout ── */
  useEffect(() => {
    if (activeSection === 'logout') {
      supabase.auth.signOut().then(() => {
        window.location.reload();
      }).catch(console.error);
    }
  }, [activeSection]);

  /* ── Reset Spark fullscreen when leaving Spark tab ── */
  useEffect(() => {
    if (exploreTab !== 'spark') setSparkFullscreen(false);
  }, [exploreTab]);

  /* ── Dark mode: sync .dark class on <html> ── */
  useEffect(() => {
    const apply = (dark) => document.documentElement.classList.toggle('dark', dark);
    if (darkMode === true)  { apply(true);  return; }
    if (darkMode === false) { apply(false); return; }
    /* 'system' — follow OS preference */
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    apply(mq.matches);
    const handler = (e) => apply(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [darkMode]);

  /* ── Persist theme preference to localStorage ── */
  useEffect(() => {
    try {
      localStorage.setItem('uvera-theme-preference', String(darkMode));
    } catch {}
  }, [darkMode]);

  /* null = grid/channel view, mediaItem = Lightbox view */
  const [lightboxItem,   setLightboxItem]  = useState(null);

  /* Item currently shown in GridPlayer (Mini Player).
     Set on card hover and when switching from Lightbox → Grid view.
     Cleared on section change. */
  const [gridPlayerItem, setGridPlayerItem] = useState(null);

  /* ── Sidebar + breakpoints ── */
  const sidebar = useSidebarState();

  /* Separate open/close state for forced-overlay pages (Lightbox, Create Music).
     Cannot reuse sidebar.isOpen because useSidebarState has a useEffect that
     auto-resets isOpen=false on non-mobile viewports. */
  const [forcedOverlayOpen, setForcedOverlayOpen] = useState(false);

  const isForced = !!(lightboxItem || activeSection === 'create-music' || activeSection === 'create');

  const effectiveSidebar = isForced
    ? {
        ...sidebar,
        mode:   SIDEBAR_MODE.OVERLAY,
        isOpen: forcedOverlayOpen,
        toggle: () => setForcedOverlayOpen(v => !v),
        open:   () => setForcedOverlayOpen(true),
        close:  () => setForcedOverlayOpen(false),
      }
    : sidebar;

  /* Close forced overlay when leaving lightbox or create-music page */
  useEffect(() => {
    if (!lightboxItem) setForcedOverlayOpen(false);
  }, [!!lightboxItem]);

  useEffect(() => {
    if (activeSection !== 'create-music') setForcedOverlayOpen(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection]);

  const isSmallScreen  = useMediaQuery('(max-width: 791px)');
  const isMediumScreen = useMediaQuery('(min-width: 792px) and (max-width: 1311px)');

  /* ── Mobile Bottom Tab Bar: active tab + navigation handler ──────────────
   * Derived from activeSection + exploreTab so the bottom bar always reflects
   * the actual view without duplicating state.                              */
  /* activeBottomTab: 4 nav tabs (spark/explore/library/create) + profile pill */
  const activeBottomTab = (() => {
    if (activeSection === 'explore' && exploreTab === 'spark') return 'spark';
    if (activeSection === 'explore') return 'explore';
    if (activeSection === 'library') return 'library';
    if (activeSection === 'create' || activeSection === 'create-music') return 'create';
    if (activeSection === 'profile') return 'profile';
    return 'explore'; // subscription / studio / search / lightbox → highlight Explore
  })();

  const handleBottomTab = (id) => {
    if (id === 'spark') {
      setActiveSection('explore');
      setExploreTab('spark');
    } else if (id === 'explore') {
      setActiveSection('explore');
      setExploreTab('discover');
    } else if (id === 'library') {
      setActiveSection('library');
    } else if (id === 'create') {
      setActiveSection('create');
    } else if (id === 'profile') {
      setActiveSection('profile');
    }
  };

  /* ── Media refs ── */
  const cardRefs  = useRef({});
  const audioRefs = useRef({});
  const videoRefs = useRef({});

  /* ── Scroll container ref (callback ref so effect re-runs on mount) ── */
  const [scrollContainer, setScrollContainer] = useState(null);
  const scrollContainerCallback = useCallback((el) => setScrollContainer(el), []);

  /* ── Shuffle once on mount ── */
  const [shuffledMediaItems, setShuffledMediaItems] = useState([]);
  
  useEffect(() => {
    fetchRecommendedContent().then(raw => {
      /* 前端层 normalize：把后端 DB 行映射成 MasonryGrid 形状。
         后端 adminService.js 严格保留 feifeixp 的 visualPool 版本，
         视觉/类型映射在此处（src/utils/normalizeRecommended.js）。 */
      const feed = normalizeRecommendedList(raw);
      const validFeed = feed.filter(item => item.cover);
      setShuffledMediaItems(shuffleArray(validFeed));
    });
  }, []);

  /* ── Channel: resolve config for current section (null on home / studio) ── */
  const channel = CHANNELS[activeSection] ?? null;

  /* ── Section change cleanup: reset filter, hover state, GridPlayer item,
     and pause any playing grid media ── */
  useEffect(() => {
    setActiveFilter(null);
    setHoveredCard(null);
    setGridPlayerItem(null);
    setHeroSlide(0);
    setExploreTab('discover');
    Object.values(videoRefs.current).forEach(v => { if (v) { v.pause(); v.currentTime = 0; } });
    Object.values(audioRefs.current).forEach(a => { if (a) { a.pause(); a.currentTime = 0; } });
  }, [activeSection]);

  /* ── Channel items: pre-filter by channel types (all items on home) ── */
  const channelItems = channel
    ? shuffledMediaItems.filter(i =>
        channel.types.includes(i.type) &&
        (!channel.aspectRatio || i.aspectRatio === channel.aspectRatio))
    : shuffledMediaItems;

  /* ── Filtered items: apply chip filter within channel scope ──
   * New #tag chips are pass-through until data migration adds tag field
   * (IA-v2 §7). Legacy LABEL_TYPE still resolves for channel pages.       */
  const isNewTag = activeFilter && activeFilter.startsWith('#');
  const filteredMediaItems = activeFilter && !isNewTag
    ? activeFilter === 'Sound'
      ? channelItems.filter(i => CHANNELS['sound'].types.includes(i.type))
      : channelItems.filter(i => i.type === LABEL_TYPE[activeFilter])
    : channelItems;

  /* Explore "关注" Tab — MVP: empty (no follow data yet) */
  const exploreFilteredItems = (activeSection === 'explore' && exploreTab === 'follow')
    ? []
    : filteredMediaItems;

  /* ── Filter chips: home → full set, channel → label + available types ──
     Sub-type labels that equal the channel label are deduplicated to avoid
     duplicate React keys (e.g. Story channel: label='Story', type='story'
     → TYPE_LABEL='Story' → would produce ['Story','Story']).              */
  const chips = channel
    ? [
        channel.label,
        ...channel.types
          .filter(t => channelItems.some(i => i.type === t))
          .map(t => TYPE_LABEL[t])
          .filter(label => label !== channel.label),
      ]
    : HOME_CHIPS;

  /* ── Lightbox prev / next within the same media type ── */
  const sameTypeItems    = lightboxItem ? shuffledMediaItems.filter(i => i.type === lightboxItem.type) : [];
  const currentTypeIndex = lightboxItem ? sameTypeItems.findIndex(i => i.id === lightboxItem.id) : -1;
  const prevLightboxItem = currentTypeIndex > 0                        ? sameTypeItems[currentTypeIndex - 1] : null;
  const nextLightboxItem = currentTypeIndex < sameTypeItems.length - 1 ? sameTypeItems[currentTypeIndex + 1] : null;

  /* ── GridPlayer prev / next within the same media type ── */
  const gpSameTypeItems  = gridPlayerItem ? shuffledMediaItems.filter(i => i.type === gridPlayerItem.type) : [];
  const gpTypeIndex      = gridPlayerItem ? gpSameTypeItems.findIndex(i => i.id === gridPlayerItem.id) : -1;
  const prevGridItem     = gpTypeIndex > 0                        ? gpSameTypeItems[gpTypeIndex - 1] : null;
  const nextGridItem     = gpTypeIndex < gpSameTypeItems.length - 1 ? gpSameTypeItems[gpTypeIndex + 1] : null;

  /* ── Helpers ── */
  const toggleLike = async (id) => {
    // 1. Optimistic UI update
    setLikedItems(prev => {
      const next = new Set(prev);
      const isLiking = !next.has(id);
      isLiking ? next.add(id) : next.delete(id);
      
      // Update global feed items optimistically
      setShuffledMediaItems(items => items.map(item =>
        item.id === id ? { ...item, likesCount: Math.max(0, item.likesCount + (isLiking ? 1 : -1)) } : item
      ));

      return next;
    });
    // 2. Background sync
    try {
      const isCurrentlyLiked = likedItems.has(id);
      await toggleLikeStatus(id, isCurrentlyLiked);
    } catch (e) {
      // Revert if network failed
      setLikedItems(prev => {
        const next = new Set(prev);
        const wasLiked = likedItems.has(id);
        wasLiked ? next.add(id) : next.delete(id);
        
        // Revert global feed optimistic count increment
        setShuffledMediaItems(items => items.map(item =>
          item.id === id ? { ...item, likesCount: Math.max(0, item.likesCount + (wasLiked ? 1 : -1)) } : item
        ));

        return next;
      });
    }
  };

  const toggleSave = async (id) => {
    // 1. Optimistic UI update
    setSavedItems(prev => {
      const next = new Set(prev);
      const isSaving = !next.has(id);
      isSaving ? next.add(id) : next.delete(id);

      // Update global feed items optimistically
      setShuffledMediaItems(items => items.map(item =>
        item.id === id ? { ...item, savesCount: Math.max(0, item.savesCount + (isSaving ? 1 : -1)) } : item
      ));

      return next;
    });
    // 2. Background sync
    try {
      const isCurrentlySaved = savedItems.has(id);
      await toggleSaveStatus(id, isCurrentlySaved);
    } catch (e) {
      setSavedItems(prev => {
        const next = new Set(prev);
        const wasSaved = savedItems.has(id);
        wasSaved ? next.add(id) : next.delete(id);

        // Revert global feed optimistic count increment
        setShuffledMediaItems(items => items.map(item =>
          item.id === id ? { ...item, savesCount: Math.max(0, item.savesCount + (wasSaved ? 1 : -1)) } : item
        ));

        return next;
      });
    }
  };

  /* ── View Toggle: Lightbox → Grid ──
     Transfers the currently playing item to GridPlayer, navigates to its channel. */
  const switchToGridView = () => {
    if (!lightboxItem) return;
    const targetChannel = findChannelForItem(lightboxItem);
    setGridPlayerItem(lightboxItem);
    setLightboxItem(null);
    // isPlaying stays true — GridPlayer picks it up and continues playing
    if (targetChannel) setActiveSection(targetChannel);
  };

  /* ── View Toggle: Grid → Lightbox ──
     Transfers the GridPlayer's current item to Lightbox view. */
  const switchToLightboxView = () => {
    if (!gridPlayerItem) return;
    setLightboxItem(gridPlayerItem);
    // isPlaying stays as-is — LightboxPlayer auto-plays on item change
  };

  /* ── IntersectionObserver: lazy-load video/audio when card enters scroll container ──
     root: scrollContainer (not null/viewport) — avoids overflow:hidden ancestor clipping.
     Re-observes on activeSection change so channel pages get the same preload behaviour. */
  useEffect(() => {
    if (!scrollContainer) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const cardId = parseInt(entry.target.getAttribute('data-card-id'), 10);
          setVisibleCards(prev => {
            const next = new Set(prev);
            entry.isIntersecting ? next.add(cardId) : next.delete(cardId);
            return next;
          });
        });
      },
      { root: scrollContainer, rootMargin: '200px', threshold: 0.1 }
    );

    Object.values(cardRefs.current).forEach(el => { if (el) observer.observe(el); });
    return () => observer.disconnect();
  }, [shuffledMediaItems, scrollContainer, activeSection]);

  /* ── Global mute: sync grid card media elements only.
     LightboxPlayer and GridPlayer manage their own mute state internally.
     Depends on visibleCards so newly-mounted videos also get synced. ── */
  useEffect(() => {
    Object.values(videoRefs.current).forEach(v => { if (v) v.muted = isMuted; });
    Object.values(audioRefs.current).forEach(a => { if (a) a.muted = isMuted; });
  }, [isMuted, visibleCards]);

  /* ── Scroll to Explore tabs after returning from Spark.
   * When user clicks Close in Spark → onBack fires → exploreTab becomes
   * 'discover' → Spark unmounts, Explore grid mounts → scrollContainer
   * state updates → this effect scrolls the container so [data-explore-tabs]
   * aligns vertically with the Header CTA centre (y=36px → top at y=14px).  */
  useEffect(() => {
    if (!scrollToTabsPending || !scrollContainer) return;
    /* Belt-and-suspenders scheduling: rAF lets React flush its commit first,
     * setTimeout is the fallback if rAF is throttled (e.g. unfocused tab).
     * A one-shot guard ensures we only scroll once per pending flag. */
    let done = false;
    const doScroll = () => {
      if (done) return;
      done = true;
      /* SegmentedControl now lives in the Header (not scroll content),
       * so "scroll to tabs" simply means scroll to top of content.    */
      scrollContainer.scrollTo({ top: 0, behavior: 'auto' });
      setBackToTopVisible(false);
      setScrollToTabsPending(false);
    };
    const raf = requestAnimationFrame(doScroll);
    const tmo = setTimeout(doScroll, 80);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(tmo);
    };
  }, [scrollToTabsPending, scrollContainer]);

  /* ── Back-to-top FAB visibility.
   * Shown on Explore grid (not Spark) once the grid has scrolled off-screen
   * by more than one full viewport past the tab-alignment pivot
   * (Grid top reaches scrollTop ≈ 595 when tabs align with Header CTA, so
   * threshold = that pivot + 1 viewport height). Resets on section/tab
   * switch. Throttled via rAF to stay cheap on scroll. */
  useEffect(() => {
    if (!scrollContainer || activeSection !== 'explore' || exploreTab === 'spark') {
      setBackToTopVisible(false);
      return;
    }
    /* Synchronous compute — no rAF throttle.
     * rAF is throttled to 0fps when the tab is hidden (visibilityState
     * === 'hidden'), so rAF-based handlers never run under headless/MCP
     * testing. The work here is ~3 DOM reads + one setState per scroll
     * event; React batches identical state, so cost stays flat. */
    const onScroll = () => {
      /* SegmentedControl is in the Header; pivot = top of content (scrollTop 0).
       * Show FAB once user scrolls more than one viewport past the top.          */
      const threshold = window.innerHeight;
      setBackToTopVisible(scrollContainer.scrollTop > threshold);
    };
    scrollContainer.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => scrollContainer.removeEventListener('scroll', onScroll);
  }, [scrollContainer, activeSection, exploreTab]);

  return (
    <div
      className="flex h-dvh overflow-hidden"
      data-channel={BG_CHANNEL[activeSection] || 'explore'}
    >
        {/* Background */}
        <div className="bg-base" />
        <div className="bg-mesh" />
        <div className="bg-vignette" />
        <div className="bg-grain" />

        <VersionUpdater />

        {/* ── Sidebar (includes overlay backdrop for mobile) ── */}
        <Sidebar
          sidebar={effectiveSidebar}
          activeSection={activeSection}
          setActiveSection={setActiveSection}
          overDarkBg={!lightboxItem && !!channel}
        />

        {/* ── Main area: flex-col, main itself never scrolls.
               Header is pinned as first flex child (flex-shrink:0).
               Each content section carries its own overflow-y-auto,
               eliminating sticky-in-scrollable-flex overscroll bugs. ── */}
        <main className="flex-1 relative z-0 flex flex-col overflow-hidden">
          {/* Header — absolutely positioned, floats transparently over content.
           * pointerEvents:'none' on this wrapper lets clicks pass through to
           * the scroll content below (e.g. SegmentedControl docked at y=14).
           * Header's own interactive children (CTA, language, theme, mute
           * buttons) re-enable pointer events locally.
           * Hidden on mobile when Spark fullscreen is active.             */}
          {!(isSmallScreen && sparkFullscreen) && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 40, pointerEvents: 'none' }}>
            <Header
              sidebar={effectiveSidebar}
              isSmallScreen={isSmallScreen}
              isMediumScreen={isMediumScreen}
              isMuted={isMuted}
              setIsMuted={setIsMuted}
              darkMode={darkMode}
              setDarkMode={setDarkMode}
              setActiveSection={setActiveSection}
              onLogoClick={() => { setLightboxItem(null); setIsPlaying(false); setActiveSection('explore'); }}
              overDarkBg={!lightboxItem && !!channel}
              /* Mobile-only props */
              activeSection={activeSection}
              exploreTab={exploreTab}
              setExploreTab={setExploreTab}
              exploreSegments={
                /* On mobile Spark view, hide the redundant "Spark" tab */
                isSmallScreen && exploreTab === 'spark'
                  ? EXPLORE_TABS.filter((t) => t.value !== 'spark')
                  : EXPLORE_TABS
              }
              onMobileSearch={(q) => { setSearchQuery(q); setActiveSection('search'); }}
            />
          </div>
          )}

          {activeSection === 'subscription' ? (
            /* ── Subscription page (no player) ──────────────────────── */
            <div
              className={`flex-1 min-h-0 overflow-y-auto overscroll-y-none ${getMainPaddingLeft(sidebar.mode)} pt-20`}
              style={isSmallScreen ? { paddingBottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' } : undefined}
            >
              <SubscriptionPage
                isSmallScreen={isSmallScreen}
                onBack={() => setActiveSection('explore')}
                currentTier="free"
              />
            </div>

          ) : ['wallet', 'settings', 'preferences', 'help', 'legal'].includes(activeSection) ? (
            /* ── Settings and User Functionality ───────────────────────── */
            <div
              className={`flex-1 min-h-0 overflow-y-auto overscroll-y-none ${getMainPaddingLeft(sidebar.mode)} pt-20`}
              style={isSmallScreen ? { paddingBottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' } : undefined}
            >
              <SettingsPage
                isSmallScreen={isSmallScreen}
                activeTab={activeSection}
                onTabChange={setActiveSection}
                onBack={() => setActiveSection('explore')}
                darkMode={darkMode}
                setDarkMode={setDarkMode}
                isMuted={isMuted}
                setIsMuted={setIsMuted}
              />
            </div>

          ) : lightboxItem ? (
            /* ── Lightbox view ─────────────────────────────────────── */
            <div className={`flex-1 min-h-0 ${getMainPaddingLeft(effectiveSidebar.mode)}`}>
              <LightboxPlayer
                item={lightboxItem}
                onClose={() => { setLightboxItem(null); setIsPlaying(false); }}
                onPrev={prevLightboxItem ? () => setLightboxItem(prevLightboxItem) : null}
                onNext={nextLightboxItem ? () => setLightboxItem(nextLightboxItem) : null}
                isPlaying={isPlaying}
                setIsPlaying={setIsPlaying}
                isMuted={isMuted}
                setIsMuted={setIsMuted}
                isSmallScreen={isSmallScreen}
                likedItems={likedItems}
                toggleLike={toggleLike}
                onSwitchToGrid={switchToGridView}
                onMakeYours={() => { setLightboxItem(null); setIsPlaying(false); setActiveSection('create-music'); }}
              />
            </div>

          ) : activeSection === 'studio' ? (
            /* ── Studio page ────────────────────────────────────────── */
            <div
              className={`flex-1 min-h-0 overflow-y-auto overscroll-y-none ${getMainPaddingLeft(sidebar.mode)} pt-20`}
              style={isSmallScreen ? { paddingBottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' } : undefined}
            >
              <StudioPage isSmallScreen={isSmallScreen} />
            </div>

          ) : activeSection === 'library' ? (
            /* ── Library page — IA-v2 §3.2 ──────────────────────────── */
            <Suspense fallback={null}>
              <LibraryPage
                sidebarMode={sidebar.mode}
                isSmallScreen={isSmallScreen}
              />
            </Suspense>

          ) : activeSection === 'create-story' || activeSection === 'create' ? (
            /* ── Story Generator page ──────────────────────────────────── */
            <div
              className={`flex-1 min-h-0 overflow-y-auto overscroll-y-none pt-20 ${getMainPaddingLeft(effectiveSidebar.mode)}`}
              style={isSmallScreen ? { paddingBottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' } : undefined}
            >
              <Suspense fallback={null}>
                <StoryGeneratorPage
                  isSmallScreen={isSmallScreen}
                  onBack={() => { setChainSource(null); setActiveSection('sound'); }}
                  chainSource={chainSource}
                  clearChain={() => setChainSource(null)}
                />
              </Suspense>
            </div>

          ) : activeSection === 'profile' ? (
            /* ── Profile page — (mobile BottomTabBar 方案B) ────── */
            <MobileProfilePage
              isSmallScreen={isSmallScreen}
              setActiveSection={setActiveSection}
              allItems={shuffledMediaItems}
              isMuted={isMuted}
              likedItems={likedItems}
              toggleLike={toggleLike}
              savedItems={savedItems}
              toggleSave={toggleSave}
              onPlay={(item) => setLightboxItem(item)}
              onChain={(item) => { setChainSource(item); setActiveSection('create'); }}
              onCardHover={setGridPlayerItem}
              cardRefs={cardRefs}
              videoRefs={videoRefs}
              audioRefs={audioRefs}
              hoveredCard={hoveredCard}
              setHoveredCard={setHoveredCard}
              visibleCards={visibleCards}
            />

          ) : activeSection === 'search' ? (
            /* ── Search results page ───────────────────────────────────── */
            <SearchResults
              query={searchQuery}
              allItems={shuffledMediaItems}
              sidebar={sidebar}
              isSmallScreen={isSmallScreen}
              likedItems={likedItems}
              toggleLike={toggleLike}
              savedItems={savedItems}
              toggleSave={toggleSave}
              onPlay={(item) => setLightboxItem(item)}
              onBack={() => { setSearchQuery(null); setActiveSection('explore'); }}
              isMuted={isMuted}
              cardRefs={cardRefs}
              videoRefs={videoRefs}
              audioRefs={audioRefs}
              hoveredCard={hoveredCard}
              setHoveredCard={setHoveredCard}
              visibleCards={visibleCards}
            />

          ) : activeSection === 'explore' && exploreTab === 'spark' ? (
            /* ── Explore · 火花 mode — full-screen immersive single video ─────
             * Mobile: TikTok-style fixed overlay, swipe navigation.
             * Desktop: 6:4 split layout.
             * Exit is via the back button (desktop) or switching SegmentedControl tab. */
            <Suspense fallback={null}>
              <SparkMode
                allItems={shuffledMediaItems}
                sidebarMode={sidebar.mode}
                isSmallScreen={isSmallScreen}
                likedItems={likedItems}
                toggleLike={toggleLike}
                savedItems={savedItems}
                toggleSave={toggleSave}
                isMuted={isMuted}
                setIsMuted={setIsMuted}
                onBack={() => { setExploreTab('discover'); setScrollToTabsPending(true); }}
                onFullscreenChange={isSmallScreen ? setSparkFullscreen : undefined}
              />
            </Suspense>

          ) : (
            /* ── Explore / Channel grid view ───────────────────────────── */
            <>
            {/* Fixed hero backgrounds — channel pages only.
             * Explore home intentionally skips the Spline/Hero animation and
             * uses the default page background (per product direction, the
             * carousel-hero-block is the follow-up iteration). */}
            {channel && (
              <HeroBackdrop
                hero={channel.hero}
                activeSlide={heroSlide}
                scrollContainer={scrollContainer}
              />
            )}

            {/* Back-to-Top FAB — Explore grid only.
             * Destination = "page top" defined as Grid-aligned state where
             * SegmentedControl sits centred on the Header CTA (scrollTop ≈ 595).
             * Reuses the existing setScrollToTabsPending auto-scroll pipeline.
             * Fades in once the user has scrolled > pivot + 1 viewport past it. */}
            {activeSection === 'explore' && (
              <button
                type="button"
                onClick={() => setScrollToTabsPending(true)}
                aria-label="Back to top"
                className="liquid-glass absolute bottom-6 right-6 z-50 rounded-full flex items-center justify-center cursor-pointer"
                style={{
                  width: 32, height: 32,
                  transition: 'opacity 0.2s ease',
                  opacity: backToTopVisible ? 1 : 0,
                  pointerEvents: backToTopVisible ? 'auto' : 'none',
                }}
              >
                <ArrowLineUp size={18} weight="bold" className="text-label-secondary" />
              </button>
            )}

            <div
              ref={scrollContainerCallback}
              className="flex-1 min-h-0 overflow-y-auto overscroll-y-none"
              style={isSmallScreen ? { paddingBottom: 'calc(80px + env(safe-area-inset-bottom, 0px))' } : undefined}
            >
              {/* Hero content — channel pages only. Explore home skips it. */}
              {channel && (
                <HeroContent
                  hero={channel.hero}
                  sidebarMode={sidebar.mode}
                  scrollContainer={scrollContainer}
                  activeSlide={heroSlide}
                  setActiveSlide={setHeroSlide}
                  totalSlides={3}
                  onCtaClick={(label) => {
                    if (label === 'Create Music') setActiveSection('create-music');
                  }}
                  onScrollDown={() => {
                    scrollContainer?.querySelector('[data-masonry]')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                />
              )}

              {/* Hero 已下沉到 MasonryGrid 内部 HeroCard —
                  由 DB 记录 pinned=true && pin_order=1 驱动，运营可在 admin 管理。
                  Channel pages 不受影响（channel 分支走下方不同的 padding/bg 逻辑）。 */}

              <div
                className={getMainPaddingLeft(sidebar.mode)}
                data-masonry
                style={channel ? {
                  paddingTop: isSmallScreen ? '48px' : '72px',
                  backgroundImage: `linear-gradient(to bottom,
                    rgba(0,0,0,1) 0%,
                    rgba(0,0,0,0.738) 19%,
                    rgba(0,0,0,0.541) 34%,
                    rgba(0,0,0,0.382) 47%,
                    rgba(0,0,0,0.278) 56.5%,
                    rgba(0,0,0,0.194) 65%,
                    rgba(0,0,0,0.126) 73%,
                    rgba(0,0,0,0.075) 80.2%,
                    rgba(0,0,0,0.042) 86.1%,
                    rgba(0,0,0,0.021) 91%,
                    rgba(0,0,0,0.008) 95.2%,
                    rgba(0,0,0,0.002) 98.2%,
                    rgba(0,0,0,0) 100%
                  )`,
                  backgroundSize: `100% ${isSmallScreen ? '48px' : '72px'}`,
                  backgroundRepeat: 'no-repeat',
                } : activeSection === 'explore' ? {
                  /* NavigationBar 是 floating 定位，explore 顶部 section 需要自己清净空。
                   * 老 ExploreHero 时代这个净空在 ExploreHero 内部（80/96px）；
                   * Hero 下沉到 MasonryGrid 后，净空上移到这一层，值保持不变。 */
                  paddingTop: isSmallScreen ? '80px' : '96px',
                } : undefined}
              >
                {/* Explore top-level Tab (关注/发现/火花) — IA-v2 §4.1
                 * Switching to 关注 or 发现 triggers the same auto-scroll
                 * behaviour as returning from Spark, so the tabs always land
                 * at the Header CTA vertical centre.                        */}
                {/* SegmentedControl now lives in the Header (both mobile + desktop).
                    Anchor for scroll-to-tabs kept here as a zero-height marker.   */}
                {activeSection === 'explore' && <div data-explore-tabs style={{ height: 0 }} />}

                {activeSection === 'explore' && exploreTab === 'follow' && exploreFilteredItems.length === 0 ? (
                  /* "关注" empty state — no follow data yet.
                   * min-h-screen guarantees enough scroll headroom so the
                   * auto-scroll can position the tabs at y=14 (aligned with
                   * Header CTA). Without this, the short empty state clamps
                   * scrollHeight below the required target and the tabs stay
                   * stuck at their natural position. */
                  <div className="min-h-screen flex flex-col items-center justify-center text-center py-16">
                    <p className="text-label text-lg font-medium mb-2">No following yet</p>
                    <p className="text-label-secondary text-sm max-w-sm">
                      Follow creators you like, and their work will appear here.
                    </p>
                  </div>
                ) : (
                  <>
                  {/* ── Mini Upgrade Hero — mobile Explore only ── */}
                  {isSmallScreen && activeSection === 'explore' && (
                    <div style={{ padding: '0 16px 12px' }}>
                      <button
                        onClick={() => setActiveSection('subscription')}
                        className="w-full flex items-center gap-3 rounded-2xl cursor-pointer"
                        style={{
                          height: '60px',
                          padding: '0 16px',
                          background: 'linear-gradient(135deg, rgba(99,102,241,0.12) 0%, rgba(139,92,246,0.12) 100%)',
                          border: '1px solid rgba(99,102,241,0.22)',
                          backdropFilter: 'blur(12px)',
                          WebkitBackdropFilter: 'blur(12px)',
                        }}
                      >
                        <div
                          className="flex items-center justify-center flex-shrink-0 rounded-full"
                          style={{ width: '32px', height: '32px', background: 'rgba(99,102,241,0.2)' }}
                        >
                          <ArrowLineUp size={16} weight="bold" style={{ color: '#818cf8' }} />
                        </div>
                        <div style={{ flex: 1, textAlign: 'left' }}>
                          <div className="text-label" style={{ fontSize: '14px', fontWeight: 600 }}>Upgrade Plan</div>
                          <div className="text-label-secondary" style={{ fontSize: '12px', marginTop: '1px' }}>Unlock unlimited AI generation</div>
                        </div>
                        <span className="text-label-quaternary" style={{ fontSize: '18px', flexShrink: 0 }}>›</span>
                      </button>
                    </div>
                  )}

                  <MasonryGrid
                    isSmallScreen={isSmallScreen}
                    filteredMediaItems={activeSection === 'explore' ? exploreFilteredItems : filteredMediaItems}
                    activeFilter={activeFilter}
                    setActiveFilter={setActiveFilter}
                    chips={chips}
                    title={channel?.label ?? 'Explore'}
                    overDarkBg={!!channel}
                    isMuted={isMuted}
                    likedItems={likedItems}
                    toggleLike={toggleLike}
                    savedItems={savedItems}
                    toggleSave={toggleSave}
                    onPlay={(item) => setLightboxItem(item)}
                    onChain={(item) => { setChainSource(item); setActiveSection('create'); }}
                    onCardHover={setGridPlayerItem}
                    cardRefs={cardRefs}
                    videoRefs={videoRefs}
                    audioRefs={audioRefs}
                    hoveredCard={hoveredCard}
                    setHoveredCard={setHoveredCard}
                    visibleCards={visibleCards}
                    onSearch={(q) => { setSearchQuery(q); setActiveSection('search'); }}
                    allItems={shuffledMediaItems}
                    hideSearch={isSmallScreen}
                  />
                  </>
                )}
              </div>
            </div>
            </>
          )}
        </main>

        {/* ── GridPlayer (Mini Player): shown on channel pages only, not explore / studio / lightbox ── */}
        {!lightboxItem && activeSection !== 'studio' && activeSection !== 'explore' && activeSection !== 'library' && activeSection !== 'create-music' && activeSection !== 'create' && activeSection !== 'search' && activeSection !== 'subscription' && !['wallet', 'settings', 'preferences', 'help', 'legal'].includes(activeSection) && (
          <Suspense fallback={null}>
            <GridPlayer
              isSmallScreen={isSmallScreen}
              sidebar={sidebar}
              item={gridPlayerItem}
              channel={channel}
              isPlaying={isPlaying}
              setIsPlaying={setIsPlaying}
              isMuted={isMuted}
              setIsMuted={setIsMuted}
              likedItems={likedItems}
              toggleLike={toggleLike}
              onSwitchToLightbox={switchToLightboxView}
              onPrev={prevGridItem ? () => setGridPlayerItem(prevGridItem) : null}
              onNext={nextGridItem ? () => setGridPlayerItem(nextGridItem) : null}
            />
          </Suspense>
        )}

        {/* ── Bottom Tab Bar (mobile only — 方案B) ─────────────────────────
         * Renders as a floating glass pill above the screen bottom edge.
         * Hidden on tablet/desktop where the sidebar handles navigation.
         * Hidden during Lightbox (full-screen immersive playback).
         * Hidden during Spark true-fullscreen mode.                       */}
        {isSmallScreen && !lightboxItem && !sparkFullscreen && (
          <BottomTabBar
            activeTab={activeBottomTab}
            onTabChange={handleBottomTab}
          />
        )}
    </div>
  );
}
