---
title: 接管引导 04 — 部署流程
type: doc
status: active
owner: Claude + Leon
created: 2026-06-11
updated: 2026-06-11
tags: [onboarding, deploy, cloudflare]
---

# 04 · 部署流程

> 权威部署策略另见 [docs/engineering/DEPLOY-POLICY.md](../engineering/DEPLOY-POLICY.md)。本文是接手团队的操作版。

## TL;DR

```bash
# 正式部署到生产（uvera.ai）
npm run deploy

# 紧急：从非 main 分支强制部署（跳过分支护栏）
FORCE_DEPLOY=1 npm run deploy
```

## ⛔ 绝对不要用 `wrangler pages deploy`

本项目是 **Cloudflare Workers + Static Assets**，**不是 Cloudflare Pages**。

| 错误命令 | 后果 |
|---------|------|
| `wrangler pages deploy dist ...` | 部署到 `uvera.pages.dev`，**uvera.ai 走 Workers 路由收不到**，等于白部署 |
| 任何 `wrangler pages ...` | 与本项目无关 |

> 历史教训：曾有人连续跑 8+ 次 `wrangler pages deploy`，每次都「Deployment complete」但生产 5 小时跑着旧代码。只有 `wrangler deploy`（= `npm run deploy` 内部命令）才真正生效。

## 部署链路

```
npm run deploy
└─ scripts/check-deploy-branch.mjs   ← 护栏：强制 main 分支（防误删别人未合并的 commit）
   └─ npm run build                  ← copy-ffmpeg + sync-legal-docs + generate-version + vite build
      └─ wrangler deploy             ← 部署 Worker + dist/ 资源到 uvera.ai
```

`wrangler.jsonc` 关键配置：
- `"main": "./public/_worker.js"` — Worker 入口
- `"assets": { "directory": "./dist" }` — Vite 产物
- `"routes": [{ "pattern": "uvera.ai", "custom_domain": true }]` — 生产域名

## 部署护栏

`check-deploy-branch.mjs`：
- 当前在 **main** → 通过（并检查未提交改动 / 是否落后 origin）。
- 当前在**非 main** 且无 `FORCE_DEPLOY` → **拒绝**，提示走 PR 流程。
- `FORCE_DEPLOY=1` → 通过但高频警告（仅紧急 hotfix 用）。

> 护栏的由来：曾有人在 main 部署时覆盖了功能分支上 100+ 个未合并 commit。

## Cloudflare 账号

- `wrangler login` OAuth 登录到甲方的 Cloudflare 账户（部署需要此账户的 `Workers Scripts:Edit` 权限）。
- zone：`uvera.ai`（Free plan），覆盖 `uvera.ai`（Worker）+ `asset.uvera.ai`（R2 公开域名）。

> ⚠️ **绝不要开 Cloudflare「I'm Under Attack」模式** —— 会给整个 zone（含静态资源 / API / webhook）强制 JS challenge，导致视频生成、Stripe webhook、API client 全挂。需要防 bot 用 WAF Custom Rules 针对具体路径，别全 zone 拉 Security Level。

## CI 不部署

`.github/workflows/build-check.yml` 只做 build 验证，**不部署**。生产部署必须本地 `npm run deploy`。

## 部署后验证

```bash
# 1. 生产 HTML 引用的 JS hash 应与本地 dist 一致
curl -sL https://uvera.ai/ | grep -oE 'index-[A-Za-z0-9_]+\.js'
ls dist/assets/index-*.js

# 2. Service Worker 版本是否更新
curl -sL https://uvera.ai/sw.js | grep "CACHE_NAME"

# 3. 关键端点存在（返回 2xx/4xx/5xx，不是 404）
curl -sI https://uvera.ai/api/wallet

# 4. 未被「Under Attack」误锁（应是 200，不是 403 + cf-mitigated）
curl -sI https://uvera.ai/ | grep -iE "cf-mitigated|HTTP"
```

## GitHub PR 工作流（推荐）

```bash
git push <remote> <branch>
gh pr create --base main --head <branch> --title "..." --body "..."
gh pr merge --squash --delete-branch <branch>
# 然后切回 main：
git checkout main && git pull && npm run deploy
```
