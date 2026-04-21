import React, { useState, useEffect } from 'react';
import { CardsThree, Smiley, FilmSlate, VideoCamera, PencilSimple, CircleNotch, Plus } from '@phosphor-icons/react';
import SegmentedControl from '../design-system/composites/SegmentedControl';
import { getMainPaddingLeft } from '../hooks/useSidebarState';
import { supabase } from '../api/supabaseClient';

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
  const [tab, setTab] = useState('avatars');
  const current = TABS.find((t) => t.value === tab) ?? TABS[0];
  const Icon = current.icon ?? CardsThree;

  // Avatars State
  const [avatars, setAvatars] = useState([]);
  const [isLoadingAvatars, setIsLoadingAvatars] = useState(false);

  useEffect(() => {
    if (tab !== 'avatars') return;
    
    async function fetchAvatars() {
      setIsLoadingAvatars(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        let query = supabase.from('characters').select('*').order('createdAt', { ascending: false });
        if (session) query = query.eq('user_id', session.user.id);
        
        const { data } = await query;
        setAvatars(data || []);
      } catch (err) {
        console.error('Error fetching avatars:', err);
      } finally {
        setIsLoadingAvatars(false);
      }
    }
    
    fetchAvatars();
  }, [tab]);

  // Works State
  const [works, setWorks] = useState([]);
  const [isLoadingWorks, setIsLoadingWorks] = useState(false);

  useEffect(() => {
    if (tab !== 'works') return;
    
    async function fetchWorks() {
      setIsLoadingWorks(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { setWorks([]); return; }
        
        // Use recommended_content where the artist equals the user's ID
        const { data, error } = await supabase
          .from('recommended_content')
          .select('*')
          .eq('artist', session.user.id)
          .order('createdAt', { ascending: false });
          
        if (error) throw error;
        setWorks(data || []);
      } catch (err) {
        console.error('Error fetching works:', err);
      } finally {
        setIsLoadingWorks(false);
      }
    }
    
    fetchWorks();
  }, [tab]);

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

        {/* Content Area */}
        {tab === 'avatars' ? (
          <div className="animate-fade-in">
            {isLoadingAvatars ? (
              <div className="min-h-[50vh] flex justify-center items-center">
                <CircleNotch size={32} className="animate-spin text-accent" />
              </div>
            ) : avatars.length === 0 ? (
              <div className="min-h-[50vh] flex flex-col items-center justify-center text-center">
                <div className="w-20 h-20 rounded-full liquid-glass flex items-center justify-center mb-6 text-label-secondary">
                  <Smiley size={36} weight="regular" />
                </div>
                <p className="text-xl font-medium text-label mb-2">尚无数字人形象</p>
                <p className="text-sm text-label-tertiary max-w-xs mb-6">
                  您需要先在创建故事中拍摄照片建立角色。
                </p>
                <button 
                  onClick={() => window.location.href='/story'}
                  className="px-6 py-2.5 bg-label text-background font-medium rounded-full text-sm hover:opacity-90 transition"
                >
                  去创建剧情与角色
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {avatars.map(char => {
                  let parsedFeatures = {};
                  try {
                    parsedFeatures = typeof char.identity_features === 'string' 
                      ? JSON.parse(char.identity_features) 
                      : char.identity_features || {};
                  } catch(e) {}
                  
                  const isGenerated = parsedFeatures.createdVia === 'generated_concept';

                  return (
                    <div key={char.id} className={`group relative aspect-[3/4] rounded-2xl overflow-hidden border ${isGenerated ? 'border-purple-500/30 bg-purple-900/10' : 'border-background-secondary bg-background-secondary'} shadow-sm hover:shadow-md transition-all`}>
                      <img src={char.photo_url} alt="Avatar" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-4">
                        <div className="flex justify-end">
                          {isGenerated ? (
                             <span className="px-2 py-1 bg-purple-500/80 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">
                               AI 生成 ({parsedFeatures.style || 'Concept'})
                             </span>
                          ) : (
                             <span className="px-2 py-1 bg-emerald-500/80 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">
                               上传底模
                             </span>
                          )}
                        </div>
                        <p className="text-white text-sm font-medium">#{char.id.substring(0, 5)}</p>
                      </div>
                    </div>
                  );
                })}
                
                <button 
                  onClick={() => window.location.href='/story'}
                  className="aspect-[3/4] rounded-2xl border-2 border-dashed border-background-tertiary flex flex-col items-center justify-center text-label-tertiary hover:text-accent hover:border-accent/50 hover:bg-accent/5 transition-all"
                >
                  <Plus size={24} className="mb-2" />
                  <span className="text-sm font-medium">新建形象</span>
                </button>
              </div>
            )}
          </div>
        ) : tab === 'works' ? (
          <div className="animate-fade-in">
            {isLoadingWorks ? (
              <div className="min-h-[50vh] flex justify-center items-center">
                <CircleNotch size={32} className="animate-spin text-accent" />
              </div>
            ) : works.length === 0 ? (
              <div className="min-h-[50vh] flex flex-col items-center justify-center text-center">
                <div className="w-20 h-20 rounded-full liquid-glass flex items-center justify-center mb-6 text-label-secondary">
                  <FilmSlate size={36} weight="regular" />
                </div>
                <p className="text-xl font-medium text-label mb-2">尚无视频作品</p>
                <p className="text-sm text-label-tertiary max-w-xs mb-6">
                  您还没有生成过视频故事。
                </p>
                <button 
                  onClick={() => window.location.href='/story'}
                  className="px-6 py-2.5 bg-label text-background font-medium rounded-full text-sm hover:opacity-90 transition"
                >
                  去生成一个好故事
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {works.map((work) => (
                  <div key={work.id} className="group relative aspect-video rounded-2xl overflow-hidden border border-background-secondary bg-background-secondary shadow-sm hover:shadow-md transition-all cursor-pointer">
                    {/* Preview video or cover */}
                    <img src={work.cover || `https://image.mux.com/${work.video}/thumbnail.jpg`} alt="Work thumbnail" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex flex-col justify-between p-4">
                      <div className="flex justify-end">
                        {work.published ? (
                          <span className="px-2 py-1 bg-blue-500/80 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">
                            已公开到广场
                          </span>
                        ) : (
                          <span className="px-2 py-1 bg-background-tertiary/80 backdrop-blur-md rounded text-[10px] font-bold text-white uppercase tracking-wider">
                            仅自己可见
                          </span>
                        )}
                      </div>
                      
                      <div>
                        <p className="text-white text-base font-bold line-clamp-1">{work.title}</p>
                        <p className="text-white/80 text-xs font-medium mt-0.5">#{work.id.substring(0, 5)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="min-h-[60vh] flex flex-col items-center justify-center text-center animate-fade-in">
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
        )}
      </div>
    </div>
  );
}
