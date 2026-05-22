// §2026-05-22 fei: trimmed 52 → 11 to 1/5 of original count.
//
// Removal criteria (per fei): drop the niche / non-international / film-unsuited.
// Kept the 11 styles that are (a) globally recognized via mainstream cinema or
// streaming, (b) work for narrative video (not just craft demos), and (c) have
// clear visual identity at thumbnail scale.
//
// CUT (41 styles):
//   动画经典 (kept 7/19): dropped dunhuang-mural, ukiyo-e (regional craft);
//     claymation, belleville, origami, klaus-3d, laika-dark, european-illustration,
//     lego, illumination (kids / niche); waking-life, scanner-darkly (experimental
//     rotoscope — too narrow).
//   现代视觉与实验 (kept 2/14): dropped colored-claymation, low-poly, blown-glass,
//     neon-wireframe, crochet, ceramic-art, voxel-pixel, classic-comic, cel-animation,
//     shadow-puppetry, miniature, toon-shaded — all are craft / design demos, not
//     "film aesthetic" anchors.
//   传统工艺美术 (kept 0/6): the entire Chinese folk-craft category dropped per
//     fei's "去掉非国际化" — gongbi, blue-white-porcelain, woodblock-prints,
//     paper-cutting, suzhou-embroidery, wood-carving. These are beautiful but
//     narrow appeal outside Chinese-speaking markets, and our user base is global.
//     ink-wash (in Animation Classics) kept as the single Eastern representative —
//     legitimized internationally by Crouching Tiger Hidden Dragon / Hero / etc.
//   游戏前卫与艺术 (kept 2/13): dropped felted-puppet, picture-book, abstract,
//     psx-retro, y2k-jelly, hd-2d, liquid-metal, gritty-industrial, painterly-npr,
//     modern-lowpoly, vhs-horror — all niche / fashion-trend / game-only.
//
// Category layout collapsed from 4 → 2 (Animation Classics + Cinematic & Genre).
// Old '传统工艺美术' and '游戏前卫与艺术' tabs are gone since they have no items;
// the surviving "genre" styles (steampunk, souls-dark, retrowave) merged into
// the new '电影与类型' category alongside cinematic-photorealistic.
//
// All removed style IDs were checked — no code outside this file referenced them
// directly (only via STYLES.find(s => s.id === payload.styleId), which safely
// returns undefined for IDs that no longer exist). Existing DB rows referencing
// dropped style IDs will fall through to defaults in buildStoryboardPrompt.

/* §2026-05-22 fei: VIDEO_TYPE_STYLES — curate 3 styles per videoType so
 *   the style picker is genre-aware (no more 11-style scrolling list).
 *   Each genre gets a focused trio that matches its visual language.
 *
 *   All 11 STYLES are used at least once. Total slots = 18 (6 × 3),
 *   some styles fit multiple genres (cinematic-photorealistic for
 *   trailer/short-drama/product, ghibli for vlog/art-film, etc).
 *
 *   Curation rationale (style id → why):
 *     trailer:     cinematic / arcane / steampunk
 *       — high impact: Hollywood / Netflix painterly 3D / Victorian epic
 *     mv:          spider-verse / cyberpunk-80s / retrowave
 *       — visual punch: comic kinetic / neon Akira / synthwave aesthetic
 *     vlog:        pixar-disney / ghibli / wes-anderson
 *       — warm intimate: family animation / natural watercolor / whimsical
 *     short-drama: cinematic / arcane / souls-dark
 *       — narrative emotion: HBO drama / painterly story / dark fantasy
 *     art-film:    ink-wash / ghibli / wes-anderson
 *       — contemplative: Eastern poetic / Miyazaki contemplation / auteur
 *     product:     cinematic / pixar-disney / retrowave
 *       — clean showcase: commercial photo / 3D rendered / tech lifestyle
 */
export const VIDEO_TYPE_STYLES = {
  'trailer':     ['cinematic-photorealistic', 'arcane', 'steampunk'],
  'mv':          ['spider-verse', 'cyberpunk-80s', 'retrowave'],
  'vlog':        ['pixar-disney', 'ghibli', 'wes-anderson'],
  'short-drama': ['cinematic-photorealistic', 'arcane', 'souls-dark'],
  'art-film':    ['ink-wash', 'ghibli', 'wes-anderson'],
  'product':     ['cinematic-photorealistic', 'pixar-disney', 'retrowave'],
};

