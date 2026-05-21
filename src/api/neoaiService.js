import { supabaseAnonKey, supabase } from './supabaseClient';
import { STYLES } from '../data/styles';

/* 2026-05-13 Leon — 共享 helper: 给 fetch 加 Bearer token (匿名用户也兼容)
   修复 generation_logs 96 条 NULL user_id 孤儿 bug
   (worker logApiStart 从 Authorization header 提取 user_id) */
const authedHeaders = async (extra = {}) => {
  const headers = { ...extra };
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
  } catch {/* anonymous OK */}
  return headers;
};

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
    const res = await fetch('/api/migrate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageUrl, accessToken })
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Migration API failed: ${res.status} ${errText}`);
    }
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.errMessage || 'Unknown error');
    }
    console.log('[uploadImageToNeodomainOSS] ✅ Uploaded to OSS:', data.publicUrl);
    return data.publicUrl;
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
const mirrorImageToR2 = async (sourceUrl, accessToken = null) => {
  if (!sourceUrl) return sourceUrl;
  
  try {
    // Route through Worker server-side endpoint to bypass browser CORS limitations.
    // This handles Neodomain's dify/dev/... paths that require server-side access.
    const res = await fetch('/api/mirror-to-r2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceUrl, accessToken })
    });
    
    if (!res.ok) {
      console.warn('[mirrorImageToR2] Worker mirror failed, falling back to sanitized URL');
      return sanitizeNeoUrl(sourceUrl);
    }
    
    const data = await res.json();
    if (!data.success) {
      console.warn('[mirrorImageToR2] Mirror API error:', data.errMessage, '— falling back');
      return sanitizeNeoUrl(sourceUrl);
    }
    
    console.log(`[mirrorImageToR2] ✅ Mirrored to R2: ${data.publicUrl}`);
    return data.publicUrl;
  } catch (err) {
    console.warn('[mirrorImageToR2] Error, falling back:', err.message);
    return sanitizeNeoUrl(sourceUrl); // graceful fallback
  }
};


/**
 * Reads the current user's session access token for Neodomain API.
 */
const getNeoAIAccessToken = async () => {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) {
    throw new Error('User is not logged in. Cannot access Neodomain API.');
  }
  return session.access_token;
};

/**
 * Read a video file's duration in seconds without uploading it.
 * Returns NaN if the browser can't decode the file (e.g. unsupported codec).
 * Times out at 5s in case the metadata never resolves.
 */
const probeVideoDuration = (file) => new Promise((resolve) => {
  const url = URL.createObjectURL(file);
  const v = document.createElement('video');
  v.preload = 'metadata';
  let done = false;
  const finish = (val) => {
    if (done) return;
    done = true;
    URL.revokeObjectURL(url);
    resolve(val);
  };
  v.onloadedmetadata = () => finish(v.duration);
  v.onerror = () => finish(NaN);
  setTimeout(() => finish(NaN), 5000);
  v.src = url;
});

/**
 * Uploads a file via the Cloudflare Worker proxy to R2.
 * Worker has a native R2 binding — no CORS restrictions.
 *
 * Timeout scales with file size — was a fixed 15s which routinely
 * killed video uploads (a 30 MB clip on a 5 Mbps link is ~50s, on
 * Chinese mainland → CF often slower). Now: 30s base + 4s/MB,
 * capped at 5min. abort() is called with an explicit Error so the
 * surfaced message identifies *why* the request died (was generic
 * "signal is aborted without reason" before).
 *
 * Workers have a hard 100 MB request body limit on the bundled plan
 * (and we run paid). We reject anything over 90 MB client-side so the
 * user gets a clear error instead of an opaque 413/upstream failure.
 *
 * @param {File} file
 * @param {object} [opts]
 * @param {number} [opts.maxVideoDurationSec] — when set, video files longer
 *   than this are rejected before upload. Used by Free Mode @-asset uploads
 *   where the AI generation model (Seedance) caps reference video at 15s;
 *   *not* set for the standalone "Upload Video" mode which goes to Stream.
 */
export const uploadToSecureOSS = async (file, opts = {}) => {
  const sizeMB = file.size / (1024 * 1024);
  if (sizeMB > 90) {
    throw new Error(
      `File too large (${sizeMB.toFixed(1)} MB). Max 90 MB. ` +
      `For videos, please compress or trim first.`
    );
  }

  // Duration cap (videos only). We probe locally — no upload happens until
  // duration is verified, saving bandwidth when the user picks an episode-length
  // file by mistake. NaN means "couldn't decode" — we let those through rather
  // than block legitimate uploads on a codec edge case (worst case the Worker
  // accepts it and the AI model rejects it downstream with a clearer error).
  const cap = opts.maxVideoDurationSec;
  if (cap && file.type.startsWith('video/')) {
    const dur = await probeVideoDuration(file);
    if (Number.isFinite(dur) && dur > cap) {
      throw new Error(
        `Video too long (${dur.toFixed(1)}s). Reference videos must be ≤ ${cap}s. ` +
        `Trim it first, or use the standalone Upload Video mode for full-length clips.`
      );
    }
  }

  const fileExt = file.name.split('.').pop() || 'jpg';
  const objectKey = `characters/temp_user_${Date.now()}/${Math.random().toString(36).substring(2)}.${fileExt}`;

  // 30s base for handshake/TLS + 4s per MB upstream + 30s ceiling for
  // R2 write. Min 30s (small images) / max 5min (large videos on slow links).
  const timeoutMs = Math.min(
    Math.max(30_000, 30_000 + Math.ceil(sizeMB * 4_000) + 30_000),
    5 * 60_000
  );

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(new Error(
      `Upload timed out after ${(timeoutMs / 1000).toFixed(0)}s ` +
      `for ${sizeMB.toFixed(1)} MB file. Check connection or retry.`
    )),
    timeoutMs
  );

  try {
    const res = await fetch(`${UPLOAD_WORKER_URL}/${objectKey}`, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'image/jpeg',
      },
      body: file,
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Upload failed: ${res.status} ${text}`);
    }

    const { url } = await res.json();
    const finalUrl = url || `${CUSTOM_DOMAIN}/${objectKey}`;
    return sanitizeNeoUrl(finalUrl);
  } catch (err) {
    clearTimeout(timeoutId);
    // AbortError surfaces as DOMException with name='AbortError' — its
    // message is empty by default, so we fall through to controller.signal.reason
    // which carries the explicit Error we attached above.
    if (err.name === 'AbortError') {
      const reason = controller.signal.reason;
      throw new Error(`uploadToSecureOSS timed out: ${reason?.message || 'unknown'}`);
    }
    throw new Error(`uploadToSecureOSS failed: ${err.message}`);
  }
};

