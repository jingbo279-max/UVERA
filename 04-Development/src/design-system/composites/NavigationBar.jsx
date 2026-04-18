import React, { useState, useEffect, useRef } from 'react';
import { SpeakerHigh, SpeakerSlash, Sun, Moon, CircleHalf, RocketLaunch, GlobeSimple } from '@phosphor-icons/react';

const LANGUAGES = [
  { value: 'en',    label: 'English' },
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
];

const UPGRADE_LABEL = { free: 'UPGRADE Plan', starter: 'Go Creator', creator: 'Go Studio', studio: 'Go Business' };

export default function Header({ sidebar, isSmallScreen, isMuted, setIsMuted, darkMode, setDarkMode, setActiveSection, onLogoClick, overDarkBg, subscriptionTier = 'free' }) {
  /* Search removed from header — now lives in MasonryGrid chips row */
  const [kebabMenuOpen, setKebabMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [language, setLanguage] = useState('en');

  /* ── CTA adaptive color ──
     Uses scroll position relative to the Hero section to determine
     if the CTA is over dark (Hero) or light (post-Hero content).
     The Hero is always dark (Spline 3D / gradient / video / image with dark overlays).
     Once scrolled past the Hero, the page background is light (in light mode). */
  const ctaRef = useRef(null);
  const [ctaOverDark, setCtaOverDark] = useState(overDarkBg ?? true);

  useEffect(() => {
    /* Find the scroll container (closest scrollable ancestor of the header) */
    const header = ctaRef.current?.closest('header');
    if (!header) return;
    const main = header.closest('[style*="position"]')?.parentElement;
    const scroller = main?.querySelector('.overflow-y-auto');
    if (!scroller) return;

    const check = () => {
      const hero = scroller.querySelector('section.group');
      if (!hero) {
        /* No Hero visible (e.g. lightbox/studio) — follow overDarkBg */
        setCtaOverDark(overDarkBg ?? false);
        return;
      }
      const heroBottom = hero.getBoundingClientRect().bottom;
      const headerBottom = header.getBoundingClientRect().bottom;
      /* Dark mode → always dark bg; light mode → dark only while over Hero */
      const dark = document.documentElement.classList.contains('dark');
      setCtaOverDark(dark || heroBottom > headerBottom);
    };

    scroller.addEventListener('scroll', check, { passive: true });
    check();
    return () => scroller.removeEventListener('scroll', check);
  }, [overDarkBg]);

  /* ── Dark-mode aware color tokens ── */
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  /* Over dark Hero → Prominent (white tint 28%, clearly visible on dark bg);
     Over light bg  → Clear (ultra-transparent, luminance-adaptive).
     The shared transition 0.5s on all glass variants makes this smooth. */
  const glassBtn = overDarkBg ? 'liquid-glass-prominent' : 'liquid-glass-clear';

  /* Button icon colors: over dark Hero → force white tints regardless of theme.
     Dropdown / input colors still follow isDark (they sit on their own glass bg). */
  const onDarkBg = overDarkBg || isDark;
  const btnIcon  = onDarkBg ? 'rgba(255,255,255,0.70)' : 'rgba(0,0,0,0.40)';
  /* CTA adapts to actual background luminance (sampled in real time) */
  const ctaColor = ctaOverDark ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.85)';

  /* Dropdown content — glass picks up Hero darkness in light mode,
     so icons / text must adapt to the visual background, not just the theme. */
  const dd = overDarkBg || isDark;
  const dc = {
    text:        dd ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.85)',
    textFaint:   dd ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.30)',
    chipBg:      dd ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
    activeBg:    dd ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
    hoverBg:     dd ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
    hoverBgSoft: dd ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
    radioBorder: dd ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)',
    radioDot:    dd ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.85)',
  };

  const c = {
    text:        isDark ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.85)',
    textMuted:   isDark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.55)',
    textSubtle:  isDark ? 'rgba(255,255,255,0.40)' : 'rgba(0,0,0,0.40)',
    textFaint:   isDark ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.30)',
    chipBg:      isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
    hoverBg:     isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
    activeBg:    isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)',
    dropBg:      isDark ? 'rgba(30,28,35,0.96)'    : 'rgba(255,255,255,0.96)',
    dropBorder:  isDark ? 'rgba(255,255,255,0.10)'  : 'rgba(0,0,0,0.08)',
    themeBg:     isDark ? 'rgba(30,28,35,0.85)'     : 'rgba(255,255,255,0.72)',
    pillBg:      isDark ? 'rgba(255,255,255,0.10)'  : 'rgba(255,255,255,0.28)',
    pillBorder:  isDark ? 'rgba(255,255,255,0.18)'  : 'rgba(255,255,255,0.55)',
    pillShadow:  isDark
      ? '0 8px 32px rgba(0,0,0,0.40), inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(0,0,0,0.18)'
      : '0 8px 32px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.70), inset 0 -1px 0 rgba(0,0,0,0.06)',
    radioBorder: isDark ? 'rgba(255,255,255,0.35)'  : 'rgba(0,0,0,0.35)',
    radioDot:    isDark ? 'rgba(255,255,255,0.85)'  : 'rgba(0,0,0,0.85)',
    hoverGlass:  isDark ? 'rgba(255,255,255,0.12)'  : 'rgba(255,255,255,0.28)',
  };



  // Close kebab menu on outside click
  useEffect(() => {
    if (!kebabMenuOpen) return;
    const handler = (e) => {
      if (!e.target.closest('.kebab-menu-area')) setKebabMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [kebabMenuOpen]);

  // Close language menu on outside click
  useEffect(() => {
    if (!langMenuOpen) return;
    const handler = (e) => {
      if (!e.target.closest('.lang-menu-area')) setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [langMenuOpen]);


  return (
    <header
      className="z-40 grid items-center"
      style={{
        height: '72px',
        flexShrink: 0,
        paddingRight: isSmallScreen ? '12px' : '24px',
        gridTemplateColumns: '1fr auto 1fr',
        backgroundColor: 'transparent',
        pointerEvents: 'none',
        overflow: 'visible',
      }}
    >
      {/* Left: Logo — pointer-events: none on container (which spans the 1fr
       * grid track), pointer-events: auto only on the button itself. This
       * prevents the left column from swallowing clicks meant for overlaid
       * elements below (e.g. Explore SegmentedControl when scrolled up).    */}
      <div className="relative z-10 flex items-center" style={{ pointerEvents: 'none', paddingLeft: '24px' }}>
        <button
          onClick={() => onLogoClick ? onLogoClick() : setActiveSection?.('explore')}
          className="flex items-center gap-3 cursor-pointer"
          style={{ background: 'none', border: 'none', padding: 0, pointerEvents: 'auto' }}
        >
          <img
            src="/brand/uvera-logo.png"
            alt="UVERA"
            width="32"
            height="32"
            className="flex-shrink-0 rounded-full"
            style={{ display: 'block', width: '32px', height: '32px' }}
          />
        </button>
      </div>


      {/* Right: Upgrade → Language → Theme → Mute (matches Figma Header/Controls) */}
      <div
        className="justify-self-end flex items-center"
        style={{ pointerEvents: 'auto', alignSelf: 'center', position: 'relative', zIndex: 20, gridColumn: '3', gap: '8px' }}
      >
        {/* ── Upgrade CTA ────────────────────────────────────────────── */}
        {UPGRADE_LABEL[subscriptionTier] && (
          <button
            ref={ctaRef}
            onClick={() => setActiveSection?.('subscription')}
            className={`flex items-center cursor-pointer ${glassBtn} rounded-full transition-all duration-300 upgrade-glow`}
            style={{ height: '32px', padding: '0 14px', gap: '6px', border: 'none' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = c.hoverGlass; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
          >
            <RocketLaunch size={16} weight="fill" style={{ color: ctaColor }} />
            <span style={{ fontSize: '13px', fontWeight: 600, color: ctaColor, whiteSpace: 'nowrap', letterSpacing: '0.02em' }}>
              {UPGRADE_LABEL[subscriptionTier]}
            </span>
          </button>
        )}

        {/* ── Language Toggle ─────────────────────────────────────────── */}
        <div className="lang-menu-area" style={{ position: 'relative' }}>
          <button
            onClick={() => setLangMenuOpen(o => !o)}
            className={`flex items-center justify-center cursor-pointer ${glassBtn} rounded-full transition-all duration-300`}
            style={{ width: '32px', height: '32px' }}
            title="Language"
            onMouseEnter={(e) => { e.currentTarget.style.background = c.hoverGlass; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
          >
            <GlobeSimple size={18} weight="regular" style={{ color: btnIcon }} />
          </button>
          {langMenuOpen && (
            <div
              className="liquid-glass"
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: '50%',
                transform: 'translateX(-50%)',
                borderRadius: '16px',
                padding: '6px',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                minWidth: '148px',
              }}
            >
              {LANGUAGES.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => { setLanguage(value); setLangMenuOpen(false); }}
                  className="flex items-center cursor-pointer"
                  style={{
                    height: '36px',
                    padding: '0 14px',
                    borderRadius: '10px',
                    backgroundColor: language === value ? dc.activeBg : 'transparent',
                    border: 'none',
                    transition: 'background-color 0.2s',
                    fontSize: '13px',
                    fontWeight: language === value ? 600 : 500,
                    color: language === value ? dc.text : dc.textFaint,
                    whiteSpace: 'nowrap',
                    textAlign: 'left',
                    width: '100%',
                  }}
                  onMouseEnter={(e) => { if (language !== value) e.currentTarget.style.backgroundColor = dc.hoverBg; }}
                  onMouseLeave={(e) => { if (language !== value) e.currentTarget.style.backgroundColor = 'transparent'; }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Theme Toggle ─────────────────────────────────────────────── */}
        <div className="kebab-menu-area" style={{ position: 'relative' }}>
          <button
            onClick={() => setKebabMenuOpen(o => !o)}
            className={`flex items-center justify-center cursor-pointer ${glassBtn} rounded-full transition-all duration-300`}
            style={{ width: '32px', height: '32px' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = c.hoverGlass; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
          >
            {darkMode === true  ? <Moon       size={18} weight="fill" style={{ color: btnIcon }} />
           : darkMode === false ? <Sun        size={18} weight="fill" style={{ color: btnIcon }} />
           :                      <CircleHalf size={18} weight="fill" style={{ color: btnIcon }} />}
          </button>
          {kebabMenuOpen && (
            <div className="liquid-glass" style={{ position: 'absolute', top: 'calc(100% + 4px)', right: '0', borderRadius: '9999px', padding: '5px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {[
                { value: 'system', Icon: CircleHalf, label: 'System Default' },
                { value: false,    Icon: Sun,     label: 'Light Mode' },
                { value: true,     Icon: Moon,    label: 'Dark Mode' },
              ].map(({ value, Icon, label }) => (
                <button
                  key={label}
                  onClick={() => { setDarkMode(value); setKebabMenuOpen(false); }}
                  className="flex items-center justify-center cursor-pointer"
                  style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: darkMode === value ? dc.activeBg : 'transparent', border: 'none', transition: 'background-color 0.2s' }}
                  onMouseEnter={(e) => { if (darkMode !== value) e.currentTarget.style.backgroundColor = dc.hoverBg; }}
                  onMouseLeave={(e) => { if (darkMode !== value) e.currentTarget.style.backgroundColor = 'transparent'; }}
                  title={label}
                >
                  <Icon size={16} weight={Icon === CircleHalf ? 'fill' : 'regular'} style={{ color: darkMode === value ? dc.text : dc.textFaint }} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Mute ─────────────────────────────────────────────────────── */}
        <button
          onClick={() => setIsMuted(!isMuted)}
          className={`flex items-center justify-center cursor-pointer ${glassBtn} rounded-full transition-all duration-300`}
          style={{ width: '32px', height: '32px' }}
          title={isMuted ? 'Unmute' : 'Mute'}
          onMouseEnter={(e) => { e.currentTarget.style.background = c.hoverGlass; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}
        >
          {isMuted
            ? <SpeakerSlash size={18} weight="regular" style={{ color: btnIcon }} />
            : <SpeakerHigh  size={18} weight="regular" style={{ color: btnIcon }} />}
        </button>
      </div>
    </header>
  );
}