export const STYLES = [
  // ─────────────────────────────────────────────────────────────────
  // 一、🖌️ Animation Classics (7) — stylized animation looks with
  //    proven global film/streaming pedigree
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'ink-wash',
    image: '/styles/ink-wash.jpg',
    name: '水墨山水 · Ink Wash',
    icon: '🖌️',
    category: '动画经典',
    color: 'from-slate-500/20 to-gray-400/20',
    border: 'border-slate-500/30',
    description: '画面以水墨晕染为主，大面积留白，墨色浓淡渐变，笔触飘逸空灵。场景如山水长卷徐徐展开。',
    feel: '空灵、诗意、悠远',
    music: '古琴独奏或箫笛，节奏舒缓如流水',
    prompt: 'Chinese ink wash animation style, ethereal flowing brush strokes, black and white monochrome, minimalist poetic landscape, rice-paper texture, misty volumetric atmosphere',
    clothing: 'flowing scholar robes with ink-splash patterns, bamboo hairpin, jade pendant, wide sleeves'
  },
  {
    id: 'ghibli',
    image: '/styles/ghibli.jpg',
    name: '吉卜力手绘 · Studio Ghibli',
    icon: '🌿',
    category: '动画经典',
    color: 'from-green-500/20 to-emerald-400/20',
    border: 'border-green-500/30',
    description: '画面如宫崎骏手绘水彩，色调柔和温暖，自然植被细腻丰富，光影如午后树荫般斑驳温柔。',
    feel: '治愈、温馨、自然清新',
    music: '钢琴与弦乐为主的久石让式配乐，温暖而略带忧伤',
    prompt: 'Studio Ghibli hand-drawn animation style, soft watercolor background, detailed lush nature, warm gentle lighting, Miyazaki aesthetic, peaceful healing atmosphere',
    clothing: 'simple natural-fabric clothing, earth tones, wind-blown scarves or aprons, straw hat'
  },
  {
    id: 'pixar-disney',
    image: '/styles/pixar.jpg',
    name: '皮克斯/迪士尼 3D · Pixar 3D',
    icon: '✨',
    category: '动画经典',
    color: 'from-blue-400/20 to-sky-400/20',
    border: 'border-blue-400/30',
    description: '画面为高品质 3D 渲染，角色毛发、织物材质逼真，全局光照柔和亲切，大眼睛角色表情丰富夸张。',
    feel: '活泼、感动、合家欢',
    music: '管弦乐交响，从轻松活泼到深情动人',
    prompt: 'Classic Pixar Disney 3D animation style, soft global illumination, realistic fur skin cloth textures, emotive big expressive eyes, bouncy physics, warm cinematic lighting',
    clothing: 'colorful casual modern clothing with playful accessories, detailed fabric folds and stitching'
  },
  {
    id: 'arcane',
    image: '/styles/arcane.jpg',
    name: '双城之战 · Arcane',
    icon: '⚡',
    category: '动画经典',
    color: 'from-fuchsia-600/20 to-purple-600/20',
    border: 'border-fuchsia-600/30',
    description: '画面在 3D 模型上覆盖厚重油画笔触纹理，霓虹魔法光效（紫/青绿）穿透暗调画面，光影张力极强，粗犷而不失精致。',
    feel: '暗黑、戏剧性、热血',
    music: 'Imagine Dragons 式电子摇滚，低音炮裂与弦乐交织',
    prompt: 'Arcane Fortiche aesthetic, painterly textures on 3D model, thick visible brushwork, vibrant magic neon purple and teal, cinematic dramatic lighting, gritty urban detail, high-end stylized',
    clothing: 'worn leather jacket with arcane glowing rune stitching, layered belts and straps, fingerless gloves, metal shoulder guard with paint chips'
  },
  {
    id: 'spider-verse',
    image: '/styles/spiderverse.jpg',
    name: '平行宇宙漫画 · Spider-Verse',
    icon: '🕸️',
    category: '动画经典',
    color: 'from-rose-500/20 to-pink-500/20',
    border: 'border-rose-500/30',
    description: '画面融合漫画网点(halftone)、色差分离(chromatic aberration)和手绘勾线，色彩极度绚烂，动态如漫画翻页般充满冲击力。',
    feel: '热血、酷炫、Pop Art 爆裂感',
    music: '嘻哈与电子混搭，鼓点密集，bass 深沉',
    prompt: 'Into the Spider-Verse style, halftone dots and screen tones, comic book panel overlays, chromatic aberration glitch, vibrant pop colors, stylized 2D/3D hybrid, hand-drawn ink outlines',
    clothing: 'bold graphic-print hoodie over skin-tight suit, sneakers with comic-panel patterns, spray-paint splatter accents'
  },
  {
    id: 'cyberpunk-80s',
    image: '/styles/cyberpunk.jpg',
    name: '80年代赛博朋克 · 80s Cyberpunk',
    icon: '🏙️',
    category: '动画经典',
    color: 'from-red-600/20 to-orange-500/20',
    border: 'border-red-600/30',
    description: '画面具有 VHS 扫描线和胶片颗粒感，霓虹网格重影，赛博都市的工业厚重感，如《阿基拉》般的复古未来主义。',
    feel: '迷幻、复古、工业压迫感',
    music: '合成器驱动的 Synthwave，80 年代电子节拍',
    prompt: '80s retro anime Akira style, hand-painted cel animation, VHS scan-line aesthetic, glowing neon synthwave grids, lo-fi grit texture, dramatic deep shadows, futuristic cyberpunk cityscape, film grain',
    clothing: 'red leather biker jacket with popped collar, tight jeans, chunky boots, retro headband, neon-trimmed visor'
  },
  {
    id: 'wes-anderson',
    image: '/styles/wes-anderson.jpg',
    name: '韦斯·安德森 · Wes Anderson',
    icon: '🎀',
    category: '动画经典',
    color: 'from-pink-300/20 to-yellow-300/20',
    border: 'border-pink-300/30',
    description: '画面极致对称构图，柔和糖果色调（粉/黄/薄荷绿），微缩景观模型感，如精致的定格动画布景。',
    feel: '冷幽默、精致、怀旧',
    music: '60 年代法国流行乐或英伦民谣，轻快而略带忧郁',
    prompt: 'Wes Anderson aesthetic, perfectly symmetrical composition, flat perspective, pastel color palette pink yellow mint, stop-motion charm, whimsical miniature dollhouse feel, deadpan quality',
    clothing: 'vintage tailored suit or corduroy outfit, bow tie, beret, muted pastel tones, retro-preppy accessories'
  },

  // ─────────────────────────────────────────────────────────────────
  // 二、🎬 Cinematic & Genre (4) — live-action / strong genre worlds
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'cinematic-photorealistic',
    image: '/styles/cinematic-photorealistic.jpg',
    name: '写实电影感 · Photorealistic',
    icon: '🎬',
    category: '电影与类型',
    color: 'from-stone-500/20 to-zinc-600/20',
    border: 'border-stone-500/30',
    description: '画面如好莱坞大片摄影棚实拍，变形镜头光晕和焦外散景，伦勃朗式戏剧灯光，精细的皮肤与布料纹理，胶片颗粒感与专业调色。',
    feel: '真实、厚重、电影史诗感',
    music: '汉斯·季默式交响配乐，低沉弦乐配合提琴独奏',
    prompt: 'Cinematic photorealistic style, anamorphic lens flare and bokeh, dramatic Rembrandt lighting, ultra-detailed realistic skin and fabric textures, film grain and color grading, shallow depth of field, golden hour cinematography',
    clothing: 'contemporary realistic wardrobe with detailed fabric weave, natural color palette, subtle wrinkles and wear, cinematic wardrobe styling'
  },
  {
    id: 'steampunk',
    image: '/styles/steampunk.jpg',
    name: '蒸汽朋克机械 · Steampunk',
    icon: '⚙️',
    category: '电影与类型',
    color: 'from-yellow-700/20 to-orange-800/20',
    border: 'border-yellow-700/30',
    description: '维多利亚时代工业美学，黄铜齿轮与铜管遍布画面，蒸汽从各处管道喷涌，暖黄煤气灯照明，世界笼罩在复古工业的棕褐色调中。',
    feel: '冒险、复古、工业浪漫主义',
    music: '维多利亚时代铜管乐队，配合机械节拍的蒸汽摇滚',
    prompt: 'Steampunk mechanical aesthetic, Victorian industrial brass gears and copper pipes, aged metal patina, sepia-toned gaslight atmosphere, ornate clockwork mechanisms, goggles and riveted armor details',
    clothing: 'leather aviator jacket with brass buckles and gear embellishments, goggles with magnifying lenses, riveted pauldrons, pocket watch chain, knee-high boots'
  },
  {
    id: 'souls-dark',
    image: '/styles/souls-dark-fantasy.jpg',
    name: '暗黑幻想 · Dark Fantasy',
    icon: '⚔️',
    category: '电影与类型',
    color: 'from-slate-800/20 to-zinc-900/20',
    border: 'border-slate-800/30',
    description: '宫崎英高风格的破败哥特建筑与深渊雾霭，精细腐蚀的铠甲与符文刻印，烛光在黑暗中颤抖，美丽与绝望并存。',
    feel: '绝望、壮烈、黑暗中的孤勇',
    music: '管风琴与黑暗史诗金属，厚重交响',
    prompt: 'Souls-like dark fantasy aesthetic, Hidetaka Miyazaki atmospheric gothic architecture, decayed ornate armors, deep void fog, intricate rune engraving details, candlelit dungeon atmosphere, weathered medieval grandeur',
    clothing: 'elaborate dark fantasy plate armor with tattered cloth undergarments, asymmetrical worn pauldrons, corroded metal surface with rune engravings, ominous cloak'
  },
  {
    id: 'retrowave',
    image: '/styles/retrowave.jpg',
    name: '霓虹波 · Retrowave',
    icon: '🌆',
    category: '电影与类型',
    color: 'from-fuchsia-600/20 to-purple-800/20',
    border: 'border-fuchsia-600/30',
    description: '霓虹粉紫色渐变天空与反光铬合金格栅地面，复古未来主义日落，发光几何图形，80 年代合成波的视觉符号汇聚成梦境般的夜间都市。',
    feel: '迷幻、复古未来、孤独夜光',
    music: '合成波（Synthwave）电子乐',
    prompt: 'Retrowave and vaporwave aesthetic, neon pink and purple gradient sky, reflective chrome grid floor, 80s synthwave visual, palm tree silhouettes, retro-futuristic sunset, glowing geometric shapes',
    clothing: 'metallic shiny outfit with neon pink and purple color scheme, chrome accessories, retro-futuristic sunglasses, synth-era fashion silhouette'
  }
];
