import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, getUserProfile, updateCredits, handleShareCredits } from '../api/supabaseClient';
import { generateNeoAIScript, generateConceptDesign, generateVolcengineVideo, pollVolcengineVideoStatus, uploadUrlToCloudflareStream, uploadToSecureOSS, describeAsset, generateRandomIdeas, optimizePrompt } from '../api/neoaiService';
import InlineCharacterCreator from '../components/InlineCharacterCreator';
import { Sparkle, ArrowRight, ArrowLeft, Image as ImageIcon, FilmStrip, CircleNotch, CheckCircle, VideoCamera, CloudArrowUp, X, ArrowsClockwise, TreeStructure, UserSwitch, ArrowSquareOut, Plus, Cube, MonitorPlay, Clock, Coin, FilmSlate, MagicWand, DownloadSimple, Play, ListPlus, UserCirclePlus, PaintBrush } from '@phosphor-icons/react';
import { Stream } from '@cloudflare/stream-react';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';

import { STYLES } from '../data/styles';

const VIDEO_TYPES = [
  { id: 'trailer', name: 'Trailer (电影预告片)' },
  { id: 'vlog', name: 'Vlog (生活记录)' },
  { id: 'mv', name: 'MV (音乐录影带)' },
  { id: 'short-drama', name: 'Short Drama (短剧)' },
];

const getCaretCoordinates = (element, position) => {
  const div = document.createElement('div');
  const style = div.style;
  const computed = window.getComputedStyle(element);

  style.whiteSpace = 'pre-wrap';
  style.wordWrap = 'break-word';
  style.position = 'absolute';
  style.visibility = 'hidden';

  const properties = [
    'direction', 'boxSizing', 'width', 'height', 'overflowX', 'overflowY',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'borderStyle', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontSizeAdjust',
    'lineHeight', 'fontFamily', 'textAlign', 'textTransform', 'textIndent',
    'textDecoration', 'letterSpacing', 'wordSpacing', 'tabSize', 'MozTabSize'
  ];

  properties.forEach(prop => { style[prop] = computed[prop]; });

  div.textContent = element.value.substring(0, position);
  const span = document.createElement('span');
  span.textContent = element.value.substring(position) || '.';
  div.appendChild(span);
  document.body.appendChild(div);

  const coordinates = {
    top: span.offsetTop + parseInt(computed['borderTopWidth']),
    left: span.offsetLeft + parseInt(computed['borderLeftWidth']),
    height: parseInt(computed['lineHeight']) || 20
  };
  document.body.removeChild(div);
  return coordinates;
};

/* ── MOCK SCRIPT RESPONSE ── */
const MOCK_SCRIPT = {
  summary: "A solitary hacker in a neon-drenched metropolis uncovers a digital conspiracy that threatens the world.",
  shots: [
    { number: 1, duration: 3, action: "Wide shot of neon city skyline. Rain pouring.", camera: "Slow Pan Right" },
    { number: 2, duration: 4, action: "Close up of protagonist's eyes reflecting computer code.", camera: "Static, Shallow DOF" },
    { number: 3, duration: 5, action: "Protagonist walking through crowded cyberpunk alleyway.", camera: "Tracking Shot" }
  ]
};

/* ── STATIC CREATIVE PROMPTS (50 items) ── */
const STATIC_PROMPTS = [
  { emoji: '☕', text: '咖啡师在午后阳光下煮一杯特别的咖啡，最后抬头微笑' },
  { emoji: '🌊', text: '海边悬崖上，女孩张开双臂迎着海风，裙摆飞扬' },
  { emoji: '🍜', text: '深夜小吃摊，老板用铁锅翻炒，烟火气十足' },
  { emoji: '🌸', text: '樱花树下，少年捡起落花，轻轻放在女孩发间' },
  { emoji: '🏙️', text: '霓虹闪烁的城市街头，孤独的侦探点燃一根烟' },
  { emoji: '🎻', text: '空旷音乐厅里，小提琴手闭眼演奏，泪水滑落' },
  { emoji: '🚀', text: '宇航员第一次踏上未知星球，摘下头盔深呼吸' },
  { emoji: '🦊', text: '森林深处的小屋，女巫调制魔法药剂，窗外雪花飘落' },
  { emoji: '⚔️', text: '古代战场残阳如血，将军拔出满是缺口的长剑' },
  { emoji: '🎭', text: '剧院后台，舞者对着镜子最后一次整理红裙' },
  { emoji: '🌧️', text: '雨夜的巴士站，两个陌生人共撑一把破旧的伞' },
  { emoji: '🐉', text: '群山之间，巨大的西方巨龙在一声咆哮中振翅起飞' },
  { emoji: '🎸', text: '废弃工厂的地下室，地下乐队正在疯狂弹奏摇滚' },
  { emoji: '📸', text: '战地记者躲在沙袋后，按下快门记录爆炸的瞬间' },
  { emoji: '🐱', text: '阳光明媚的阳台上，一只橘猫伸个懒腰打翻了花盆' },
  { emoji: '❄️', text: '极光下的雪地里，爱斯基摩犬拉着雪橇狂奔' },
  { emoji: '🚂', text: '蒸汽火车喷吐着白烟，驶入魔法学院的站台' },
  { emoji: '🔬', text: '实验室里，科学家看着显微镜下发光的细胞露出微笑' },
  { emoji: '🏴‍☠️', text: '波涛汹涌的大海上，海盗船长挥舞弯刀大声下令' },
  { emoji: '🏮', text: '元宵节灯会上，小女孩提着兔子灯笼穿梭在人群中' },
  { emoji: '🤖', text: '赛博朋克都市的暗巷，机器人流下了一滴蓝色的眼泪' },
  { emoji: '🎪', text: '马戏团的帐篷里，小丑摘下面具露出了疲惫的脸' },
  { emoji: '🏹', text: '茂密的精灵森林，精灵弓箭手拉满弓弦瞄准暗影' },
  { emoji: '🛹', text: '落日余晖下的滑板公园，少年完成了一个完美的翻板' },
  { emoji: '🍷', text: '豪华游轮的晚宴上，名媛轻摇红酒杯眼神迷离' },
  { emoji: '🌋', text: '火山口边缘，探险家看着翻滚的岩浆擦去汗水' },
  { emoji: '🎹', text: '战火过后的废墟中，士兵用残破的钢琴弹起摇篮曲' },
  { emoji: '🧜‍♀️', text: '深海的珊瑚礁间，美人鱼在五彩斑斓的鱼群中穿梭' },
  { emoji: '🚁', text: '直升机盘旋在摩天大楼顶端，特工索降而下' },
  { emoji: '🌻', text: '一望无际的向日葵花海里，少女戴着草帽奔跑' },
  { emoji: '🥋', text: '道馆里，武术学徒挥汗如雨地练习着回旋踢' },
  { emoji: '🧛‍♂️', text: '月光下的古堡阳台，吸血鬼伯爵凝视着熟睡的村庄' },
  { emoji: '🛸', text: '麦田怪圈中央，农夫震惊地看着一束光从天而降' },
  { emoji: '🧗‍♀️', text: '陡峭的雪山岩壁上，攀岩者艰难地扣上安全扣' },
  { emoji: '🎨', text: '街头画师在蒙马特高地为一对恋人画下素描' },
  { emoji: '🦈', text: '深蓝的大海深处，潜水员与庞大的大白鲨擦肩而过' },
  { emoji: '🏥', text: '医院急诊室，疲惫的医生终于完成了长达十小时的手术' },
  { emoji: '🧚‍♂️', text: '清晨的叶片上，小仙女扇动着透明的翅膀收集露水' },
  { emoji: '🏎️', text: 'F1赛车呼啸着冲过终点线，车手在驾驶舱内欢呼' },
  { emoji: '⛺', text: '星空下的篝火旁，旅人们弹着吉他唱起家乡的歌' },
  { emoji: '🤠', text: '西部小镇的酒馆门前，牛仔按住帽檐拔出左轮手枪' },
  { emoji: '🧶', text: '温暖的壁炉前，老奶奶打着毛线，金毛犬趴在脚边' },
  { emoji: '🛸', text: '废土世界里，拾荒者在黄沙中挖出了一部旧手机' },
  { emoji: '🕵️‍♀️', text: '古董店的地下室，女侦探用放大镜仔细观察着密码盒' },
  { emoji: '🏄‍♂️', text: '夏威夷的巨浪中，冲浪者在水管通道里惊险穿梭' },
  { emoji: '🥷', text: '竹林深处，忍者如鬼魅般在树冠间跳跃穿行' },
  { emoji: '🏺', text: '法老陵墓内，考古学家举着火把照亮了神秘的壁画' },
  { emoji: '🏇', text: '激烈的赛马场上，骑师俯身贴近马背向终点冲刺' },
  { emoji: '🎢', text: '游乐园的过山车到达最高点，所有乘客屏住了呼吸' },
  { emoji: '🧘‍♀️', text: '晨雾缭绕的寺庙庭院里，僧人敲响了悠远的古钟' }
];

