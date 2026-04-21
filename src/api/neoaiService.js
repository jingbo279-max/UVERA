import { supabaseAnonKey, supabase } from './supabaseClient';
import { STYLES } from '../data/styles';

const MEMFIRE_FN_BASE = "https://functions5.memfiredb.com/d6vussgg91hj59690tv0";

// Upload Worker URL (Cloudflare Worker with R2 binding — no CORS issues)
const UPLOAD_WORKER_URL = window.location.hostname === 'localhost' ? "http://localhost:8787/upload" : "/api/upload";
const CUSTOM_DOMAIN = "https://asset.uvera.ai";

/**
 * Sanitize any URL from Neodomain that uses wlpaas.weilitech.cn
 * to use asset.uvera.ai instead. This is the SINGLE source of truth
 * for domain rewriting.
 */
const sanitizeNeoUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
  try {
    const u = new URL(rawUrl);
    if (u.hostname === 'wlpaas.weilitech.cn') {
      u.hostname = 'asset.uvera.ai';
      u.protocol = 'https:';
    }
    return u.toString();
  } catch(e) {
    return rawUrl.replace(/wlpaas\.weilitech\.cn/g, 'asset.uvera.ai');
  }
};

/**
 * Upload an image (by URL) to Neodomain's AliyunOSS (wlpaas bucket)
 * using a temporary STS token obtained from story.neodomain.cn.
 * Returns the public wlpaas.weilitech.cn URL, which Neodomain CAN access.
 *
 * Flow: get STS token → PUT file to OSS via worker proxy → return wlpaas URL
 */
const uploadImageToNeodomainOSS = async (imageUrl, accessToken) => {
  if (!imageUrl) return null;
  try {
    // 1. Fetch reference image blob via our CORS proxy
    const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(imageUrl)}`;
    const imgRes = await fetch(proxyUrl);
    if (!imgRes.ok) throw new Error(`Cannot fetch source image via proxy: ${imgRes.status}`);
    const blob = await imgRes.blob();
    const contentType = blob.type || 'image/jpeg';
    const ext = contentType.split('/').pop().replace('jpeg', 'jpg');

    // 2. Get STS temporary credentials from story.neodomain.cn
    const stsRes = await fetch('/neodomain-api/agent/sts/oss/token', {
      method: 'GET',
      headers: {
        'accesstoken': accessToken,
        'Authorization': accessToken,
      }
    });
    const stsData = await stsRes.json();
    if (!stsData.success || !stsData.data) {
      throw new Error('Failed to get OSS STS token: ' + (stsData.errMessage || 'unknown'));
    }
    const { accessKeyId, accessKeySecret, securityToken, bucketName } = stsData.data;

    // 3. Build OSS object key and sign the PUT request (HMAC-SHA1)
    const objectKey = `uvera/characters/${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`;
    const date = new Date().toUTCString();
    const stringToSign = ["PUT", "", contentType, date, "x-oss-security-token:" + securityToken, "/" + bucketName + "/" + objectKey].join("\\n");

    // HMAC-SHA1 signing using Web Crypto API (safe btoa for large tokens)
    const encoder = new TextEncoder();
    const keyData = encoder.encode(accessKeySecret);
    const cryptoKey = await crypto.subtle.importKey('raw', keyData, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const sigBytes = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(stringToSign));
    // Use Array.from to avoid stack overflow from spread on large ArrayBuffers
    const signature = btoa(Array.from(new Uint8Array(sigBytes), b => String.fromCharCode(b)).join(''));
    const authorization = `OSS ${accessKeyId}:${signature}`;

    console.log('[OSS] Uploading to:', objectKey);
    console.log('[OSS] Date:', date);
    console.log('[OSS] Authorization:', authorization.substring(0, 40) + '...');

    // 4. PUT to AliyunOSS via our worker proxy (avoids CORS)
    const putRes = await fetch(`/api/oss-put/${objectKey}`, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
        'Date': date,
        'Authorization': authorization,
        'x-oss-security-token': securityToken,
      },
      body: blob
    });

    if (putRes.status !== 200) {
      const errText = await putRes.text();
      throw new Error(`OSS PUT failed: ${putRes.status} ${errText}`);
    }

    // 5. Return the public wlpaas URL — accessible from Neodomain's China servers
    const publicUrl = `https://wlpaas.weilitech.cn/${objectKey}`;
    console.log('[uploadImageToNeodomainOSS] ✅ Uploaded to OSS:', publicUrl);
    return publicUrl;

  } catch (err) {
    console.warn('[uploadImageToNeodomainOSS] Failed, will skip reference image:', err.message);
    return null;
  }
};

