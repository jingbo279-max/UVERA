import { supabaseAnonKey, supabase } from './supabaseClient';

const MEMFIRE_FN_BASE = "https://functions5.memfiredb.com/d6vussgg91hj59690tv0";

// Upload Worker URL (Cloudflare Worker with R2 binding — no CORS issues)
const UPLOAD_WORKER_URL = window.location.hostname === 'localhost' ? "http://localhost:8787/upload" : "/api/upload";
const CUSTOM_DOMAIN = "https://asset.uvera.ai";

/**
 * Reads the NeoAI Access Token from system_configs table in Supabase.
 */
const getNeoAIAccessToken = async () => {
  const { data, error } = await supabase
    .from('system_configs')
    .select('value')
    .eq('key', 'neodomain_account')
    .single();
  if (error || !data?.value?.accessToken) {
    throw new Error('NeoAI Access Token is not configured. Please set it in Admin > System Settings.');
  }
  return data.value.accessToken;
};

/**
 * Uploads a file via the Cloudflare Worker proxy to R2.
 * Worker has a native R2 binding — no CORS restrictions.
 */
export const uploadToSecureOSS = async (file) => {
  const fileExt = file.name.split('.').pop() || 'jpg';
  const objectKey = `characters/temp_user_${Date.now()}/${Math.random().toString(36).substring(2)}.${fileExt}`;

  const res = await fetch(`${UPLOAD_WORKER_URL}/${objectKey}`, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type || 'image/jpeg',
    },
    body: file,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed: ${res.status} ${text}`);
  }

  const { url } = await res.json();
  return url || `${CUSTOM_DOMAIN}/${objectKey}`;
};

/**
 * Hit the Edge Function `userauth` to register the new character.
 */
export const saveCharacterToDB = async (payload) => {
  const { user_id, photo_url } = payload;

  const { data, error } = await supabase
    .from('characters')
    .insert([
      {
        user_id,
        photo_url,
        identity_features: JSON.stringify({ style: "default", createdVia: "upload" }),
        status: 'success'
      }
    ])
    .select()
    .single();

  if (error) {
    console.error('Error saving character to DB:', error);
    throw error;
  }

  return data;
};

/**
 * Call the AI Screenwriter Edge Function
 */
export const generateNeoAIScript = async (payload) => {
  const token = await getNeoAIAccessToken();
  const res = await fetch(`${MEMFIRE_FN_BASE}/aiscreenwriter`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      ...payload,
      apiBase: "https://dev.neodomain.cn",
      accessToken: token
    }),
  });
  const data = await res.json();
  // Edge function returns the JSON payload directly or an error object if it failed
  if (data?.errMessage || data?.error) {
    throw new Error(data.errMessage || data.error || 'Screenwriter failed');
  }
  return data;
};

/**
 * Call the Concept Design Edge Function
 */
export const generateConceptDesign = async (payload) => {
  const token = await getNeoAIAccessToken();
  const res = await fetch(`${MEMFIRE_FN_BASE}/conceptdesign`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      ...payload,
      apiBase: "https://dev.neodomain.cn",
      accessToken: token
    }),
  });
  const data = await res.json();
  if (data?.errMessage || data?.error) {
    throw new Error(data.errMessage || data.error || 'Concept design failed');
  }
  return data; // returns { task_code, image_urls }
};

/**
 * Call the Video Generate Edge Function (Submit Task)
 */
export const generateNeoAIVideo = async (payload) => {
  const token = await getNeoAIAccessToken();
  const res = await fetch(`${MEMFIRE_FN_BASE}/videogenerate`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      action: 'create',
      ...payload,
      accessToken: token,
      apiBase: "https://dev.neodomain.cn"
    }),
  });
  const data = await res.json();
  if (data?.errMessage || data?.error) {
    throw new Error(data.errMessage || data.error || 'Video generation failed');
  }
  if (!data?.taskId && !data?.data?.taskId) throw new Error('Video generation failed: no taskId returned');
  return data.taskId || data.data.taskId;
};

/**
 * Poll Video Generate Edge Function (Check Status)
 */
export const pollNeoAIVideoStatus = async (taskId) => {
  const token = await getNeoAIAccessToken();
  const res = await fetch(`${MEMFIRE_FN_BASE}/videogenerate`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${supabaseAnonKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      action: 'poll',
      taskId,
      accessToken: token,
      apiBase: "https://dev.neodomain.cn"
    }),
  });
  const data = await res.json();
  return data.data; // returns { status, ossVideoUrl, thumbnailUrl, errorCode, errorMessage }
};

