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
/**
 * Call the Concept Design direct via Neodomain API
 */
export const generateConceptDesign = async (payload) => {
  const token = await getNeoAIAccessToken();
  const prompt = `A highly detailed concept design for a cinematic character based on: ${payload.summary || "beautiful cinematic portrait, masterpiece"}. 
  Visual Style: ${payload.styleName || "cinematic"}. 
  Ensure it captures the essence of the source character while matching the requested art direction.`;
  
  // 1. Submit task
  const submitRes = await fetch('/neodomain-api/agent/ai-image-generation/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'accesstoken': token,
      'Authorization': token
    },
    body: JSON.stringify({
      prompt: prompt,
      modelName: "nano-banana-2",
      aspectRatio: "16:9",
      size: "2K",
      numImages: "1",
      syncMode: false
    })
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
      return { image_urls: pollData.data.image_urls, task_code: taskCode };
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
  
  // Dynamically resolve the correct U2V model to avoid hardcoded disabled models
  let activeU2VModel = payload.model || "kling-v3-omni";
  try {
    const modelRes = await fetch('/neodomain-api/agent/user/video/models/universal/byLogin', {
      method: 'GET',
      headers: { 'accesstoken': token, 'Authorization': token }
    });
    const modelData = await modelRes.json();
    if (modelData.success && modelData.data && modelData.data.length > 0) {
      activeU2VModel = modelData.data[0].value;
    }
  } catch (err) {
    console.warn("Failed to dynamically fetch U2V models, falling back to default.", err);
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
      modelName: activeU2VModel,
      generationType: "U2V",
      imageUrls: [payload.characterImageUrl],
      duration: String(payload.duration || 5),
      aspectRatio: "16:9",
      resolution: "1080p",
      generateAudio: false,
      draft: false
    }),
  });
  
  const data = await submitRes.json();
  if (!data.success) {
    throw new Error(data.errMessage || 'Video generation failed');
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

