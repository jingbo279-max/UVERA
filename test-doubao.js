import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://wjhdsodlxekvhpahascs.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndqaGRzb2RseGVrdmhwYWhhc2NzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1Mjg1NDAsImV4cCI6MjA5MjEwNDU0MH0.G6wSn2UzbRmEoz5a6fpos4cKGqJ-hFBsJ5zJcBLQ5Kc';
const supabase = createClient(supabaseUrl, supabaseKey);

async function run() {
  const { data } = await supabase.from('system_configs').select('value').eq('key', 'neodomain_account').single();
  const token = data.value.accessToken;
  const payload = {
    prompt: "Professional CHARACTER MODEL SHEET",
    negativePrompt: "blurry",
    modelName: "doubao-seedream-4-0",
    aspectRatio: "16:9",
    size: "2K",
    numImages: "1",
    syncMode: false,
    imageUrls: ["https://asset.uvera.ai/characters/temp_user_1776541371594/1ez4k72izcv.jpg"]
  };

  const res1 = await fetch('https://dev.neodomain.cn/agent/ai-image-generation/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'accessToken': token },
    body: JSON.stringify(payload)
  });
  const submitData = await res1.json();
  const code = submitData.data.task_code;
  console.log("SUBMIT:", code);
  
  await new Promise(r => setTimeout(r, 2000));
  const pRes = await fetch(`https://dev.neodomain.cn/agent/ai-image-generation/result/${code}`, { headers: { 'accessToken': token } });
  const pData = await pRes.json();
  console.log(`POLL DOUBAO:`, pData.data?.status, pData.data?.failure_reason || '');
}
run();
