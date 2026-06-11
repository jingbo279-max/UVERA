---
title: 接管引导 03 — 项目导览（到哪找什么）
type: doc
status: active
owner: Claude + Leon
created: 2026-06-11
updated: 2026-06-11
tags: [onboarding, architecture, map]
---

# 03 · 项目导览 — 到哪找什么

## 目录地图

```
uvera/
├── public/
│   ├── _worker.js          ← ⭐ CF Worker 主文件（所有后端逻辑、~12000 行）
│   ├── sw.js               ← Service Worker（PWA + 缓存；每次部署 bump CACHE_NAME）
│   ├── _headers            ← CF assets 缓存头（HTML no-cache / assets 长缓存）
│   └── legal/              ← 用户可见法律文本（由 sync-legal-docs 从 docs/legal 同步生成）
├── src/
│   ├── main.jsx            ← Router 注册（BrowserRouter + 路由懒加载）
│   ├── pages/              ← 路由级页面（SeriesDetailPage / LibraryPage / admin/AdminDashboard …）
│   ├── components/         ← 共用组件
│   ├── api/                ← Supabase / Worker 客户端封装（adminService / supabaseClient …）
│   ├── design-system/      ← 设计令牌 + primitives + composites（Leon 主导）
│   └── data/               ← 静态数据（videoTags 等）
├── index.jsx              ← App 根（Auth gate + IndexPage）
├── supabase/migrations/   ← Supabase CLI 用的 migration（`supabase db push --linked`）
├── migrations/            ← 历史 migration（老路径，新的放 supabase/migrations/）
├── scripts/               ← 构建 / 部署 / 运维脚本（见下）
├── docs/                  ← 全部项目文档（本引导也在这）
├── wrangler.jsonc         ← ⭐ CF Worker + Static Assets 部署配置
├── vite.config.js         ← Vite 构建配置（端口 5176 硬编码）
└── package.json           ← 依赖 + scripts
```

## 关键文件

| 文件 | 作用 |
|------|------|
| `public/_worker.js` | **所有 API 端点**。请求按 `url.pathname` 路由到 `else if (url.pathname === '/api/...')` 链。改后端从这里入手。 |
| `src/main.jsx` | 前端路由表。新页面在此注册 lazy import + `<Route>`。 |
| `index.jsx` | App 根 + 登录态门禁。 |
| `wrangler.jsonc` | 部署目标（main = `_worker.js`，assets = `dist`，route = uvera.ai，R2 bucket）。 |
| `src/api/adminService.js` | 后台数据访问封装。 |
| `src/pages/admin/AdminDashboard.jsx` | 后台管理总入口（用户 / 订单 / 剧集收益 / 帮助文章 / 交付文档查看器 / 系统设置 等 tab）。 |

## scripts/ 速查

| 脚本 | 干啥 | 何时跑 |
|------|------|--------|
| `check-deploy-branch.mjs` | 部署护栏：强制在 main 分支 | `npm run deploy` 自动前置 |
| `copy-ffmpeg.mjs` | 拷贝 ffmpeg wasm 到产物 | build 自动 |
| `sync-legal-docs.mjs` | 把 `docs/legal/*.md` 剥 frontmatter 同步到 `public/legal/` | build 自动 |
| `generate-version.mjs` | 生成版本号注入产物 | build 自动 |
| `release.mjs` | 发布流程（bump 版本 + release notes） | `npm run release` |
| `team-chat*.mjs` | TeamChat 读 / 发 / 改状态（走 admin 端点） | 手动 |

## 模块怎么串（一次典型请求）

```
浏览器 (React SPA, src/)
   │  fetch('/api/...')
   ▼
Cloudflare Worker (public/_worker.js)
   │  路由匹配 → 鉴权（JWT / admin token）→ 业务逻辑
   ├─► Supabase（Postgres + RLS + RPC：钱包写操作走 wallet_* RPC）
   ├─► Stripe（支付 / webhook）
   ├─► BytePlus / Gemini / Anthropic（AI 生成）
   ├─► Cloudflare Stream（视频转码 + 水印 + HLS 分发）
   └─► R2（对象存储，binding BUCKET）
```

## 核心业务 schema（短剧付费）

核心表：`series` / `episodes` / `episode_unlocks` / `series_purchases` / `ucoins_orders` / `wallet_balance` / `wallet_tx` / `settlements`。

- **钱包写操作必须走 RPC**（`wallet_unlock_episode` / `wallet_credit_purchase` / `wallet_refund_purchase`，`SECURITY DEFINER` + 行锁防并发）。**禁止直接 PATCH `wallet_balance` 表**。
- 订阅 tier：`free` / `lite` / `starter` / `creator` / `studio`。
- 结算周期：月度（`YYYY-MM`），平台 / 创作者默认五五分成（per-series 可 override）。

> 业务规则细节见 [docs/product](../product/PRODUCT-DESIGN.md) 与 [docs/engineering](../engineering/TECH-STACK.md)。