/**
 * Downloads an image from any URL (e.g. Neodomain's wlpaas server)
 * and re-uploads it to our R2 bucket, returning the asset.uvera.ai URL.
 * This ensures ALL generated images are permanently stored on our CDN.
 */
const mirrorImageToR2 = async (sourceUrl) => {
  if (!sourceUrl) return sourceUrl;
  
  try {
    // 1. Fetch the image from Neodomain's servers
    const imgRes = await fetch(sourceUrl);
    if (!imgRes.ok) throw new Error(`Failed to fetch source image: ${imgRes.status}`);
    
    const blob = await imgRes.blob();
    const ext = (imgRes.headers.get('content-type') || 'image/jpeg').split('/').pop().replace('jpeg', 'jpg');
    const objectKey = `generated/concept_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`;
    
    // 2. Upload to our R2 via the Cloudflare Worker proxy
    const uploadRes = await fetch(`${UPLOAD_WORKER_URL}/${objectKey}`, {
      method: 'PUT',
      headers: { 'Content-Type': blob.type || 'image/jpeg' },
      body: blob,
    });
    
    if (!uploadRes.ok) {
      console.warn('[mirrorImageToR2] R2 upload failed, falling back to sanitized source URL');
      return sanitizeNeoUrl(sourceUrl);
    }
    
    const { url } = await uploadRes.json();
    const finalUrl = url || `${CUSTOM_DOMAIN}/${objectKey}`;
    console.log(`[mirrorImageToR2] ✅ Mirrored to R2: ${finalUrl}`);
    return finalUrl;
  } catch (err) {
    console.warn('[mirrorImageToR2] Error, falling back:', err.message);
    return sanitizeNeoUrl(sourceUrl); // graceful fallback
  }
};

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
  return data.value.accessToken.trim();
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
  const finalUrl = url || `${CUSTOM_DOMAIN}/${objectKey}`;
  return sanitizeNeoUrl(finalUrl);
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
/**
 * Call the Concept Design direct via Neodomain API
 */
