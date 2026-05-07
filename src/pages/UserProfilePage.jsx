import React, { useState, useEffect } from 'react';
import { supabase } from '../api/supabaseClient';
import { ArrowLeft, UserCircle, GridFour, UserSwitch, CircleNotch } from '@phosphor-icons/react';
import MasonryGrid from '../components/MasonryGrid';
import { formatCompactNumber } from '../utils/formatNumber';

/* ─────────────────────────────────────────────────────────── */
/*  UserProfilePage — 看别人的主页（route: /u/:userId）         */
/*                                                            */
/*  与 MobileProfilePage 的区别：                              */
/*   - 无 Edit Profile / Wallet / Settings / SignOut          */
/*   - 无 Liked tab（用户私域偏好不公开）                       */
/*   - 不展示 characters / Avatars 库（§1 红线 — 私有 Avatar    */
/*     只能 owner 调用，看别人不能看其分身库）                   */
/*   - 加 Back 按钮 + Follow 按钮（已接 follows 表）            */
/* ─────────────────────────────────────────────────────────── */
export default function UserProfilePage({
  userId,
  isSmallScreen,
  onBack,
  allItems,
  isMuted,
  likedItems,
  toggleLike,
  savedItems,
  toggleSave,
  onPlay,
  onChain,
  onCardHover,
  cardRefs,
  videoRefs,
  audioRefs,
  hoveredCard,
  setHoveredCard,
  visibleCards,
  followingUsers,   // Set<string> — 当前登录用户已关注的 userIds
  toggleFollow,     // (userId: string) => Promise<void>
}) {
  const [profile, setProfile] = useState(null);
  const [profileTab, setProfileTab] = useState('works'); // 'works' | 'recasts'
  const [stats, setStats] = useState({ works: 0, followers: 0, following: 0, likes: 0 });
  const [userWorks, setUserWorks] = useState([]);
  const [userRecasts, setUserRecasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [followBusy, setFollowBusy] = useState(false);

  /* Resolve current logged-in user (to suppress Follow on own profile) */
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setCurrentUserId(data?.user?.id || null);
    });
  }, []);

  /* Load profile + works + follower/following counts */
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const [profileRes, worksRes, followersRes, followingRes] = await Promise.all([
          supabase.from('profiles').select('id, username, avatar_url, bio').eq('id', userId).maybeSingle(),
          supabase.from('recommended_content').select('*').eq('artist', userId).order('createdAt', { ascending: false }),
          supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', userId),
          supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', userId),
        ]);

        if (cancelled) return;

        if (profileRes.error) throw profileRes.error;

        const works = worksRes.data || [];
        const fetchedWorks = works.filter(w => !(w.tags || []).includes('#Recast'));
        const fetchedRecasts = works.filter(w => (w.tags || []).includes('#Recast'));
        const totalLikes = works.reduce((sum, w) => sum + (w.likes_count || 0), 0);

        setProfile(profileRes.data);
        setUserWorks(fetchedWorks);
        setUserRecasts(fetchedRecasts);
        setStats({
          works: fetchedWorks.length,
          followers: followersRes.count || 0,
          following: followingRes.count || 0,
          likes: totalLikes,
        });
      } catch (e) {
        if (!cancelled) setError(e?.message || 'Failed to load profile');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [userId]);

  const isOwnProfile = currentUserId && currentUserId === userId;
  const isFollowing = followingUsers?.has?.(userId) || false;

  const handleToggleFollow = async () => {
    if (!toggleFollow || followBusy || isOwnProfile) return;
    setFollowBusy(true);
    try {
      await toggleFollow(userId);
      // Optimistic counter bump (server-side count refresh on next mount)
      setStats(s => ({ ...s, followers: s.followers + (isFollowing ? -1 : 1) }));
    } catch (err) {
      console.error('Follow toggle failed:', err);
      alert(err?.message || 'Follow failed');
    } finally {
      setFollowBusy(false);
    }
  };

  const activeItems = profileTab === 'works' ? userWorks : userRecasts;

  /* ── Loading ───────────────────────────────────────────── */
  if (loading) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center pt-20">
        <CircleNotch size={28} className="animate-spin text-accent" />
      </div>
    );
  }

  /* ── User not found / error ────────────────────────────── */
  if (error || !profile) {
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center pt-20 px-4 text-center">
        <div className="w-20 h-20 rounded-full bg-background-secondary flex items-center justify-center mb-4">
          <UserCircle size={48} className="text-label-tertiary" />
        </div>
        <h2 className="text-lg font-medium text-label mb-1">User not found</h2>
        <p className="text-sm text-label-secondary mb-6 max-w-xs">
          {error || 'This profile is unavailable or has been removed.'}
        </p>
        {onBack && (
          <button
            onClick={onBack}
            className="px-5 py-2.5 rounded-full border border-background-tertiary bg-background hover:bg-background-secondary text-[14px] font-medium text-label transition-colors"
          >
            Back
          </button>
        )}
      </div>
    );
  }

  const displayName = profile.username || 'Creator';

  return (
    /* 2026-05-08 Leon — desktop 主内容区 padding 与 Discover MasonryGrid /
     * Library 统一：pl 92 / pr 56。Mobile 各 children 保留 px-4 自身。 */
    <div
      className="w-full min-h-screen pb-[max(env(safe-area-inset-bottom,72px),72px)] flex flex-col pt-10"
      style={isSmallScreen ? undefined : { paddingLeft: '92px', paddingRight: '56px' }}
    >

      {/* ── Header Area ── */}
      <div className={`flex flex-col items-center ${isSmallScreen ? 'px-4' : ''} pt-4 pb-6 border-b border-background-tertiary relative`}>

        {/* Back button (top left) */}
        {onBack && (
          <button
            onClick={onBack}
            aria-label="Back"
            className="absolute top-2 left-4 w-10 h-10 flex items-center justify-center rounded-full bg-background-secondary border border-background-tertiary text-label-secondary hover:text-label transition-colors cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
        )}

        {/* Profile Picture (read-only — viewing someone else's) */}
        <div className="relative w-24 h-24 rounded-full mt-2 overflow-hidden shadow-[0_4px_16px_rgba(99,102,241,0.3)] border-2 border-background">
          {profile.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={`Profile picture of ${displayName}`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center">
              <UserCircle size={64} weight="fill" className="text-white opacity-95" />
            </div>
          )}
        </div>

        {/* User Info */}
        <div className="mt-4 text-center max-w-md">
          <h1 className="text-[20px] font-bold text-label leading-tight">{displayName}</h1>
          {profile.bio && (
            <p className="text-sm text-label-secondary mt-1.5 leading-relaxed whitespace-pre-line">
              {profile.bio}
            </p>
          )}
        </div>

        {/* Stats Row */}
        <div className="flex items-center gap-6 mt-5 text-center">
          <div className="flex flex-col">
            <span className="text-[17px] font-bold text-label">{formatCompactNumber(stats.works)}</span>
            <span className="text-[11px] font-medium text-label-tertiary uppercase tracking-wider">Works</span>
          </div>
          <div className="w-px h-8 bg-background-tertiary" />
          <div className="flex flex-col">
            <span className="text-[17px] font-bold text-label">{formatCompactNumber(stats.followers)}</span>
            <span className="text-[11px] font-medium text-label-tertiary uppercase tracking-wider">Followers</span>
          </div>
          <div className="w-px h-8 bg-background-tertiary" />
          <div className="flex flex-col">
            <span className="text-[17px] font-bold text-label">{formatCompactNumber(stats.following)}</span>
            <span className="text-[11px] font-medium text-label-tertiary uppercase tracking-wider">Following</span>
          </div>
          <div className="w-px h-8 bg-background-tertiary" />
          <div className="flex flex-col">
            <span className="text-[17px] font-bold text-label">{formatCompactNumber(stats.likes)}</span>
            <span className="text-[11px] font-medium text-label-tertiary uppercase tracking-wider">Likes</span>
          </div>
        </div>

        {/* Follow / Following button (suppressed on own profile) */}
        {!isOwnProfile && (
          <button
            onClick={handleToggleFollow}
            disabled={followBusy}
            className={`mt-6 px-8 py-2.5 rounded-full text-[14px] font-medium transition-colors w-full max-w-[200px] disabled:opacity-60 ${
              isFollowing
                ? 'border border-background-tertiary bg-background hover:bg-background-secondary text-label'
                : 'bg-accent text-white hover:opacity-90'
            }`}
          >
            {followBusy ? '…' : isFollowing ? 'Following' : 'Follow'}
          </button>
        )}
      </div>

      {/* ── Tabs Segmented Control ── */}
      <div className="sticky top-[40px] z-[40] w-full bg-background/80 backdrop-blur-md border-b border-background-tertiary">
        <div className={`flex items-center ${isSmallScreen ? 'px-4' : ''}`}>
          <button
            onClick={() => setProfileTab('works')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-3.5 border-b-2 text-[14px] font-medium cursor-pointer transition-colors ${
              profileTab === 'works'
                ? 'border-accent text-label'
                : 'border-transparent text-label-secondary hover:text-label-tertiary'
            }`}
          >
            <GridFour size={18} weight={profileTab === 'works' ? 'fill' : 'regular'} />
            Works
          </button>
          <button
            onClick={() => setProfileTab('recasts')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-3.5 border-b-2 text-[14px] font-medium cursor-pointer transition-colors ${
              profileTab === 'recasts'
                ? 'border-accent text-label'
                : 'border-transparent text-label-secondary hover:text-label-tertiary'
            }`}
          >
            <UserSwitch size={18} weight={profileTab === 'recasts' ? 'fill' : 'regular'} />
            Recasts
          </button>
        </div>
      </div>

      {/* ── Content Grid ── */}
      <div className="flex-1 bg-background pt-4">
        {activeItems.length === 0 ? (
          <div className={`flex flex-col items-center justify-center h-48 text-center ${isSmallScreen ? 'px-4' : ''}`}>
            <p className="text-label text-base font-medium mb-1">
              {profileTab === 'works' ? 'No works yet' : 'No recasts'}
            </p>
            <p className="text-label-secondary text-sm">
              {profileTab === 'works' ? 'This creator hasn’t shared anything yet.' : 'No appearances in other stories.'}
            </p>
          </div>
        ) : (
          <MasonryGrid
            isSmallScreen={isSmallScreen}
            filteredMediaItems={activeItems}
            activeFilter="#All"
            setActiveFilter={() => {}}
            chips={['#All']}
            title=""
            overDarkBg={false}
            isMuted={isMuted}
            likedItems={likedItems}
            toggleLike={toggleLike}
            savedItems={savedItems}
            toggleSave={toggleSave}
            onPlay={onPlay}
            onChain={onChain}
            onCardHover={onCardHover}
            cardRefs={cardRefs}
            videoRefs={videoRefs}
            audioRefs={audioRefs}
            hoveredCard={hoveredCard}
            setHoveredCard={setHoveredCard}
            visibleCards={visibleCards}
            allItems={allItems}
            hideSearch={true}
          />
        )}
      </div>

    </div>
  );
}