/**
 * Get a short AI-generated description of an image (≤10 chars).
 * Falls back gracefully if the API fails.
 */
export const describeAsset = async (imageUrl) => {
  try {
    const res = await fetch('/api/describe-image', {
      method: 'POST',
      headers: await authedHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ imageUrl })
    });
    const data = await res.json();
    return data.description || '素材';
  } catch {
    return '素材';
  }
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
 * Generate concept art via ga.neodomain.cn Gemini relay (synchronous, no polling).
 * Returns { image_urls: ['https://asset.uvera.ai/...'] } — permanent R2 URL.
 */
export const generateConceptDesign = async (payload) => {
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
    "Quality: masterpiece, 1k resolution, highly detailed, production-ready.",
    "Negative: no watermark, text, signature, extra limbs, deformed, blurry."
  ].join(" ");

  // §2026-05-21: feature-flag dispatch — if admin enabled
  // system_settings.use_storyboard_pipeline=true, route to the new
  // OpenAI GPT-image-2 flow. Otherwise fall back to legacy Gemini path
  // below.
  //
  // The flag is fetched once per call via a lightweight public probe
  // (no auth needed for this read). Worker also reads the same flag on
  // its end — frontend just needs to know which endpoint to hit. We
  // cache the result in module-scope for the duration of the page
  // session so we don't hammer the endpoint on every gen.
  const useStoryboard = await getStoryboardFlag();
  if (useStoryboard) {
    console.log('🚀 [generateConceptDesign] storyboard pipeline enabled → /api/generate-storyboard (OpenAI GPT-image-2)');
    const res = await fetch('/api/generate-storyboard', {
      method: 'POST',
      headers: await authedHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        script: {
          summary: payload.summary,
          mood: payload.mood,
          shots: payload.shots || [],  // pass-through if caller provided
        },
        style: {
          id: payload.styleId,
          name: payload.styleName,
          prompt: styleObj?.prompt || styleDesc,
          clothing: costumeDesc,
        },
        character: {
          name: payload.characterName || null,
          description: payload.characterDescription || null,
          photoUrl: payload.sourceImageUrl || null,
        },
        // Sequel: use prior video's last frame as reference. Falls back
        // to characterPhoto if no explicit referenceImageUrl provided.
        referenceImageUrl: payload.referenceImageUrl || payload.sourceImageUrl || null,
      }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.errMessage || 'Storyboard image generation failed');
    console.log(`✅ [generateConceptDesign:storyboard] Image ready (model=${data.model}, quality=${data.quality}, size=${data.size}) → ${data.imageUrl}`);
    // §2026-05-22 surface safety-fallback so UI can render a gentle notice
    //   when OpenAI rejected the reference photo (real-person likeness) and
    //   we silently fell back to text-only gen. Without this the user
    //   would not know their continuity reference was dropped.
    if (data.safetyFallbackTriggered) {
      console.warn(`[generateConceptDesign:storyboard] safety fallback fired — reason=${data.safetyFallbackReason}. Reference photo was NOT used.`);
    }
    return {
      image_urls: [data.imageUrl],
      usedReferenceImage: data.usedReferenceImage,
      safetyFallbackTriggered: !!data.safetyFallbackTriggered,
      safetyFallbackReason: data.safetyFallbackReason || null,
    };
  }

  console.log('🚀 [generateConceptDesign] Calling Gemini via ga.neodomain.cn (legacy flow). Has reference:', !!payload.sourceImageUrl);

  // Single synchronous Worker call — image is stored in R2 and URL returned directly
  const res = await fetch('/api/generate-concept-image', {
    method: 'POST',
    headers: await authedHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      prompt,
      sourceImageUrl: payload.sourceImageUrl || null,
      aspectRatio: '16:9'
    })
  });

  const data = await res.json();
  if (!data.success) throw new Error(data.errMessage || 'Concept image generation failed');

  console.log(`✅ [generateConceptDesign] Image ready. usedReferenceImage=${data.usedReferenceImage} → ${data.imageUrl}`);
  return { image_urls: [data.imageUrl] };
};

