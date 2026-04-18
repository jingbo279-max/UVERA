import { createClient } from '@supabase/supabase-js';

/* ─────────────────────────────────────────────────────────────────────────
 * Supabase client
 * Fill in SUPABASE_URL and SUPABASE_ANON_KEY from your Supabase project:
 *   Dashboard → Project Settings → API
 *
 * For production: move these to .env
 *   VITE_SUPABASE_URL=https://xxxx.supabase.co
 *   VITE_SUPABASE_ANON_KEY=eyJ...
 * ───────────────────────────────────────────────────────────────────────── */

const SUPABASE_URL      = import.meta.env.VITE_SUPABASE_URL      ?? '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
