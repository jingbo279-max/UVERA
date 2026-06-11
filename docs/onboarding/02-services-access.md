---
title: 接管引导 02 — 环境变量与服务凭据
type: doc
status: active
owner: Claude + Leon
created: 2026-06-11
updated: 2026-06-11
tags: [onboarding, env, secrets, services]
---

# 02 · 环境变量与服务凭据

> 本文只列 **key 名 + 用途 + 去哪拿 + 配到哪**，**不含任何真实值**。真实值在三处：本地 `.dev.vars`（gitignored）、Cloudflare Worker secret、Supabase `system_settings` 表。

## 凭据存放的三个层级

| 层级 | 存什么 | 怎么写 | 谁读 |
|------|--------|--------|------|
| **Cloudflare Worker secret** | 所有生产敏感 key（Stripe / Supabase service role / AI key 等） | `wrangler secret put <KEY>` | 生产 Worker 运行时 `env.<KEY>` |
| **本地 `.dev.vars`** | 本地脚本鉴权 + 本地 `wrangler dev` 用的 key | 编辑文件（gitignored） | `npm run preview` / `scripts/*` |
| **Supabase `system_settings` 表** | 可热更新的模型名 / 第三方 key（admin UI 可改，免重部署） | Admin Dashboard → System Settings | Worker 读表，env 作 fallback |

> ⚠️ **永远不要把真实 key 写进任何会进 git 的文件**（源码、`.dev.vars.example`、docs）。`.gitignore` 已挡 `.dev.vars`。

## 完整 env 清单（按服务分组）

### Supabase（数据库 + Auth）
账号 = 甲方的 Supabase 项目。凭据在 **Supabase Dashboard → Project Settings → API**。

| Key | 用途 | 存放 | 敏感 |
|-----|------|------|------|
| `SUPABASE_URL` | 项目 URL（非密） | `.dev.vars` + Worker | 否 |
| `SUPABASE_ANON_KEY` | 客户端匿名 key（受 RLS 约束） | Worker secret + `.dev.vars` | 中 |
| `SUPABASE_SERVICE_ROLE_KEY` | 服务端全权 key（绕过 RLS） | **仅 Worker secret** | 🔴 高 |
| `SUPABASE_ACCESS_TOKEN` / `SUPABASE_PROJECT_REF` | Supabase CLI push migration 用 | 本地 shell env | 中 |

> `SUPABASE_SERVICE_ROLE_KEY` 新版 Dashboard **只显示一次**，rotate 会让所有靠它的功能（Stripe webhook / TeamChat / 结算）同时失效，谨慎保管。

### Stripe（支付）
账号 = 甲方 Stripe。凭据在 **Stripe Dashboard → Developers → API keys / Webhooks / Products**。

| Key | 用途 | 存放 |
|-----|------|------|
| `STRIPE_SECRET_KEY` | Stripe API 密钥 | Worker secret |
| `STRIPE_WEBHOOK_SECRET` | webhook 签名校验（Dashboard → Webhooks → 端点 signing secret） | Worker secret |
| `STRIPE_PRICE_LITE_TRIAL` | Lite 试用 price ID | Worker secret |
| `STRIPE_PRICE_STARTER_MONTHLY` / `_YEARLY` | Starter 月 / 年 price ID | Worker secret |
| `STRIPE_PRICE_CREATOR_MONTHLY` / `_YEARLY` | Creator 月 / 年 price ID | Worker secret |
| `STRIPE_PRICE_STUDIO_MONTHLY` / `_YEARLY` | Studio 月 / 年 price ID | Worker secret |

> price ID 在 Stripe → Products → 各 product 的 price，形如 `price_xxx`。

### Cloudflare（部署 + R2 + Stream）
账号见 [04-deploy](04-deploy.md)。`wrangler login` OAuth 登录即可部署；下列 key 用于 Worker 运行时调 CF API。

| Key | 用途 | 存放 |
|-----|------|------|
| `CF_ACCOUNT_ID` | Cloudflare account ID（非密） | Worker secret / 代码 |
| `CF_API_TOKEN` | 调 CF API（R2 水印 / images 等）的 token，权限按需最小化 | 🔴 仅 Worker secret |
| `STREAM_WATERMARK_UID` | Cloudflare Stream 水印 profile UID | Worker secret |

> R2 bucket（binding `BUCKET`）和静态资源（binding `ASSETS`）在 `wrangler.jsonc` 里绑定，非 env。

### AI 生成（Anthropic / Gemini / BytePlus）
模型名可在 **Admin → System Settings** 热改（存 `system_settings` 表），env 作 fallback；API key 走 secret。

| Key | 用途 | 存放 |
|-----|------|------|
| `ANTHROPIC_API_KEY` | Claude（脚本 / 文案 / chat） | Worker secret |
| `CLAUDE_CHAT_MODEL` | Claude 模型名（默认有 fallback） | env / system_settings |
| `GEMINI_TEXT_MODEL` / `GEMINI_TEXT_MODEL_FALLBACKS` | Gemini 文本模型 + 降级链 | env / system_settings |
| `GEMINI_IMAGE_MODEL` / `GEMINI_IMAGE_MODEL_FALLBACKS` | Gemini 图像模型 + 降级链 | env / system_settings |
| `ARK_AK` / `ARK_SK` | BytePlus（火山方舟）视频生成 AK/SK | Worker secret / system_settings |
| `ARK_API_KEY` | BytePlus 资源上传 API key | Worker secret / system_settings |

> Gemini 模型名带 `_FALLBACKS`（逗号分隔），主模型不可用时按序降级。BytePlus 的 key 部分项目放在 `system_settings` 表由 admin 热配。

### 邮件（Resend）
| Key | 用途 | 存放 |
|-----|------|------|
| `RESEND_API_KEY`（或 `SMTP_PASS`） | Resend 发信 API key | Worker secret |
| `FROM_EMAIL` | 发件地址（默认 `noreply@send.uvera.ai`） | env |
| `FROM_NAME` | 发件人名（默认 `Uvera`） | env |
| `SUPPORT_EMAIL` | 用户支持回信地址 | env |

### 内部 / 集成
| Key | 用途 | 存放 |
|-----|------|------|
| `CLAUDE_ADMIN_API_TOKEN` | 本地脚本调 admin 端点（TeamChat 等）的 token | `.dev.vars` + Worker secret，`openssl rand -hex 32` 生成 |
| `NEODOMAIN_GA_API_KEY` | Neodomain GA 集成 key | Worker secret |

## 写 secret 的命令

```bash
# 逐个写 Worker secret（生产）
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put STRIPE_SECRET_KEY
wrangler secret put STRIPE_WEBHOOK_SECRET
# … 按上表把所有 🔴/中 敏感 key 都写一遍

# 列出已配的 secret（只显示 key 名，不显示值）
wrangler secret list
```

> `.dev.vars.example` 目前只列了最小子集（`SUPABASE_URL` + `CLAUDE_ADMIN_API_TOKEN`）。**接手时以本文这张完整表为准**补齐所有生产 secret。
