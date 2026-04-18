import { supabase } from '../lib/supabase';

export const fetchRecommendedContent = async () => {
  const { data, error } = await supabase
    .from('recommended_content')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Fetch recommended_content error:', error);
    return [];
  }
  return data;
};

export const addRecommendedContent = async (newItem) => {
  const { data, error } = await supabase
    .from('recommended_content')
    .insert([{
      title:  newItem.title,
      artist: newItem.artist,
      cover:  newItem.cover,
      type:   newItem.type,
    }])
    .select();

  if (error) {
    console.error('Add recommended_content error:', error);
    throw error;
  }
  return await fetchRecommendedContent();
};

export const updateRecommendedContentList = async (_newList) => {
  // Deprecated — kept for compatibility with AdminDashboard bindings
  return true;
};

export const fetchRegisteredUsers = async () => {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .order('created_at', { ascending: false });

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
    .order('created_at', { ascending: false });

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

export const fetchUserWorks = async () => {
  return await fetchRecommendedContent();
};

/* ── Admin auth (local password gate — prototype) ── */
export const adminLogin = async (password) => {
  await new Promise(r => setTimeout(r, 500));
  const ADMIN_PW = import.meta.env.VITE_ADMIN_PASSWORD ?? 'uvera_admin_2026';
  if (password === ADMIN_PW) {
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