/**
 * Module-cached fetch of the storyboard pipeline feature flag from
 * /api/public-flags (no auth required — worker whitelists which
 * system_settings keys are publicly readable).
 *
 * Read once per page session — flag changes via admin UI take effect on
 * the next page load. Falls back to false on any error so we don't
 * accidentally route to the new pipeline when configuration is broken.
 */
let _storyboardFlagPromise = null;
const getStoryboardFlag = async () => {
  if (_storyboardFlagPromise) return _storyboardFlagPromise;
  _storyboardFlagPromise = (async () => {
    try {
      const r = await fetch('/api/public-flags');
      if (!r.ok) return false;
      const d = await r.json();
      return d?.flags?.use_storyboard_pipeline === true;
    } catch (e) {
      console.warn('[getStoryboardFlag] /api/public-flags failed:', e.message, '— defaulting to legacy flow');
      return false;
    }
  })();
  return _storyboardFlagPromise;
};

// Exported so other modules (e.g. StoryGeneratorPage) can branch on the
// same cached value without re-querying. Identical signature; the "Safe"
// suffix is a hint that this never throws (always resolves to boolean).
export const getStoryboardFlagSafe = getStoryboardFlag;



export const generateRandomIdeas = async () => {
  try {
    const res = await fetch('/api/generate-ideas', {
      method: 'POST',
      headers: await authedHeaders()
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.errMessage);
    return data.ideas || [];
  } catch (err) {
    console.error('[generateRandomIdeas] Failed:', err);
    return [];
  }
};

export const optimizePrompt = async (prompt) => {
  try {
    const res = await fetch('/api/optimize-prompt', {
      method: 'POST',
      headers: await authedHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prompt })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.errMessage);
    return data.optimizedPrompt || prompt;
  } catch (err) {
    console.error('[optimizePrompt] Failed:', err);
    return prompt;
  }
};
/**
 * Submit a video generation task to Volcengine Ark (Seedance 2.0)
 * The imageUrl can be any public URL — asset.uvera.ai R2 URLs work directly, no OSS migration needed.
 * Returns a task ID like "cgt-2025XXXX"
 */
