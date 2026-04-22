import { supabase } from './supabaseClient';

/* ─── 分类 placeholder ───────────────────────────────────────────────────────
 * DB `recommended_content.type` 列为 NOT NULL text (无 CHECK/enum)，但 v2 之后
 * 前端已不再消费该字段（canonical source = media_kind + tags，派生见
 * utils/normalizeRecommended.js#deriveCardMeta）。仅为满足 NOT NULL 约束写入
 * 占位符；Step 2 由后端 DROP COLUMN 后此函数和 DB 写入整列删除。
 * ────────────────────────────────────────────────────────────────────────── */
function typeColumnPlaceholder(mediaKind) {
  if (mediaKind === 'Live')  return 'LIVE';
  if (mediaKind === 'Image') return 'IMAGE';
  return 'VIDEO';
}

/* ─────────────────────────────────────────────────────────────────────────────
 * 视觉池：沿用既有的 5 色 fallback，映射到 `...item` 之前是 additive —
 * item 里真正有的字段（aspect_ratio, media_kind, tags 等）会被展开运算符
 * 最后覆盖，所以视觉池只对未填字段起兜底作用。
 * ────────────────────────────────────────────────────────────────────────── */
const VISUAL_POOL = [
  { color: 'from-orange-100 to-orange-300', badgeHex: '#FB923C', aspectRatio: '9/16' },
  { color: 'from-cyan-100 to-blue-200',     badgeHex: '#3B82F6', aspectRatio: '1/1' },
  { color: 'from-fuchsia-100 to-purple-300',badgeHex: '#C026D3', aspectRatio: '3/4' },
  { color: 'from-emerald-100 to-teal-200',  badgeHex: '#10B981', aspectRatio: '16/9' },
  { color: 'from-rose-100 to-pink-200',     badgeHex: '#F43F5E', aspectRatio: '9/16' },
];

function applyVisualPool(item, idx) {
  const visual = VISUAL_POOL[idx % VISUAL_POOL.length];
  return {
    ...item,                                 // DB row first (includes new v2 fields)
    aspectRatio: item.aspect_ratio || visual.aspectRatio,
    color:       visual.color,
    badgeHex:    visual.badgeHex,
    bgColor:     `bg-${visual.color.split('-')[1]}-100`,
    // category 不在此生成 — 前端 normalize 层（deriveCardMeta）提供 canonical 值
  };
}

/* ─── Public feed (homepage) ──────────────────────────────────────────────────
 *
 * v2 (2026-04-20): filter `published = true` + ordered by pinned/pin_order/
 * published_at/createdAt. Backward compatible: backfill migration set every
 * existing row to published=true, so no row drops out of the feed.
 * ────────────────────────────────────────────────────────────────────────── */
export const fetchRecommendedContent = async () => {
  const { data, error } = await supabase
    .from('recommended_content')
    .select('*')
    .eq('published', true)
    .order('pinned',       { ascending: false, nullsFirst: false })
    .order('pin_order',    { ascending: true,  nullsFirst: false })
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('createdAt',    { ascending: false });

  if (error) {
    console.error('Fetch recommended_content error:', error);
    return [];
  }

  return data.map(applyVisualPool);
};

/* ─── Admin feed (dashboard) ──────────────────────────────────────────────────
 *
 * No `published` filter — admin sees drafts too. Ordered by createdAt DESC.
 * ────────────────────────────────────────────────────────────────────────── */
export const fetchRecommendedContentAdmin = async () => {
  const { data, error } = await supabase
    .from('recommended_content')
    .select('*')
    .order('createdAt', { ascending: false });

  if (error) {
    console.error('Fetch recommended_content (admin) error:', error);
    return [];
  }

  return data.map(applyVisualPool);
};

/* ─── Add new card ────────────────────────────────────────────────────────────
 *
 * v2 (2026-04-20): 9 additional fields (CTA, pin, publish, classification).
 * All new fields are optional — pass `null`/defaults when not provided so
 * legacy callers keep working unchanged.
 *
 * Note: this returns the admin feed (all rows) because ConfigView — the only
 * caller — needs to see the just-created draft even if it's unpublished.
 * ────────────────────────────────────────────────────────────────────────── */
export const addRecommendedContent = async (newItem) => {
  /* ─── legacy `type` 占位写入 ────────────────────────────────────────────────
   * DB NOT NULL 约束仍在；前端已停止消费此字段（2026-04-23 起 normalize 层
   * 100% 用 media_kind + tags 派生）。caller 显式传入时尊重 (seed 脚本兼容)，
   * 否则按 media_kind 粗分 LIVE/IMAGE/VIDEO。Step 2 由后端 DROP COLUMN 后删除。
   * ──────────────────────────────────────────────────────────────────────── */
  const tagsArr = Array.isArray(newItem.tags) ? newItem.tags : [];

  const payload = {
    title:  newItem.title,
    artist: newItem.artist,
    cover:  newItem.cover,
    video:  newItem.video || null,
    audio:  newItem.audio || null,
    type:   newItem.type || typeColumnPlaceholder(newItem.media_kind),
    aspect_ratio: newItem.aspect_ratio || null,

    // v2 additions — all optional
    cta_label:    newItem.cta_label    || null,
    cta_url:      newItem.cta_url      || null,
    cta_target:   newItem.cta_target   || null,
    pinned:       newItem.pinned       ?? false,
    pin_order:    newItem.pin_order ?? null,
    published:    newItem.published    ?? false,
    published_at: newItem.published_at || null,
    media_kind:   newItem.media_kind   || null,
    tags:         tagsArr,
  };

  const { data, error } = await supabase
    .from('recommended_content')
    .insert([payload])
    .select();

  if (error) {
    console.error('Add recommended_content error:', error);
    throw error;
  }
  return await fetchRecommendedContentAdmin();
};

