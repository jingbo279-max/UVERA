/**
 * Copy @ffmpeg/core's UMD build (ffmpeg-core.js + ffmpeg-core.wasm) from
 * node_modules into public/ffmpeg/ so vite picks them up as static assets
 * served from our own origin. Without this, the lazy-load in StoryGenerator's
 * Free Mode merge step fetches from unpkg.com cross-origin, which fails
 * intermittently with "failed to import ffmpeg-core.js" — Worker / Worker-
 * spawned-Worker contexts can't reach external CDNs reliably.
 *
 * Run by `npm run build` before vite. The 32MB .wasm is gitignored under
 * public/ffmpeg/* so we don't bloat the repo; the build always reproduces
 * it from node_modules.
 */
import fs from 'fs';
import path from 'path';

const cwd = process.cwd();
const SRC_DIR = path.resolve(cwd, 'node_modules/@ffmpeg/core/dist/umd');
const DST_DIR = path.resolve(cwd, 'public/ffmpeg');

if (!fs.existsSync(SRC_DIR)) {
  console.warn(`[copy-ffmpeg] @ffmpeg/core not installed; skipping. Run \`npm install\` first.`);
  process.exit(0);
}

fs.mkdirSync(DST_DIR, { recursive: true });

const files = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];
for (const f of files) {
  const src = path.resolve(SRC_DIR, f);
  const dst = path.resolve(DST_DIR, f);
  if (!fs.existsSync(src)) {
    console.warn(`[copy-ffmpeg] missing ${f} at ${src}; skipping`);
    continue;
  }
  fs.copyFileSync(src, dst);
  const size = (fs.statSync(dst).size / 1024 / 1024).toFixed(1);
  console.log(`[copy-ffmpeg] ${f} → public/ffmpeg/ (${size} MB)`);
}
