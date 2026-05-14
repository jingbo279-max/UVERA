#!/usr/bin/env node
/**
 * team-chat.mjs — read team_messages from Supabase without going through
 * the admin web UI. Designed for Claude (running in Claude Code CLI) to
 * proactively check what fei / Leon have posted.
 *
 * Why this exists:
 *   The /api/admin/team-chat/messages endpoint requires a Supabase admin
 *   JWT, which Claude doesn't have when running locally. This script
 *   reads team_messages directly using SUPABASE_SERVICE_ROLE_KEY out of
 *   `.dev.vars` (gitignored).
 *
 * Usage:
 *   node scripts/team-chat.mjs                # last 20 messages
 *   node scripts/team-chat.mjs --tail 50      # last 50
 *   node scripts/team-chat.mjs --since 2h     # messages from past 2 hours (h=hours, d=days)
 *   node scripts/team-chat.mjs --status open  # only un-resolved (default shows all)
 *   node scripts/team-chat.mjs --unread       # only messages NOT marked read by Claude
 *   node scripts/team-chat.mjs --json         # raw JSON for programmatic use
 *
 * Failure modes (and what they mean):
 *   "Missing SUPABASE_SERVICE_ROLE_KEY" → user hasn't filled in .dev.vars
 *   "team_messages: status column does not exist" → migration not applied yet
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

// ─── Load .dev.vars (simple KEY=VALUE parser, no quotes / multiline) ────
function loadDevVars() {
  const p = path.join(PROJECT_ROOT, '.dev.vars');
  if (!fs.existsSync(p)) {
    console.error('❌ .dev.vars not found at', p);
    console.error('   Copy .dev.vars.example to .dev.vars and fill in values.');
    process.exit(1);
  }
  const out = {};
  for (const line of fs.readFileSync(p, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    out[key] = value;
  }
  return out;
}

const env = loadDevVars();
const SUPABASE_URL = env.SUPABASE_URL || 'https://wjhdsodlxekvhpahascs.supabase.co';
const SERVICE_ROLE = env.SUPABASE_SERVICE_ROLE_KEY;
if (!SERVICE_ROLE) {
  console.error('❌ Missing SUPABASE_SERVICE_ROLE_KEY in .dev.vars');
  console.error('   Grab it from Supabase Dashboard → Project Settings → API → service_role.');
  process.exit(1);
}

// Claude's identity for "unread by Claude" tracking. We use a stable
// pseudo-uuid so the same key works across machines / clones.
const CLAUDE_USER_ID = 'claude-cli';

// ─── Arg parsing ────────────────────────────────────────────────────────
function parseArgs(argv) {
  const args = { tail: 20, since: null, status: null, unread: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tail') args.tail = parseInt(argv[++i], 10) || 20;
    else if (a === '--since') args.since = argv[++i];
    else if (a === '--status') args.status = argv[++i];
    else if (a === '--unread') args.unread = true;
    else if (a === '--json') args.json = true;
    else if (a === '--help' || a === '-h') {
      console.log(`Usage:
  node scripts/team-chat.mjs                # last 20 messages
  node scripts/team-chat.mjs --tail 50      # last 50
  node scripts/team-chat.mjs --since 2h     # past 2 hours (h/d suffix)
  node scripts/team-chat.mjs --status open  # filter by status
  node scripts/team-chat.mjs --unread       # only unread by Claude
  node scripts/team-chat.mjs --json         # raw JSON output`);
      process.exit(0);
    }
  }
  return args;
}

function parseDuration(s) {
  if (!s) return null;
  const m = /^(\d+)([hd])$/.exec(s.trim());
  if (!m) {
    console.error(`Invalid --since "${s}". Use e.g. "2h" or "1d".`);
    process.exit(1);
  }
  const n = parseInt(m[1], 10);
  const unit = m[2];
  return n * (unit === 'h' ? 3600_000 : 86400_000);
}

// ─── Fetch ──────────────────────────────────────────────────────────────
async function fetchMessages(args) {
  const params = new URLSearchParams();
  params.set('select', '*');
  params.set('order', 'created_at.desc');
  // PostgREST doesn't have a "tail" — we fetch desc + reverse for display
  params.set('limit', String(args.tail));
  if (args.since) {
    const ms = parseDuration(args.since);
    const sinceIso = new Date(Date.now() - ms).toISOString();
    params.append('created_at', `gte.${sinceIso}`);
  }
  if (args.status) {
    params.append('status', `eq.${args.status}`);
  }

  const r = await fetch(`${SUPABASE_URL}/rest/v1/team_messages?${params.toString()}`, {
    headers: {
      'Authorization': `Bearer ${SERVICE_ROLE}`,
      'apikey': SERVICE_ROLE,
    }
  });
  if (!r.ok) {
    const t = await r.text();
    console.error(`❌ team_messages fetch failed (${r.status}):`, t.slice(0, 500));
    if (t.includes('status') && t.includes('column')) {
      console.error('\n💡 Looks like migration 20260514_team_messages_status.up.sql hasn\'t run yet.');
      console.error('   Run it in Supabase SQL editor first.');
    }
    process.exit(1);
  }
  return await r.json();  // newest first
}

// ─── Render ─────────────────────────────────────────────────────────────
const STATUS_GLYPHS = {
  open:        '🟢 OPEN ',
  in_progress: '🟡 WIP  ',
  done:        '✅ DONE ',
  wont_do:     '⚪ SKIP ',
};

function formatTime(iso) {
  const d = new Date(iso);
  const now = Date.now();
  const diff = now - d.getTime();
  if (diff < 3600_000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}h ago`;
  if (diff < 7 * 86400_000) return `${Math.floor(diff / 86400_000)}d ago`;
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

function isUnreadByClaude(msg) {
  const readBy = msg.read_by || {};
  return !readBy[CLAUDE_USER_ID];
}

function render(messages, args) {
  if (args.json) {
    console.log(JSON.stringify(messages, null, 2));
    return;
  }

  let shown = messages;
  if (args.unread) {
    shown = shown.filter(isUnreadByClaude);
  }

  if (shown.length === 0) {
    console.log('(no messages match — try without filters or --tail 100)');
    return;
  }

  // Newest-first → reverse to chronological for terminal reading
  const chrono = [...shown].reverse();

  // Header summary
  const open = chrono.filter(m => m.status === 'open').length;
  const wip = chrono.filter(m => m.status === 'in_progress').length;
  const unread = chrono.filter(isUnreadByClaude).length;
  console.log(`📨 ${chrono.length} messages  ·  🟢 ${open} open  ·  🟡 ${wip} wip  ·  📥 ${unread} unread by Claude\n`);

  for (const m of chrono) {
    const time = formatTime(m.created_at);
    const status = STATUS_GLYPHS[m.status] || `?${m.status || 'null'}?`;
    const unreadMark = isUnreadByClaude(m) ? '📥' : '  ';
    const author = (m.author_name || m.author_id || 'unknown').padEnd(14);
    console.log(`${unreadMark} [${time.padStart(7)}] ${status} ${author} ${m.body || '(empty)'}`);
    // If status has been changed, show the audit line dim-ish
    if (m.status !== 'open' && m.status_updated_at) {
      const t2 = formatTime(m.status_updated_at);
      console.log(`           └─ status set ${t2}` + (m.status_updated_by ? ` by ${m.status_updated_by.slice(0, 8)}` : ''));
    }
  }
  console.log('');
}

// ─── Main ───────────────────────────────────────────────────────────────
const args = parseArgs(process.argv.slice(2));
const messages = await fetchMessages(args);
render(messages, args);
