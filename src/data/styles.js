// §2026-05-23 fei: 全面重写为 21 个风格 + 5 个新分类。
//
// 设计原则（与之前的 v1/v2 区别）：
//   1. 围绕 GPT-image-2 真正擅长的方向：photoreal + cinematic + animation
//      + illustration + concept art + commercial，不再用混乱的"动画经典"
//      和"电影与类型"的旧分类。
//   2. Prompt 写法换了 —— 不再堆叠 "8K / masterpiece / highly detailed /
//      intricate" 这种通用 buzzword（GPT-image-2 不吃这套，反而稀释具体
//      风格）。改用：
//        ✓ 具体的光线词汇 (Rembrandt / volumetric / chiaroscuro / golden-hour)
//        ✓ 具体的镜头/构图 (anamorphic / negative space / handheld / shallow focus)
//        ✓ 具体的渲染媒介 (cel-shaded / wet-on-wet / oil impasto / halftone)
//        ✓ 文化参照 (Demon Slayer / Spider-Verse / Rembrandt / Vogue)
//        ✗ 不再用 8K / masterpiece / ultra-detailed / intricate（这些已经在
//          buildStoryboardPrompt 的 qualityLock 黑名单里）
//
// 旧 → 新 id 映射（用户旧 draft 里保存的 styleId 会自动 fallthrough 到默认）：
//   cinematic-photorealistic → photoreal
//   ghibli                   → ghibli-watercolor
//   pixar-disney             → pixar-3d
//   arcane                   → arcane-painterly
//   spider-verse             → spider-verse (kept)
//   cyberpunk-80s            → cyberpunk-noir
//   wes-anderson             → DROPPED (低频，让位给 9 个新分类风格)
//   ink-wash                 → ink-illustration
//   steampunk                → DROPPED (低频)
//   souls-dark               → dark-fantasy
//   retrowave                → cyberpunk-noir
//
// 图片：image 字段全部 null —— UI 用 gradient + style.icon emoji 占位。
//   后续可用 GPT-image-2 各风格自跑一张代表图覆盖。

/* VIDEO_TYPE_STYLES — 每个 videoType curated 6 个风格 */
export const VIDEO_TYPE_STYLES = {
  'trailer':     ['cinematic-drama', 'photoreal',        'dark-fantasy',    'sci-fi-concept',  'fantasy-epic',    'comic-book'],
  'mv':          ['spider-verse',    'anime-cel',        'cyberpunk-noir',  'arcane-painterly','photoreal',       'ink-illustration'],
  'vlog':        ['photoreal',       'golden-hour',      'ghibli-watercolor','watercolor-dream','documentary',    'pixar-3d'],
  'short-drama': ['cinematic-drama', 'photoreal',        'anime-cel',       'noir',            'golden-hour',     'comic-book'],
  'art-film':    ['ink-illustration','watercolor-dream', 'oil-painting',    'noir',            'ghibli-watercolor','golden-hour'],
  'product':     ['product-shot',    'photoreal',        'editorial-fashion','food-photography','cinematic-drama','pixar-3d'],
};

