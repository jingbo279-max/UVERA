---
title: Tech Stack（技术栈）
type: doc
status: active
owner: fei
created: 2026-04-18
updated: 2026-06-11
tags: [engineering, tech-stack]
source_of_truth: true
---

# Tech Stack（技术栈）

> **项目**：UVERA — AI 短剧 / 短视频生成与付费观看平台
> **状态**：生产（GA 2026-05-08），以下为**当前真实生产技术栈**。
>
> 📌 2026-06-11 重写：旧版本是 16 周原型期 SRS 设想（音乐流媒体 + Next.js/Nuxt + MySQL/Redis/ES + AWS 直播 + Suno/Udio + Stripe Connect），与已上线产品不符，整体替换为现状。早期设想见 git history。

---

## 一、总览

```
React 19 + Vite 7 SPA（前端）
   │  构建产物 dist/ + Cloudflare Worker（public/_worker.js）一起部署
   ▼
Cloudflare Workers + Static Assets（uvera.ai）
   ├─► Supabase（Postgres + RLS + RPC + Auth）
   ├─► Stripe（订阅 + U-Coin 充值 + webhook）
   ├─► Anthropic / Google Gemini / BytePlus（AI 生成）
   ├─► Cloudflare Stream（视频转码 + 水印 + HLS 分发）
   └─► Cloudflare R2（对象存储）
```

## 二、前端

| 层级 | 技术 | 说明 |
|------|------|------|
| 框架 | **React 19 + Vite 7** | **SPA，无 SSR**。Next.js/SSR 迁移**已搁置**——创作工具型产品，web SEO 非核心，且与「下个版本上 iOS App（Capacitor 打包 SPA）」方向一致 |
| 样式 | Tailwind CSS 4 | Utility-first；设计令牌 + design-system 组件库（`src/design-system/`） |
| 路由 | React Router（`src/main.jsx`） | 路由级页面懒加载 |
| Markdown 渲染 | react-markdown + remark-gfm | 帮助中心 / 法律页 / 交付文档查看器 |
| PWA | Service Worker（`public/sw.js`） | 离线缓存；每次部署 bump `CACHE_NAME` |

## 三、后端 / API

| 层级 | 技术 | 说明 |
|------|------|------|
| API 层 | **Cloudflare Worker**（`public/_worker.js`） | 所有后端逻辑集中于单一 Worker，按 `url.pathname` 路由到 `/api/*` 端点 |
| 鉴权 | Supabase Auth（JWT）+ admin token | 用户走 Supabase JWT（含 Google OAuth）；内部脚本走 `CLAUDE_ADMIN_API_TOKEN` |
| 运行限制 | CF Workers CPU 限额 | 重计算（AI 生成）外部化到各 AI vendor，Worker 只调度 + 回调 |

## 四、数据库（Supabase / Postgres）

| 用途 | 说明 |
|------|------|
| 主库 | Supabase 托管 Postgres |
| 访问控制 | **RLS**（行级安全）——客户端用 anon key 受 RLS 约束；服务端用 service_role 绕过 |
| 关键写操作 | 钱包走 **RPC**（`wallet_unlock_episode` / `wallet_credit_purchase` / `wallet_refund_purchase`，`SECURITY DEFINER` + 行锁防并发）。**禁止直接 PATCH `wallet_balance`** |
| Migration | `supabase/migrations/`（CLI push 用）+ `migrations/`（历史归档），`supabase db push --linked` |

核心业务表（短剧付费）：`series` / `episodes` / `episode_unlocks` / `series_purchases` / `ucoins_orders` / `wallet_balance` / `wallet_tx` / `settlements`。

## 五、文件存储 & 视频

| 技术 | 用途 | 说明 |
|------|------|------|
| Cloudflare R2 | 对象存储（封面图、上传素材、生成产物） | S3 兼容，无出站流量费；Worker binding `BUCKET`，公开域名 `asset.uvera.ai` |
| Cloudflare Stream | 视频点播 | 自适应码率 HLS + 内置 CDN + **水印**（`STREAM_WATERMARK_UID`） |

## 六、AI 能力

| 能力 | 服务 | env / 配置 |
|------|------|-----------|
| 文案 / 脚本 / chat | **Anthropic Claude** | `ANTHROPIC_API_KEY` / `CLAUDE_CHAT_MODEL` |
| 文本生成（备选） | **Google Gemini** | `GEMINI_TEXT_MODEL` + `_FALLBACKS` |
| 图像生成（分镜 / 概念图） | **Google Gemini Image** | `GEMINI_IMAGE_MODEL` + `_FALLBACKS` |
| 视频生成 | **BytePlus / 火山方舟（ARK）** | `ARK_AK` / `ARK_SK` / `ARK_API_KEY` |

> 模型名可在 Admin → System Settings 热改（存 `system_settings` 表），env 作 fallback；带 `_FALLBACKS` 的按序降级。

## 七、支付（Stripe）

| 项 | 说明 |
|----|------|
| 订阅 | Stripe Subscriptions，tier：`free` / `lite` / `starter` / `creator` / `studio`（price ID 走 `STRIPE_PRICE_*` env） |
| U-Coin 充值 | 一次性购买，入账走 `wallet_credit_purchase` RPC |
| Webhook | `STRIPE_WEBHOOK_SECRET` 校验签名 |
| **不用 Stripe Connect** | 创作者分成走平台内部月度结算（`settlements`），非 Stripe Connect 分润——见 `decisions/2026-05-14-no-stripe-connect.md` |

## 八、邮件（Resend）

事务邮件走 Resend（`RESEND_API_KEY`），发件 `FROM_EMAIL` / `FROM_NAME`，支持回信 `SUPPORT_EMAIL`。

## 九、部署

| 层级 | 方案 |
|------|------|
| 前端 + API | **Cloudflare Workers + Static Assets**（**不是 Cloudflare Pages**）。`dist/` 走 `ASSETS` binding，Worker 走 `main` |
| 域名 | `uvera.ai`（custom_domain 路由）+ `asset.uvera.ai`（R2 公开域名） |
| 部署命令 | `npm run deploy`（护栏 check-deploy-branch → build → `wrangler deploy`） |

> ⚠️ 绝不用 `wrangler pages deploy`，详见 [DEPLOY-POLICY.md](DEPLOY-POLICY.md) 与 [onboarding/04-deploy](../onboarding/04-deploy.md)。

## 十、本地开发快速参考

```bash
cd /Users/sunjingbo/Developer/uvera
npm install
npm run dev          # → http://localhost:5176（端口固定 strictPort）
npm run build        # 产物 dist/
npm run preview      # build + wrangler dev（本地跑 Worker，→ http://localhost:4173）
```

完整搭建见 [onboarding/01-local-setup](../onboarding/01-local-setup.md)。

## 十一、相关文档

| 文档 | 路径 |
|------|------|
| 部署策略 | [DEPLOY-POLICY.md](DEPLOY-POLICY.md) |
| 后端契约风格 | [BACKEND-STYLE-GUIDE.md](BACKEND-STYLE-GUIDE.md) |
| 接管引导 | [../onboarding/README.md](../onboarding/README.md) |
