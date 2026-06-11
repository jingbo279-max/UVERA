---
title: 接管引导 05 — 日常运维
type: doc
status: active
owner: Claude + Leon
created: 2026-06-11
updated: 2026-06-11
tags: [onboarding, ops, runbook]
---

# 05 · 日常运维

## DB Migration

新 migration **写两份**：
1. `supabase/migrations/<timestamp>_<name>.sql` — Supabase CLI push 用（权威）。
2. `migrations/<date>_<name>.up.sql` — 历史归档（老路径）。

```bash
# push 新 migration 到生产 Supabase
supabase db push --linked
```

> 需先 `supabase link`（用 `SUPABASE_ACCESS_TOKEN` + `SUPABASE_PROJECT_REF`）。改 schema / RLS / RPC 前先 `supabase db ... ` 在分支或本地验证，再 push 生产。

## 监控与日志

| 看什么 | 在哪 |
|--------|------|
| Worker 实时日志 | `wrangler tail`（`wrangler.jsonc` 已开 `observability`） |
| Cloudflare 请求 / 错误率 | Cloudflare Dashboard → Workers & Pages → uvera → Metrics |
| DB / Auth / API 日志 | Supabase Dashboard → Logs |
| 支付事件 | Stripe Dashboard → Events / Webhooks |
| 生成任务日志 | Admin Dashboard → Generation Logs（每次 AI 生成的 vendor / 模型 / 耗时 / 成本 / 错误） |
| 安全告警 / advisor | Supabase Dashboard → Advisors（RLS / 索引建议） |

## Admin Dashboard 用法

入口：`https://uvera.ai/admin/dashboard`（需 admin 账号）。左侧 tab：

- **Users / Payments & Orders / User Works / User Videos** — 用户、订单、作品、视频审核。
- **Generation Logs** — AI 生成调用审计（排查生成失败 / 成本）。
- **剧集收益 / 剧集管理 / 分成结算 / 付费流水 / 投流 ROI** — 短剧付费运营。
- **Credit Grants** — 手动发放 token。
- **Help Articles** — 编辑用户端帮助中心文章。
- **交付文档** — 本套产品 / 技术 / 部署文档的内置查看器。
- **Dev Log / Team Chat** — 开发日志、团队沟通。
- **System Settings**（super admin）— 热改模型名 / 第三方 key / 业务参数（免重部署）。

## 常见运维操作

| 操作 | 怎么做 |
|------|--------|
| 改 AI 模型 / 第三方 key（免部署） | Admin → System Settings 改 `system_settings` 表 |
| 手动发 token 给用户 | Admin → Credit Grants |
| 生成月度分成结算 | `POST /api/admin/settlements/generate?period=YYYY-MM` |
| 退款 | 走 Stripe Dashboard 或 admin 订单页（退款会触发 `wallet_refund_purchase` RPC） |
| 部署后用户拿不到新版 | 检查 `sw.js` 的 `CACHE_NAME` 是否 bump；HTML 应 no-cache（`public/_headers`） |
| 钱包余额异常 | **绝不直接 PATCH `wallet_balance`**，查 `wallet_tx` 流水，用对应 RPC 修正 |

## 安全红线速记

- 🔴 钱包写操作只走 `wallet_*` RPC，不直接改表。
- 🔴 不开 Cloudflare「Under Attack」模式。
- 🔴 `SUPABASE_SERVICE_ROLE_KEY` 不进本地、不进 git，rotate 影响面大。
- 🔴 不用 `git add -A` / `git commit -a`（多 session 并行，会裹挟别人 WIP）；显式 `git add <你改的文件>`。
- 🔴 部署只用 `npm run deploy`，绝不 `wrangler pages deploy`。