export const generateConceptDesign = async (payload) => {
  const token = await getNeoAIAccessToken();
  
  const moodExpressionMap = {
    '温馨': 'gentle smile, soft warm eyes, relaxed brow',
    '热血': 'fierce determined gaze, clenched jaw, intense piercing eyes',
    '奇幻': 'wide curious eyes, slightly parted lips, sense of wonder',
    '治愈': 'serene peaceful expression, closed-eye gentle smile',
    '悬疑': 'narrowed suspicious eyes, tense brow, stoic guarded expression',
    '浪漫': 'dreamy half-lidded eyes, subtle warm smile, soft gaze',
    'default': 'contemplative pensive expression, detailed pupils, clear emotional depth'
  };

  const styleObj = STYLES.find(s => s.id === payload.styleId);
  const styleDesc = styleObj ? styleObj.prompt : `${payload.styleName || "cinematic"} style`;
  const costumeDesc = styleObj ? styleObj.clothing : "story-appropriate costume";
  const summary = payload.summary || "A character embarking on a mysterious journey";
  const mood = payload.mood || 'mysterious and enchanting';
  const mappedExpression = moodExpressionMap[mood] || moodExpressionMap['default'];
  
  let identitySection = `Original character design. Costume: ${costumeDesc}.`;
  if (payload.sourceImageUrl) {
    identitySection = `CRITICAL: Reference photo provided. Precisely preserve face shape, features, skin tone, hairstyle, body type. Adapt clothing to: ${costumeDesc}. Character must be IMMEDIATELY RECOGNIZABLE as the same person.`;
  }

  const prompt = [
    "Professional CHARACTER MODEL SHEET (character turnaround + face close-up).",
    `Art style: ${styleDesc}.`,
    `Story: ${summary}.`,
    `Mood: ${mood}.`,
    identitySection,
    `Expression: ${mappedExpression}.`,
    "Layout: clean background with faint grid, LEFT 60% full-body three-view turnaround (front, 3/4 side, back), RIGHT 40% large facial close-up.",
    "Quality: masterpiece, 8k, highly detailed, production-ready.",
    "Negative: no watermark, text, signature, extra limbs, deformed, blurry."
  ].join(" ");
  
  // Upload reference image to Neodomain's OSS (wlpaas.weilitech.cn) so their
  // China servers can access it. asset.uvera.ai (Cloudflare R2) is inaccessible from China.
  let ossImageUrl = null;
  if (payload.sourceImageUrl) {
    const safeUrl = sanitizeNeoUrl(payload.sourceImageUrl);
    console.log('[generateConceptDesign] Uploading reference image to Neodomain OSS...');
    ossImageUrl = await uploadImageToNeodomainOSS(safeUrl, token);
    console.log('[generateConceptDesign] OSS URL:', ossImageUrl || '(failed, proceeding without reference)');
  }

  const payloadBody = {
    prompt: prompt,
    negativePrompt: "blurry, low quality, watermark, signature, text, extra limbs, deformed face, bad hands",
    modelName: "gemini-3.1-flash-image-preview",
    aspectRatio: "16:9",
    size: "2K",
    numImages: "1",
    syncMode: false,
    imageUrls: ossImageUrl ? [ossImageUrl] : undefined
  };

  console.log("🚀 [Neodomain] Submitting concept image task. Has OSS reference:", !!ossImageUrl, ossImageUrl || '');

  // 1. Submit task
  const submitRes = await fetch('/neodomain-api/agent/ai-image-generation/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'accesstoken': token,
      'Authorization': token
    },
    body: JSON.stringify(payloadBody)
  });
  
  const submitData = await submitRes.json();
  if (!submitData.success) {
    throw new Error(submitData.errMessage || 'Concept image submission failed');
  }
  
  const taskCode = submitData.data?.task_code;
  if (!taskCode) throw new Error('Image generation task submitted but no task_code was returned.');

  // 2. Poll for results 
  let attempts = 0;
  while (attempts < 40) {
    attempts++;
    await new Promise(r => setTimeout(r, 3000));
    
    const pollRes = await fetch(`/neodomain-api/agent/ai-image-generation/result/${taskCode}`, {
       headers: {
         'accesstoken': token,
         'Authorization': token
       }
    });
    
    const pollData = await pollRes.json();
    if (!pollData.success) throw new Error(pollData.errMessage || 'Image generation polling failed');
    
    if (pollData.data?.status === 'SUCCESS') {
      // Mirror generated images to our R2 bucket so they are permanently stored at asset.uvera.ai
      const mirroredUrls = await Promise.all(
        (pollData.data.image_urls || []).map(mirrorImageToR2)
      );
      return { image_urls: mirroredUrls, task_code: taskCode };
    } else if (pollData.data?.status === 'FAILED') {
      throw new Error(pollData.data.failure_reason || 'Image generation failed');
    }
  }
  
  throw new Error('Image generation timed out');
};

/**
 * Call the Video Generate direct via Neodomain API
 */
