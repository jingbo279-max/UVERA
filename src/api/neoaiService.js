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
 * Call the AI Screenwriter directly via AI Gateway
 */
export const generateNeoAIScript = async (payload) => {
  const token = await getNeoAIAccessToken();
  const { styleName, transcript, videoType } = payload;
  
  const systemPrompt = `你是一位专业导演，同时也是 Seedance 2.0 视频提示词大师。
## 核心任务
根据用户提供的动画风格和故事描述，创作一个${videoType}风格的多镜头视频脚本。

## ⚠️ 时长硬性约束
- 总时长必须在 8-15 秒之间
- 设计 2-4 个镜头，每个镜头 2-6 秒

## 一、镜头设计规范
每个镜头描述含五层：
1. 运镜（方向+速度）
2. 角色动作（具象化拆解）
3. 面部 / 口型
4. 场景环境（光影、道具）
5. 风格锚定 + 时间分配

## 二、输出格式（严格返回合法的纯 JSON 字符串，不要 markdown 代码块）
{
  "totalDuration": 10,
  "segments":      [{"tag":"镜头1","text":"详细..."}],
  "shots":         [{"shotNumber":1,"duration":5,"camera":"...","action":"...","lighting":"...","sound":"...","dialogue":"...","videoPrompt":"最少80字提示词..."}],
  "videoPrompt":   "整合所有镜头的完整提示词",
  "summary":       "一句话精华（10-20个字）"
}`;

  const userPrompt = `动画风格：${styleName}
故事灵感：${transcript}
（重要：请在你的剧情里自动设定一个主角出场）

请严格输出上方规定的 JSON。`;

  const res = await fetch(`https://ai-api.neodomain.cn/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: "gemini-2.5-pro",
      temperature: 0.7,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      response_format: { type: "json_object" }
    }),
  });

  const responseJson = await res.json();
  
  if (!res.ok) {
    throw new Error(responseJson.error?.message || responseJson.errMessage || 'Screenwriter API failed');
  }

  let contentText = responseJson.choices?.[0]?.message?.content || "";
  contentText = contentText.replace(/```json/g, '').replace(/```/g, '').trim();

  try {
    const data = JSON.parse(contentText);
    if (!data.shots || !data.summary) {
      throw new Error("Missing required JSON fields");
    }
    return data;
  } catch (e) {
    console.error("AI returned invalid JSON:", contentText);
    throw new Error("AI Screenwriter returned invalid format.");
  }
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
      apiBase: "https://story.neodomain.cn",
      accessToken: token
    }),
  });
  const data = await res.json();
  if (!data?.success) throw new Error(data?.errMessage || 'Concept design failed');
  return data.data; // returns { task_code, image_urls }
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
      apiBase: "https://story.neodomain.cn"
    }),
  });
  const data = await res.json();
  if (!data?.taskId && !data?.data?.taskId) throw new Error('Video generation failed');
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
      apiBase: "https://story.neodomain.cn"
    }),
  });
  const data = await res.json();
  return data.data; // returns { status, ossVideoUrl, thumbnailUrl, errorCode, errorMessage }
};

