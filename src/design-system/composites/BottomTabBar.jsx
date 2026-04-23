import React from 'react';
import {
  StarFour,
  SquaresFour,
  CardsThree,
  MagicWand,
  UserCircle,
} from '@phosphor-icons/react';

/* ── Tab definitions (4 items) ───────────────────────────────────────────── */
const TAB_ITEMS = [
  { id: 'spark',   icon: StarFour,    label: 'Spark'   },
  { id: 'discover', icon: SquaresFour, label: 'Discover' },
  { id: 'library', icon: CardsThree,  label: 'Library' },
  { id: 'create',  icon: MagicWand,   label: 'Create'  },
];

/* Active color: indigo-600 (project brand), inactive: adaptive label color */
const ACTIVE_COLOR   = 'rgb(99, 102, 241)';
const ACTIVE_BG      = 'rgba(99, 102, 241, 0.13)';
const INACTIVE_COLOR = 'var(--color-label-secondary)';

/* ── BottomTabBar ─────────────────────────────────────────────────────────
 * Mobile-only floating bottom navigation (方案B).
 * Figma reference: node 51:6684 (Tab Bar – iPhone, 4 tabs + profile).
 *
 * Layout: two separate glass pills.
 *   Left  — flex-1: 4 equal nav tab buttons (icon-only, no labels)
 *   Right — 54×54: dedicated profile button
 *
 * Props:
 *   activeTab    — one of TAB_ITEMS ids or 'profile'
 *   onTabChange  — (id: string) => void
 * Touch targets: minHeight 50px — exceeds 44px HIG minimum.
 * Safe area: handled via paddingBottom inline style.
 * ─────────────────────────────────────────────────────────────────────── */
export default function BottomTabBar({ activeTab, onTabChange }) {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed left-0 right-0 z-[60] flex items-center gap-[10px] px-3 pt-[10px]"
      style={{ bottom: 0, paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)' }}
    >
      {/* ── Left pill: 4 nav tabs ─────────────────────────────────── */}
      <div className="flex-1 glass-nav-pill rounded-[30px] flex items-center p-[4px]">
        {TAB_ITEMS.map(({ id, icon: Icon, label }) => {
          const isActive = activeTab === id;

          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              className="flex-1 relative flex items-center justify-center rounded-full cursor-pointer select-none transition-opacity duration-150 active:opacity-70"
              style={{ minHeight: 50, padding: 6 }}
            >
              {/* Selection highlight pill */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-[2px] rounded-full pointer-events-none"
                  style={{ background: ACTIVE_BG }}
                />
              )}

              {/* Icon */}
              <span
                className="relative z-10 flex items-center justify-center transition-transform duration-200"
                style={{ transform: isActive ? 'scale(1.08)' : 'scale(1)' }}
              >
                <Icon
                  size={22}
                  weight={isActive ? 'fill' : 'regular'}
                  style={{ color: isActive ? ACTIVE_COLOR : INACTIVE_COLOR }}
                />
              </span>

            </button>
          );
        })}
      </div>

      {/* ── Right pill: profile button ────────────────────────────── */}
      <button
        type="button"
        onClick={() => onTabChange('profile')}
        aria-label="Profile"
        aria-current={activeTab === 'profile' ? 'page' : undefined}
        className="glass-nav-pill rounded-full flex items-center justify-center flex-shrink-0 cursor-pointer select-none transition-opacity duration-150 active:opacity-70"
        style={{ width: 58, height: 58 }}
      >
        <UserCircle
          size={24}
          weight={activeTab === 'profile' ? 'fill' : 'regular'}
          style={{ color: activeTab === 'profile' ? ACTIVE_COLOR : INACTIVE_COLOR }}
        />
      </button>
    </nav>
  );
}