export const generateNeoAIVideo = async (payload) => {
  const token = await getNeoAIAccessToken();

  // Upload concept art to Neodomain OSS first — asset.uvera.ai is not accessible from China
  let ossImageUrl = null;
  if (payload.characterImageUrl) {
    const safeUrl = sanitizeNeoUrl(payload.characterImageUrl);
    console.log('[generateNeoAIVideo] Uploading concept art to OSS:', safeUrl);
    ossImageUrl = await uploadImageToNeodomainOSS(safeUrl, token);
    console.log('[generateNeoAIVideo] OSS URL:', ossImageUrl || '(failed)');
  }
  if (!ossImageUrl) {
    throw new Error('Video generation failed at API level: 请提供可从网上访问的图片链接。(OSS upload failed)');
  }

  const submitRes = await fetch('/neodomain-api/agent/user/video/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'accesstoken': token,
      'Authorization': token
    },
    body: JSON.stringify({
      prompt: payload.prompt,
      modelName: "seedance2.0",
      generationType: "U2V",
      imageUrls: [ossImageUrl],
      duration: String(payload.duration || 5),
      aspectRatio: "16:9",
      resolution: "1080p",
      generateAudio: false,
      draft: false
    }),
  });
  
  const data = await submitRes.json();
  if (!data.success) {
    throw new Error('Video generation failed at API level: ' + (data.errMessage || 'unknown'));
  }
  
  const taskId = data.data?.generationRecordId || data.data?.taskCode;
  if (!taskId) throw new Error('Video generation failed: no task ID returned');
  
  return taskId;
};


/**
 * Poll Video Generate direct via Neodomain API
 */
export const pollNeoAIVideoStatus = async (taskId) => {
  const token = await getNeoAIAccessToken();
  const res = await fetch(`/neodomain-api/agent/user/video/status/${taskId}`, {
    method: 'GET',
    headers: {
      'accesstoken': token,
      'Authorization': token
    }
  });

  const data = await res.json();
  if (!data.success) {
     throw new Error(data.errMessage || 'Video polling request failed');
  }
  
  // Format to match old expectations: { status: 'SUCCESS', ossVideoUrl: ... }
  // Endpoint returns status: "SUCCESS" | "FAILED" | "PENDING" | "PROCESSING"
  return {
    status: data.data?.status === 'SUCCESS' ? 'SUCCESS' : 
            data.data?.status === 'FAILED' ? 'FAILED' : 'PENDING',
    ossVideoUrl: data.data?.ossVideoUrl,
    thumbnailUrl: data.data?.thumbnailUrl,
    errorCode: data.data?.errorCode,
    errorMessage: data.data?.errorMessage || data.data?.statusDesc
  };
};

/**
 * Downloads a video from a given URL and uploads it to Cloudflare Stream 
 * utilizing the Direct Upload Ticket mechanism.
 */
export const uploadUrlToCloudflareStream = async (videoUrl) => {
  // Step 1: Request Direct Creator Upload URL from our secure worker proxy
  const workerDomain = '/api';
  const ticketRes = await fetch(`${workerDomain}/stream/direct_upload`, {
    method: 'POST',
  });
  
  const ticketData = await ticketRes.json();
  if (!ticketData.success || !ticketData.result || !ticketData.result.uploadURL) {
    throw new Error('Failed to obtain secure Stream upload ticket for mirroring.');
  }

  const { uploadURL, uid } = ticketData.result;

  // Step 2: Fetch the video as Blob (assuming standard CORS on source bucket)
  const videoRes = await fetch(videoUrl);
  if (!videoRes.ok) throw new Error('Failed to download generated video from Neodomain OSS. Ensure CORS is enabled on the bucket.');
  const fileBlob = await videoRes.blob();

  // Step 3: Push the raw file to Cloudflare directly via FormData
  const formData = new FormData();
  formData.append('file', fileBlob, `generated_video_${Date.now()}.mp4`);
  
  const uploadRes = await fetch(uploadURL, {
    method: 'POST',
    body: formData
  });

  if (!uploadRes.ok) {
    throw new Error(`Upload to Cloudflare Stream failed with status: ${uploadRes.status}`);
  }

  return uid;
};

