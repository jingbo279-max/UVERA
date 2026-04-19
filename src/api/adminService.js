import { supabase } from './supabaseClient';

/* ─── DB → frontend normalizer ──────────────────────────────────────────────
 * The DB stores type as uppercase enum (VIDEO/MUSIC/IMAGE/DESIGN/LIVE/STORY…)
 * The frontend expects lowercase slugs + aspectRatio + category.
 * This map translates DB rows into the shape MasonryGrid / channels.js expect.
 * ─────────────────────────────────────────────────────────────────────────── */
const DB_TYPE_MAP = {
  VIDEO:  { type: 'clip',     category: 'Clip',     aspectRatio: '9/16'  },
  MUSIC:  { type: 'single',   category: 'Single',   aspectRatio: '1/1'   },
  IMAGE:  { type: 'parallel', category: 'Parallel', aspectRatio: '3/4'   },
  DESIGN: { type: 'mv',       category: 'MV',       aspectRatio: '16/9'  },
  LIVE:   { type: 'live',     category: 'Live',     aspectRatio: '9/16'  },
  STORY:  { type: 'story',    category: 'Story',    aspectRatio: '9/16'  },
  ALBUM:  { type: 'album',    category: 'Album',    aspectRatio: '1/1'   },
  FILM:   { type: 'film',     category: 'Film',     aspectRatio: '16/9'  },
};

const FALLBACK_COLORS = [
  'from-violet-900 to-indigo-900',
  'from-rose-900 to-pink-900',
  'from-amber-900 to-orange-900',
  'from-cyan-900 to-blue-900',
  'from-emerald-900 to-teal-900',
  'from-purple-900 to-fuchsia-900',
];

function normalizeItem(dbItem, idx) {
  const meta = DB_TYPE_MAP[dbItem.type] ?? DB_TYPE_MAP.VIDEO;
  return {
    id:          dbItem.id,
    title:       dbItem.title   || 'Untitled',
    artist:      dbItem.artist  || '',
    cover:       dbItem.cover   || null,
    video:       dbItem.video   || null,
    audio:       dbItem.audio   || null,
    color:       FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
    ...meta,
  };
}

export const fetchRecommendedContent = async () => {
  const { data, error } = await supabase
    .from('recommended_content')
    .select('*')
    .order('createdAt', { ascending: false });

  if (error) {
    console.error('Fetch recommended_content error:', error);
    return [];
  }
  return (data ?? []).map(normalizeItem);
};

export const addRecommendedContent = async (newItem) => {
  const { data, error } = await supabase
    .from('recommended_content')
    .insert([{
      title: newItem.title,
      artist: newItem.artist,
      cover: newItem.cover,
      type: newItem.type,
      // mapping id manually or letting DB generate it
    }])
    .select();
    
  if (error) {
    console.error('Add recommended_content error:', error);
    throw error;
  }
  return await fetchRecommendedContent();
};

export const updateRecommendedContentList = async (newList) => {
  // Now deprecated as we do single inserts/deletes over the network, 
  // but kept to satisfy existing AdminDashboard bindings if required.
  return true;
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

// Return user generated characters for the 'works' tab
export const fetchUserWorks = async () => {
  const { data, error } = await supabase
    .from('characters')
    .select('*')
    .order('createdAt', { ascending: false });
    
  if (error) {
    console.error('Fetch characters error:', error);
    return [];
  }
  
  // Map characters to match what WorksView expects (title, cover, artist, type)
  return data.map(char => {
    // Parse identity features to infer a type/title if needed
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
      status: char.status
    };
  });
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
