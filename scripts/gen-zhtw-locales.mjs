/**
 * §2026-06-11 — 构建时生成 zh-TW UI 文案。
 *
 * 读 src/i18n/locales/zh-CN/<ns>.json → OpenCC 简→繁(cn→tw,字形级,
 * 与法律文书同策略)→ 深合并 src/i18n/locales/zh-TW-overrides/<ns>.json
 * (人工覆盖,优先生效)→ 写 src/i18n/locales/zh-TW/<ns>.json。
 *
 * 生成物进 git(dev 不跑脚本也能用);build 链自动执行保证不漂移。
 * ⚠️ 不要手改 zh-TW/ 下的文件 —— 会被下次 build 覆盖;要定制请写
 *    zh-TW-overrides/ 同名文件同 key 路径。
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(root, 'src/i18n/locales/zh-CN');
const OVR_DIR = join(root, 'src/i18n/locales/zh-TW-overrides');
const OUT_DIR = join(root, 'src/i18n/locales/zh-TW');

const convert = OpenCC.Converter({ from: 'cn', to: 'tw' });

const deepConvert = (v) => {
  if (typeof v === 'string') return convert(v);
  if (Array.isArray(v)) return v.map(deepConvert);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepConvert(x)]));
  }
  return v;
};

const deepMerge = (base, override) => {
  if (override === undefined) return base;
  if (typeof override !== 'object' || override === null || Array.isArray(override)) return override;
  const out = { ...base };
  for (const [k, v] of Object.entries(override)) out[k] = deepMerge(base?.[k], v);
  return out;
};

if (!existsSync(SRC_DIR)) {
  console.log('[gen-zhtw] no zh-CN locales yet, skip');
  process.exit(0);
}
mkdirSync(OUT_DIR, { recursive: true });

for (const file of readdirSync(SRC_DIR).filter((f) => f.endsWith('.json'))) {
  const cn = JSON.parse(readFileSync(join(SRC_DIR, file), 'utf8'));
  let tw = deepConvert(cn);
  const ovrPath = join(OVR_DIR, file);
  if (existsSync(ovrPath)) {
    tw = deepMerge(tw, JSON.parse(readFileSync(ovrPath, 'utf8')));
  }
  writeFileSync(join(OUT_DIR, file), JSON.stringify(tw, null, 2) + '\n');
  console.log(`[gen-zhtw] ${file} → zh-TW${existsSync(ovrPath) ? ' (+overrides)' : ''}`);
}
