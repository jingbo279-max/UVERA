import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://wjhdsodlxekvhpahascs.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndqaGRzb2RseGVrdmhwYWhhc2NzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1Mjg1NDAsImV4cCI6MjA5MjEwNDU0MH0.G6wSn2UzbRmEoz5a6fpos4cKGqJ-hFBsJ5zJcBLQ5Kc';
const supabase = createClient(supabaseUrl, supabaseKey);

async function poll(token, code, label) {
  let attempts = 0;
  while(attempts < 10) {
      await new Promise(r => setTimeout(r, 2000));
      const pRes = await fetch(`https://dev.neodomain.cn/agent/ai-image-generation/result/${code}`, {
          headers: { 'accessToken': token }
      });
      const pData = await pRes.json();
      console.log(`POLL ${label} [${code}]:`, pData.data?.status, pData.data?.failure_reason || '');
      if (pData.data?.status !== 'PENDING') return;
      attempts++;
  }
}

async function run() {
  const { data, error } = await supabase
    .from('system_configs')
    .select('value')
    .eq('key', 'neodomain_account')
    .single();
  const token = data.value.accessToken;
  
  await poll(token, 'IMG_GEN_20260421223731_ebd28260', 'WITH IMAGE URLS');
  await poll(token, 'IMG_GEN_20260421223732_fa1e22ae', 'WITHOUT IMAGE URLS');
}
run();
