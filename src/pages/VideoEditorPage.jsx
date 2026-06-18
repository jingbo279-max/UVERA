import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { CaretLeft, VideoCamera, MagicWand, Plus, Trash, ArrowsLeftRight, ArrowsSplit, CheckCircle, CircleNotch } from '@phosphor-icons/react';
import { generateVolcengineVideo, pollVolcengineVideoStatus, uploadUrlToCloudflareStream } from '../api/neoaiService';
import { supabase } from '../api/supabaseClient';
import { inferRecommendedContentAspectRatio } from '../utils/aspectRatio';

export default function VideoEditorPage({ isSmallScreen, onBack, userTier }) {
  const { t } = useTranslation('studio');
  const [draft, setDraft] = useState(null);
  
  const [activeTab, setActiveTab] = useState('element'); // 'element' | 'extend' | 'track'
  
  // Element Mod state
  // §2026-06-12 — 种子默认值 + 下方 prompt 模板均按界面语言出(t()):
  //   中文 UI 保持原中文,英文 UI 出英文译文。这些值会拼进发给 Seedance
  //   的 prompt,Leon 决策「prompt 跟随界面语言」。lazy init 取挂载时语言。
  const [elementAction, setElementAction] = useState('modify'); // 'add' | 'delete' | 'modify'
  const [elementTime, setElementTime] = useState(() => t('videoEditor.seeds.time'));
  const [elementSpace, setElementSpace] = useState(() => t('videoEditor.seeds.space'));
  const [elementTarget, setElementTarget] = useState(() => t('videoEditor.seeds.target'));
  const [elementDesc, setElementDesc] = useState(() => t('videoEditor.seeds.desc'));

  // Extend state
  const [extendDir, setExtendDir] = useState('backward'); // 'forward' | 'backward'
  const [extendDesc, setExtendDesc] = useState(() => t('videoEditor.seeds.extendDesc'));

  // Track Fill state
  const [trackPrompts, setTrackPrompts] = useState(() => [t('videoEditor.seeds.trackPrompt')]);
  const [trackVideos, setTrackVideos] = useState([]); // Up to 3 videos. The first is pre-filled from draft.
  // Wait, selecting multiple videos requires a library picker. For MVP, we'll let users paste a URL or just use the first video and mock the others if needed.

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [previewVideoUrl, setPreviewVideoUrl] = useState('');
  
  useEffect(() => {
    try {
      const dStr = localStorage.getItem('uvera_video_edit_draft');
      if (dStr) {
        const d = JSON.parse(dStr);
        setDraft(d);
        setTrackVideos([d.videoUrl]);
      } else {
        onBack();
      }
    } catch(e) { onBack(); }
  }, [onBack]);

  const handleSubmit = async () => {
    if (!draft) return;
    setIsGenerating(true);
    setRenderProgress(1); // Starting
    
    try {
      // §2026-06-12 — prompt 句式模板按界面语言出(promptTpl.*),与种子默认值
      //   同语言;发给 Seedance。中文 UI 原中文,英文 UI 英文。
      let finalPrompt = '';
      if (activeTab === 'element') {
        if (elementAction === 'add') finalPrompt = t('videoEditor.promptTpl.add', { time: elementTime, space: elementSpace, desc: elementDesc });
        else if (elementAction === 'delete') finalPrompt = t('videoEditor.promptTpl.delete', { target: elementTarget });
        else finalPrompt = t('videoEditor.promptTpl.modify', { target: elementTarget, desc: elementDesc });
      } else if (activeTab === 'extend') {
        finalPrompt = extendDir === 'forward'
          ? t('videoEditor.promptTpl.extendForward', { desc: extendDesc })
          : t('videoEditor.promptTpl.extendBackward', { desc: extendDesc });
      } else if (activeTab === 'track') {
        // Build track prompt — base + per-extra-video join clause (n = 2,3)
        let tp = t('videoEditor.promptTpl.trackBase');
        if (trackVideos.length > 1 && trackPrompts[0]) tp += t('videoEditor.promptTpl.trackJoin', { prompt: trackPrompts[0], n: 2 });
        if (trackVideos.length > 2 && trackPrompts[1]) tp += t('videoEditor.promptTpl.trackJoin', { prompt: trackPrompts[1], n: 3 });
        finalPrompt = tp;
      }
      
      // §2026-05-15: model omitted → worker reads default from system_settings
      // (admin-rotatable). Was hardcoded 'ep-20260423195810-cx7nc' which is
      // now deprecated. Worker default is currently 'ep-20260507183959-d7mr2'
      // (Seedance 2.0 Fast).
      const payload = {
        prompt: finalPrompt,
        videoUrl: draft.videoUrl, // Main video
        videoUrls: trackVideos, // Pass array if backend supports Seedance 2.0 multi-video
        duration: 5,
        ratio: '16:9',
        resolution: '720p',
      };
      
      setRenderProgress(2); // Submitting to Volcengine
      const taskId = await generateVolcengineVideo(payload);
      
      setRenderProgress(3); // Rendering
      let isDone = false;
      let outVideoUrl = '';
      const startTime = Date.now();
      while(!isDone) {
         if (Date.now() - startTime > 30 * 60 * 1000) throw new Error(t('videoEditor.errorTimeout'));
         await new Promise(r => setTimeout(r, 6000));
         const status = await pollVolcengineVideoStatus(taskId);
         if (status.status === 'succeeded') { isDone = true; outVideoUrl = status.videoUrl; }
         else if (status.status === 'failed') throw new Error(status.errorMessage || t('videoEditor.errorFailed'));
      }
      
      setPreviewVideoUrl(outVideoUrl);
      setRenderProgress(3.5); // CDN

      // §2026-05-15 P0.b: pass taskId for file_size_bytes capture in generation_logs
      const permanentVideoUrl = await uploadUrlToCloudflareStream(outVideoUrl, { taskId });
      
      // Save to recommended_content
      const { data: authData } = await supabase.auth.getSession();
      if (authData?.session) {
         const insertRow = {
           artist: authData.session.user.id,
           title: `[Edited] ${draft.title || 'Video'}`,
           video: permanentVideoUrl,
           cover: draft.coverUrl,
           media_kind: 'Video',
           published: false,
           tags: ['#Edited']
         };
         insertRow.aspect_ratio = await inferRecommendedContentAspectRatio(insertRow);
         await supabase.from('recommended_content').insert([insertRow]);
      }
      
      setRenderProgress(4);
    } catch(err) {
      console.error(err);
      alert(t('videoEditor.editFailed', { message: err.message }));
      setIsGenerating(false);
      setRenderProgress(0);
    }
  };

  if (!draft) return null;

  return (
    <div className="w-full h-full overflow-y-auto bg-background text-label pb-20">
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur-md border-b border-background-tertiary px-4 py-4 flex items-center gap-3">
        <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-background-secondary transition">
          <CaretLeft size={22} weight="bold" />
        </button>
        <h1 className="text-lg font-bold">{t('videoEditor.title')}</h1>
      </div>
      
      <div className="max-w-4xl mx-auto p-4 md:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Left Col: Original Video & Tabs */}
        <div className="space-y-6">
          <div className="aspect-video bg-black rounded-xl overflow-hidden border border-background-tertiary shadow-lg relative">
             <video src={draft.videoUrl} poster={draft.coverUrl} controls className="w-full h-full object-contain" />
             <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md px-2 py-1 rounded text-[10px] text-white font-medium">{t('videoEditor.sourceVideo')}</div>
          </div>
          
          <div className="flex bg-background-secondary rounded-lg p-1 gap-1">
             <button onClick={() => setActiveTab('element')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${activeTab === 'element' ? 'bg-background shadow text-accent' : 'text-label-secondary'}`}>{t('videoEditor.tabs.element')}</button>
             <button onClick={() => setActiveTab('extend')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${activeTab === 'extend' ? 'bg-background shadow text-accent' : 'text-label-secondary'}`}>{t('videoEditor.tabs.extend')}</button>
             <button onClick={() => setActiveTab('track')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${activeTab === 'track' ? 'bg-background shadow text-accent' : 'text-label-secondary'}`}>{t('videoEditor.tabs.track')}</button>
          </div>
          
          <div className="bg-white border border-background-tertiary rounded-xl p-5 shadow-sm space-y-4">
             {activeTab === 'element' && (
               <>
                 <div className="flex gap-2 mb-4">
                   {['add', 'delete', 'modify'].map(a => (
                     <button key={a} onClick={() => setElementAction(a)} className={`flex-1 py-2 text-sm rounded-lg border ${elementAction === a ? 'border-accent bg-accent/10 text-accent font-medium' : 'border-background-tertiary text-label-secondary'}`}>
                       {a === 'add' ? t('videoEditor.element.add') : a === 'delete' ? t('videoEditor.element.delete') : t('videoEditor.element.modify')}
                     </button>
                   ))}
                 </div>
                 
                 {elementAction === 'add' && (
                   <div className="space-y-3">
                     <input value={elementTime} onChange={e=>setElementTime(e.target.value)} placeholder={t('videoEditor.element.timePlaceholder')} className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-lg text-sm" />
                     <input value={elementSpace} onChange={e=>setElementSpace(e.target.value)} placeholder={t('videoEditor.element.spacePlaceholder')} className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-lg text-sm" />
                     <textarea value={elementDesc} onChange={e=>setElementDesc(e.target.value)} placeholder={t('videoEditor.element.descPlaceholder')} className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-lg text-sm h-24 resize-none" />
                   </div>
                 )}
                 {elementAction === 'delete' && (
                   <div className="space-y-3">
                     <input value={elementTarget} onChange={e=>setElementTarget(e.target.value)} placeholder={t('videoEditor.element.deleteTargetPlaceholder')} className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-lg text-sm" />
                   </div>
                 )}
                 {elementAction === 'modify' && (
                   <div className="space-y-3">
                     <input value={elementTarget} onChange={e=>setElementTarget(e.target.value)} placeholder={t('videoEditor.element.modifyTargetPlaceholder')} className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-lg text-sm" />
                     <textarea value={elementDesc} onChange={e=>setElementDesc(e.target.value)} placeholder={t('videoEditor.element.modifyDescPlaceholder')} className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-lg text-sm h-24 resize-none" />
                   </div>
                 )}
               </>
             )}
             
             {activeTab === 'extend' && (
               <>
                 <div className="flex gap-2 mb-4">
                   <button onClick={() => setExtendDir('forward')} className={`flex-1 py-2 text-sm rounded-lg border ${extendDir === 'forward' ? 'border-accent bg-accent/10 text-accent font-medium' : 'border-background-tertiary text-label-secondary'}`}>{t('videoEditor.extend.forward')}</button>
                   <button onClick={() => setExtendDir('backward')} className={`flex-1 py-2 text-sm rounded-lg border ${extendDir === 'backward' ? 'border-accent bg-accent/10 text-accent font-medium' : 'border-background-tertiary text-label-secondary'}`}>{t('videoEditor.extend.backward')}</button>
                 </div>
                 <textarea value={extendDesc} onChange={e=>setExtendDesc(e.target.value)} placeholder={t('videoEditor.extend.descPlaceholder')} className="w-full px-3 py-2 bg-background border border-background-tertiary rounded-lg text-sm h-24 resize-none" />
               </>
             )}
             
             {activeTab === 'track' && (
               <div className="space-y-4">
                 <p className="text-xs text-label-secondary">{t('videoEditor.track.hint')}</p>
                 <div className="p-3 border border-background-tertiary rounded-lg bg-background flex flex-col gap-2 text-sm">
                   <div className="font-medium text-accent">{t('videoEditor.track.video1', { title: draft.title })}</div>
                   <input value={trackPrompts[0]} onChange={e => { const a = [...trackPrompts]; a[0] = e.target.value; setTrackPrompts(a); }} placeholder={t('videoEditor.track.transitionPlaceholder', { n: 1 })} className="w-full px-3 py-2 border border-background-secondary rounded-md" />
                   <div className="font-medium text-blue-500">{t('videoEditor.track.videoN', { n: 2 })}</div>
                   <input placeholder="https://..." onChange={e => { const a = [...trackVideos]; a[1] = e.target.value; setTrackVideos(a); }} className="w-full px-3 py-2 border border-background-secondary rounded-md" />
                   <input value={trackPrompts[1] || ''} onChange={e => { const a = [...trackPrompts]; a[1] = e.target.value; setTrackPrompts(a); }} placeholder={t('videoEditor.track.transitionPlaceholder', { n: 2 })} className="w-full px-3 py-2 border border-background-secondary rounded-md" />
                   <div className="font-medium text-purple-500">{t('videoEditor.track.videoN', { n: 3 })}</div>
                   <input placeholder="https://..." onChange={e => { const a = [...trackVideos]; a[2] = e.target.value; setTrackVideos(a); }} className="w-full px-3 py-2 border border-background-secondary rounded-md" />
                 </div>
               </div>
             )}
          </div>
          
          <button 
             onClick={handleSubmit} 
             disabled={isGenerating}
             className="w-full py-3.5 bg-label text-background rounded-xl font-medium flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition"
          >
             {isGenerating ? <CircleNotch size={18} className="animate-spin" /> : <MagicWand size={18} />}
             {isGenerating ? t('videoEditor.submitting') : t('videoEditor.submit')}
          </button>
        </div>
        
        {/* Right Col: Output / Status */}
        <div className="space-y-6">
          {renderProgress > 0 && (
             <div className="bg-white border border-background-secondary rounded-xl p-6 shadow-sm">
               <h3 className="font-bold mb-4">{t('videoEditor.pipeline.title')}</h3>
               <div className="space-y-4">
                 <div className={`flex items-start gap-3 ${renderProgress >= 1 ? 'opacity-100' : 'opacity-30'}`}>
                   {renderProgress > 1 ? <CheckCircle size={20} weight="fill" className="text-green-500" /> : <CircleNotch size={20} className="text-accent animate-spin" />}
                   <div className="text-sm font-medium">{t('videoEditor.pipeline.step1')}</div>
                 </div>
                 <div className={`flex items-start gap-3 ${renderProgress >= 2 ? 'opacity-100' : 'opacity-30'}`}>
                   {renderProgress > 2 ? <CheckCircle size={20} weight="fill" className="text-green-500" /> : renderProgress === 2 ? <CircleNotch size={20} className="text-accent animate-spin" /> : <div className="w-5 h-5 border-2 rounded-full border-background-tertiary" />}
                   <div className="text-sm font-medium">{t('videoEditor.pipeline.step2')}</div>
                 </div>
                 <div className={`flex items-start gap-3 ${renderProgress >= 3 ? 'opacity-100' : 'opacity-30'}`}>
                   {renderProgress > 3 ? <CheckCircle size={20} weight="fill" className="text-green-500" /> : renderProgress === 3 ? <CircleNotch size={20} className="text-accent animate-spin" /> : <div className="w-5 h-5 border-2 rounded-full border-background-tertiary" />}
                   <div className="text-sm font-medium">{t('videoEditor.pipeline.step3')}</div>
                 </div>
                 <div className={`flex items-start gap-3 ${renderProgress >= 3.5 ? 'opacity-100' : 'opacity-30'}`}>
                   {renderProgress >= 4 ? <CheckCircle size={20} weight="fill" className="text-green-500" /> : renderProgress === 3.5 ? <CircleNotch size={20} className="text-accent animate-spin" /> : <div className="w-5 h-5 border-2 rounded-full border-background-tertiary" />}
                   <div className="text-sm font-medium">{t('videoEditor.pipeline.step4')}</div>
                 </div>
               </div>
               
               {renderProgress === 4 && previewVideoUrl && (
                 <div className="mt-6 pt-6 border-t border-background-tertiary animate-fade-in">
                   <h3 className="font-bold mb-3 text-green-600 flex items-center gap-2"><CheckCircle size={20} weight="fill" /> {t('videoEditor.pipeline.done')}</h3>
                   <div className="aspect-video bg-black rounded-xl overflow-hidden shadow-lg border border-background-tertiary">
                     <video src={previewVideoUrl} controls autoPlay className="w-full h-full object-contain" />
                   </div>
                 </div>
               )}
             </div>
          )}
        </div>
      </div>
    </div>
  );
}
