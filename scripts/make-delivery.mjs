#!/usr/bin/env node
/**
 * make-delivery.mjs — 生成「零 history 单 commit」交付快照,推到独立 private repo。
 *
 * 背景(决策 fei 2026-06-11):交付给甲方检验只需「成品代码能跑、全不全」,
 *   不该泄露内部 git history + design/协作资产。做法:从当前 HEAD 导出文件树
 *   (无 .git history)→ 剔除内部文档/协作工具/CLAUDE.md → 单 commit 强推到
 *   独立 repo `uvera-delivery`。feifeixp/uvera(完整 history)永远只给乙方。
 *
 *   甲方=同项目方 → 不洗 secret(代码原样含 token)。**正因如此,目标 repo
 *   必须是 private** —— 脚本在 push 前硬检查,public 直接 abort,防 token 泄露。
 *
 * 用法:
 *   node scripts/make-delivery.mjs                 # dry-run:本地构建 + 打印剔除/保留摘要,不推
 *   node scripts/make-delivery.mjs --push          # 真推到 feifeixp/uvera-delivery(须 private)
 *   node scripts/make-delivery.mjs --push --repo owner/name
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const PUSH = args.includes('--push');
const repoArg = args.includes('--repo') ? args[args.indexOf('--repo') + 1] : 'feifeixp/uvera-delivery';

// ── 交付剔除清单:内部资产,甲方检验成品不需要、也不该看到 ──────────────
const EXCLUDE = [
  'CLAUDE.md',                 // 内部协作规约(部署密钥路径/CF IDs/团队八卦)
  'docs',                      // 全部内部 design/决策/协作/治理/产品文档
  'scripts/make-delivery.mjs', // 交付脚本本身
  'scripts/team-chat.mjs',
  'scripts/team-chat-post.mjs',
  'scripts/team-chat-status.mjs',
  '.github',                   // 内部 CI workflow
  '.claude',                   // 本地 scratch(通常 gitignored,保险)
  '.dev.vars',
  '.dev.vars.example',
  'System-Arch-TODO.md',       // 内部架构规划笔记
  'changes.md',                // 内部部署变更记录(同步 Notion 用)
  'docs.wrangler.jsonc',       // 文档站(docs.uvera.ai)部署配置 — docs/ 已剔,无意义
];

const sh = (cmd, opts = {}) => execSync(cmd, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts }).trim();

// 0. 前置检查:只看「已跟踪文件的未提交改动」。git archive 导出的是 HEAD commit
//    的 tree,未跟踪文件(如本地草稿)不会进快照,故 -uno 忽略它们,不阻断交付。
const dirty = sh('git status --porcelain --untracked-files=no');
if (dirty) {
  console.error('✗ 有已跟踪文件的未提交改动(不会进 HEAD 快照),先提交再交付:\n' + dirty);
  process.exit(1);
}
const sha = sh('git rev-parse --short HEAD');
const branch = sh('git rev-parse --abbrev-ref HEAD');
const today = new Date().toISOString().slice(0, 10);

// 1. 导出 HEAD 文件树到临时目录(git archive = 无 .git history)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uvera-delivery-'));
console.log(`▸ 从 HEAD(${branch}@${sha})导出文件树 → ${tmp}`);
sh(`git archive HEAD | tar -x -C "${tmp}"`);

// 2. 剔除内部资产
const removed = [];
for (const rel of EXCLUDE) {
  const p = path.join(tmp, rel);
  if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); removed.push(rel); }
}

// 3. 摘要
const topLevel = fs.readdirSync(tmp).sort();
console.log('\n── 剔除(内部资产)──');
removed.forEach((r) => console.log('  ✗ ' + r));
console.log('\n── 保留(交付内容,顶层)──');
topLevel.forEach((f) => console.log('  ✓ ' + f));

if (!PUSH) {
  console.log(`\n✅ dry-run 完成。构建目录:${tmp}`);
  console.log('   确认无误后加 --push 推送(目标 repo 须 private)。');
  process.exit(0);
}

// 4. push 前硬检查:目标 repo 必须 private(代码含 token,绝不能 public)
let vis;
try { vis = sh(`gh repo view ${repoArg} --json visibility -q .visibility`); }
catch { console.error(`✗ 目标 repo ${repoArg} 不存在或无权限。先建:gh repo create ${repoArg} --private`); process.exit(1); }
if (vis.toLowerCase() !== 'private') {
  console.error(`✗ ${repoArg} 可见性=${vis} —— 代码含硬编码 token,交付 repo 必须 private,已 abort。`);
  process.exit(1);
}

// 5. 单 commit 强推
const remote = `https://github.com/${repoArg}.git`;
console.log(`\n▸ 推送零-history 快照 → ${repoArg}(private ✓)`);
sh('git init -q -b main', { cwd: tmp });
sh('git add -A', { cwd: tmp });
sh(`git commit -q -m "Delivery snapshot ${today} (uvera@${sha})"`, { cwd: tmp });
sh(`git remote add origin ${remote}`, { cwd: tmp });
sh('git push -f -q origin main', { cwd: tmp });
console.log(`✅ 已交付:${repoArg} ← uvera@${sha}(${today})`);
fs.rmSync(tmp, { recursive: true, force: true });
