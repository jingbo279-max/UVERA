import { supabaseAnonKey } from './supabaseClient';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const MEMFIRE_FN_BASE = "https://functions5.memfiredb.com/d6vussgg91hj59690tv0";

// R2 Configuration
const R2_ACCOUNT_ID = "d2acf946d8f80f382be77437a71c4832";
const R2_ACCESS_KEY_ID = "b40c46bb55d9f2b706731739763d5471";
const R2_SECRET_ACCESS_KEY = "ef1442fab909bd257c5b3d3dcb82b92d2acaffb30bca7251d05e9b8b07dd9a6d";
const R2_ENDPOINT = `https://${R2_ACCOUNT_ID}.eu.r2.cloudflarestorage.com`;
const R2_BUCKET = "uvrera";
const CUSTOM_DOMAIN = "https://asset.uvera.ai";

/**
 * Uploads a file directly to Cloudflare R2 Object Storage.
 * Uses Pre-signed URL and native fetch to bypass AWS SDK stream polyfill bugs in Vite.
 */
export const uploadToSecureOSS = async (file) => {
  const client = new S3Client({
    region: "auto",
    endpoint: R2_ENDPOINT,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
    // Disable CRC32 checksum — R2 CORS preflight rejects these extra headers
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });

  const fileExt = file.name.split('.').pop() || 'jpg';
  const objectName = `characters/temp_user_${Date.now()}/${Math.random().toString(36).substring(2)}.${fileExt}`;

  // Generate a native signed URL to bypass browser body serialization
  const command = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: objectName,
    ContentType: file.type || 'image/jpeg',
  });

  const signedUrl = await getSignedUrl(client, command, { expiresIn: 3600 });

  // Use standard native fetch (Browser perfectly supports File arrays/streams)
  const uploadRes = await fetch(signedUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type || 'image/jpeg'
    },
    body: file
  });

  if (!uploadRes.ok) {
    throw new Error('Failed to upload file to R2');
  }
  
  return `${CUSTOM_DOMAIN}/${objectName}`;
};

/**
 * Hit the Edge Function `userauth` to register the new character.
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