export const updateRecommendedContentList = async (newList) => {
  // Now deprecated as we do single inserts/deletes over the network,
  // but kept to satisfy existing AdminDashboard bindings if required.
  return true;
};

export const updateRecommendedContent = async (id, updates) => {
  /* ─── 重算 legacy `type` 占位 ─────────────────────────────────────────────
   * 若 updates 含 media_kind（切换 Video/Image/Live），占位值需同步更新以免
   * DB 层出现 media_kind='Image' + type='VIDEO' 的粗粒度不一致。tag 切换无需
   * 重算（占位粒度只到 LIVE/IMAGE/VIDEO，不涉及 #MV/#Trailer 细分）。
   * ──────────────────────────────────────────────────────────────────────── */
  const finalUpdates = ('media_kind' in updates && !('type' in updates))
    ? { ...updates, type: typeColumnPlaceholder(updates.media_kind) }
    : updates;

  const { data, error } = await supabase
    .from('recommended_content')
    .update(finalUpdates)
    .eq('id', id)
    .select();

  if (error) {
    console.error('Update recommended_content error:', error);
    throw error;
  }
  // Admin-facing update → return all rows (incl. drafts).
  return await fetchRecommendedContentAdmin();
};

export const deleteRecommendedContent = async (id) => {
  const { data, error } = await supabase
    .from('recommended_content')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Delete recommended_content error:', error);
    throw error;
  }
  // Admin-facing delete → return all rows (incl. drafts).
  return await fetchRecommendedContentAdmin();
};

export const fetchRegisteredUsers = async () => {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .order('createdAt', { ascending: false });

  if (error) {
    console.error('Fetch users error:', error);
    return [];
  }
  return data;
};

export const deleteRegisteredUser = async (id) => {
  const { error } = await supabase
    .from('users')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Delete user error:', error);
    throw error;
  }
  return await fetchRegisteredUsers();
};

export const fetchPaymentOrders = async () => {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('createdAt', { ascending: false });

  if (error) {
    console.error('Fetch orders error:', error);
    return [];
  }
  return data;
};

export const deletePaymentOrder = async (orderNo) => {
  const { error } = await supabase
    .from('orders')
    .delete()
    .eq('orderNo', orderNo);

  if (error) {
    console.error('Delete order error:', error);
    throw error;
  }
  return await fetchPaymentOrders();
};

// Delete a user work completely
export const deleteUserWork = async (item) => {
  if (!item || !item.sourceTable) return;
  const { error } = await supabase
    .from(item.sourceTable)
    .delete()
    .eq('id', item.id);
  if (error) {
    console.error('Delete work error:', error);
    throw error;
  }
  return await fetchUserWorks();
};

// Return user generated characters and videos for the 'works' tab
export const fetchUserWorks = async () => {
  // 1. Fetch images (characters)
  const { data: charData, error: charError } = await supabase
    .from('characters')
    .select('*')
    .order('createdAt', { ascending: false });

  if (charError) console.error('Fetch characters error:', charError);

  const mappedChars = (charData || []).map(char => {
    let features;
    try {
      features = typeof char.identity_features === 'string'
        ? JSON.parse(char.identity_features)
        : (char.identity_features || {});
    } catch {
      features = {};
    }
    return {
      id: char.id,
      title: 'Identity: ' + (features.style || 'Custom Profile'),
      artist: 'User: ' + char.user_id.substring(0, 8),
      cover: char.photo_url,
      type: 'character',
      status: char.status,
      category: 'Image',
      sourceTable: 'characters',
      createdAt: char.createdAt
    };
  });

  // 2. Fetch videos (recommended_content where artist is a user ID)
  // We use a simple heuristic: if artist field looks like a UUID (length >= 32), it's user-generated.
  const { data: videoData, error: videoError } = await supabase
    .from('recommended_content')
    .select('*')
    .order('createdAt', { ascending: false });
    
  if (videoError) console.error('Fetch user videos error:', videoError);
  
  const mappedVideos = (videoData || [])
    .filter(v => v.artist && v.artist.length >= 32)
    .map(v => ({
      id: v.id,
      title: v.title || 'Untitled Video',
      artist: 'User: ' + v.artist.substring(0, 8),
      cover: v.cover || `https://image.mux.com/${v.video}/thumbnail.jpg`,
      type: v.type,
      status: v.published ? 'published' : 'draft',
      category: 'Video',
      sourceTable: 'recommended_content',
      createdAt: v.createdAt
    }));

  // Combined, sorted newest first
  return [...mappedChars, ...mappedVideos].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
};

export const getSystemConfig = async (key) => {
  const { data, error } = await supabase
    .from('system_configs')
    .select('value')
    .eq('key', key)
    .single();
  if (error && error.code !== 'PGRST116') {
    console.error(`Get config ${key} error:`, error);
    return null;
  }
  return data ? data.value : null;
};

export const setSystemConfig = async (key, value) => {
  const { error } = await supabase
    .from('system_configs')
    .upsert({ key, value, createdAt: new Date().toISOString() });
  if (error) {
    console.error(`Set config ${key} error:`, error);
    throw error;
  }
  return true;
};

// Authentication (Retaining pseudo-login per plan)
export const adminLogin = async (password) => {
  await new Promise(r => setTimeout(r, 500));
  if (password === '123456' || password === 'admin') {
    localStorage.setItem('admin_token', 'mock_jwt_token_admin');
    return { success: true };
  }
  return { success: false, errMessage: 'Invalid password' };
};

export const logoutAdmin = () => {
  localStorage.removeItem('admin_token');
};

export const checkAdminAuth = () => {
  return !!localStorage.getItem('admin_token');
};