export default function StoryGeneratorPage({ isSmallScreen, onBack }) {
  const navigate = useNavigate();
  const [step, setStep] = useState(0); // Step 0 = Character Select
  const [characters, setCharacters] = useState([]);
  const [isLoadingCharacters, setIsLoadingCharacters] = useState(true);
  const [selectedCharacterId, setSelectedCharacterId] = useState('');
  const [isAddingCharacter, setIsAddingCharacter] = useState(false);
  const [userTier, setUserTier] = useState('free');
  
  const [transcript, setTranscript] = useState('');
  const [videoType, setVideoType] = useState('trailer');
  const [selectedStyle, setSelectedStyle] = useState('');
  const [styleName, setSelectedStyleName] = useState('');
  const [stylePage, setStylePage] = useState(0); // Pagination for styles
  
  // Script state
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [generatedScript, setGeneratedScript] = useState(null);
  const scriptGenAttemptedRef = useRef(false);

  // Render station state
  const [renderProgress, setRenderProgress] = useState(0); // 0 = idle, 1 = character, 1.5 = concept preview, 2 = review, 3 = video, 4 = done
  const [finalVideoUrl, setFinalVideoUrl] = useState(null);
  const [finalConceptUrl, setFinalConceptUrl] = useState(null);
  
  // States newly added for Draft history filtering and Feed Publishing
  const [showGeneratedChars, setShowGeneratedChars] = useState(false);
  const [insertedWorkId, setInsertedWorkId] = useState(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState('');

  // Publish-time authorization opt-in (persisted to recommended_content.allow_branch /
  // .allow_recast — schema landed 2026-04-25, see docs/COMPLIANCE.md §2 / §3).
  const [allowBranch, setAllowBranch] = useState(false);
  const [allowRecast, setAllowRecast] = useState(false);
  // TODO: once we track Avatar provenance per work, compute this from the work's
  // used Avatars; if any are others' private Avatars, disable `Allow Recast`.
  const recastDisabled = false;
  
  // Continuation State
  const [isContinuation, setIsContinuation] = useState(false);
  const [isRecast, setIsRecast] = useState(false);
  const [referenceVideoUrl, setReferenceVideoUrl] = useState('');
  const [continuationTitle, setContinuationTitle] = useState('');
  const [sourceWorkId, setSourceWorkId] = useState(null);
  const [seriesId, setSeriesId] = useState(null);
  const [parentId, setParentId] = useState(null);

  // 2026-04-30 main-session emergency fix — handlePublishToFeed (line ~798)
  // 与 Publish 按钮 (line ~1656) 引用 isPublishing / setIsPublishing 但漏了
  // useState 声明，导致 ReferenceError 阻断创作页 production。Session 4
  // scope 文件，临时跨 scope 修补；relay 让 Session 4 后续接管。
  const [isPublishing, setIsPublishing] = useState(false);

  // Video generation options
  const [videoResolution, setVideoResolution] = useState('720p');
  const [videoModel, setVideoModel] = useState('ep-20260423195810-cx7nc'); // default to fast

  const [promptBubbles, setPromptBubbles] = useState([]);
  
  // Series Creation Level State
  const [creationLevel, setCreationLevel] = useState('select'); // 'select' | 'series' | 'quick'
  const [seriesTitle, setSeriesTitle] = useState('');
  const [seriesDescription, setSeriesDescription] = useState('');
  const [seriesCastIds, setSeriesCastIds] = useState([]);
  const [showCastPicker, setShowCastPicker] = useState(false);
  const [seriesEpisodes, setSeriesEpisodes] = useState([]);

  // Free Mode State
  const [generationMode, setGenerationMode] = useState('quick'); // 'quick' | 'free'
  const [freePrompt, setFreePrompt] = useState('');
  const [isOptimizingPrompt, setIsOptimizingPrompt] = useState(false);
  const [isPromptOptimized, setIsPromptOptimized] = useState(false);
  const [freeAssets, setFreeAssets] = useState([]); // array of { id, url, isVideo, name }
  const [isUploadingRef, setIsUploadingRef] = useState(false);
  const [freeDuration, setFreeDuration] = useState(5);

  // Dynamic pricing: credits per second by resolution
  const RESOLUTION_CREDITS_PER_SEC = { '480p': 2, '720p': 3, '1080p': 7 };
  const computeFreeModeCredits = (dur, res) => (RESOLUTION_CREDITS_PER_SEC[res] || 3) * dur;
  const freeModeCost = computeFreeModeCredits(freeDuration, videoResolution);
  const [videoRatio, setVideoRatio] = useState('16:9');
  const [showAssetPicker, setShowAssetPicker] = useState(false);
  const [assetPickerPos, setAssetPickerPos] = useState({ top: 0, left: 0 });

  // Multi-segment Free Mode State
  const [freeSegments, setFreeSegments] = useState([]); // array of { id, url, prompt, duration, status: 'ready'|'generating' }
  const [freeSegmentGenerating, setFreeSegmentGenerating] = useState(false);
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [libraryVideos, setLibraryVideos] = useState([]);
  const [isLoadingLibrary, setIsLoadingLibrary] = useState(false);
  const [isMergingSegments, setIsMergingSegments] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [historyAssets, setHistoryAssets] = useState([]); // previously used assets kept as shortcuts
  const [showCharacterAssetPicker, setShowCharacterAssetPicker] = useState(false);
  const [showGenerateAssetPanel, setShowGenerateAssetPanel] = useState(false);
  const [generateAssetPrompt, setGenerateAssetPrompt] = useState('');
  const [isGeneratingAsset, setIsGeneratingAsset] = useState(false);
  const [generateAssetStyle, setGenerateAssetStyle] = useState('');
  const [generateAssetRefUrl, setGenerateAssetRefUrl] = useState('');
  const [showGenerateAssetCharPicker, setShowGenerateAssetCharPicker] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState(null); // asset lightbox preview
  const [lightboxIsVideo, setLightboxIsVideo] = useState(false);
  const [savedSegments, setSavedSegments] = useState([]);
  const [savedSegmentsPage, setSavedSegmentsPage] = useState(0);
  const [hasMoreSavedSegments, setHasMoreSavedSegments] = useState(true);
  const [isLoadingSavedSegments, setIsLoadingSavedSegments] = useState(false);
  const SAVED_SEG_PAGE_SIZE = 5;
  const ffmpegRef = useRef(null);
  const ffmpegLoadedRef = useRef(false);

  // Generate a stable unique ID from a URL (short hash)
  const generateAssetId = (url) => {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
      const char = url.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return 'asset_' + Math.abs(hash).toString(36);
  };
  
  const textareaRef = useRef(null);
  const [credits, setCredits] = useState(0);
  const [tier, setTier] = useState('free');
  const [dailyShareCount, setDailyShareCount] = useState(0);
  const [isVideoEnded, setIsVideoEnded] = useState(false);

  // Load Profile on Mount
  useEffect(() => {
    getUserProfile().then(profile => {
      setCredits(profile.credits);
      setTier(profile.tier);
      setDailyShareCount(profile.dailyShareCount || 0);
      
      // Auto-enforce tier restrictions
      if (profile.tier === 'free') {
        setVideoResolution('480p');
        setVideoModel('ep-20260423195810-cx7nc');
      } else if (profile.tier === 'creator' && videoResolution === '1080p') {
        setVideoResolution('720p');
      }
    });
  }, []);
  
  // Auto-restore Draft on Mount
  useEffect(() => {
    try {
      const draftStr = localStorage.getItem('uvera_story_draft');
      if (draftStr) {
        const draft = JSON.parse(draftStr);
        // Only restore if the draft isn't fully completed
        if (draft.renderProgress !== 4) {
          if (draft.step !== undefined) setStep(draft.step);
          if (draft.selectedCharacterId) setSelectedCharacterId(draft.selectedCharacterId);
          if (draft.transcript) setTranscript(draft.transcript);
          if (draft.videoType) setVideoType(draft.videoType);
          if (draft.selectedStyle) setSelectedStyle(draft.selectedStyle);
          if (draft.styleName) setSelectedStyleName(draft.styleName);
          if (draft.generatedScript) setGeneratedScript(draft.generatedScript);
          if (draft.renderProgress !== undefined) setRenderProgress(draft.renderProgress);
          if (draft.finalConceptUrl) setFinalConceptUrl(draft.finalConceptUrl);
          if (draft.isContinuation) setIsContinuation(draft.isContinuation);
          if (draft.isRecast) setIsRecast(draft.isRecast);
          if (draft.referenceVideoUrl) setReferenceVideoUrl(draft.referenceVideoUrl);
          if (draft.continuationTitle) setContinuationTitle(draft.continuationTitle);
          if (draft.sourceWorkId) setSourceWorkId(draft.sourceWorkId);
          if (draft.seriesId) setSeriesId(draft.seriesId);
          if (draft.parentId) setParentId(draft.parentId);
        }
      }
    } catch(e) {
      console.warn("Failed to restore draft:", e);
    }
  }, []);

  // Auto-run continuation workflow
  useEffect(() => {
    if ((isContinuation || isRecast) && transcript && !generatedScript && !isGeneratingScript && (step === 0 || step === 3)) {
      if (scriptGenAttemptedRef.current) return;
      scriptGenAttemptedRef.current = true;
      
      console.log("[Continuation/Recast] Auto-generating script...");
      setStep(3); // Prevents infinite loop by moving out of step 0
      handleGenerateScript(true);
    }
  }, [isContinuation, isRecast, transcript, generatedScript, isGeneratingScript, step]);

  // The script generation now pauses at step 3 for user review.

  // Initialize Random Ideas
  useEffect(() => {
    // Set up initial random bubbles when entering step 1
    if (step === 1 && promptBubbles.length === 0) {
      const shuffled = [...STATIC_PROMPTS].sort(() => 0.5 - Math.random());
      setPromptBubbles(shuffled.slice(0, 8));
      
      // Async fetch new AI ideas in background
      generateRandomIdeas().then(newIdeas => {
        if (newIdeas && newIdeas.length > 0) {
          setPromptBubbles(prev => {
            // Keep first 4 static, replace last 4 with AI generated
            const keep = prev.slice(0, 4);
            return [...newIdeas, ...keep];
          });
        }
      });
    }
  }, [step]);

  // Auto-save Draft on State Changes
  useEffect(() => {
    // Only save if the user has actually started setting up
    if (step === 0 && !selectedCharacterId) return;
    if (renderProgress === 4) return; // Don't save completed runs
    
    const draft = {
      step,
      selectedCharacterId,
      transcript,
      videoType,
      selectedStyle,
      styleName,
      generatedScript,
      renderProgress,
      finalConceptUrl,
      isContinuation,
      isRecast,
      referenceVideoUrl,
      continuationTitle,
      sourceWorkId,
      seriesId,
      parentId
    };
    localStorage.setItem('uvera_story_draft', JSON.stringify(draft));
  }, [step, selectedCharacterId, transcript, videoType, selectedStyle, styleName, generatedScript, renderProgress, finalConceptUrl, isContinuation, isRecast, referenceVideoUrl, continuationTitle, sourceWorkId, seriesId, parentId]);

  // Global restart
  const handleRestartWorkflow = () => {
    if (!window.confirm("确定要取消并重新开始新的创作吗？当前进度将丢失。")) return;
    localStorage.removeItem('uvera_story_draft');
    setStep(0);
    setSelectedCharacterId('');
    setTranscript('');
    setVideoType('trailer');
    setSelectedStyle('');
    setSelectedStyleName('');
    setGeneratedScript(null);
    setRenderProgress(0);
    setFinalConceptUrl(null);
    setFinalVideoUrl(null);
    setInsertedWorkId(null);
    setIsPublishing(false);
  };

  // Sanitize a photo_url at the source — fixes any wlpaas.weilitech.cn domain in-memory
  const sanitizePhotoUrl = (url) => {
    if (!url) return url;
    try {
      const u = new URL(url);
      if (u.hostname === 'wlpaas.weilitech.cn') {
        u.hostname = 'asset.uvera.ai';
        u.protocol = 'https:';
      }
      return u.toString();
    } catch {
      return url.replace(/wlpaas\.weilitech\.cn/g, 'asset.uvera.ai');
    }
  };

  // Fetch Characters on Mount
  useEffect(() => {
    async function fetchCharacters() {
      setIsLoadingCharacters(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const normalize = (rows) => (rows || []).map(c => ({ ...c, photo_url: sanitizePhotoUrl(c.photo_url) }));
        if (!session) {
          const { data } = await supabase.from('characters').select('*').order('createdAt', { ascending: false });
          setCharacters(normalize(data));
        } else {
          setUserTier(session.user?.user_metadata?.tier || 'free');
          const { data } = await supabase.from('characters').select('*').eq('user_id', session.user.id).order('createdAt', { ascending: false });
          setCharacters(normalize(data));
        }
      } catch (err) {
        console.error('Error fetching characters:', err);
      } finally {
        setIsLoadingCharacters(false);
      }
    }
    fetchCharacters();
  }, []);

  // Effect to check for pending video tasks on page load (recover from reload/navigation)
  useEffect(() => {
    const pendingJson = localStorage.getItem('uvera_pending_video_task');
    if (pendingJson) {
      try {
        const pendingMsg = JSON.parse(pendingJson);
        if (pendingMsg && pendingMsg.taskId) {
           setGeneratedScript(pendingMsg.generatedScript || {});
           setFinalConceptUrl(pendingMsg.finalConceptUrl || null);
           setStep(3);
           setRenderProgress(3);
           resumeVideoPolling(pendingMsg.taskId, pendingMsg.generatedScript, pendingMsg.finalConceptUrl);
        }
      } catch(e) {
        console.error('Failed to parse pending task', e);
        localStorage.removeItem('uvera_pending_video_task');
      }
    }
  }, []);

  const clearPendingTask = () => {
    localStorage.removeItem('uvera_pending_video_task');
  };


  /* ── STEP PROGRESSIONS ── */
  const handleNextToIdea = () => {
    if (!selectedCharacterId) return;
    if (isRecast || isContinuation) {
      setStep(3);
      handleGenerateScript(true);
      return;
    }
    setStep(1);
  };

  const handleNextToStyle = () => {
    if (!transcript.trim()) return;
    setStep(2);
  };

  const handleGenerateScript = async (isAuto = false) => {
    if (!isAuto && !selectedStyle) return;
    if (!isAuto) setStep(3);
    setIsGeneratingScript(true);
    
    try {
      const activeChar = characters.find(c => c.id === selectedCharacterId);
      const rawPhotoUrl = activeChar?.photo_url || "";
      let cleanPhotoUrl = rawPhotoUrl ? rawPhotoUrl.split('?')[0] : "";
      cleanPhotoUrl = cleanPhotoUrl.replace('wlpaas.weilitech.cn', 'asset.uvera.ai');
      
      const targetStyle = selectedStyle || 'cinematic-photorealistic';
      
      const result = await generateNeoAIScript({
        style: targetStyle,
        styleName: styleName || '电影感',
        stylePrompt: STYLES.find(s => s.id === targetStyle)?.prompt, // Target the specific detailed prompt
        transcript: transcript + " (IMPORTANT: Generate explicit character dialogue and emotional narration/voiceover for key shots. Include them in the output.)",
        videoType: videoType || 'trailer',
        hasPhoto: true, 
        photoData: cleanPhotoUrl,
      });
      setGeneratedScript(result);
    } catch (err) {
      console.error(err);
      alert('Script generation failed: ' + err.message);
      if (!isAuto) setStep(2); // fallback
    } finally {
      setIsGeneratingScript(false);
    }
  };


  const handleNextToRender = async () => {
    setStep(4);
    
    try {
      // 1. Concept Art
      setRenderProgress(1);
      
      if (isContinuation) {
        console.log('[ConceptGen] Bypassed for Continuation');
        setRenderProgress(1.5);
        return;
      }

      const activeChar = characters.find(c => c.id === selectedCharacterId);
      // Use the character's photo_url as reference — do NOT strip query params (breaks signed URLs)
      const rawPhotoUrl = activeChar?.photo_url;
      let cleanPhotoUrl = rawPhotoUrl
        ? rawPhotoUrl.replace('wlpaas.weilitech.cn', 'asset.uvera.ai')
        : null;

      console.log(`[ConceptGen] Character: "${activeChar?.name || activeChar?.id}" | Reference photo: ${cleanPhotoUrl || '(none — no photo_url on this character)'}`);

      const conceptRes = await generateConceptDesign({
        styleId: selectedStyle,
        styleName,
        mood: generatedScript.mood,
        summary: generatedScript.summary,
        characterId: selectedCharacterId,
        sourceImageUrl: cleanPhotoUrl  // null if character has no photo
      });
      const generatedConceptUrl = conceptRes?.image_urls?.[0];
      if (!generatedConceptUrl) throw new Error("API did not return a valid concept image URL");
      
      setFinalConceptUrl(generatedConceptUrl);

      // 1.5 Save Generated Concept to Database (so it appears in Library Avatars)
      if (generatedConceptUrl && generatedConceptUrl.startsWith('http')) {
        const { data: authData } = await supabase.auth.getSession();
        if (authData?.session) {
          try {
            await supabase.from('characters').insert([{
              user_id: authData.session.user.id,
              photo_url: generatedConceptUrl,
              identity_features: JSON.stringify({ style: selectedStyle, createdVia: "generated_concept", source_character_id: selectedCharacterId }),
              status: 'success'
            }]);
          } catch(e) {
            console.error("Failed to save concept character:", e);
          }
        }
      }

      // Pause here for user to review the image
      setRenderProgress(1.5);
    } catch (err) {
      console.error('Render pipeline error:', err);
      alert('Render pipeline encountered an error: ' + err.message);
      setRenderProgress(0);
      setStep(3); // Go back on error
    }
  };

  const handleGenerateVideo = async () => {
    if (credits < 15) {
      alert('积分不足，生成视频需要 15 Credits。请升级您的订阅或分享获取积分。');
      return;
    }

    try {
      // Deduct 15 credits first
      await updateCredits(-15);
      setCredits(c => Math.max(0, c - 15));

      // 2. Review Phase
      setRenderProgress(2);
      await new Promise(r => setTimeout(r, 2000)); // Mocking the Ark review for now
      
      // 3. Video Render
      setRenderProgress(3);
      const basePrompt = generatedScript.videoPrompt || generatedScript.summary;
      
      const scriptDetails = generatedScript.shots
        ? generatedScript.shots
            .map(s => {
              const parts = [];
              if (s.action) parts.push(`Action: ${s.action}`);
              if (s.dialogue) parts.push(`Dialogue: "${s.dialogue}"`);
              if (s.narration) parts.push(`Narration: "${s.narration}"`);
              return parts.join(". ");
            })
            .filter(Boolean)
            .join(". ")
        : "";

      const finalPrompt = basePrompt 
        + (scriptDetails ? `. Shot details: ${scriptDetails}` : "")
        + ", with high-quality cinematic background music and appropriate ambient sound effects.";

      const taskId = await generateVolcengineVideo({
        prompt: finalPrompt,
        imageUrl: isContinuation ? null : finalConceptUrl,
        videoUrl: isContinuation ? referenceVideoUrl : null,
        duration: generatedScript.totalDuration || 5,
        ratio: '16:9',
        resolution: videoResolution,
        model: videoModel,
        generateAudio: true,
        watermark: tier === 'free'
      });

      // Write task backup to localStorage guard
      localStorage.setItem('uvera_pending_video_task', JSON.stringify({
        taskId,
        generatedScript,
        finalConceptUrl,
        timestamp: Date.now()
      }));

      // Non-blocking handoff to the resilient polling function
      resumeVideoPolling(taskId, generatedScript, finalConceptUrl);
      
    } catch (err) {
      console.error('Render pipeline error:', err);
      if (err.message && err.message.includes('InputVideoSensitiveContentDetected.PrivacyInformation')) {
        alert('生成失败：您上传的素材包含真实人物的隐私特征，触发了火山引擎的安全拦截，请尝试使用不包含真人正脸的素材。');
      } else {
        alert('Render pipeline encountered an error: ' + err.message);
      }
      setRenderProgress(1.5); // Go back to image confirmation on video error
      clearPendingTask();
    }
  };

  // Deduct the dynamically computed credits for free mode
  const handleDeductCredits = async () => {
    const cost = computeFreeModeCredits(freeDuration, videoResolution);
    const { credits: currentCredits } = await getUserProfile();
    if (currentCredits < cost) {
      return { success: false, reason: 'insufficient_credits' };
    }
    const newCredits = await updateCredits(-cost);
    return { success: true, newCredits };
  };

  // Load saved segments from DB (paginated)
  const loadSavedSegments = async (page = 0, append = false) => {
    setIsLoadingSavedSegments(true);
    try {
      const { data: authData } = await supabase.auth.getSession();
      if (!authData?.session) return;
      const { data } = await supabase.from('recommended_content')
        .select('id, title, video, cover, created_at, tags')
        .eq('artist', authData.session.user.id)
        .contains('tags', ['#FreeSegment'])
        .order('created_at', { ascending: false })
        .range(page * SAVED_SEG_PAGE_SIZE, (page + 1) * SAVED_SEG_PAGE_SIZE - 1);
      const items = data || [];
      if (append) {
        setSavedSegments(prev => [...prev, ...items]);
      } else {
        setSavedSegments(items);
      }
      setHasMoreSavedSegments(items.length === SAVED_SEG_PAGE_SIZE);
      setSavedSegmentsPage(page);
    } catch (e) {
      console.error('Failed to load saved segments:', e);
    } finally {
      setIsLoadingSavedSegments(false);
    }
  };

  // Auto-load saved segments when entering free mode
  useEffect(() => {
    if (generationMode === 'free' && savedSegments.length === 0) {
      loadSavedSegments(0);
    }
  }, [generationMode]);

  // Generate an AI image and add it as a reference asset
  const handleGenerateAsset = async () => {
    if (isGeneratingAsset || !generateAssetPrompt.trim()) return;
    setIsGeneratingAsset(true);
    try {
      // Build prompt with optional style
      let fullPrompt = generateAssetPrompt;
      const styleObj = generateAssetStyle ? STYLES.find(s => s.id === generateAssetStyle) : null;
      if (styleObj?.prompt) {
        fullPrompt = `[Style: ${styleObj.prompt}] ${fullPrompt}`;
      }
      const result = await generateConceptDesign({ prompt: fullPrompt, sourceImageUrl: generateAssetRefUrl || null });
      const imageUrl = result.image_urls?.[0];
      if (!imageUrl) throw new Error('图片生成失败');
      const assetId = generateAssetId(imageUrl);
      const newAsset = { id: assetId, url: imageUrl, isVideo: false, name: '识别中...' };
      setFreeAssets(prev => [...prev, newAsset]);
      // Get AI description
      describeAsset(imageUrl).then(desc => {
        setFreeAssets(prev => prev.map(a => a.id === assetId ? { ...a, name: desc } : a));
      });
      setGenerateAssetPrompt('');
      setGenerateAssetRefUrl('');
      setShowGenerateAssetPanel(false);
    } catch (err) {
      alert('生成失败: ' + err.message);
    } finally {
      setIsGeneratingAsset(false);
    }
  };

  // Load library videos for the segment picker
  const loadLibraryVideos = async () => {
    setIsLoadingLibrary(true);
    try {
      const { data: authData } = await supabase.auth.getSession();
      if (!authData?.session) return;
      const { data } = await supabase.from('recommended_content')
        .select('id, title, video, cover')
        .eq('artist', authData.session.user.id)
        .eq('media_kind', 'Video')
        .order('created_at', { ascending: false })
        .limit(50);
      setLibraryVideos(data || []);
    } catch (e) {
      console.error('Failed to load library:', e);
    } finally {
      setIsLoadingLibrary(false);
    }
  };

  // Load FFmpeg.wasm lazily
  const loadFFmpeg = async () => {
    if (ffmpegLoadedRef.current) return ffmpegRef.current;
    const ffmpeg = new FFmpeg();
    ffmpegRef.current = ffmpeg;
    ffmpeg.on('progress', ({ progress }) => {
      setMergeProgress(Math.round(progress * 100));
    });
    await ffmpeg.load({
      coreURL: 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js',
      wasmURL: 'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm',
    });
    ffmpegLoadedRef.current = true;
    return ffmpeg;
  };

  const handleOptimizePrompt = async () => {
    if (!freePrompt.trim() || isPromptOptimized || isOptimizingPrompt) return;
    setIsOptimizingPrompt(true);
    try {
      const optimized = await optimizePrompt(freePrompt);
      setFreePrompt(optimized);
      setIsPromptOptimized(true);
    } catch (err) {
      console.error(err);
      alert('优化提示词失败，请重试');
    } finally {
      setIsOptimizingPrompt(false);
    }
  };

  // Generate a single segment in free mode (segment-aware)
  const handleFreeSegmentGenerate = async (referenceVideoUrl = null) => {
    if (freeSegmentGenerating) return; // guard against double-click
    if (!freePrompt && freeAssets.length === 0 && !referenceVideoUrl) {
      alert('请输入文字或上传参考素材');
      return;
    }

    // Immediately lock the button BEFORE any async work
    setFreeSegmentGenerating(true);
    
    const cost = freeModeCost;
    if (credits < cost) {
      alert(`积分不足！生成 ${freeDuration}s ${videoResolution} 视频需要 ${cost} 积分，当前余额 ${credits}。`);
      setFreeSegmentGenerating(false);
      return;
    }
    const res = await handleDeductCredits();
    if (!res.success) {
      alert(`积分不足！生成 ${freeDuration}s ${videoResolution} 视频需要 ${cost} 积分。`);
      setFreeSegmentGenerating(false);
      return;
    }
    setCredits(res.newCredits);
    const segId = Date.now();
    const newSeg = { id: segId, prompt: freePrompt, duration: freeDuration, status: 'generating', url: null, assets: [...freeAssets] };
    setFreeSegments(prev => [...prev, newSeg]);
    
    try {
      const imageUrls = freeAssets.filter(a => !a.isVideo).map(a => a.url);
      const videoUrls = freeAssets.filter(a => a.isVideo).map(a => a.url);
      
      // If continuing from a previous segment, use it as the video reference
      const refVideo = referenceVideoUrl || (videoUrls.length > 0 ? videoUrls[0] : null);
      
      // Build prompt: if continuing, prepend continuation hint
      let finalPrompt = freePrompt || '视频生成';
      if (referenceVideoUrl && freeSegments.length > 0) {
        finalPrompt = `[延续上一段视频] ${finalPrompt}`;
      }
      
      const taskId = await generateVolcengineVideo({
        prompt: finalPrompt,
        imageUrl: (!refVideo && imageUrls.length > 0) ? imageUrls[0] : null,
        imageUrls: (!refVideo && imageUrls.length > 0) ? imageUrls : null,
        videoUrl: refVideo || null,
        videoUrls: null,
        duration: freeDuration,
        ratio: videoRatio,
        resolution: videoResolution,
        model: videoModel,
        generateAudio: true
      });

      // Segment-aware polling
      let isDone = false;
      let outVideoUrl = '';
      const startTime = Date.now();
      const TIMEOUT_MS = 30 * 60 * 1000;

      while (!isDone) {
        if (Date.now() - startTime > TIMEOUT_MS) throw new Error('视频生成超时');
        await new Promise(r => setTimeout(r, 6000));
        const statusData = await pollVolcengineVideoStatus(taskId);
        if (statusData.status === 'succeeded') {
          isDone = true;
          outVideoUrl = statusData.videoUrl;
        } else if (['failed', 'cancelled', 'timeout'].includes(statusData.status)) {
          throw new Error('生成失败: ' + (statusData.errorMessage || statusData.status));
        }
      }

      // Upload to permanent storage
      const permanentUrl = await uploadUrlToCloudflareStream(outVideoUrl);
      
      setFreeSegments(prev => prev.map(s => s.id === segId ? { ...s, url: permanentUrl, status: 'ready' } : s));
      // Save current assets to history before clearing
      setHistoryAssets(prev => {
        const existingUrls = new Set(prev.map(a => a.url));
        const newHistory = freeAssets.filter(a => !existingUrls.has(a.url));
        return [...prev, ...newHistory];
      });

      // Persist segment to database
      try {
        const { data: authData } = await supabase.auth.getSession();
        if (authData?.session) {
          const { data: inserted } = await supabase.from('recommended_content').insert([{
            artist: authData.session.user.id,
            title: (freePrompt || '自由模式片段').substring(0, 50),
            video: permanentUrl,
            media_kind: 'Video',
            published: false,
            tags: ['#FreeSegment']
          }]).select();
          if (inserted?.length > 0) {
            setSavedSegments(prev => [inserted[0], ...prev]);
          }
        }
      } catch (saveErr) {
        console.warn('Failed to persist segment:', saveErr);
      }

      setFreePrompt('');
      setFreeAssets([]);
    } catch (err) {
      console.error('Segment generation error:', err);
      if (err.message?.includes('InputVideoSensitiveContentDetected.PrivacyInformation')) {
        alert('生成失败：素材包含真人隐私特征，触发安全拦截。');
      } else {
        alert('生成失败: ' + err.message);
      }
      setFreeSegments(prev => prev.filter(s => s.id !== segId));
    } finally {
      setFreeSegmentGenerating(false);
    }
  };

  // Add an existing library video as a segment
  const handleAddLibrarySegment = (video) => {
    setFreeSegments(prev => [...prev, {
      id: Date.now(),
      url: video.video,
      prompt: video.title || '已有视频',
      duration: null,
      status: 'ready'
    }]);
    setShowLibraryPicker(false);
  };

  // Remove a segment
  const handleRemoveSegment = (segId) => {
    setFreeSegments(prev => prev.filter(s => s.id !== segId));
  };

  // Merge all segments using FFmpeg.wasm
  const handleMergeSegments = async () => {
    const readySegments = freeSegments.filter(s => s.status === 'ready' && s.url);
    if (readySegments.length < 2) {
      alert('至少需要 2 个视频片段才能合并。');
      return;
    }
    
    setIsMergingSegments(true);
    setMergeProgress(0);
    
    try {
      const ffmpeg = await loadFFmpeg();
      
      // Download each segment and write to FFmpeg FS
      const inputFiles = [];
      for (let i = 0; i < readySegments.length; i++) {
        const fileName = `seg_${i}.mp4`;
        const proxyUrl = `/api/proxy-asset?url=${encodeURIComponent(readySegments[i].url)}`;
        const data = await fetchFile(proxyUrl);
        await ffmpeg.writeFile(fileName, data);
        inputFiles.push(fileName);
      }
      
      // Build concat list
      const concatList = inputFiles.map(f => `file '${f}'`).join('\n');
      await ffmpeg.writeFile('concat.txt', concatList);
      
      // Run ffmpeg concat
      await ffmpeg.exec(['-f', 'concat', '-safe', '0', '-i', 'concat.txt', '-c', 'copy', '-movflags', '+faststart', 'output.mp4']);
      
      const outputData = await ffmpeg.readFile('output.mp4');
      const blob = new Blob([outputData.buffer], { type: 'video/mp4' });
      const file = new File([blob], `merged_${Date.now()}.mp4`, { type: 'video/mp4' });
      
      // Upload merged file
      const mergedUrl = await uploadToSecureOSS(file);
      
      // Set as the final video
      setPreviewVideoUrl(mergedUrl);
      setFinalVideoUrl(mergedUrl);
      setStep(4);
      setRenderProgress(4);
      
      // Auto-save to works
      const { data: authData } = await supabase.auth.getSession();
      if (authData?.session) {
        const { data: insertedData, error } = await supabase.from('recommended_content').insert([{
          artist: authData.session.user.id,
          title: (freeSegments[0]?.prompt || '多段合成视频').substring(0, 50),
          video: mergedUrl,
          media_kind: 'Video',
          published: false,
          tags: ['#MultiSegment']
        }]).select();
        if (!error && insertedData?.length > 0) setInsertedWorkId(insertedData[0].id);
      }
      
      // Cleanup FFmpeg FS
      for (const f of inputFiles) { try { await ffmpeg.deleteFile(f); } catch {} }
      try { await ffmpeg.deleteFile('concat.txt'); } catch {}
      try { await ffmpeg.deleteFile('output.mp4'); } catch {}
      
    } catch (err) {
      console.error('FFmpeg merge error:', err);
      alert('视频合并失败: ' + err.message);
    } finally {
      setIsMergingSegments(false);
    }
  };

  const handleDownloadAll = () => {
    const readySegments = freeSegments.filter(s => s.status === 'ready' && s.url);
    if (readySegments.length === 0) {
      alert('没有可以下载的视频片段。');
      return;
    }
    readySegments.forEach((seg, index) => {
      const a = document.createElement('a');
      a.href = seg.url;
      a.download = `segment-${index + 1}.mp4`;
      a.target = '_blank';
      a.click();
    });
  };

  const handleCreateNewClip = () => {
    if (freeSegments.length > 0 && !confirm('确定要清除当前的片段并新建短片吗？')) return;
    setFreeSegments([]);
    setFreePrompt('');
    setFreeAssets([]);
  };

  const handleFreeModeGenerate = async () => {
    if (!freePrompt && freeAssets.length === 0) {
      alert('请输入文字或上传参考素材');
      return;
    }
    
    // Deduct credits (dynamic cost)
    const cost = freeModeCost;
    if (credits < cost) {
      alert(`积分不足！生成 ${freeDuration}s ${videoResolution} 视频需要 ${cost} 积分，当前余额 ${credits}。`);
      return;
    }
    const res = await handleDeductCredits();
    if (!res.success) {
      alert(`积分不足！生成 ${freeDuration}s ${videoResolution} 视频需要 ${cost} 积分。`);
      return;
    }
    setCredits(res.newCredits);

    setStep(4);
    setRenderProgress(1);
    setIsGeneratingScript(true);
    
    try {
      setRenderProgress(2);
      await new Promise(r => setTimeout(r, 1000));
      setRenderProgress(3);
      setIsGeneratingScript(false);
      
      const imageUrls = freeAssets.filter(a => !a.isVideo).map(a => a.url);
      const videoUrls = freeAssets.filter(a => a.isVideo).map(a => a.url);
      
      const taskId = await generateVolcengineVideo({
        prompt: freePrompt || '视频生成',
        imageUrl: imageUrls.length > 0 ? imageUrls[0] : null,
        imageUrls: imageUrls.length > 0 ? imageUrls : null,
        videoUrl: videoUrls.length > 0 ? videoUrls[0] : null,
        videoUrls: videoUrls.length > 0 ? videoUrls : null,
        duration: freeDuration,
        ratio: videoRatio,
        resolution: videoResolution,
        model: videoModel,
        generateAudio: true
      });

      // Pass a dummy script
      const dummyScript = { title: freePrompt.substring(0, 20) || 'Free Mode Video' };
      resumeVideoPolling(taskId, dummyScript, imageUrls.length > 0 ? imageUrls[0] : null);
      
    } catch (err) {
      console.error('Free mode error:', err);
      if (err.message && err.message.includes('InputVideoSensitiveContentDetected.PrivacyInformation')) {
        alert('生成失败：您上传的视频/图片可能包含真实人物的隐私特征，触发了火山引擎的安全拦截，请尝试使用不包含真人正脸的素材。');
      } else {
        alert('Error: ' + err.message);
      }
      setStep(0);
      setRenderProgress(0);
    }
  };

  /**
   * Separated, idempotent polling func that checks task.
   * Runs in background loop. Saves output or recovers failure.
   */
  const resumeVideoPolling = async (taskId, currentScript, currentConceptUrl) => {
    try {
      let isDone = false;
      let outVideoUrl = '';
      const startTime = Date.now();
      const TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

      while(!isDone) {
        if (Date.now() - startTime > TIMEOUT_MS) {
          throw new Error('视频生成已超时（超过30分钟）。请重试或检查系统状态。');
        }

        await new Promise(r => setTimeout(r, 6000));
        const statusData = await pollVolcengineVideoStatus(taskId);
        if (statusData.status === 'succeeded') {
          isDone = true;
          outVideoUrl = statusData.videoUrl;
        } else if (statusData.status === 'failed' || statusData.status === 'cancelled' || statusData.status === 'timeout') {
          throw new Error('Video generation failed with status: ' + statusData.status + ' - ' + (statusData.errorMessage || 'Unknown Error'));
        } else if (statusData.status !== 'queued' && statusData.status !== 'running') {
          throw new Error('Video generation encountered an unexpected status: ' + statusData.status);
        }
        // If queued/running, loop simply continues
      }

      setPreviewVideoUrl(outVideoUrl); // Instant TOS playback
      setRenderProgress(3.5); // visually advance UI to Cloudflare upload step
      // Mirror video to R2 for permanent storage (Worker downloads TOS URL server-side)
      const permanentVideoUrl = await uploadUrlToCloudflareStream(outVideoUrl);

      setFinalVideoUrl(permanentVideoUrl);
      setPreviewVideoUrl(permanentVideoUrl); // upgrade to permanent R2 URL for playback
      
      // Auto-save to 'works'
      const { data: authData } = await supabase.auth.getSession();
      if (authData?.session) {
        try {
          let coverUrlToSave = currentConceptUrl;
          try {
            // Helper to capture the first frame
            const captureVideoFrame = (url) => {
              return new Promise((resolve) => {
                let resolved = false;
                const safeResolve = (val) => {
                  if (!resolved) { resolved = true; resolve(val); }
                };
                setTimeout(() => safeResolve(null), 8000); // 8s timeout to prevent hanging

                const video = document.createElement('video');
                video.crossOrigin = 'anonymous';
                video.muted = true;
                video.playsInline = true;
                video.preload = 'auto';
                video.src = url;
                
                let hasSeeked = false;

                video.onloadeddata = () => {
                  if (!hasSeeked) {
                    hasSeeked = true;
                    // Seedance videos might fade in, seek to 0.5s or mid-video for a better cover
                    video.currentTime = Math.min(0.5, video.duration / 2);
                  }
                };

                video.onseeked = () => {
                  const canvas = document.createElement('canvas');
                  canvas.width = video.videoWidth;
                  canvas.height = video.videoHeight;
                  const ctx = canvas.getContext('2d');
                  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                  canvas.toBlob((blob) => {
                    if (blob) {
                      const file = new File([blob], 'cover.jpg', { type: 'image/jpeg' });
                      safeResolve(file);
                    } else safeResolve(null);
                  }, 'image/jpeg', 0.85);
                };

                video.onerror = () => safeResolve(null);
                video.src = url;
                video.load();
              });
            };

            const coverFile = await captureVideoFrame(permanentVideoUrl);
            if (coverFile) {
              coverUrlToSave = await uploadToSecureOSS(coverFile);
            }
          } catch (capErr) {
            console.warn('Failed to capture video cover:', capErr);
          }

          const draftStr = localStorage.getItem('uvera_story_draft');
          const draftData = draftStr ? JSON.parse(draftStr) : {};
          
          const baseTags = [videoType === 'vlog' ? '#Vlog' : videoType === 'mv' ? '#MV' : videoType === 'short-drama' ? '#Short Drama' : '#Trailer'];
          if (draftData.seriesId) baseTags.push(`#Series:${draftData.seriesId}`);
          if (draftData.parentId) baseTags.push(`#Parent:${draftData.parentId}`);
          if (draftData.isRecast) baseTags.push('#Recast');

          /* 2026-04-27: probe aspect ratio from video metadata before insert.
           * 之前没写 aspect_ratio 列 → 入库 null → 前端 normalizer 默认 9/16 →
           * 横版视频在瀑布流被强制竖框显示。改为从 video metadata 实测。
           * AdminDashboard 路径已有同模式（line 638、653），保持一致。 */
          const probeAspectRatio = (videoUrl) => new Promise((resolve) => {
            try {
              const v = document.createElement('video');
              v.preload = 'metadata';
              v.muted = true;
              const cleanup = () => { v.src = ''; };
              v.onloadedmetadata = () => {
                const w = v.videoWidth;
                const h = v.videoHeight;
                cleanup();
                resolve(w > 0 && h > 0 ? `${w}/${h}` : null);
              };
              v.onerror = () => { cleanup(); resolve(null); };
              setTimeout(() => { cleanup(); resolve(null); }, 5000); // 5s timeout
              v.src = videoUrl;
            } catch { resolve(null); }
          });
          const probedAR = await probeAspectRatio(permanentVideoUrl);

          const { data: insertedData, error } = await supabase.from('recommended_content').insert([{
            artist: authData.session.user.id,
            title: currentScript?.title || currentScript?.summary?.substring(0, 30) + '...',
            video: permanentVideoUrl,
            cover: coverUrlToSave,
            media_kind: 'Video',
            aspect_ratio: probedAR, // null 时 normalizer 兜底
            published: false,
            tags: baseTags
          }]).select();
          
          if (!error && insertedData && insertedData.length > 0) {
            setInsertedWorkId(insertedData[0].id);
          } else if (error) {
            console.error('Failed to auto-save to works:', error);
          }
        } catch(e) {
          console.error('Exception saving to works:', e);
        }
      }

      setRenderProgress(4); // Done
      setStep(4);
      clearPendingTask(); // task successful, clear storage lock
    } catch (err) {
      console.error('Render pipeline error:', err);
      alert('Render pipeline encountered an error: ' + err.message);
      setRenderProgress(1.5); // Go back to image confirmation on video error
      clearPendingTask();
    }
  };

  const handleShare = async () => {
    try {
      const shareText = `Check out the cinematic video I generated on UVERA.ai: ${previewVideoUrl || window.location.href}`;
      if (navigator.share) {
        await navigator.share({ title: 'UVERA.ai Video', text: shareText, url: previewVideoUrl || window.location.href });
      } else {
        await navigator.clipboard.writeText(shareText);
        alert('分享链接已复制到剪贴板！');
      }
      
      const res = await handleShareCredits();
      if (res.success) {
        setCredits(res.newCredits);
        setDailyShareCount(res.newCount);
        alert(`分享成功！获得 10 积分奖励。 (今日已分享 ${res.newCount}/3 次)`);
      } else if (res.reason === 'daily_limit_reached') {
        alert('今日分享奖励已达上限 (3/3)，明天再来分享吧！');
      }
    } catch (err) {
      console.log('Share canceled or failed', err);
    }
  };

  const handlePublishToFeed = async () => {
    if (!insertedWorkId) {
      alert("No work ID found. The video might not be saved yet.");
      return;
    }

    setIsPublishing(true);
    try {
      // 2026-04-25 — DB schema ships allow_branch / allow_recast; persist user opt-in.
      // See migrations/20260425_branch_recast_authorization.up.sql + docs/COMPLIANCE.md.
      const { error } = await supabase
        .from('recommended_content')
        .update({
          published: true,
          published_at: new Date().toISOString(),
          allow_branch: allowBranch,
          allow_recast: allowRecast,
        })
        .eq('id', insertedWorkId);

      if (error) throw error;
      alert('Published! Others can now discover your work in the World Feed.');
      setInsertedWorkId(null); // Prevent re-publishing
    } catch (err) {
      console.error('Publish error:', err);
      alert('Publish failed: ' + err.message);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleUploadEpisodeVideo = async (idx, file) => {
    if(!file) return;
    const newEps = [...seriesEpisodes];
    newEps[idx].status = 'uploading';
    setSeriesEpisodes(newEps);
    try {
      const url = await uploadToSecureOSS(file);
      const updatedEps = [...seriesEpisodes];
      updatedEps[idx].url = url;
      updatedEps[idx].status = 'ready';
      setSeriesEpisodes(updatedEps);
    } catch (e) {
      alert("上传失败: " + e.message);
      const updatedEps = [...seriesEpisodes];
      updatedEps[idx].status = 'empty';
      setSeriesEpisodes(updatedEps);
    }
  };

  return (
    <div className={`flex min-h-full p-6 ${isSmallScreen ? 'flex-col gap-6' : 'gap-6 justify-center'}`}>
      {creationLevel === 'select' && !(isContinuation || isRecast) ? (
        <div className="w-full max-w-4xl mx-auto flex flex-col items-center justify-center pt-20 pb-20 animate-fade-in text-center">
          <h1 className="text-4xl font-bold text-label mb-12">开启您的创作之旅</h1>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
            <button 
              onClick={() => setCreationLevel('series')}
              className="flex flex-col items-center p-10 bg-background-secondary border-2 border-background-tertiary rounded-3xl hover:border-accent hover:shadow-xl transition-all group"
            >
              <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-6 group-hover:bg-accent/20 transition-colors">
                <TreeStructure size={40} className="text-accent" />
              </div>
              <h2 className="text-2xl font-bold text-label mb-3">创建剧集</h2>
              <p className="text-sm text-label-secondary text-center">构建完整故事线，设定固定主演班底，分集上传或选择已有视频，也可AI快速生成，打造沉浸式连续剧体验。</p>
            </button>

            <button 
              onClick={() => setCreationLevel('quick')}
              className="flex flex-col items-center p-10 bg-background-secondary border-2 border-background-tertiary rounded-3xl hover:border-accent hover:shadow-xl transition-all group"
            >
              <div className="w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-6 group-hover:bg-accent/20 transition-colors">
                <Sparkle size={40} className="text-accent" />
              </div>
              <h2 className="text-2xl font-bold text-label mb-3">快速创建</h2>
              <p className="text-sm text-label-secondary text-center">使用自由模式或快捷向导，单次快速生成独立视频或短片片段。</p>
            </button>
          </div>
        </div>
      ) : creationLevel === 'series' && !(isContinuation || isRecast) ? (
        <div className="w-full max-w-4xl mx-auto flex flex-col gap-6 pt-4 pb-20 animate-fade-in">
          <div className="flex items-center gap-4 mb-4">
             <button onClick={() => setCreationLevel('select')} className="p-2 rounded-full hover:bg-background-secondary text-label-secondary transition-colors">
               <ArrowLeft size={24} />
             </button>
             <h1 className="text-2xl font-bold text-label">创建剧集</h1>
          </div>
          
          <div className="bg-white border border-background-secondary rounded-3xl p-8 shadow-sm space-y-8">
             <div>
               <label className="block text-sm font-medium text-label mb-2">剧集名称</label>
               <input 
                 type="text" 
                 value={seriesTitle}
                 onChange={e => setSeriesTitle(e.target.value)}
                 placeholder="给您的剧集起个响亮的名字"
                 className="w-full rounded-2xl border border-background-tertiary bg-background px-4 py-3 text-base text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all"
               />
             </div>
             <div>
               <label className="block text-sm font-medium text-label mb-2">剧集介绍</label>
               <textarea
                 value={seriesDescription}
                 onChange={e => setSeriesDescription(e.target.value)}
                 placeholder="简要描述这个系列的世界观或故事主线..."
                 rows={3}
                 className="w-full resize-none rounded-2xl border border-background-tertiary bg-background px-4 py-3 text-base text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all"
               />
             </div>
             
             <div>
               <label className="block text-sm font-medium text-label mb-2">出演角色</label>
               <div className="flex flex-wrap gap-4">
                  {seriesCastIds.map(id => {
                     const char = characters.find(c => c.id === id);
                     if(!char) return null;
                     return (
                        <div key={id} className="relative aspect-[3/4] w-20 rounded-xl overflow-hidden border-2 border-accent group">
                          <img src={char.photo_url} className="w-full h-full object-cover" />
                          <button onClick={() => setSeriesCastIds(prev => prev.filter(cId => cId !== id))} className="absolute top-1 right-1 bg-black/50 p-1 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity">
                             <X size={12} />
                          </button>
                        </div>
                     );
                  })}
                  <button onClick={() => setShowCastPicker(true)} className="aspect-[3/4] w-20 rounded-xl border-2 border-dashed border-background-tertiary flex flex-col items-center justify-center text-label-secondary hover:border-accent hover:text-accent transition-colors">
                     <Plus size={24} />
                     <span className="text-[10px] mt-1">选择角色</span>
                  </button>
               </div>
             </div>

             {showCastPicker && (
               <div className="p-4 border border-background-tertiary rounded-xl bg-background-secondary animate-fade-in">
                 <div className="flex justify-between items-center mb-4">
                   <h4 className="text-sm font-bold text-label">选择出演角色</h4>
                   <button onClick={() => setShowCastPicker(false)} className="text-label-secondary hover:text-label"><X size={16} /></button>
                 </div>
                 <div className="flex flex-wrap gap-3">
                   {characters.map(char => {
                     const isSelected = seriesCastIds.includes(char.id);
                     return (
                       <button 
                         key={char.id} 
                         onClick={() => {
                           if(isSelected) setSeriesCastIds(prev => prev.filter(id => id !== char.id));
                           else setSeriesCastIds(prev => [...prev, char.id]);
                         }}
                         className={`relative w-16 aspect-[3/4] rounded-lg overflow-hidden border-2 ${isSelected ? 'border-accent' : 'border-transparent'}`}
                       >
                         <img src={char.photo_url} className="w-full h-full object-cover" />
                         {isSelected && <div className="absolute inset-0 bg-accent/20 flex items-center justify-center"><CheckCircle size={20} weight="fill" className="text-accent drop-shadow-md" /></div>}
                       </button>
                     );
                   })}
                 </div>
               </div>
             )}

             <div className="pt-6 border-t border-background-secondary">
                <div className="flex items-center justify-between mb-4">
                   <h3 className="text-lg font-bold text-label">剧集结构 (Episodes)</h3>
                   <button onClick={() => setSeriesEpisodes(prev => [...prev, { id: Date.now(), title: `第 ${prev.length + 1} 集`, status: 'empty' }])} className="text-accent text-sm font-medium flex items-center gap-1 hover:opacity-80 transition-opacity">
                      <Plus size={16} /> 添加剧集
                   </button>
                </div>
                
                <div className="space-y-4">
                   {seriesEpisodes.length === 0 ? (
                      <div className="text-center py-8 text-label-secondary text-sm bg-background-secondary rounded-xl border border-background-tertiary">
                         暂无分集，请点击右上角添加。
                      </div>
                   ) : (
                      seriesEpisodes.map((ep, idx) => (
                         <div key={ep.id} className="flex items-center justify-between p-4 border border-background-tertiary rounded-xl hover:border-accent/30 transition-colors bg-background">
                            <div className="flex items-center gap-4 flex-1">
                               <div className="w-12 h-12 bg-background-secondary rounded-lg flex items-center justify-center font-bold text-label-secondary shrink-0">
                                  {idx + 1}
                               </div>
                               <div className="flex-1">
                                  <input 
                                     type="text" 
                                     value={ep.title} 
                                     onChange={(e) => {
                                        const newEps = [...seriesEpisodes];
                                        newEps[idx].title = e.target.value;
                                        setSeriesEpisodes(newEps);
                                     }}
                                     className="font-medium text-label bg-transparent border-none outline-none focus:border-b focus:border-accent w-full max-w-sm"
                                  />
                                  <div className="text-xs text-label-secondary mt-1">
                                     {ep.status === 'empty' ? '未添加内容' : ep.status === 'uploading' ? '正在处理视频...' : '内容已准备就绪'}
                                  </div>
                               </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 pl-4">
                               {ep.status === 'empty' ? (
                                  <>
                                     <label className="px-3 py-1.5 bg-background-secondary hover:bg-background-tertiary rounded-lg text-sm font-medium text-label transition-colors cursor-pointer text-center">
                                        <input type="file" className="hidden" accept="video/mp4" onChange={(e) => handleUploadEpisodeVideo(idx, e.target.files[0])} />
                                        上传视频
                                     </label>
                                     <button 
                                       onClick={() => alert("功能开发中：请先在主页资料库选择已发布的视频。")}
                                       className="px-3 py-1.5 bg-background-secondary hover:bg-background-tertiary rounded-lg text-sm font-medium text-label transition-colors"
                                     >
                                        选择视频
                                     </button>
                                     <button 
                                       onClick={() => setCreationLevel('quick')}
                                       className="px-3 py-1.5 bg-accent text-white rounded-lg text-sm font-medium hover:bg-accent/90 transition-colors flex items-center gap-1"
                                     >
                                        <Sparkle size={14} /> AI 生成
                                     </button>
                                  </>
                               ) : ep.status === 'ready' && ep.url ? (
                                  <video src={ep.url} className="h-10 w-16 object-cover rounded bg-black" />
                               ) : ep.status === 'uploading' ? (
                                  <div className="px-3 py-1.5 bg-background-secondary rounded-lg text-sm font-medium text-label-tertiary flex items-center gap-2">
                                     <CircleNotch size={14} className="animate-spin" /> 上传中
                                  </div>
                               ) : null}
                               <button onClick={() => setSeriesEpisodes(prev => prev.filter((_, i) => i !== idx))} className="p-2 text-label-secondary hover:text-red-500 transition-colors ml-2" title="移除此集">
                                  <X size={16} />
                               </button>
                            </div>
                         </div>
                      ))
                   )}
                </div>
             </div>
          </div>
        </div>
      ) : (
      <>
      {(isContinuation || isRecast) && renderProgress < 4 && step !== 4 ? (
        <div className="w-full max-w-2xl mx-auto flex flex-col items-center justify-center pt-20 pb-20 animate-fade-in text-center">
          <div className="w-20 h-20 rounded-full liquid-glass flex items-center justify-center mb-6 text-accent">
            <FilmStrip size={36} weight="duotone" className="animate-pulse" />
          </div>
          <h2 className="text-2xl font-bold mb-3 text-label">
            正在为您{isRecast ? '重铸' : '续写'} {continuationTitle ? `《${continuationTitle}》` : '故事'}...
          </h2>
          <p className="text-sm text-label-secondary mb-8">
            {isGeneratingScript 
               ? 'AI 正在沿着上一集构想接下来的剧情走向...' 
               : (generatedScript ? '准备生成视频资源...' : '剧本生成未完成或发生错误')}
          </p>
          <div className="w-full max-w-md bg-background-secondary h-2 rounded-full overflow-hidden">
            <div 
              className="h-full bg-accent transition-all duration-1000 ease-out"
              style={{ width: isGeneratingScript ? '40%' : '80%' }}
            />
          </div>
          
          {!isGeneratingScript && !generatedScript && (
            <button 
              onClick={() => {
                scriptGenAttemptedRef.current = false;
                setStep(0);
              }}
              className="mt-6 px-6 py-2 bg-background-secondary hover:bg-background-tertiary rounded-full text-label-secondary text-sm font-medium transition flex items-center gap-2"
            >
              <ArrowsClockwise size={16} /> 重试剧本生成
            </button>
          )}
        </div>
      ) : (
      <div className="w-full max-w-4xl xl:max-w-5xl mx-auto flex flex-col gap-6 pt-4 pb-20">
        
        {/* Mode Toggle */}
        <div className="flex justify-center mb-4">
          <div className="flex bg-background-secondary p-1 rounded-full shadow-inner">
            <button
              onClick={() => { setGenerationMode('quick'); setStep(0); }}
              className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${generationMode === 'quick' ? 'bg-white text-label shadow' : 'text-label-secondary hover:text-label'}`}
            >
              快捷模式 (Quick Mode)
            </button>
            <button
              onClick={() => { setGenerationMode('free'); setStep(0); }}
              className={`px-6 py-2 rounded-full text-sm font-medium transition-all ${generationMode === 'free' ? 'bg-white text-label shadow' : 'text-label-secondary hover:text-label'}`}
            >
              自由模式 (Free Mode)
            </button>
          </div>
        </div>

        {generationMode === 'free' && step !== 4 && (
          <>
          {/* Asset Lightbox */}
          {lightboxUrl && (
            <div className="fixed inset-0 bg-black/80 z-[9999] flex items-center justify-center p-4 animate-fade-in" onClick={() => { setLightboxUrl(null); setLightboxIsVideo(false); }}>
              <button className="absolute top-4 right-4 text-white/80 hover:text-white bg-white/10 rounded-full p-2 backdrop-blur-sm z-10" onClick={() => { setLightboxUrl(null); setLightboxIsVideo(false); }}><X size={24} /></button>
              {lightboxIsVideo ? (
                <video src={lightboxUrl} controls autoPlay className="max-w-full max-h-[85vh] rounded-xl shadow-2xl" onClick={e => e.stopPropagation()} />
              ) : (
                <img src={lightboxUrl} className="max-w-full max-h-[85vh] rounded-xl shadow-2xl object-contain" onClick={e => e.stopPropagation()} />
              )}
            </div>
          )}
          <div className="animate-fade-in bg-white border border-background-secondary rounded-3xl p-8 shadow-sm space-y-6">
            <h2 className="text-2xl font-bold text-label mb-2">自由模式</h2>
            <p className="text-sm text-label-secondary mb-6">直接输入提示词并上传参考，跳过剧本生成，使用 Seedance 2.0 模型直接生成视频。</p>
            
            <div className="flex flex-col gap-4 items-start">
              {/* Asset List */}
              <div className="flex flex-wrap gap-4 w-full">
                {freeAssets.map(asset => (
                  <div key={asset.id} className="relative aspect-[3/4] w-24 shrink-0 border border-background-tertiary rounded-xl overflow-hidden bg-background-secondary group cursor-pointer" onClick={() => { setLightboxUrl(asset.url); setLightboxIsVideo(asset.isVideo); }}>
                    {asset.isVideo ? (
                      <video src={asset.url} className="w-full h-full object-cover" />
                    ) : (
                      <img src={asset.url} className="w-full h-full object-cover" />
                    )}
                    <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[10px] px-1 py-0.5 truncate text-center">
                      @{asset.name}
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); setFreeAssets(prev => prev.filter(a => a.id !== asset.id)); }} className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                      <X size={12} weight="bold" />
                    </button>
                  </div>
                ))}
                
                {freeAssets.length < 12 && (
                  <div className="relative aspect-[3/4] w-24 shrink-0 border-2 border-dashed border-background-tertiary rounded-xl flex flex-col items-center justify-center bg-background-secondary cursor-pointer hover:border-accent hover:bg-accent/5 transition overflow-hidden">
                    <Plus size={24} className="text-label-tertiary mb-2" />
                    <span className="text-[10px] text-label-secondary">上传素材</span>
                    <input type="file" accept="image/*,video/mp4" multiple className="absolute inset-0 opacity-0 cursor-pointer" onChange={async (e) => {
                      const files = Array.from(e.target.files);
                      if (!files.length) return;
                      setIsUploadingRef(true);
                      try {
                        const newAssets = [];
                        for (const file of files) {
                          const url = await uploadToSecureOSS(file);
                          const isVideo = file.type.startsWith('video/');
                          const assetId = generateAssetId(url);
                          newAssets.push({
                            id: assetId,
                            url,
                            isVideo,
                            name: '识别中...'
                          });
                        }
                        setFreeAssets(prev => [...prev, ...newAssets]);
                        // Async AI description for each new asset (non-blocking)
                        for (const asset of newAssets) {
                          if (!asset.isVideo) {
                            describeAsset(asset.url).then(desc => {
                              setFreeAssets(prev => prev.map(a => a.id === asset.id ? { ...a, name: desc } : a));
                            });
                          } else {
                            setFreeAssets(prev => prev.map(a => a.id === asset.id ? { ...a, name: '视频素材' } : a));
                          }
                        }
                      } catch(err) {
                        alert('上传失败: ' + err.message);
                      } finally {
                        setIsUploadingRef(false);
                      }
                    }} />
                    {isUploadingRef && <div className="absolute inset-0 bg-black/50 flex items-center justify-center"><CircleNotch size={16} className="animate-spin text-white" /></div>}
                  </div>
                )}

                {/* Add Character as Asset */}
                {freeAssets.length < 12 && (
                  <button
                    onClick={() => setShowCharacterAssetPicker(prev => !prev)}
                    className={`aspect-[3/4] w-24 shrink-0 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition overflow-hidden ${showCharacterAssetPicker ? 'border-accent bg-accent/5 text-accent' : 'border-background-tertiary bg-background-secondary text-label-secondary hover:border-accent hover:text-accent'}`}
                  >
                    <UserCirclePlus size={24} className="mb-1" />
                    <span className="text-[10px]">选择角色</span>
                  </button>
                )}

                {/* Generate Asset */}
                {freeAssets.length < 12 && (
                  <button
                    onClick={() => setShowGenerateAssetPanel(prev => !prev)}
                    className={`aspect-[3/4] w-24 shrink-0 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition overflow-hidden ${showGenerateAssetPanel ? 'border-purple-500 bg-purple-50 text-purple-600' : 'border-background-tertiary bg-background-secondary text-label-secondary hover:border-purple-400 hover:text-purple-500'}`}
                  >
                    <PaintBrush size={24} className="mb-1" />
                    <span className="text-[10px]">AI 生成</span>
                  </button>
                )}
              </div>

              {/* Generate Asset Panel */}
              {showGenerateAssetPanel && (
                <div className="w-full p-4 border border-purple-200 rounded-xl bg-purple-50/50 animate-fade-in">
                  <div className="flex justify-between items-center mb-3">
                    <h4 className="text-sm font-bold text-label flex items-center gap-1.5"><PaintBrush size={16} className="text-purple-500" /> AI 生成参考图</h4>
                    <button onClick={() => setShowGenerateAssetPanel(false)} className="text-label-secondary hover:text-label"><X size={16} /></button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={generateAssetPrompt}
                      onChange={e => setGenerateAssetPrompt(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !isGeneratingAsset && generateAssetPrompt.trim()) handleGenerateAsset(); }}
                      placeholder="描述你想生成的图片，例如：在花园中微笑的少女"
                      className="flex-1 px-3 py-2 text-sm border border-background-tertiary rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-300"
                      disabled={isGeneratingAsset}
                    />
                    <button
                      onClick={handleGenerateAsset}
                      disabled={isGeneratingAsset || !generateAssetPrompt.trim()}
                      className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 disabled:opacity-50 transition flex items-center gap-1.5 shrink-0"
                    >
                      {isGeneratingAsset ? <><CircleNotch size={14} className="animate-spin" /> 生成中</> : <><MagicWand size={14} /> 生成</>}
                    </button>
                  </div>

                  {/* Style Picker */}
                  <div className="mt-3">
                    <p className="text-[11px] text-label-tertiary mb-2">选择风格 (可选)</p>
                    <div className="flex gap-2 overflow-x-auto pb-1.5 -mx-1 px-1">
                      <button
                        onClick={() => setGenerateAssetStyle('')}
                        className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${!generateAssetStyle ? 'border-purple-400 bg-purple-100 text-purple-700' : 'border-background-tertiary bg-white text-label-secondary hover:border-purple-300'}`}
                      >
                        无风格
                      </button>
                      {STYLES.map(s => (
                        <button
                          key={s.id}
                          onClick={() => setGenerateAssetStyle(s.id === generateAssetStyle ? '' : s.id)}
                          title={s.name}
                          className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${generateAssetStyle === s.id ? 'border-purple-400 bg-purple-100 text-purple-700' : 'border-background-tertiary bg-white text-label-secondary hover:border-purple-300'}`}
                        >
                          {s.icon || '🎨'} {s.name.split(' · ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Reference Image */}
                  <div className="mt-3">
                    <p className="text-[11px] text-label-tertiary mb-2">参考图片 (可选，生成会基于此图风格)</p>
                    <div className="flex items-center gap-3">
                      {generateAssetRefUrl ? (
                        <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-background-tertiary shrink-0 cursor-pointer group" onClick={() => { setLightboxUrl(generateAssetRefUrl); setLightboxIsVideo(false); }}>
                          <img src={generateAssetRefUrl} className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                          <button onClick={(e) => { e.stopPropagation(); setGenerateAssetRefUrl(''); }} className="absolute top-0.5 right-0.5 bg-black/50 p-0.5 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity"><X size={10} /></button>
                        </div>
                      ) : (
                        <div className="relative w-20 h-20 border-2 border-dashed border-background-tertiary rounded-lg flex flex-col items-center justify-center bg-white cursor-pointer hover:border-purple-300 transition shrink-0">
                          <Plus size={16} className="text-label-tertiary" />
                          <span className="text-[9px] text-label-quaternary mt-0.5">上传参考</span>
                          <input type="file" accept="image/*" className="absolute inset-0 opacity-0 cursor-pointer" onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const url = await uploadToSecureOSS(file);
                              setGenerateAssetRefUrl(url);
                              setShowGenerateAssetCharPicker(false);
                            } catch (err) {
                              alert('上传失败: ' + err.message);
                            }
                          }} />
                        </div>
                      )}
                      
                      {!generateAssetRefUrl && characters.length > 0 && (
                        <div 
                          className={`relative w-20 h-20 border-2 border-dashed rounded-lg flex flex-col items-center justify-center cursor-pointer transition shrink-0 ${showGenerateAssetCharPicker ? 'border-purple-500 bg-purple-50 text-purple-600' : 'border-background-tertiary bg-white text-label-secondary hover:border-purple-300'}`}
                          onClick={() => setShowGenerateAssetCharPicker(!showGenerateAssetCharPicker)}
                        >
                          <UserCircle size={16} className={showGenerateAssetCharPicker ? "text-purple-500" : "text-label-tertiary"} />
                          <span className="text-[9px] mt-0.5">选择角色</span>
                        </div>
                      )}

                      {freeAssets.filter(a => !a.isVideo).length > 0 && (
                        <div className="flex gap-1.5 overflow-x-auto">
                          {freeAssets.filter(a => !a.isVideo).map(a => (
                            <button
                              key={a.id}
                              onClick={() => setGenerateAssetRefUrl(a.url)}
                              className={`shrink-0 w-10 h-10 rounded-lg overflow-hidden border-2 transition-colors ${generateAssetRefUrl === a.url ? 'border-purple-500' : 'border-transparent hover:border-purple-300'}`}
                            >
                              <img src={a.url} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    
                    {/* Character Photos List (Collapsible) */}
                    {showGenerateAssetCharPicker && characters.length > 0 && !generateAssetRefUrl && (
                      <div className="mt-3 p-3 bg-white border border-purple-100 rounded-xl animate-fade-in">
                        <p className="text-[10px] text-label-secondary mb-2">选择已拍摄的角色照片作为参考：</p>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {characters.map(char => (
                            <button
                              key={char.id}
                              onClick={() => {
                                setGenerateAssetRefUrl(char.photo_url);
                                setShowGenerateAssetCharPicker(false);
                              }}
                              className="shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 border-transparent hover:border-purple-400 transition-colors bg-background"
                            >
                              <img src={char.photo_url} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="text-[10px] text-label-quaternary mt-2">使用 Gemini 生成图片，自动保存到素材库并添加为参考素材。</p>
                </div>
              )}

              {/* Character Asset Picker Panel */}
              {showCharacterAssetPicker && (
                <div className="w-full p-4 border border-background-tertiary rounded-xl bg-background-secondary animate-fade-in">
                  <div className="flex justify-between items-center mb-3">
                    <h4 className="text-sm font-bold text-label">选择角色作为参考素材</h4>
                    <button onClick={() => setShowCharacterAssetPicker(false)} className="text-label-secondary hover:text-label"><X size={16} /></button>
                  </div>
                  {characters.length === 0 ? (
                    <p className="text-sm text-label-secondary text-center py-4">暂无角色，请先在快捷模式中创建角色。</p>
                  ) : (
                    <div className="flex flex-wrap gap-3">
                      {characters.map(char => {
                        const alreadyAdded = freeAssets.some(a => a.url === char.photo_url);
                        return (
                          <button
                            key={char.id}
                            onClick={() => {
                              if (alreadyAdded || freeAssets.length >= 12) return;
                              const assetId = generateAssetId(char.photo_url);
                              const newAsset = { id: assetId, url: char.photo_url, isVideo: false, name: '识别中...' };
                              setFreeAssets(prev => [...prev, newAsset]);
                              describeAsset(char.photo_url).then(desc => {
                                setFreeAssets(prev => prev.map(a => a.id === assetId ? { ...a, name: desc } : a));
                              });
                              setShowCharacterAssetPicker(false);
                            }}
                            disabled={alreadyAdded || freeAssets.length >= 12}
                            className={`relative w-16 aspect-[3/4] rounded-lg overflow-hidden border-2 transition-colors ${alreadyAdded ? 'border-accent opacity-60' : 'border-transparent hover:border-accent'}`}
                          >
                            <img src={char.photo_url} className="w-full h-full object-cover" />
                            {alreadyAdded && <div className="absolute inset-0 bg-accent/20 flex items-center justify-center"><CheckCircle size={20} weight="fill" className="text-accent drop-shadow-md" /></div>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* History Asset Shortcuts */}
              {historyAssets.length > 0 && (
                <div className="w-full">
                  <p className="text-[11px] text-label-tertiary mb-2">历史素材 (点击快速添加)</p>
                  <div className="flex flex-wrap gap-2">
                    {historyAssets.map(asset => {
                      const alreadyAdded = freeAssets.some(a => a.url === asset.url);
                      return (
                        <button
                          key={asset.id}
                          onClick={() => {
                            if (!alreadyAdded && freeAssets.length < 12) {
                              setFreeAssets(prev => [...prev, { ...asset, id: Date.now() + Math.random() }]);
                            }
                          }}
                          disabled={alreadyAdded || freeAssets.length >= 12}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-all ${alreadyAdded ? 'border-accent/30 bg-accent/5 text-accent opacity-60' : 'border-background-tertiary bg-background-secondary text-label-secondary hover:border-accent/40 hover:bg-accent/5 hover:text-accent'}`}
                        >
                          <div className="w-5 h-5 rounded overflow-hidden shrink-0 bg-black">
                            {asset.isVideo ? <video src={asset.url} className="w-full h-full object-cover" /> : <img src={asset.url} className="w-full h-full object-cover" />}
                          </div>
                          <span className="max-w-[80px] truncate">{asset.name}</span>
                          {alreadyAdded ? <CheckCircle size={12} weight="fill" /> : <Plus size={12} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              
              {/* Textarea with Mention — hidden when generate panel is open */}
              {!showGenerateAssetPanel && (
              <div className="relative w-full">
                <textarea
                  ref={textareaRef}
                  value={freePrompt}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFreePrompt(val);
                    if (isPromptOptimized && val !== freePrompt) setIsPromptOptimized(false);
                    const cursor = e.target.selectionStart;
                    const textBeforeCursor = val.slice(0, cursor);
                    if (textBeforeCursor.endsWith('@')) {
                      const pos = getCaretCoordinates(e.target, cursor);
                      setAssetPickerPos({ top: pos.top, left: pos.left });
                      setShowAssetPicker(true);
                    } else {
                      setShowAssetPicker(false);
                    }
                  }}
                  placeholder="上传1-12个参考素材、输入文字，自由组合图、文、音、视频多元素，定义精彩互动。例如：@图片1 模仿 @视频1 的动作，音色参考 @音频1。"
                  className="w-full h-40 resize-none rounded-xl border border-background-tertiary bg-background p-4 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50"
                />
                {showAssetPicker && freeAssets.length > 0 && (
                  <div 
                    className="absolute bg-white border border-background-tertiary shadow-lg rounded-xl p-2 z-50 flex flex-col gap-1 min-w-[200px]"
                    style={{ 
                      top: `${assetPickerPos.top}px`, 
                      left: `${assetPickerPos.left}px`, 
                      transform: 'translateY(calc(-100% - 10px))' 
                    }}
                  >
                    <div className="text-xs text-label-secondary px-2 pb-1 border-b border-background-tertiary mb-1">选择要引用的素材</div>
                    {freeAssets.map(asset => (
                      <button 
                        key={asset.id} 
                        onClick={() => {
                          // Replace the @ with @asset.name(description)
                          const insertText = asset.name + '(' + asset.name + ')';
                          setFreePrompt(prev => {
                            const cursor = textareaRef.current?.selectionStart || prev.length;
                            const textBefore = prev.slice(0, cursor);
                            const textAfter = prev.slice(cursor);
                            if (textBefore.endsWith('@')) {
                              return textBefore + insertText + ' ' + textAfter;
                            }
                            return prev + insertText + ' ';
                          });
                          setShowAssetPicker(false);
                          setTimeout(() => textareaRef.current?.focus(), 0);
                        }}
                        className="flex items-center gap-2 hover:bg-background-secondary p-1.5 rounded-lg text-left"
                      >
                        <div className="w-6 h-6 rounded overflow-hidden shrink-0 bg-black">
                          {asset.isVideo ? <video src={asset.url} className="w-full h-full object-cover" /> : <img src={asset.url} className="w-full h-full object-cover" />}
                        </div>
                        <span className="text-sm font-medium">@{asset.name}</span>
                      </button>
                    ))}
                  </div>
                )}
                
                {/* Optimize Prompt Button */}
                <div className="absolute bottom-3 right-3">
                  <button
                    onClick={handleOptimizePrompt}
                    disabled={!freePrompt.trim() || isPromptOptimized || isOptimizingPrompt}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      isPromptOptimized 
                        ? 'bg-green-50 text-green-600 border border-green-200 cursor-not-allowed' 
                        : !freePrompt.trim() 
                          ? 'bg-background-tertiary text-label-tertiary cursor-not-allowed'
                          : 'bg-accent/10 text-accent hover:bg-accent hover:text-white border border-accent/20'
                    }`}
                  >
                    {isOptimizingPrompt ? (
                      <><CircleNotch size={14} className="animate-spin" /> 优化中...</>
                    ) : isPromptOptimized ? (
                      <><CheckCircle size={14} /> 已优化</>
                    ) : (
                      <><MagicWand size={14} /> 优化提示词</>
                    )}
                  </button>
                </div>
              </div>
              )}
            </div>            
            {!showGenerateAssetPanel && (
            <div className="flex flex-col sm:flex-row items-center justify-between border-t border-background-tertiary pt-6 mt-6 gap-4">
              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-center sm:justify-start">
                <div className="px-3 py-1 bg-background-secondary rounded-lg flex items-center gap-2 text-sm border border-background-tertiary text-label-secondary relative">
                  <Cube size={16}/> 
                  <select className="bg-transparent text-label-secondary font-medium appearance-none outline-none cursor-pointer pr-4" value={videoModel} onChange={e => setVideoModel(e.target.value)}>
                    <option value="ep-20260423195810-cx7nc">Seedance 2.0 Fast</option>
                    <option value="ep-20260423195810-pro">Seedance 2.0 Pro</option>
                  </select>
                </div>
                <div className="px-3 py-1 bg-background-secondary rounded-lg flex items-center gap-2 text-sm border border-background-tertiary text-label-secondary relative">
                  <VideoCamera size={16}/>
                  <select className="bg-transparent text-label-secondary font-medium appearance-none outline-none cursor-pointer pr-4" value={videoResolution} onChange={e => setVideoResolution(e.target.value)}>
                    <option value="480p">480P</option>
                    <option value="720p">720P</option>
                    <option value="1080p">1080P</option>
                  </select>
                </div>
                <div className="px-3 py-1 bg-background-secondary rounded-lg flex items-center gap-2 text-sm border border-background-tertiary text-label-secondary relative">
                  <MonitorPlay size={16}/>
                  <select className="bg-transparent text-label-secondary font-medium appearance-none outline-none cursor-pointer pr-4" value={videoRatio} onChange={e => setVideoRatio(e.target.value)}>
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16</option>
                    <option value="1:1">1:1</option>
                  </select>
                </div>
              </div>

              {/* Duration Slider */}
              <div className="w-full mt-2">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 text-sm text-label-secondary">
                    <Clock size={16}/>
                    <span className="font-medium">视频时长</span>
                  </div>
                  <span className="text-sm font-bold text-label tabular-nums">{freeDuration}s</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={15}
                  step={1}
                  value={freeDuration}
                  onChange={e => setFreeDuration(Number(e.target.value))}
                  className="w-full accent-accent h-2 rounded-full appearance-none cursor-pointer"
                  style={{
                    background: `linear-gradient(to right, var(--color-accent, #7c3aed) 0%, var(--color-accent, #7c3aed) ${((freeDuration - 3) / 12) * 100}%, #e5e7eb ${((freeDuration - 3) / 12) * 100}%, #e5e7eb 100%)`
                  }}
                />
                <div className="flex justify-between text-[10px] text-label-quaternary mt-1 px-0.5">
                  <span>3s</span>
                  <span>6s</span>
                  <span>9s</span>
                  <span>12s</span>
                  <span>15s</span>
                </div>
              </div>
              
              {/* Cost + Generate */}
              <div className="flex items-center justify-between w-full mt-2">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 text-accent font-semibold text-base">
                    <Coin size={20} weight="fill" />
                    <span className="tabular-nums">{freeModeCost}</span>
                  </div>
                  <span className="text-xs text-label-quaternary">
                    ({RESOLUTION_CREDITS_PER_SEC[videoResolution]}积分/秒 × {freeDuration}秒)
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleFreeSegmentGenerate(freeSegments.length > 0 ? freeSegments[freeSegments.length - 1]?.url : null)}
                    disabled={freeSegmentGenerating || (!freePrompt && freeAssets.length === 0)}
                    className="bg-accent text-white px-6 py-2.5 rounded-full font-medium hover:bg-accent/90 disabled:opacity-50 transition shadow-md shadow-accent/20 flex items-center gap-2"
                  >
                    {freeSegmentGenerating ? <><CircleNotch size={16} className="animate-spin" /> 生成中...</> : <><FilmSlate size={16} /> {freeSegments.length > 0 ? '续作下一段' : '生成片段'}</>}
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>

          {/* ── Segment Timeline ── */}
          {freeSegments.length > 0 && (
            <div className="animate-fade-in bg-white border border-background-secondary rounded-3xl p-8 shadow-sm space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-label flex items-center gap-2"><FilmStrip size={22} className="text-accent" /> 片段时间线 ({freeSegments.length} 段)</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => { loadLibraryVideos(); setShowLibraryPicker(true); }} className="px-4 py-2 bg-background-secondary hover:bg-background-tertiary rounded-lg text-sm font-medium text-label transition-colors flex items-center gap-1.5">
                    <ListPlus size={16} /> 从视频库添加
                  </button>
                  <button
                    onClick={handleDownloadAll}
                    className="px-4 py-2 bg-background-secondary hover:bg-background-tertiary rounded-lg text-sm font-medium text-label transition-colors flex items-center gap-1.5"
                  >
                    <DownloadSimple size={16} /> 下载所有视频
                  </button>
                  <button
                    onClick={handleMergeSegments}
                    disabled={isMergingSegments || freeSegments.filter(s => s.status === 'ready').length < 2}
                    className="px-5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50 transition flex items-center gap-1.5"
                  >
                    {isMergingSegments ? <><CircleNotch size={14} className="animate-spin" /> 合并中 {mergeProgress}%</> : <><MagicWand size={16} /> 合成视频</>}
                  </button>
                </div>
              </div>

              {/* Library Picker Modal */}
              {showLibraryPicker && (
                <div className="p-4 border border-background-tertiary rounded-xl bg-background-secondary animate-fade-in">
                  <div className="flex justify-between items-center mb-4">
                    <h4 className="text-sm font-bold text-label">选择已有视频</h4>
                    <button onClick={() => setShowLibraryPicker(false)} className="text-label-secondary hover:text-label"><X size={16} /></button>
                  </div>
                  {isLoadingLibrary ? (
                    <div className="py-8 flex justify-center"><CircleNotch size={24} className="animate-spin text-accent" /></div>
                  ) : libraryVideos.length === 0 ? (
                    <p className="text-sm text-label-secondary text-center py-6">暂无已保存的视频</p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-60 overflow-y-auto">
                      {libraryVideos.map(v => (
                        <button key={v.id} onClick={() => handleAddLibrarySegment(v)} className="relative aspect-video rounded-lg overflow-hidden border-2 border-transparent hover:border-accent transition-colors bg-black group">
                          {v.cover ? <img src={v.cover} className="w-full h-full object-cover" /> : <video src={v.video} className="w-full h-full object-cover" />}
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"><Plus size={20} className="text-white" /></div>
                          <div className="absolute bottom-0 inset-x-0 bg-black/60 p-1"><p className="text-[9px] text-white truncate">{v.title || 'Untitled'}</p></div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Segment Cards */}
              <div className="flex gap-4 overflow-x-auto pb-2">
                {freeSegments.map((seg, idx) => (
                  <div 
                    key={seg.id} 
                    className="relative shrink-0 w-48 rounded-xl border border-background-tertiary overflow-hidden bg-background group cursor-pointer hover:border-accent/50 transition-colors"
                    onClick={() => {
                      if (seg.status === 'ready' && seg.assets) {
                        setFreePrompt(seg.prompt || '');
                        setFreeAssets(seg.assets.map(a => ({ ...a })));
                      }
                    }}
                  >
                    {seg.status === 'ready' && seg.url ? (
                      <video src={seg.url} className="w-full aspect-video object-cover bg-black" controls onClick={e => e.stopPropagation()} />
                    ) : (
                      <div className="w-full aspect-video bg-background-secondary flex items-center justify-center">
                        <CircleNotch size={24} className="animate-spin text-accent" />
                      </div>
                    )}
                    <div className="p-2">
                      <p className="text-[11px] text-label-secondary truncate">#{idx + 1} {seg.prompt || '片段'}</p>
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] text-label-quaternary">{seg.duration ? `${seg.duration}s` : ''} {seg.status === 'generating' ? '生成中...' : '就绪'}</p>
                        {seg.status === 'ready' && seg.assets?.length > 0 && (
                          <span className="text-[9px] text-accent">素材×{seg.assets.length}</span>
                        )}
                      </div>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); handleRemoveSegment(seg.id); }} className="absolute top-1 right-1 bg-black/50 p-1 rounded-full text-white opacity-0 group-hover:opacity-100 transition-opacity"><X size={12} /></button>
                    {idx < freeSegments.length - 1 && <div className="absolute top-1/2 -right-3 transform -translate-y-1/2 text-label-quaternary z-10"><ArrowRight size={14} /></div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Saved Segments History ── */}
          <div className="bg-white border border-background-secondary rounded-3xl p-6 shadow-sm">
            <h3 className="text-base font-bold text-label mb-4 flex items-center gap-2"><FilmStrip size={20} className="text-accent" /> 历史片段</h3>
            {savedSegments.length === 0 && !isLoadingSavedSegments ? (
              <p className="text-sm text-label-secondary text-center py-6">暂无历史片段，生成视频后将自动保存在此处。</p>
            ) : (
              <div className="space-y-3">
                {savedSegments.map(seg => (
                  <div key={seg.id} className="flex items-center gap-4 p-3 rounded-xl border border-background-tertiary hover:border-accent/30 transition-colors bg-background">
                    <div className="w-28 shrink-0 aspect-video bg-black rounded-lg overflow-hidden">
                      <video src={seg.video} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-label truncate">{seg.title || '片段'}</p>
                      <p className="text-[11px] text-label-quaternary mt-0.5">{new Date(seg.created_at).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                    <button
                      onClick={() => {
                        const alreadyInTimeline = freeSegments.some(s => s.url === seg.video);
                        if (!alreadyInTimeline) {
                          setFreeSegments(prev => [...prev, {
                            id: Date.now(),
                            url: seg.video,
                            prompt: seg.title || '历史片段',
                            duration: null,
                            status: 'ready',
                            assets: []
                          }]);
                        }
                      }}
                      className="px-3 py-1.5 bg-background-secondary hover:bg-background-tertiary rounded-lg text-xs font-medium text-label transition-colors shrink-0"
                    >
                      加入时间线
                    </button>
                  </div>
                ))}
              </div>
            )}
            {isLoadingSavedSegments && (
              <div className="flex justify-center py-4"><CircleNotch size={20} className="animate-spin text-accent" /></div>
            )}
            {hasMoreSavedSegments && !isLoadingSavedSegments && savedSegments.length > 0 && (
              <button
                onClick={() => loadSavedSegments(savedSegmentsPage + 1, true)}
                className="w-full mt-4 py-2.5 bg-background-secondary hover:bg-background-tertiary rounded-xl text-sm font-medium text-label-secondary transition-colors"
              >
                加载更多
              </button>
            )}
          </div>
          </>
        )}

        {generationMode === 'quick' && (
          <>
            {/* Wizard Header / Breadcrumbs */}
            <div className="flex items-center justify-between mb-2">
          {step > 0 && step < 4 && (
            <button onClick={() => setStep(s => s - 1)} className="p-2 -ml-2 rounded-full hover:bg-background-secondary text-label-secondary transition-colors">
              <ArrowLeft size={20} />
            </button>
          )}
          <h1 className="text-xl font-semibold text-label">
            {step === 0 && "Step 1/4: 选择角色 (Select Character)"}
            {step === 1 && "Step 2/4: 描绘你的故事 (Story Idea)"}
            {step === 2 && "Step 3/4: 确定视觉风格 (Visual Style)"}
            {step === 3 && "Step 4/4: 确认剧本分镜 (Review Script)"}
            {step === 4 && "NeoAI 渲染总控 (Render Station)"}
          </h1>
          <div className="flex gap-2">
            {[0,1,2,3,4].map(s => (
              <div key={s} className={`h-1.5 w-6 rounded-full transition-colors ${step >= s ? 'bg-accent' : 'bg-background-tertiary'}`} />
            ))}
          </div>
          {step > 0 && renderProgress !== 4 && (
            <button onClick={handleRestartWorkflow} className="p-2 -mr-2 rounded-full hover:bg-red-50 text-label-secondary hover:text-red-500 transition-colors ml-4" title="取消并重新开始">
              <X size={20} />
            </button>
          )}
        </div>

        {/* ── STEP 0: SELECT CHARACTER ── */}
        {step === 0 && (
          <div className="animate-fade-in bg-white border border-background-secondary rounded-3xl p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-label mb-2">选择参演角色</h2>
            <p className="text-sm text-label-secondary mb-8">我们将提取该角色的核心身份特征用于故事演绎。</p>
            
            {isAddingCharacter ? (
              <InlineCharacterCreator 
                onCancel={() => setIsAddingCharacter(false)} 
                onSuccess={(newChar) => {
                  setCharacters(prev => [newChar, ...prev]);
                  setSelectedCharacterId(newChar.id);
                  setIsAddingCharacter(false);
                }} 
              />
            ) : isLoadingCharacters ? (
              <div className="py-20 flex justify-center"><CircleNotch size={32} className="animate-spin text-accent" /></div>
            ) : characters.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center border-2 border-dashed border-background-tertiary rounded-2xl bg-background-secondary">
                <ImageIcon size={48} className="text-label-quaternary mb-4" />
                <h3 className="text-lg font-medium text-label mb-2">尚无角色</h3>
                <p className="text-sm text-label-secondary mb-6 max-w-sm">您需要先通过拍摄照片建立一个角色，才能开始生成故事。</p>
                <button 
                  onClick={() => setIsAddingCharacter(true)} 
                  className="px-6 py-3 bg-label text-background rounded-full font-medium"
                >
                  打开摄像头建立角色
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {characters.filter(char => {
                    if (showGeneratedChars) return true;
                    try {
                      const features = typeof char.identity_features === 'string' ? JSON.parse(char.identity_features) : (char.identity_features || {});
                      return features.createdVia !== 'generated_concept';
                    } catch(e) { return true; }
                  }).map(char => (
                    <button
                      key={char.id}
                      onClick={() => setSelectedCharacterId(char.id)}
                      className={`relative aspect-[3/4] rounded-2xl overflow-hidden border-2 transition-all ${selectedCharacterId === char.id ? 'border-accent ring-4 ring-accent/20' : 'border-transparent hover:border-accent/50'}`}
                    >
                      <img src={char.photo_url} alt="Character" className="w-full h-full object-cover" />
                      {(() => {
                         try {
                           const feats = typeof char.identity_features === 'string' ? JSON.parse(char.identity_features) : (char.identity_features || {});
                           return feats.createdVia === 'generated_concept' ? (
                             <div className="absolute bottom-0 left-0 right-0 bg-black/60 backdrop-blur text-white text-[10px] py-1 text-center font-medium">
                               AI 衍生模型
                             </div>
                           ) : null;
                         } catch(e) { return null; }
                      })()}
                      {selectedCharacterId === char.id && (
                        <div className="absolute top-2 right-2 bg-accent text-white rounded-full p-1 shadow-md">
                          <CheckCircle weight="fill" size={20} />
                        </div>
                      )}
                    </button>
                  ))}
                  
                  {(() => {
                    const baseCharacters = characters.filter(char => {
                      try {
                        const features = typeof char.identity_features === 'string' ? JSON.parse(char.identity_features) : (char.identity_features || {});
                        return features.createdVia !== 'generated_concept';
                      } catch(e) { return true; }
                    });
                    const maxCharacters = (userTier === 'studio' || userTier === 'creator') ? 9 : (userTier === 'starter' ? 3 : 1);
                    const canAddMore = baseCharacters.length < maxCharacters;
                    
                    return (
                      <button
                        onClick={() => {
                          if (canAddMore) {
                            setIsAddingCharacter(true);
                          } else {
                            window.dispatchEvent(new CustomEvent('NEOAI_UPGRADE_MODAL', { detail: { feature: 'character_slots' } }));
                            alert(`订阅限制: 您的 ${userTier.toUpperCase()} 套餐最多只能创建 ${maxCharacters} 个角色。请升级获取更多角色槽位！`);
                          }
                        }}
                        className={`flex flex-col items-center justify-center gap-2 aspect-[3/4] rounded-2xl border-2 border-dashed transition-colors ${
                          canAddMore
                            ? 'border-background-tertiary hover:border-accent/50 hover:bg-background-secondary text-label-secondary hover:text-accent cursor-pointer'
                            : 'border-background-tertiary/50 bg-background-secondary/30 text-label-quaternary cursor-not-allowed opacity-60'
                        }`}
                        title={!canAddMore ? '已达您的订阅套餐上限' : '创建新角色'}
                      >
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center mb-1 ${canAddMore ? 'bg-background-tertiary' : 'bg-background-tertiary/30'}`}>
                          <span className="text-xl leading-none font-medium">+</span>
                        </div>
                        <span className="text-sm font-medium">新建角色</span>
                        <span className="text-[10px] opacity-70 block mt-1">({baseCharacters.length}/{maxCharacters})</span>
                      </button>
                    );
                  })()}
                </div>

                <div className="mt-4">
                  <label className="flex items-center gap-2 text-sm text-label-secondary cursor-pointer w-max hover:text-label transition-colors">
                    <input 
                      type="checkbox" 
                      checked={showGeneratedChars} 
                      onChange={e => setShowGeneratedChars(e.target.checked)} 
                      className="rounded accent-accent h-4 w-4 border-background-tertiary"
                    />
                    显示历史 AI 生成角色
                  </label>
                </div>

                <div className="mt-8 flex justify-end">
                  <button
                    onClick={handleNextToIdea}
                    disabled={!selectedCharacterId}
                    className="px-8 py-3 bg-label text-background rounded-xl font-medium flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
                  >
                    下一步: 构思剧情 <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── STEP 1: TRANSCRIPT ── */}
        {step === 1 && (
          <div className="animate-fade-in bg-white border border-background-secondary rounded-3xl p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-label mb-2">一句话 · 创宇宙</h2>
            <p className="text-sm text-label-secondary mb-8">NeoAI 需要您的基础概念来召唤我们的编剧大模型。</p>
            
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-label mb-2">故事描述 (Transcript)</label>
                <textarea
                  value={transcript}
                  onChange={e => setTranscript(e.target.value)}
                  placeholder="例如: 一个咖啡师在午后阳光下煮一杯特别的咖啡，最后抬头微笑..."
                  rows={4}
                  className="w-full resize-none rounded-2xl border border-background-tertiary bg-background px-4 py-3 text-base text-label placeholder-label-quaternary focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 transition-all"
                />

                {/* Creative Prompt Bubbles */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {promptBubbles.map(({ emoji, text }, idx) => (
                    <button
                      key={idx + '-' + text.substring(0, 5)}
                      type="button"
                      onClick={() => setTranscript(text)}
                      className="group flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-background-tertiary bg-background-secondary text-xs text-label-secondary hover:border-accent/40 hover:bg-accent/5 hover:text-accent active:scale-95 transition-all duration-150 animate-fade-in"
                    >
                      <span>{emoji}</span>
                      <span className="max-w-[120px] truncate">{text}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-label mb-2">成片类型 (Video Type)</label>
                <div className="grid grid-cols-2 gap-3">
                  {VIDEO_TYPES.map(vt => (
                    <button
                      key={vt.id}
                      onClick={() => setVideoType(vt.id)}
                      className={`p-3 rounded-xl border text-left transition-all ${videoType === vt.id ? 'bg-accent/5 text-accent border-accent/50 ring-1 ring-accent/20' : 'bg-background border-background-tertiary text-label-secondary hover:border-accent/30 hover:bg-background-secondary'}`}
                    >
                      <span className="text-sm font-medium">{vt.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-10 flex justify-end flex-wrap gap-4">
              <button
                onClick={handleNextToStyle}
                disabled={!transcript.trim()}
                className="px-8 py-3 bg-label text-background rounded-xl font-medium flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                下一步: 选择风格 <ArrowRight size={18} />
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 2: STYLE ── */}
        {step === 2 && (
          <div className="animate-fade-in bg-white border border-background-secondary rounded-3xl p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-label mb-2">选择视觉语言</h2>
            <p className="text-sm text-label-secondary mb-8">我们将以此风格为您生成角色概念图及最终成片。(部分写实风格将触发真人合规审核)</p>
            
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {STYLES.slice(stylePage * 9, (stylePage + 1) * 9).map(style => (
                <button
                  key={style.id}
                  onClick={() => { setSelectedStyle(style.id); setSelectedStyleName(style.name); }}
                  className={`relative flex flex-col items-center justify-center gap-3 p-6 rounded-2xl border-2 transition-all bg-gradient-to-br ${style.color} ${selectedStyle === style.id ? 'border-accent shadow-md shadow-accent/20 scale-[1.02] bg-white' : `${style.border} hover:border-label-tertiary opacity-80 hover:opacity-100`}`}
                >
                  {selectedStyle === style.id && (
                    <div className="absolute top-3 right-3 text-accent"><CheckCircle weight="fill" size={20} /></div>
                  )}
                  <ImageIcon size={32} weight={selectedStyle === style.id ? 'duotone' : 'light'} className={selectedStyle === style.id ? 'text-accent' : 'text-label-tertiary'} />
                  <div className="text-center">
                    <p className="text-sm font-medium text-label">{style.name}</p>
                    <p className="text-[11px] text-label-secondary mt-1">{style.category}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Pagination Controls */}
            {STYLES.length > 9 && (
              <div className="mt-8 flex items-center justify-center gap-4">
                <button 
                  onClick={() => setStylePage(p => Math.max(0, p - 1))}
                  disabled={stylePage === 0}
                  className="p-2 rounded-full hover:bg-background-secondary disabled:opacity-30 disabled:hover:bg-transparent transition"
                >
                  <ArrowLeft size={20} />
                </button>
                <div className="flex gap-2">
                  {Array.from({ length: Math.ceil(STYLES.length / 9) }).map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setStylePage(idx)}
                      className={`w-2 h-2 rounded-full transition-colors ${stylePage === idx ? 'bg-accent w-6' : 'bg-background-tertiary hover:bg-background-secondary'}`}
                    />
                  ))}
                </div>
                <button 
                  onClick={() => setStylePage(p => Math.min(Math.ceil(STYLES.length / 9) - 1, p + 1))}
                  disabled={stylePage >= Math.ceil(STYLES.length / 9) - 1}
                  className="p-2 rounded-full hover:bg-background-secondary disabled:opacity-30 disabled:hover:bg-transparent transition"
                >
                  <ArrowRight size={20} />
                </button>
              </div>
            )}

            <div className="mt-10 flex justify-end flex-wrap gap-4">
              <button
                onClick={() => handleGenerateScript(false)}
                disabled={!selectedStyle}
                className="px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20 rounded-xl font-medium flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                唤醒 AI 编剧 <Sparkle size={18} />
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 3: SCREENWRITER ── */}
        {step === 3 && (
          <div className="animate-fade-in bg-white border border-background-secondary rounded-3xl p-8 shadow-sm">
            
            {isGeneratingScript ? (
              <div className="flex flex-col items-center justify-center py-20 text-center space-y-6">
                <div className="relative">
                  <div className="absolute inset-0 bg-accent/20 rounded-full blur-xl animate-pulse" />
                  <Sparkle size={48} className="text-accent animate-spin-slow relative z-10" />
                </div>
                <div>
                  <h3 className="text-lg font-medium text-label mb-2">NeoAI 编剧模型正在生成剧本...</h3>
                  <p className="text-sm text-label-secondary">正在将您的一句话扩展为专业分镜、镜头运动和合成提示词。</p>
                </div>
              </div>
            ) : generatedScript ? (
              <div className="space-y-6">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-accent/10 text-accent text-xs font-semibold uppercase tracking-wider rounded-full mb-3">
                     <CheckCircle size={14} /> 剧本生成成功
                  </div>
                  <h2 className="text-xl font-bold text-label mb-2">剧情摘要</h2>
                  <p className="text-sm text-label-secondary leading-relaxed p-4 bg-background-secondary rounded-xl border border-background-tertiary">
                    {generatedScript.summary}
                  </p>
                </div>

                <div>
                  <h2 className="text-lg font-bold text-label mb-4">生成的分镜拆解 (Shots)</h2>
                  <div className="space-y-3">
                    {generatedScript.shots.map(shot => (
                      <div key={shot.number} className="flex gap-4 p-4 rounded-xl border border-background-tertiary hover:border-accent/30 transition-colors">
                         <div className="w-8 h-8 rounded-full bg-background-tertiary flex items-center justify-center font-bold text-xs text-label-secondary flex-shrink-0">
                           {shot.number}
                         </div>
                         <div>
                           <p className="text-sm font-medium text-label mb-1">
                             <FilmStrip size={14} className="inline mr-1 text-label-tertiary align-text-bottom" />
                             {shot.camera} ({shot.duration}s)
                           </p>
                           <p className="text-xs text-label-secondary">{shot.action}</p>
                         </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-8 flex justify-end flex-wrap gap-4">
                  <button onClick={() => setStep(2)} className="px-6 py-3 border border-background-tertiary text-label-secondary rounded-xl hover:bg-background-secondary transition">
                    重新调整
                  </button>
                  <button onClick={() => handleGenerateScript(true)} className="px-6 py-3 border border-background-tertiary text-label-secondary rounded-xl hover:bg-background-secondary transition flex items-center gap-2">
                    <ArrowsClockwise size={18} /> 重新生成剧本
                  </button>
                  <button
                    onClick={handleNextToRender}
                    className="px-8 py-3 bg-label text-background rounded-xl font-medium flex items-center gap-2 hover:opacity-90 transition"
                  >
                    确认，进入渲染总控 <VideoCamera size={18} />
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
        </>
        )}

        {/* ── STEP 4: RENDER STATION ── */}
        {step === 4 && (
          <div className="animate-fade-in bg-white border border-background-secondary rounded-3xl p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-label mb-2">影片渲染站</h2>
            <p className="text-sm text-label-secondary mb-10">Neo-Video 2.0 引擎正在接管任务，请耐心等待。</p>

            <div className="space-y-8 max-w-md mx-auto">
              
              {/* Concept Generation Step */}
              <div className={`flex items-start gap-4 transition-opacity duration-500 ${renderProgress >= 1 ? 'opacity-100' : 'opacity-30'}`}>
                <div className="mt-0.5">
                  {renderProgress > 1 ? <CheckCircle size={24} className="text-green-500" weight="fill" /> : renderProgress === 1 ? <CircleNotch size={24} className="text-accent animate-spin" /> : <div className="w-6 h-6 border-2 border-background-tertiary rounded-full" />}
                </div>
                <div>
                  <h4 className={`text-base font-medium ${renderProgress >= 1 ? 'text-label' : 'text-label-tertiary'}`}>1. 角色设定图生成</h4>
                  <p className="text-xs text-label-secondary mt-1">融合 Source Character 与 {selectedStyle} 风格。</p>
                </div>
              </div>

              {/* Concept Review Step UI */}
              {renderProgress === 1.5 && (finalConceptUrl || isContinuation) && (
                <div className="mt-8 pt-8 border-t border-background-secondary animate-fade-in text-center">
                   <div className="inline-flex w-12 h-12 bg-blue-500/10 text-blue-500 rounded-full items-center justify-center mb-4">
                     <CheckCircle size={24} weight="fill" />
                   </div>
                   <h3 className="text-lg font-bold text-label mb-2">
                     {isContinuation ? '准备生成分支视频' : '图片生成完毕'}
                   </h3>
                   <p className="text-sm text-label-secondary mb-6">
                     {isContinuation ? '请配置视频生成选项，无误后启动全自动视频渲染流水线。' : '请预览并确认首帧参考图，无误后启动全自动视频渲染流水线。'}
                   </p>
                   
                   {finalConceptUrl && (
                     <div className="my-6">
                       <img src={finalConceptUrl} alt="Concept Art" className="w-full max-h-72 object-contain rounded-xl shadow-lg border border-background-tertiary bg-black/5" />
                     </div>
                   )}
                   
                   {/* Advanced Options for Video */}
                   <div className="mb-6 bg-background-secondary/50 rounded-xl p-4 text-left border border-background-tertiary">
                     <h4 className="text-sm font-semibold text-label mb-3 flex items-center gap-2"><Sparkle size={16} className="text-accent" /> 视频生成选项</h4>
                     <div className="grid grid-cols-2 gap-4">
                       <div>
                         <label className="block text-xs text-label-secondary mb-1">分辨率 (Resolution)</label>
                         <select 
                           value={videoResolution} 
                           onChange={e => setVideoResolution(e.target.value)}
                           className="w-full bg-background border border-background-tertiary rounded-lg px-3 py-2 text-sm text-label focus:border-accent/50 outline-none transition"
                         >
                           <option value="480p">480p (Standard)</option>
                           <option value="720p" disabled={tier === 'free'}>720p (Creator/Studio)</option>
                           <option value="1080p" disabled={tier !== 'studio'}>1080p (Studio Only)</option>
                         </select>
                       </div>
                       <div>
                         <label className="block text-xs text-label-secondary mb-1">模型引擎 (Model Engine)</label>
                         <select 
                           value={videoModel} 
                           onChange={e => setVideoModel(e.target.value)}
                           className="w-full bg-background border border-background-tertiary rounded-lg px-3 py-2 text-sm text-label focus:border-accent/50 outline-none transition"
                         >
                           <option value="ep-20260423195810-cx7nc">Seedance Fast</option>
                           <option value="ep-20260423195732-8mpzm" disabled={tier === 'free'}>Seedance Normal (Creator/Studio)</option>
                         </select>
                       </div>
                     </div>
                   </div>
                   
                   <button onClick={handleGenerateVideo} className="px-8 py-3.5 mt-2 bg-label text-background rounded-xl font-medium w-full flex items-center justify-center gap-2 hover:opacity-90 transition">
                     {isContinuation ? '确认配置，合成视频' : '确认图片，合成视频'} <VideoCamera size={18} />
                   </button>
                   {!isContinuation && (
                     <button onClick={handleNextToRender} className="px-8 py-3 bg-transparent text-label-secondary rounded-xl font-medium w-full flex items-center justify-center gap-2 hover:bg-background-secondary transition">
                       <ArrowsClockwise size={18} /> 不太满意，重新生成角色设定图
                     </button>
                   )}
                </div>
              )}

              {/* Review Step */}
              <div className={`flex items-start gap-4 transition-opacity duration-500 ${renderProgress >= 2 ? 'opacity-100' : 'opacity-30'}`}>
                <div className="mt-0.5">
                  {renderProgress > 2 ? <CheckCircle size={24} className="text-green-500" weight="fill" /> : renderProgress === 2 ? <CircleNotch size={24} className="text-accent animate-spin" /> : <div className="w-6 h-6 border-2 border-background-tertiary rounded-full" />}
                </div>
                <div>
                  <h4 className={`text-base font-medium ${renderProgress >= 2 ? 'text-label' : 'text-label-tertiary'}`}>2. 真人合规审核</h4>
                  <p className="text-xs text-label-secondary mt-1">提交至 Ark 平台核验图片合规性。</p>
                </div>
              </div>

              {/* Video Step */}
              <div className={`flex items-start gap-4 transition-opacity duration-500 ${renderProgress >= 3 ? 'opacity-100' : 'opacity-30'}`}>
                <div className="mt-0.5">
                  {renderProgress > 3 ? <CheckCircle size={24} className="text-green-500" weight="fill" /> : renderProgress === 3 ? <CircleNotch size={24} className="text-accent animate-spin" /> : <div className="w-6 h-6 border-2 border-background-tertiary rounded-full" />}
                </div>
                <div>
                  <h4 className={`text-base font-medium ${renderProgress >= 3 ? 'text-label' : 'text-label-tertiary'}`}>3. 渲染终端成片</h4>
                  <p className="text-xs text-label-secondary mt-1">调用视频大模型将分镜合成为完整影片。</p>
                </div>
              </div>

              {/* Cloudflare Stream Step */}
              <div className={`flex items-start gap-4 transition-opacity duration-500 ${renderProgress >= 3.5 ? 'opacity-100' : 'opacity-30'}`}>
                <div className="mt-0.5">
                  {renderProgress > 3.5 ? <CheckCircle size={24} className="text-green-500" weight="fill" /> : renderProgress === 3.5 ? <CircleNotch size={24} className="text-accent animate-spin" /> : <div className="w-6 h-6 border-2 border-background-tertiary rounded-full" />}
                </div>
                <div>
                  <h4 className={`text-base font-medium ${renderProgress >= 3.5 ? 'text-label' : 'text-label-tertiary'}`}>4. 自动化全球 CDN 部署</h4>
                  <p className="text-xs text-label-secondary mt-1">同步最终成片到 Cloudflare Stream 加速网络。</p>
                </div>
              </div>

              {renderProgress === 4 && (
                <div className="mt-10 pt-8 border-t border-background-secondary animate-fade-in text-center">
                   <div className="inline-flex w-16 h-16 bg-green-500/10 text-green-500 rounded-full items-center justify-center mb-4">
                     <CheckCircle size={32} weight="fill" />
                   </div>
                   <h3 className="text-lg font-bold text-label mb-2">Generation complete</h3>
                  <p className="text-sm text-label-secondary mb-6">Your video is ready. We're syncing it to the global edge CDN for permanent hosting.</p>
                   
                   {previewVideoUrl && (
                     <div className="my-6">
                       <div className="relative aspect-video bg-black rounded-xl overflow-hidden shadow-lg border border-background-tertiary">
                         <video 
                           src={previewVideoUrl} 
                           controls 
                           autoPlay 
                           style={{ width: '100%', height: '100%', objectFit: 'contain' }} 
                           className="w-full h-full block"
                           onEnded={() => setIsVideoEnded(true)}
                           onPlay={() => setIsVideoEnded(false)}
                         />
                         {isVideoEnded && (
                           <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-20 pointer-events-auto">
                             <div className="absolute inset-0 bg-black/40 backdrop-blur-sm pointer-events-none" />
                             <button
                               onClick={() => {
                                 setIsVideoEnded(false);
                                 const v = document.querySelector('video');
                                 if(v) { v.currentTime=0; v.play(); }
                               }}
                               aria-label="Replay"
                               className="w-16 h-16 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center cursor-pointer hover:bg-black/80 transition-colors relative z-10"
                             >
                               <ArrowLeft size={28} weight="bold" className="text-white transform rotate-[180deg]" /> 
                             </button>
                             <button
                               onClick={() => {
                                 const title = currentScript?.title || 'Untitled story';
                                 localStorage.setItem('uvera_story_draft', JSON.stringify({
                                    transcript: `[Continuation] Previously on "${title}". Continue the story into the next episode.`,
                                    referenceVideoUrl: previewVideoUrl,
                                    continuationTitle: title,
                                    isContinuation: true,
                                    step: 0
                                  }));
                                  window.location.reload();
                               }}
                               className="px-6 h-10 rounded-full text-white text-[15px] font-semibold cursor-pointer shadow-lg relative z-10"
                               style={{
                                 background: 'rgba(255,255,255,0.2)',
                                 backdropFilter: 'blur(12px)',
                                 border: '1px solid rgba(255,255,255,0.3)',
                               }}
                             >
                               Continue this story
                             </button>
                           </div>
                         )}
                         {tier === 'free' && (
                           <div className="absolute bottom-16 right-4 text-white/80 text-xs font-bold pointer-events-none drop-shadow-md z-10 bg-black/40 px-2 py-1 rounded">
                             create by uvera.ai
                           </div>
                         )}
                       </div>
                       <p className="mt-3 text-[11px] text-label-quaternary flex items-center justify-center gap-1">
                         <CheckCircle size={12} weight="fill" className="text-green-500/70" />
                         MP4 plays instantly; Cloudflare Stream adaptive transcode finishes in the background.
                       </p>
                     </div>
                   )}

                   {/* Publishing Settings — authorization opt-ins persisted to
                     * recommended_content.allow_branch / .allow_recast. Backend RLS
                     * + Branch/Recast creation校验 仍待费完成（docs/COMPLIANCE.md §2/§3）. */}
                   {insertedWorkId && (
                     <div className="mt-6 mb-6 max-w-lg mx-auto text-left liquid-glass rounded-2xl p-5">
                       <h4 className="text-[11px] font-semibold text-label-secondary uppercase tracking-wider mb-4">
                         Publishing Settings
                       </h4>

                       <label className="flex items-start gap-3 cursor-pointer group">
                         <input
                           type="checkbox"
                           checked={allowBranch}
                           onChange={(e) => setAllowBranch(e.target.checked)}
                           className="mt-1 w-4 h-4 cursor-pointer"
                           style={{ accentColor: 'var(--color-accent)' }}
                         />
                         <span className="flex-1">
                           <span className="flex items-center gap-1.5 text-[15px] font-medium text-label">
                             <TreeStructure size={16} weight="bold" />
                             Allow Branch
                           </span>
                           <span className="block text-[12px] text-label-tertiary leading-snug mt-1">
                             Let others continue your story in new directions while keeping the style, setting, and characters.
                           </span>
                         </span>
                       </label>

                       <div className="border-t border-background-tertiary my-4" />

                       <label className={`flex items-start gap-3 group ${recastDisabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                         <input
                           type="checkbox"
                           checked={allowRecast}
                           onChange={(e) => setAllowRecast(e.target.checked)}
                           disabled={recastDisabled}
                           className="mt-1 w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                           style={{ accentColor: 'var(--color-accent)' }}
                         />
                         <span className="flex-1">
                           <span className="flex items-center gap-1.5 text-[15px] font-medium text-label">
                             <UserSwitch size={16} weight="bold" />
                             Allow Recast
                           </span>
                           <span className="block text-[12px] text-label-tertiary leading-snug mt-1">
                             {recastDisabled
                               ? "Not available — this work contains others' protected Avatars."
                               : 'Let others use their own Avatar in place of characters.'}
                           </span>
                         </span>
                       </label>

                       <p className="mt-4 text-[11px] text-label-quaternary">
                         By publishing, you agree to the{' '}
                         <a
                           href="#"
                           onClick={(e) => e.preventDefault()}
                           className="inline-flex items-center gap-0.5 text-accent hover:opacity-80"
                         >
                           Content License Terms
                           <ArrowSquareOut size={10} weight="bold" />
                         </a>
                         .
                       </p>
                     </div>
                   )}

                   <div className="flex flex-wrap justify-center gap-4">
                     <button onClick={() => { localStorage.removeItem('uvera_story_draft'); window.location.reload(); }} className="px-6 py-2.5 bg-background-secondary hover:bg-background-tertiary text-label rounded-xl font-medium transition">
                       Start a new creation
                     </button>
                     {insertedWorkId && (
                       <button onClick={handlePublishToFeed} disabled={isPublishing} className="px-6 py-2.5 flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl font-medium transition disabled:opacity-50">
                         {isPublishing ? 'Publishing…' : 'Publish to World Feed'} <ArrowRight size={18} />
                       </button>
                     )}
                   </div>
                </div>
              )}

            </div>
          </div>
        )}

      </div>
      )}
      </>
      )}
      <button id="auto-generate-video-btn" onClick={handleGenerateVideo} className="hidden" />
    </div>
  );
}
