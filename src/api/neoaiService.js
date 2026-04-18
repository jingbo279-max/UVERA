import { supabaseAnonKey } from './supabaseClient';
import { getSystemConfig } from './adminService';
import OSS from 'ali-oss';

const API_BASE = "https://story.neodomain.cn";
const MEMFIRE_FN_BASE = "https://functions5.memfiredb.com/d6vussgg91hj59690tv0";

/**
 * Uploads a file directly to Aliyun OSS using dual-signature STS.
 * Relies on the global Neodomain proxy accessToken.
 */
export const uploadToSecureOSS = async (file) => {
  // 1. Fetch Global Proxy Access Token
  const accountConfig = await getSystemConfig('neodomain_account');
  const accessToken = accountConfig?.accessToken;

  if (!accessToken) {
    throw new Error('MISSING_GLOBAL_PROXY_ACCOUNT');
  }

  // 2. Query STS Credentials from Backend
  const stsResponse = await fetch(`${API_BASE}/agent/sts/credentials`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'accessToken': accessToken
    },
    body: JSON.stringify({})
  });

  const stsResult = await stsResponse.json();
  if (!stsResult.success) {
    throw new Error(stsResult.errMessage || 'Failed to fetch STS credentials');
  }

  const stsData = stsResult.data;

  // 3. Setup ali-oss Client
  const client = new OSS({
    region: stsData.region,
    accessKeyId: stsData.accessKeyId,
    accessKeySecret: stsData.accessKeySecret,
    stsToken: stsData.securityToken,
    bucket: stsData.bucket,
    secure: true
  });

  // 4. PUT direct to edge
  const fileExt = file.name.split('.').pop();
  const objectName = `characters/temp_user_${Date.now()}/${Math.random().toString(36).substring(2)}.${fileExt}`;

  const result = await client.put(objectName, file);
  return result.url;
};

/**
 * Removed extractIdentityFeatures because according to v3 document, 
 * this is performed automatically by the ai-screenwriter Edge function later in the flow.
 */

/**
 * 3. Hit the Edge Function `userauth` to register the new character.
 */
export const saveCharacterToDB = async (payload) => {
  const { user_id, photo_url } = payload;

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
      photoUrl: photo_url
    })
  });

  if (!response.ok) {
    throw new Error(`Edge Function Failed: ${response.status}`);
  }

  const result = await response.json();
  if (!result.success) {
    throw new Error(result.errMessage || 'Failed to save character to DB');
  }

  return result.data;
};