export const generateVolcengineVideo = async (payload) => {
  const { prompt, imageUrl, imageUrls, videoUrl, videoUrls, duration, ratio, resolution, generateAudio, watermark } = payload;

  console.log('[generateVolcengineVideo] Submitting task. Image:', imageUrl || '(none)', 'ImageUrls:', imageUrls || '(none)', 'VideoUrls:', videoUrls || '(none)');

  // Attach JWT so the Worker can record user identity in generation_logs.
  // This isn't a hard auth gate (the Worker still accepts anonymous calls
  // and logs user_id=NULL), but for any logged-in user we want correct
  // attribution for cost analysis and the admin "Generation Logs" tab.
  const headers = { 'Content-Type': 'application/json' };
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
  } catch { /* anonymous fallback OK */ }

  const res = await fetch('/api/volcengine/video/submit', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      prompt,
      imageUrl: imageUrl || null,
      imageUrls: imageUrls || null,
      videoUrl: videoUrl || null,
      videoUrls: videoUrls || null,
      duration: duration || 5,
      ratio: ratio || '16:9',
      resolution: resolution || '1080p',
      generateAudio: generateAudio ?? false,
      model: payload.model,
      watermark: watermark ?? false
    })
  });

  const data = await res.json();
  if (!data.success) throw new Error('Volcengine video submission failed: ' + (data.errMessage || 'unknown'));

  console.log('[generateVolcengineVideo] Task submitted, ID:', data.taskId);
  return data.taskId;
};


/**
 * Poll the status of a Volcengine video generation task.
 * Returns normalized { status, videoUrl, errorMessage }
 * status values: 'queued' | 'running' | 'succeeded' | 'failed'
 */
export const pollVolcengineVideoStatus = async (taskId) => {
  const res = await fetch(`/api/volcengine/video/status/${taskId}`, { method: 'GET' });
  const data = await res.json();
  if (!data.success) throw new Error('Volcengine status poll failed: ' + (data.errMessage || 'unknown'));
  return {
    status: data.status,        // queued | running | succeeded | failed
    videoUrl: data.videoUrl,    // direct TOS mp4 link when succeeded
    errorMessage: data.errorMessage
  };
};



/**
 * Downloads a video from a URL and stores it permanently. Worker handles
 * tier branching: free/lite → CF Stream + "uvera.ai" watermark, paid → R2.
 * Function name is legacy (predates the tier split) — kept for compatibility.
 *
 * @param {string} videoUrl - source video URL (Volcengine TOS signed URL)
 * @param {Object} [opts]
 * @param {string} [opts.taskId] - BytePlus task ID for generation_logs
 *                                 correlation (§2026-05-15 P0.b). When
 *                                 provided, worker PATCHes file_size_bytes
 *                                 back to generation_logs for cost analytics.
 * @returns {Promise<string>} permanent playback URL (R2 OR CF Stream form)
 */
export const uploadUrlToCloudflareStream = async (videoUrl, opts = {}) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 35000); // 35s since Cloudflare Worker max is 30s

  try {
    // Forward the user's session so worker can detect tier for routing
    // (free/lite → CF Stream + watermark, paid → R2 direct).
    let authHeader = {};
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) authHeader = { 'Authorization': `Bearer ${session.access_token}` };
    } catch { /* anon = free routing */ }

    const res = await fetch('/api/stream/upload-from-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeader },
      body: JSON.stringify({
        videoUrl,
        ...(opts.taskId ? { taskId: opts.taskId } : {}),
      }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    const data = await res.json();
    if (!data.success || !data.videoUrl) {
      throw new Error('Failed to upload video to permanent storage: ' + (data.errMessage || 'unknown error'));
    }

    return data.videoUrl;
  } catch (err) {
    clearTimeout(timeoutId);
    throw new Error(`uploadUrlToCloudflareStream failed: ${err.message}`);
  }
};


