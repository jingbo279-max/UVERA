import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://d6vussgg91hj59690tv0.memfiredb.com';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const { data, error } = await supabase
    .from('system_configs')
    .select('value')
    .eq('key', 'neodomain_account')
    .single();
    
  if (error || !data) {
    console.error("Failed to get token", error);
    return;
  }
  const token = data.value.accessToken;
  const payload = {
    prompt: "Professional CHARACTER MODEL SHEET",
    negativePrompt: "blurry",
    modelName: "gemini-3.1-flash-image-preview",
    aspectRatio: "16:9",
    size: "2K",
    numImages: "1",
    syncMode: false,
    imageUrls: ["https://asset.uvera.ai/characters/temp_user_1776541371594/1ez4k72izcv.jpg"]
  };

  const res = await fetch('https://dev.neodomain.cn/agent/ai-image-generation/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'accessToken': token },
    body: JSON.stringify(payload)
  });
  const resData = await res.json();
  console.log("Submit:", resData);

  if (resData.success && resData.data && resData.data.task_code) {
      const code = resData.data.task_code;
      console.log("Polling...", code);
      let attempts = 0;
      while(attempts < 10) {
          await new Promise(r => setTimeout(r, 2000));
          const pRes = await fetch(`https://dev.neodomain.cn/agent/ai-image-generation/result/${code}`, {
              headers: { 'accessToken': token }
          });
          const pData = await pRes.json();
          console.log("Poll data:", pData.data?.status, pData.data?.failure_reason);
          if (pData.data?.status !== 'PENDING') return;
          attempts++;
      }
  }
}
run();
