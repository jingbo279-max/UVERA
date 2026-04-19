import { supabase } from './supabaseClient';

export const fetchRecommendedContent = async () => {
  const { data, error } = await supabase
    .from('recommended_content')
    .select('*')
    .order('createdAt', { ascending: false });

  if (error) {
    console.error('Fetch recommended_content error:', error);
    return [];
  }

  const visualPool = [
    { color: 'from-orange-100 to-orange-300', badgeHex: '#FB923C', aspectRatio: '9/16' },
    { color: 'from-cyan-100 to-blue-200',     badgeHex: '#3B82F6', aspectRatio: '1/1' },
    { color: 'from-fuchsia-100 to-purple-300',badgeHex: '#C026D3', aspectRatio: '3/4' },
    { color: 'from-emerald-100 to-teal-200',  badgeHex: '#10B981', aspectRatio: '16/9' },
    { color: 'from-rose-100 to-pink-200',     badgeHex: '#F43F5E', aspectRatio: '9/16' },
  ];

  return data.map((item, idx) => {
    const visual = visualPool[idx % visualPool.length];
    return {
      ...item,
      aspectRatio: visual.aspectRatio,
      color: visual.color,
      badgeHex: visual.badgeHex,
      bgColor: `bg-${visual.color.split('-')[1]}-100`,
      category: item.type.charAt(0).toUpperCase() + item.type.slice(1)
    };
  });
};

export const addRecommendedContent = async (newItem) => {
  const { data, error } = await supabase
    .from('recommended_content')
    .insert([{
      title: newItem.title,
      artist: newItem.artist,
      cover: newItem.cover,
      video: newItem.video || null,
      audio: newItem.audio || null,
      type: newItem.type,
      aspect_ratio: newItem.aspect_ratio || null,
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

export const updateRecommendedContent = async (id, updates) => {
  const { data, error } = await supabase
    .from('recommended_content')
    .update(updates)
    .eq('id', id)
    .select();

  if (error) {
    console.error('Update recommended_content error:', error);
    throw error;
  }
  return await fetchRecommendedContent();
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
  return await fetchRecommendedContent();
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

// Delete a character work completely
export const deleteUserWork = async (id) => {
  const { error } = await supabase
    .from('characters')
    .delete()
    .eq('id', id);
  if (error) {
    console.error('Delete character error:', error);
    throw error;
  }
  return await fetchUserWorks();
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
