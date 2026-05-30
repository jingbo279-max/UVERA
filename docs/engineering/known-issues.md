---
title: 已知问题 / Bug 临时记录
type: doc
status: active
owner: Claude
created: 2026-05-30
updated: 2026-05-30
tags: [bug, ops, openai]
---

# 已知问题 / Bug 临时记录

> ⚠️ **临时家**:Admin Bug 模块(需 DB schema,待与费对齐,见 vision)建好后,这里的条目迁入 Admin。
> 来源:Sentry(前端)/ Supabase `generation_logs`(后端 AI 失败)/ Worker logs。

---

## BUG-001 · OpenAI 出口区域路由失败(storyboard_image)

- **状态**:🔴 OPEN · 待修
- **影响**:近 45 天 **29 次失败,5 个用户中招**(2026-05-22 ~ 2026-05-28,持续中)
- **现象**:`storyboard_image` 走 OpenAI,报 `unsupported_country_region_territory` 403 / "OpenAI 在当前地区不可用",自动重试 3 次仍失败 → 用户分镜图生成失败
- **根因**:Cloudflare Workers 出口节点跨地区调度,**有时命中 OpenAI 的区域黑名单**(命中不支持的出口 IP)
- **数据源**:`public.generation_logs` WHERE `status='failed' AND vendor='openai' AND generation_type='storyboard_image'`
- **修法方向**(待 Claude 深挖确认):给 OpenAI 调用固定走允许区域 —— CF Workers `cf: { resolveOverride }` / 区域绑定 / 中转代理;或失败后换备用 vendor(gemini storyboard)。涉及 `public/_worker.js` 边缘代理逻辑 → **改前与费对齐**(高危区)。
- **录入**:2026-05-30 由 Claude 从 generation_logs 发现并记录,已提醒 Leon。
