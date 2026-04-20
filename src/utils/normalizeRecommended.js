/* ─── DB → frontend normalizer (UI layer only) ──────────────────────────────
 * 职责：把后端 fetchRecommendedContent() 返回的原始 DB 行转换成前端 MasonryGrid
 *       需要的形状（lowercase slug + 暗色 fallback + aspectRatio + category）。
 *
 * 规则（2026-04-20）：
 * - 后端 src/api/adminService.js 严格按 feifeixp 设计，不在 API 层做视觉映射
 * - 所有视觉/类型 slug 的映射都放在本文件（前端职责）
 * - 若 DB schema 变化（例如 type 枚举增减），只改本文件，不碰 API
 *
 * DB type 约定（当前假设，若与 DB 实际不符需与 feifeixp 对齐）：
 *   uppercase enum: VIDEO / MUSIC / IMAGE / DESIGN / LIVE / STORY / ALBUM / FILM
 * ─────────────────────────────────────────────────────────────────────────── */

const DB_TYPE_MAP = {
  VIDEO:  { type: 'clip',     category: 'Clip',     aspectRatio: '9/16'  },
  // MUSIC + AUDIO 全部并入 MV（2026-04-21 pre-flight 决策）— 两类都有 cover+audio+
  // 可选 video，按音乐视频形式渲染；category 徽章显示 "MV"，slug 走 'mv' 分支。
  MUSIC:  { type: 'mv',       category: 'MV',       aspectRatio: '16/9'  },
  AUDIO:  { type: 'mv',       category: 'MV',       aspectRatio: '16/9'  },
  IMAGE:  { type: 'parallel', category: 'Parallel', aspectRatio: '3/4'   },
  DESIGN: { type: 'mv',       category: 'MV',       aspectRatio: '16/9'  },
  LIVE:   { type: 'live',     category: 'Live',     aspectRatio: '9/16'  },
  STORY:  { type: 'story',    category: 'Story',    aspectRatio: '9/16'  },
  ALBUM:  { type: 'album',    category: 'Album',    aspectRatio: '1/1'   },
  FILM:   { type: 'film',     category: 'Film',     aspectRatio: '16/9'  },
};

/* ─── media_kind ──────────────────────────────────────────────────────────────
 * v2 (2026-04-20) 新增 3 值枚举，用于 rendering 层：
 *   'Video' — 视频（HLS / mp4）
 *   'Image' — 静态图 / 封面
 *   'Live'  — 直播流
 * 既有 `type` 列 legacy 保留，前端读取顺序：`media_kind ?? mapLegacyType(type)`
 * ────────────────────────────────────────────────────────────────────────── */
const LEGACY_TYPE_TO_MEDIA_KIND = {
  VIDEO:  'Video',
  IMAGE:  'Image',
  LIVE:   'Live',
  DESIGN: 'Image',
  // MUSIC + AUDIO 全部 'Video'（2026-04-21 — 合并到 MV，按 music-video 渲染）
  MUSIC:  'Video',
  AUDIO:  'Video',
  STORY:  'Video',
  ALBUM:  'Image',
  FILM:   'Video',
};

export function mapLegacyType(type) {
  const upper = String(type ?? '').toUpperCase();
  return LEGACY_TYPE_TO_MEDIA_KIND[upper] ?? 'Image';
}

const FALLBACK_COLORS = [
  'from-violet-900 to-indigo-900',
  'from-rose-900 to-pink-900',
  'from-amber-900 to-orange-900',
  'from-cyan-900 to-blue-900',
  'from-emerald-900 to-teal-900',
  'from-purple-900 to-fuchsia-900',
];

/**
 * 把单条 DB 行（或已被费的 visualPool 包装过的行）规范化为 MasonryGrid 形状。
 * 容错：DB type 无论大写/小写、是否已经是 slug，都尽量匹配。
 */
function normalizeRecommendedItem(dbItem, idx = 0) {
  const rawType = dbItem?.type ?? '';
  const upper = String(rawType).toUpperCase();
  const meta = DB_TYPE_MAP[upper] ?? DB_TYPE_MAP.VIDEO;

  return {
    id:          dbItem.id,
    title:       dbItem.title   || 'Untitled',
    artist:      dbItem.artist  || '',
    cover:       dbItem.cover   || null,
    video:       dbItem.video   || null,
    audio:       dbItem.audio   || null,
    likesCount:  dbItem.likes_count ?? 0,
    savesCount:  dbItem.saves_count ?? 0,
    color:       FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
    ...meta,
    // Override aspect ratio if explicitly provided by DB
    aspectRatio: dbItem.aspect_ratio || meta.aspectRatio,

    /* ── v2 (2026-04-20) additive fields ─────────────────────────────────────
     * DB 列名为 snake_case，前端统一暴露 camelCase。所有字段都可为空：
     * 旧行（migration 之前插入且未 backfill 完成的）走 `mapLegacyType` 兜底。
     * ──────────────────────────────────────────────────────────────────── */
    mediaKind:   dbItem.media_kind ?? mapLegacyType(rawType),
    tags:        Array.isArray(dbItem.tags) ? dbItem.tags : [],
    ctaLabel:    dbItem.cta_label   ?? null,
    ctaUrl:      dbItem.cta_url     ?? null,
    ctaTarget:   dbItem.cta_target  ?? '_self',
    pinned:      dbItem.pinned      === true,
    pinOrder:    dbItem.pin_order   ?? null,
    published:   dbItem.published   !== false, // default true for rows predating v2
    publishedAt: dbItem.published_at ?? null,
  };
}

/**
 * 批量 normalize。
 */
export function normalizeRecommendedList(list) {
  return (list ?? []).map(normalizeRecommendedItem);
}

export { normalizeRecommendedItem, DB_TYPE_MAP, FALLBACK_COLORS };
