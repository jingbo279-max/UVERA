import { supabaseAnonKey, supabase } from './supabaseClient';

const MEMFIRE_FN_BASE = "https://functions5.memfiredb.com/d6vussgg91hj59690tv0";

// Upload Worker URL (Cloudflare Worker with R2 binding — no CORS issues)
const UPLOAD_WORKER_URL = "https://uvera-upload.longvv-dev.workers.dev/upload";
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

  // Load the configured NeoAI access token from admin settings
  const accessToken = await getNeoAIAccessToken();

  const response = await fetch(`${MEMFIRE_FN_BASE}/userauth`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${supabaseAnonKey}`,
      'apikey': supabaseAnonKey
    },
    body: JSON.stringify({
      action: "createCharacter",
      userId: user_id,
      name: "Default Character",
      photoUrl: photo_url,
      accessToken: accessToken   // Pass the global NeoAI token
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Edge Function Failed: ${response.status} ${errText}`);
  }

  const result = await response.json();
  if (!result.success) {
    throw new Error(result.errMessage || 'Failed to save character to DB');
  }

  return result.data;
};