export const STYLES = [
  // ─────────────────────────────────────────────────────────────────
  // 一、🎬 写实电影 Cinematic Real (5)
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'photoreal',
    image: null,
    name: '写实质感 · Photoreal',
    icon: '📸',
    category: '写实电影',
    color: 'from-stone-500/30 to-zinc-700/30',
    border: 'border-stone-500/30',
    description: '自然肤质、柔和全局光、轻微胶片颗粒，35mm 电影质感，真实色彩还原。',
    feel: '真实、可信、当下感',
    prompt: 'Photorealistic image with natural skin texture, soft global illumination, subtle film grain, 35mm cinema look, true-to-life color rendition, shallow but readable depth of field',
    clothing: 'contemporary realistic wardrobe with natural fabric weave, lived-in details, character-appropriate styling'
  },
  {
    id: 'cinematic-drama',
    image: null,
    name: '戏剧电影感 · Cinematic Drama',
    icon: '🎬',
    category: '写实电影',
    color: 'from-amber-700/30 to-stone-900/40',
    border: 'border-amber-700/30',
    description: '伦勃朗式重点光配合深沉对比，宽银幕构图能量，刻意的阴影留白，电影级调色。',
    feel: '史诗、戏剧、张力',
    prompt: 'Cinematic drama frame, Rembrandt-style key lighting with deep contrast, anamorphic 2.39:1 framing energy, intentional negative space, controlled shadow shapes, premium film color grade',
    clothing: 'character-driven wardrobe with cinematic styling, layered textures, costume that hints at backstory'
  },
  {
    id: 'noir',
    image: null,
    name: '黑色电影 · Film Noir',
    icon: '🕶️',
    category: '写实电影',
    color: 'from-gray-700/40 to-zinc-900/50',
    border: 'border-gray-700/40',
    description: '硬光黑白对比，百叶窗投影图案，深邃黑色与明亮高光，1940 年代侦探片氛围。',
    feel: '神秘、压迫、孤独',
    prompt: 'Film noir black-and-white, hard chiaroscuro lighting, venetian blind shadow patterns, deep blacks and luminous highlights, 1940s detective film mood, smoke and rain atmosphere',
    clothing: 'classic noir wardrobe — trench coat, fedora, silk-cut dress, monochrome tones with strong silhouette'
  },
  {
    id: 'golden-hour',
    image: null,
    name: '黄金时刻 · Golden Hour',
    icon: '🌅',
    category: '写实电影',
    color: 'from-amber-400/30 to-orange-500/30',
    border: 'border-amber-400/30',
    description: '日落暖光低角度照射，体积感雾尘漂浮，柔和的皮肤光晕，浪漫的亲密氛围。',
    feel: '温暖、浪漫、抒情',
    prompt: 'Golden-hour cinematography, warm low-angle sunlight, volumetric haze and dust motes, soft skin glow, sun flare leaking through subject, romantic intimate mood',
    clothing: 'casual layered clothing in warm earth tones, fabric catches the light, hair backlit by sun'
  },
  {
    id: 'documentary',
    image: null,
    name: '纪录片真实 · Documentary',
    icon: '📹',
    category: '写实电影',
    color: 'from-slate-500/30 to-stone-600/30',
    border: 'border-slate-500/30',
    description: '自然环境光，手持眼平视角，未摆拍的真实瞬间，新闻摄影般诚实的画面。',
    feel: '真实、诚恳、即时',
    prompt: 'Documentary realism, available natural light, handheld eye-level framing, candid unposed moment, real-world textures and imperfections, slight motion in the air, journalistic honesty',
    clothing: 'real-life clothing — what a person would actually wear in their environment, no styling polish'
  },

  // ─────────────────────────────────────────────────────────────────
  // 二、✨ 动画 Animation (5)
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'anime-cel',
    image: null,
    name: '日漫赛璐璐 · Anime Cel',
    icon: '✨',
    category: '动画',
    color: 'from-sky-400/30 to-blue-500/30',
    border: 'border-sky-400/30',
    description: '现代日漫赛璐璐风，锋利墨线轮廓，鲜艳平涂色块，表情夸张富表现力。',
    feel: '热血、动感、表现力',
    prompt: 'Modern Japanese cel-shaded anime, sharp ink outlines, vibrant flat color cells with selective gradient, expressive large eyes, dynamic action lines, clean studio finish like Demon Slayer or Jujutsu Kaisen',
    clothing: 'anime-style outfit with bold silhouette, distinctive accessories, color-coded by character role'
  },
  {
    id: 'ghibli-watercolor',
    image: null,
    name: '吉卜力水彩 · Studio Ghibli',
    icon: '🌿',
    category: '动画',
    color: 'from-green-500/30 to-emerald-400/30',
    border: 'border-green-500/30',
    description: '吉卜力手绘水彩背景，柔和的绿与粉彩色调，温柔的环境光，宫崎骏式氛围。',
    feel: '治愈、温馨、自然',
    prompt: 'Studio Ghibli hand-painted watercolor backgrounds, soft layered greens and pastels, gentle ambient sunlight, lush natural detail, Miyazaki contemplative atmosphere, warm whimsical mood',
    clothing: 'simple earth-tone clothing, wind-blown scarves or aprons, natural fabrics, peaceful styling'
  },
  {
    id: 'pixar-3d',
    image: null,
    name: '皮克斯 3D · Pixar Animation',
    icon: '🎨',
    category: '动画',
    color: 'from-blue-400/30 to-sky-400/30',
    border: 'border-blue-400/30',
    description: '现代皮克斯/迪士尼 3D 动画，柔和全局光，富有表现力的面部比例，材质渲染精致。',
    feel: '活泼、温馨、感动',
    prompt: 'Modern Pixar/Disney 3D animation, soft global illumination, expressive stylized facial proportions, polished material rendering (skin/cloth/hair), warm cinematic key light, family-film polish',
    clothing: 'colorful stylized clothing with playful details, animated fabric folds, character-appropriate'
  },
  {
    id: 'spider-verse',
    image: null,
    name: '蜘蛛侠多元宇宙 · Spider-Verse',
    icon: '🕸️',
    category: '动画',
    color: 'from-rose-500/30 to-pink-500/30',
    border: 'border-rose-500/30',
    description: '混合 2D/3D 渲染，阴影用网点，运动加色差，手绘墨线漫画面板叠加。',
    feel: '酷炫、爆裂、Pop Art',
    prompt: 'Into the Spider-Verse aesthetic, hybrid 2D/3D rendering, halftone dot shading on shadows, chromatic aberration glitch on motion, hand-drawn ink panel overlays, vibrant pop colors, comic-book frame energy',
    clothing: 'graphic-print hoodie or suit, sneakers, spray-paint accents, comic-styled silhouette'
  },
  {
    id: 'arcane-painterly',
    image: null,
    name: '双城之战 · Arcane',
    icon: '⚡',
    category: '动画',
    color: 'from-fuchsia-600/30 to-purple-600/30',
    border: 'border-fuchsia-600/30',
    description: 'Arcane 风格，3D 模型上覆油画笔触，霓虹魔法紫青光效，粗犷而精致。',
    feel: '暗黑、戏剧性、史诗',
    prompt: 'Arcane Fortiche style, painterly oil-stroke textures over 3D forms, magical neon accent lighting (violet/teal), gritty stylized urban detail, dramatic high-contrast key light, premium animated film finish',
    clothing: 'worn leather with glowing rune stitching, layered belts, fingerless gloves, weathered metal armor with paint chips'
  },

  // ─────────────────────────────────────────────────────────────────
  // 三、🖼️ 插画 Illustration (4)
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'oil-painting',
    image: null,
    name: '古典油画 · Oil Painting',
    icon: '🖼️',
    category: '插画',
    color: 'from-amber-800/30 to-yellow-900/40',
    border: 'border-amber-800/30',
    description: '古典油画质感，可见笔触厚涂，伦勃朗与卡拉瓦乔式明暗，博物馆画廊氛围。',
    feel: '古典、厚重、永恒',
    prompt: 'Classical oil painting with visible impasto brushwork, chiaroscuro lighting in the tradition of Rembrandt and Caravaggio, rich pigment layering, warm museum-gallery atmosphere, painterly imperfection',
    clothing: 'classical attire from baroque or renaissance era, rich velvet and silk, ornate detail, fabric catches dramatic light'
  },
  {
    id: 'watercolor-dream',
    image: null,
    name: '水彩梦境 · Watercolor',
    icon: '💧',
    category: '插画',
    color: 'from-cyan-300/30 to-blue-300/30',
    border: 'border-cyan-300/30',
    description: '柔软的湿染水彩，颜料晕染流动，粗纹冷压纸质感，柔和粉彩色调如童话。',
    feel: '柔软、梦幻、童话',
    prompt: 'Soft watercolor illustration with wet-on-wet bleeding edges, transparent pigment layering, rough cold-press paper texture, flowing light pastel palette, gentle storybook tenderness',
    clothing: 'soft layered clothing in pastel tones, fabric edges blur into watercolor washes, romantic and dreamlike'
  },
  {
    id: 'ink-illustration',
    image: null,
    name: '水墨插画 · Sumi-e Ink',
    icon: '🖌️',
    category: '插画',
    color: 'from-slate-700/30 to-zinc-900/40',
    border: 'border-slate-700/30',
    description: 'Sumi-e 水墨笔法，自信的书法笔触，黑白高对比于米色纸，东方诗意的克制。',
    feel: '空灵、克制、东方诗意',
    prompt: 'Bold sumi-e ink illustration, confident calligraphic brushstrokes, stark high-contrast black on cream rice paper, generous negative space, single decisive gesture per frame, Eastern poetic restraint',
    clothing: 'flowing robes with ink-splash patterns, simple silhouette, Eastern wardrobe with restraint and grace'
  },
  {
    id: 'comic-book',
    image: null,
    name: '美漫风格 · Comic Book',
    icon: '💥',
    category: '插画',
    color: 'from-red-500/30 to-yellow-500/30',
    border: 'border-red-500/30',
    description: '美漫粗笔墨线，半色调网点中间色阶，饱和的四色 Pop 调色板，动态构图。',
    feel: '动感、张扬、Pop',
    prompt: 'American comic book illustration, bold inked outlines with brush variation, halftone dot shading on midtones, saturated four-color pop palette, dynamic action composition with motion lines, panel-art energy',
    clothing: 'comic-style superhero or noir outfit with bold colors and graphic shapes, dramatic silhouette'
  },

  // ─────────────────────────────────────────────────────────────────
  // 四、🛸 概念艺术 Concept Art (4)
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'sci-fi-concept',
    image: null,
    name: '科幻概念图 · Sci-Fi Concept',
    icon: '🛸',
    category: '概念艺术',
    color: 'from-indigo-600/30 to-violet-700/30',
    border: 'border-indigo-600/30',
    description: '电影级科幻概念图，宏大未来环境，大气透视带雾感，硬表面载具与建筑设计。',
    feel: '宏大、未来、震撼',
    prompt: 'Cinematic sci-fi concept art, vast futuristic environment with strong sense of scale, atmospheric perspective with depth haze, hard-surface vehicle/architecture design, hero subject silhouetted against world, premium film-pre-production polish',
    clothing: 'futuristic functional clothing with hard-surface armor or gear, tech-integrated details, sleek silhouette'
  },
  {
    id: 'fantasy-epic',
    image: null,
    name: '史诗奇幻 · Fantasy Epic',
    icon: '🗡️',
    category: '概念艺术',
    color: 'from-amber-500/30 to-orange-700/30',
    border: 'border-amber-500/30',
    description: '史诗高奇幻概念图，戏剧性神话尺度，金色魔法光柱，繁复的服装武器设计。',
    feel: '宏伟、奇迹、英雄',
    prompt: 'Epic high-fantasy concept art, dramatic landscape with mythic scale, golden volumetric magic light, ornate detailed costume and weapon design, painterly cinematic finish, sense of wonder and adventure',
    clothing: 'ornate fantasy armor with engraved metal and magical accents, flowing cloak, intricate hero costume'
  },
  {
    id: 'dark-fantasy',
    image: null,
    name: '暗黑奇幻 · Dark Fantasy',
    icon: '⚔️',
    category: '概念艺术',
    color: 'from-slate-800/30 to-zinc-900/40',
    border: 'border-slate-800/30',
    description: 'Souls-like 暗黑奇幻，雾雨中的哥特废墟，精细腐蚀的铠甲符文，烛光地牢氛围。',
    feel: '绝望、壮烈、孤勇',
    prompt: 'Souls-like dark fantasy, gothic decayed architecture in mist and rain, intricate corroded armor with rune detail, candlelit dungeon atmosphere, Miyazaki-FromSoftware gloom, beautiful in its melancholy',
    clothing: 'tattered dark fantasy armor with rune engraving, weathered cloth undergarments, asymmetrical pauldrons, ominous cloak'
  },
  {
    id: 'cyberpunk-noir',
    image: null,
    name: '赛博朋克 · Cyberpunk Noir',
    icon: '🌃',
    category: '概念艺术',
    color: 'from-pink-600/30 to-cyan-500/30',
    border: 'border-pink-600/30',
    description: '赛博朋克夜景，霓虹粉/青密集招牌，雨湿反光街道，全息广告，铬金属与污垢质感。',
    feel: '迷幻、孤独、未来',
    prompt: 'Cyberpunk noir cityscape, dense neon signage in pink-cyan-magenta, rain-slick reflective streets, holographic ads, chrome and grime texture mix, Blade Runner / Akira atmosphere, lonely figure in towering scale',
    clothing: 'cyberpunk fashion — tech-wear jacket with neon accents, asymmetric cuts, chrome accessories, weathered streetwear'
  },

  // ─────────────────────────────────────────────────────────────────
  // 五、📦 商业 Commercial (3)
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'product-shot',
    image: null,
    name: '商业产品 · Product Shot',
    icon: '📦',
    category: '商业',
    color: 'from-zinc-300/30 to-slate-400/30',
    border: 'border-zinc-300/30',
    description: '干净的商业产品摄影，柔和主光配边缘光，无缝渐变背景，材质渲染精确。',
    feel: '干净、专业、精致',
    prompt: 'Clean commercial product photography, controlled studio lighting with soft key + edge rim, seamless gradient background, hero-centered composition, accurate material rendering (metal/glass/fabric), ad-campaign polish',
    clothing: 'minimal styling — the product is the focus; any person in frame is in neutral coordinated clothing'
  },
  {
    id: 'editorial-fashion',
    image: null,
    name: '时尚大片 · Editorial Fashion',
    icon: '👗',
    category: '商业',
    color: 'from-rose-400/30 to-fuchsia-500/30',
    border: 'border-rose-400/30',
    description: '高端时尚大片，大胆的姿态，戏剧性主光与刻意的阴影形状，Vogue 级别美学。',
    feel: '时尚、张扬、高级',
    prompt: 'High-fashion editorial photography, bold expressive pose, dramatic key light with intentional shadow shapes, clean magazine background, couture-grade fabric and styling detail, Vogue / i-D aesthetic',
    clothing: 'couture or avant-garde fashion outfit with strong silhouette, bold materials, magazine-cover styling'
  },
  {
    id: 'food-photography',
    image: null,
    name: '美食摄影 · Food Photography',
    icon: '🍽️',
    category: '商业',
    color: 'from-orange-400/30 to-amber-500/30',
    border: 'border-orange-400/30',
    description: '近距离美食摄影，自然窗光带定向柔阴影，闪烁的纹理细节，温暖的食欲调色。',
    feel: '诱人、温暖、品质',
    prompt: 'Close-range food photography, natural window light with soft directional shadow, glistening texture detail (crust, sauce, steam), shallow focus on hero element, appetizing warm palette, restaurant-grade styling',
    clothing: 'minimal — character (if present) wears simple chef whites or casual apron, focus stays on food'
  },
];
