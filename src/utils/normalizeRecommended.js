/* ─── DB → frontend normalizer (UI layer only) ──────────────────────────────
 * 职责：把后端 fetchRecommendedContent() 返回的原始 DB 行转换成前端 MasonryGrid
 *       需要的形状（lowercase slug + category label + aspectRatio + v2 字段透传）。
 *
 * v2 canonical source (2026-04-23 起)：
 *   分类完全由 `media_kind` + `tags[0]` 决定；legacy `type` 列不再被消费。
 *   DB `type` 列仍保留（NOT NULL 占位写入），Step 2 由后端 DROP COLUMN 清除。
 * ─────────────────────────────────────────────────────────────────────────── */

/* ─── Card meta 派生 ─────────────────────────────────────────────────────────
 * (media_kind, tags[0]) → { type(slug), category, aspectRatio }
 *
 * - Live  / Image：不按 tag 细分（各自单一形态）
 * - Video：按 tag 分发到 4 种形态（MV / Film / Story / Clip）
 * - `aspectRatio` 是默认值，被 DB `aspect_ratio` 覆盖（见 normalizeRecommendedItem）
 * ────────────────────────────────────────────────────────────────────────── */
const VIDEO_META_BY_TAG = {
  '#MV':          { type: 'mv',    category: 'MV',    aspectRatio: '16/9' },
  '#Trailer':     { type: 'film',  category: 'Film',  aspectRatio: '16/9' },
  '#Vlog':        { type: 'story', category: 'Story', aspectRatio: '9/16' },
  '#Short Drama': { type: 'story', category: 'Story', aspectRatio: '9/16' },
  '#ShortDrama':  { type: 'story', category: 'Story', aspectRatio: '9/16' }, // legacy DB 老记录
  '#TVC':         { type: 'clip',  category: 'Clip',  aspectRatio: '9/16' }, // legacy
  '#Promo':       { type: 'clip',  category: 'Clip',  aspectRatio: '9/16' }, // legacy
};

const LIVE_META  = { type: 'live',     category: 'Live',     aspectRatio: '9/16' };
const IMAGE_META = { type: 'parallel', category: 'Parallel', aspectRatio: '3/4'  };
const VIDEO_DEFAULT_META = { type: 'clip', category: 'Clip', aspectRatio: '9/16' };

export function deriveCardMeta(mediaKind, firstTag) {
  if (mediaKind === 'Live')  return LIVE_META;
  if (mediaKind === 'Image') return IMAGE_META;
  // 'Video' 或 null/undefined — 按 tag 分发，未知 tag 走 clip 默认
  return VIDEO_META_BY_TAG[firstTag] ?? VIDEO_DEFAULT_META;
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
 * 把单条 DB 行（或已被 adminService.applyVisualPool 包装过的行）规范化为
 * MasonryGrid 形状。分类 100% 从 v2 字段派生。
 */
function normalizeRecommendedItem(dbItem, idx = 0) {
  const tags = Array.isArray(dbItem.tags) ? dbItem.tags : [];
  const mediaKind = dbItem.media_kind || 'Video';  // 防御：backfill 后 null 理论不应出现
  const meta = deriveCardMeta(mediaKind, tags[0]);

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
    aspectRatio: dbItem.aspect_ratio || meta.aspectRatio,

    /* ── v2 (2026-04-20) additive fields ─────────────────────────────── */
    mediaKind,
    tags,
    ctaLabel:    dbItem.cta_label   ?? null,
    ctaUrl:      dbItem.cta_url     ?? null,
    ctaTarget:   dbItem.cta_target  ?? '_self',
    pinned:      dbItem.pinned      === true,
    pinOrder:    dbItem.pin_order   ?? null,
    published:   dbItem.published   !== false,
    publishedAt: dbItem.published_at ?? null,
  };
}

export function normalizeRecommendedList(list) {
  return (list ?? []).map(normalizeRecommendedItem);
}

export { normalizeRecommendedItem, FALLBACK_COLORS };
