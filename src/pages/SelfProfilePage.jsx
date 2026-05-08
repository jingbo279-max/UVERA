import React, { useState, useEffect } from 'react';
import { supabase } from '../api/supabaseClient';
import { UserCircle, Wallet, GearSix, SignOut, GridFour, Heart, UserSwitch } from '@phosphor-icons/react';
import MasonryGrid from '../components/MasonryGrid';
import { formatCompactNumber } from '../utils/formatNumber';
import { pickAndUploadProfilePicture, PROFILE_PICTURE_KEY } from './profile/uploadProfilePicture';

/* ─────────────────────────────────────────────────────────── */
/*  SelfProfilePage — 自己的个人主页 (route: /profile)          */
/*                                                            */
/*  原 MobileProfilePage 重命名 (2026-05-08 Leon)。命名对仗：  */
/*    SelfProfilePage  /profile     看自己（含 Edit / Wallet  */
/*                                  / Settings / SignOut /    */
/*                                  Liked tab）               */
/*    UserProfilePage  /u/:userId   看别人（无私域操作；含    */
/*                                  Back / Follow）           */
/*  Desktop + Mobile 共用此组件（按 isSmallScreen 切 mobile-  */
/*  only 行为，如 px-4 / safe-area padding）。                 */
/* ─────────────────────────────────────────────────────────── */
export default function SelfProfilePage({
  isSmallScreen,
  setActiveSection,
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
  visibleCards
}) {
  const [username, setUsername] = useState('Creator');
  const [email, setEmail]       = useState('');
  const [profileTab, setProfileTab] = useState('works'); // 'works' | 'liked'
  const [stats, setStats] = useState({ works: 0, followers: 0, following: 0 });
  const [userWorks, setUserWorks] = useState([]);
  const [userRecasts, setUserRecasts] = useState([]);
  const [profilePictureUrl, setProfilePictureUrl] = useState('');
  const [uploadingPicture, setUploadingPicture] = useState(false);

  /* Load user info and stats */
  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      const u = data?.user;
      if (u) {
        setUsername(u.user_metadata?.username || u.email?.split('@')[0] || 'Creator');
        setEmail(u.email || '');
        // Supabase-side property is `avatar_url` (auto-filled by OAuth providers);
        // product-side calls it "profile picture". Prefer our own key, fall back to
        // the Supabase default so OAuth users see their existing picture immediately.
        setProfilePictureUrl(u.user_metadata?.[PROFILE_PICTURE_KEY] || u.user_metadata?.avatar_url || '');

        const following = u.user_metadata?.following || 0;
        const followers = u.user_metadata?.followers || 0;

        let fetchedWorks = [];
        try {
          const { data: worksData } = await supabase
            .from('recommended_content')
            .select('*')
            .eq('artist', u.id)
            .order('createdAt', { ascending: false });

          if (worksData) {
            fetchedWorks = worksData.filter(w => !(w.tags || []).includes('#Recast'));
            const fetchedRecasts = worksData.filter(w => (w.tags || []).includes('#Recast'));
            setUserRecasts(fetchedRecasts);
          }
        } catch (err) {
          console.error('Failed to fetch user works:', err);
        }

        setUserWorks(fetchedWorks);
        setStats({ works: fetchedWorks.length, followers, following });
      }
    });
  }, []);

  const likedMediaItems = React.useMemo(() => {
    if (!allItems) return [];
    return allItems.filter(item => likedItems?.has(item.id));
  }, [allItems, likedItems]);

  const activeItems = profileTab === 'works' ? userWorks : profileTab === 'liked' ? likedMediaItems : userRecasts;

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      window.location.reload();
    } catch (error) {
      console.error(error);
    }
  };

  const handleChangeProfilePicture = async () => {
    if (uploadingPicture) return;
    setUploadingPicture(true);
    try {
      const url = await pickAndUploadProfilePicture();
      if (url) setProfilePictureUrl(url);
    } catch (err) {
      console.error('Failed to update profile picture:', err);
      alert(err?.message || 'Failed to update profile picture');
    } finally {
      setUploadingPicture(false);
    }
  };

  return (
    /* 2026-05-08 Leon — desktop 主内容区 padding 与 Discover MasonryGrid /
     * Library / UserProfilePage 统一：pl 92 / pr 56。Mobile 各 children 保留
     * px-4 自身。 */
    <div
      className="relative w-full min-h-screen pb-[max(env(safe-area-inset-bottom,72px),72px)] flex flex-col pt-10"
      style={isSmallScreen ? undefined : { paddingLeft: '92px', paddingRight: '56px' }}
    >

      {/* Actions row — pinned to viewport top-right; padding 与 right-4 对称 (top-4 right-4 = 16px each) */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-1">
        <button
          onClick={() => setActiveSection('wallet')}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-background-secondary border border-background-tertiary text-label-secondary hover:text-label transition-colors cursor-pointer"
          aria-label="Wallet"
        >
          <Wallet size={20} />
        </button>
        <button
          onClick={() => setActiveSection('settings')}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-background-secondary border border-background-tertiary text-label-secondary hover:text-label transition-colors cursor-pointer"
          aria-label="Settings"
        >
          <GearSix size={20} />
        </button>
        <button
          onClick={handleLogout}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-colors cursor-pointer"
          aria-label="Sign Out"
        >
          <SignOut size={20} />
        </button>
      </div>

      {/* ── Header Area ── */}
      <div className={`flex flex-col items-center ${isSmallScreen ? 'px-4' : ''} pt-4 pb-6 border-b border-background-tertiary`}>

        {/* Profile Picture */}
        <button
          type="button"
          onClick={handleChangeProfilePicture}
          disabled={uploadingPicture}
          aria-label="Change profile picture"
          className="relative w-24 h-24 rounded-full mt-2 overflow-hidden shadow-[0_4px_16px_rgba(99,102,241,0.3)] border-2 border-background cursor-pointer hover:opacity-90 transition-opacity disabled:opacity-60"
        >
          {profilePictureUrl ? (
            <img src={profilePictureUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center">
              <UserCircle size={64} weight="fill" className="text-white opacity-95" />
            </div>
          )}
          {uploadingPicture && (
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
            </div>
          )}
        </button>

        {/* User Info */}
        <div className="mt-4 text-center">
          <h1 className="text-[20px] font-bold text-label leading-tight">{username}</h1>
          {email && <p className="text-sm text-label-secondary mt-0.5">{email}</p>}
        </div>

        {/* Stats Row — order: Works · Followers · Following (2026-05-08) */}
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
        </div>

        {/* Action Call */}
        <button 
          onClick={() => setActiveSection('settings')}
          className="mt-6 px-8 py-2.5 rounded-full border border-background-tertiary bg-background hover:bg-background-secondary text-[14px] font-medium text-label transition-colors w-full max-w-[200px]"
        >
          Edit Profile
        </button>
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
          <button 
            onClick={() => setProfileTab('liked')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-3.5 border-b-2 text-[14px] font-medium cursor-pointer transition-colors ${
              profileTab === 'liked' 
                ? 'border-accent text-label' 
                : 'border-transparent text-label-secondary hover:text-label-tertiary'
            }`}
          >
            <Heart size={18} weight={profileTab === 'liked' ? 'fill' : 'regular'} />
            Liked
          </button>
        </div>
      </div>

      {/* ── Content Grid ── */}
      <div className="flex-1 bg-background pt-4">
        {activeItems.length === 0 ? (
          <div className={`flex flex-col items-center justify-center h-48 text-center ${isSmallScreen ? 'px-4' : ''}`}>
            <p className="text-label text-base font-medium mb-1">
              {profileTab === 'works' ? 'No works yet' : profileTab === 'liked' ? 'No liked works' : 'No recasts'}
            </p>
            <p className="text-label-secondary text-sm">
              {profileTab === 'works' ? 'Capture some magic to see it here.' : profileTab === 'liked' ? 'Tap the heart on works to save them.' : 'Be the star of the story.'}
            </p>
          </div>
        ) : (
          <MasonryGrid
            isSmallScreen={isSmallScreen}
            filteredMediaItems={activeItems}
            activeFilter="#All"
            setActiveFilter={() => {}}
            chips={['#All']}
            title="" /* hidden title */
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
