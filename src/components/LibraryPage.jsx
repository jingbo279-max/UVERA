import React, { useState } from 'react';
import { CardsThree, Smiley, FilmSlate, VideoCamera, PencilSimple } from '@phosphor-icons/react';
import SegmentedControl from '../design-system/composites/SegmentedControl';
import { getMainPaddingLeft } from '../hooks/useSidebarState';

/*
 * LibraryPage — IA-v2 §3.2
 *
 * Four inner tabs per spec (left → right):
 *   数字人 (Avatars)  — user's Digital Avatars (initial quota = 3)
 *   作品    (Works)   — works the user authored / produced
 *   出镜    (Appearances) — works where user's Avatar appears in others' videos
 *   草稿    (Drafts)  — in-progress Create sessions
 *
 * First-pass skeleton: each tab renders an "即将推出" placeholder.
 * Data wiring happens after backend/data schema stabilises.
 */
const TABS = [
  { value: 'avatars',     label: 'Avatars',     icon: Smiley       },
  { value: 'works',       label: 'Works',       icon: FilmSlate    },
  { value: 'appearances', label: 'Appearances', icon: VideoCamera  },
  { value: 'drafts',      label: 'Drafts',      icon: PencilSimple },
];

export default function LibraryPage({ sidebarMode, isSmallScreen }) {
  const [tab, setTab] = useState('works');
  const current = TABS.find((t) => t.value === tab) ?? TABS[0];
  const Icon = current.icon ?? CardsThree;

  return (
    <div className={`flex-1 min-h-0 overflow-y-auto overscroll-y-none ${getMainPaddingLeft(sidebarMode)} pt-20`}>
      <div className={`${isSmallScreen ? 'px-4' : 'px-8'} pt-8 pb-6 max-w-[1280px] mx-auto`}>
        {/* Page title */}
        <div className="mb-6">
          <h1 className="text-3xl font-semibold text-label">Library</h1>
          <p className="text-sm text-label-secondary mt-1">
            Manage your Avatars, Works, Appearances, and Drafts.
          </p>
        </div>

        {/* Inner tabs — SegmentedControl */}
        <div className="flex justify-center mb-10">
          <SegmentedControl
            segments={TABS}
            value={tab}
            onChange={setTab}
            className="w-[460px]"
          />
        </div>

        {/* Empty state placeholder */}
        <div className="min-h-[60vh] flex flex-col items-center justify-center text-center">
          <div className="w-20 h-20 rounded-full liquid-glass flex items-center justify-center mb-6">
            <Icon size={36} weight="regular" className="text-label-secondary" />
          </div>
          <p className="text-xl font-medium text-label mb-2">
            {current.label}
          </p>
          <p className="text-sm text-label-tertiary max-w-xs">
            Coming soon. Your {current.label} will show up here.
          </p>
        </div>
      </div>
    </div>
  );
}
