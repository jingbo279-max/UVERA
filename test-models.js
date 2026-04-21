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
  const res = await fetch('https://dev.neodomain.cn/agent/ai-image-generation/models/by-scenario?scenarioType=4', {
    headers: { 'accessToken': token }
  });
  console.log(await res.text());
}
run();
