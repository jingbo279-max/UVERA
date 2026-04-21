import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://wjhdsodlxekvhpahascs.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndqaGRzb2RseGVrdmhwYWhhc2NzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1Mjg1NDAsImV4cCI6MjA5MjEwNDU0MH0.G6wSn2UzbRmEoz5a6fpos4cKGqJ-hFBsJ5zJcBLQ5Kc';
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
  
  // Test WITH imageUrls
  const payloadWithImage = {
    prompt: "Professional CHARACTER MODEL SHEET",
    negativePrompt: "blurry",
    modelName: "gemini-3.1-flash-image-preview",
    aspectRatio: "16:9",
    size: "2K",
    numImages: "1",
    syncMode: false,
    imageUrls: ["https://asset.uvera.ai/characters/temp_user_1776541371594/1ez4k72izcv.jpg"]
  };

  const res1 = await fetch('https://dev.neodomain.cn/agent/ai-image-generation/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'accessToken': token },
    body: JSON.stringify(payloadWithImage)
  });
  console.log("WITH IMAGE URLS -> Submit:", await res1.json());
  
  // Test WITHOUT imageUrls
  const payloadWithoutImage = { ...payloadWithImage };
  delete payloadWithoutImage.imageUrls;

  const res2 = await fetch('https://dev.neodomain.cn/agent/ai-image-generation/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'accessToken': token },
    body: JSON.stringify(payloadWithoutImage)
  });
  console.log("WITHOUT IMAGE URLS -> Submit:", await res2.json());
}
run();
