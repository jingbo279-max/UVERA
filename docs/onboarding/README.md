---
title: 接管引导（Onboarding）— 总览
type: doc
status: active
owner: Claude + Leon
created: 2026-06-11
updated: 2026-06-11
tags: [onboarding, handoff, deploy, ops]
---

# 接管引导 · Onboarding

> 给**接手 Uvera 的开发 / 运营团队**的入门包：从零把项目跑起来、接通各家服务、部署到生产、日常运维。
> 配合源码一起看。所有真实凭据值都**不在文档里**（在 `.dev.vars` / Cloudflare Worker secret / `system_settings` 表），本包只告诉你**需要哪些 key、去哪拿、怎么配**。

## 阅读顺序

| # | 文档 | 回答什么 |
|---|------|---------|
| 01 | [本地环境搭建](01-local-setup.md) | Node 版本 / clone / install / 起 dev server / build |
| 02 | [环境变量与服务凭据](02-services-access.md) | 完整 env 清单 + 各服务账号在哪、凭据怎么拿、配到哪 |
| 03 | [项目导览（到哪找什么）](03-project-map.md) | 目录结构地图、关键文件、模块怎么串 |
| 04 | [部署流程](04-deploy.md) | `npm run deploy` 链路 + 护栏 + 生产验证 |
| 05 | [日常运维](05-operations.md) | DB migration / 日志监控 / admin 用法 / 常见操作 |

## 一句话架构

**React 19 + Vite 7 SPA**（前端）→ 构建产物 `dist/` + **Cloudflare Worker**（`public/_worker.js`，所有后端逻辑）一起部署到 **Cloudflare Workers + Static Assets**，绑定生产域名 **uvera.ai**。数据在 **Supabase**（Postgres + RLS + RPC），支付走 **Stripe**，视频生成走 **BytePlus / Gemini**，视频分发走 **Cloudflare Stream**，对象存储走 **Cloudflare R2**。

> ⚠️ **不是 Cloudflare Pages**。部署只能用 `npm run deploy`（内部 `wrangler deploy`），绝不能用 `wrangler pages deploy`（uvera.ai 走 Workers 路由，收不到 Pages 部署）。详见 [04-deploy](04-deploy.md)。
