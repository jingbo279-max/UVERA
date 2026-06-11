#!/usr/bin/env node
/**
 * seed-legal-docs.mjs — upsert the converted lawyer doc set
 * (docs/legal/library/*.md, see scripts/convert-legal-docx.mjs) into the
 * legal_docs table via the Worker admin endpoint.
 *
 * Auth: X-Admin-API-Token → CLAUDE_ADMIN_API_TOKEN from .dev.vars
 * (same pattern as team-chat scripts — no service_role key locally).
 *
 * Usage:
 *   node scripts/seed-legal-docs.mjs                 # against https://uvera.ai
 *   node scripts/seed-legal-docs.mjs --base http://localhost:8787
 *   node scripts/seed-legal-docs.mjs --dry           # parse + list, no writes
 *
 * Idempotent: POSTs with upsert=true → ON CONFLICT (slug,lang) merge.
 * Safe to re-run after the lawyer ships updated docx (re-convert first).
 * ⚠️ Re-running OVERWRITES any edits made in the admin UI for these
 * slug+lang pairs — the admin UI is the live source after initial seed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const LIB_DIR = path.join(PROJECT_ROOT, 'docs', 'legal', 'library');

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const baseIdx = args.indexOf('--base');
const BASE = baseIdx !== -1 ? args[baseIdx + 1] : 'https://uvera.ai';

function loadDevVars() {
  const p = path.join(PROJECT_ROOT, '.dev.vars');
  if (!fs.existsSync(p)) {
    console.error('❌ .dev.vars not found at', p);
    process.exit(1);
  }
  const out = {};
  for (const line of fs.readFileSync(p, 'utf-8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

function parseDoc(file) {
  const raw = fs.readFileSync(path.join(LIB_DIR, file), 'utf-8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error(`${file}: missing frontmatter`);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const eq = line.indexOf(':');
    if (eq === -1) continue;
    let v = line.slice(eq + 1).trim();
    if (v.startsWith('"') && v.endsWith('"')) v = JSON.parse(v);
    fm[line.slice(0, eq).trim()] = v;
  }
  const body = raw.slice(m[0].length).trim();
  if (!fm.slug || !fm.lang || !fm.title || !body) throw new Error(`${file}: incomplete doc`);
  return { slug: fm.slug, lang: fm.lang, doc_no: Number(fm.doc_no) || 0, title: fm.title, body };
}

const files = fs.readdirSync(LIB_DIR).filter(f => f.endsWith('.md')).sort();
if (files.length === 0) {
  console.error('❌ No .md files in', LIB_DIR, '— run convert-legal-docx.mjs first.');
  process.exit(1);
}
const docs = files.map(parseDoc);
console.log(`${docs.length} docs parsed from ${LIB_DIR}`);

if (DRY) {
  for (const d of docs) console.log(`  [dry] ${String(d.doc_no).padStart(2, '0')} ${d.slug}.${d.lang} — ${d.title} (${d.body.length} chars)`);
  process.exit(0);
}

const TOKEN = loadDevVars().CLAUDE_ADMIN_API_TOKEN;
if (!TOKEN) {
  console.error('❌ CLAUDE_ADMIN_API_TOKEN missing in .dev.vars');
  process.exit(1);
}

let ok = 0;
const failures = [];
for (const d of docs) {
  try {
    const r = await fetch(`${BASE}/api/admin/legal/docs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-API-Token': TOKEN },
      body: JSON.stringify({ ...d, upsert: true }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.success) throw new Error(j.errMessage || `HTTP ${r.status}`);
    ok++;
    console.log(`✓ ${d.slug}.${d.lang} — ${d.title}`);
  } catch (e) {
    failures.push(`${d.slug}.${d.lang}: ${e.message}`);
  }
}

console.log(`\n${ok}/${docs.length} upserted via ${BASE}`);
if (failures.length) {
  console.error('Failures:\n  ' + failures.join('\n  '));
  process.exit(1);
}
