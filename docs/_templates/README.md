---
title: 文档模板 — 如何套用到新项目
type: reference
status: active
owner: Claude + Leon
created: 2026-06-11
updated: 2026-06-11
tags: [meta, docs-system, templates, reuse]
---

# 文档模板 · 如何套用到新项目

> 本目录是**可复用文档框架的骨架**。目标：下个项目直接套这套结构 / 命名 / 模板，**只换内容**。
> 配套标准见 [../CONVENTIONS.md](../CONVENTIONS.md)。

## 这套框架由什么组成

1. **标准目录树 + 命名约定** — 见 [CONVENTIONS.md §3 / §4](../CONVENTIONS.md)。
2. **统一 frontmatter schema** — 每个 `.md` 顶部带 YAML，工具据此索引 / 校验（[CONVENTIONS.md §2](../CONVENTIONS.md)）。
3. **四套内容模板**（本目录）：

| 模板 | 用于 | 对应本项目实例 |
|------|------|--------------|
| [`product-spec.md`](product-spec.md) | 产品设计 / PRD / 功能规格 | `docs/product/PRODUCT-DESIGN.md` |
| [`tech-architecture.md`](tech-architecture.md) | 技术栈 / 架构总览 | `docs/engineering/TECH-STACK.md` |
| [`deliverables-checklist.md`](deliverables-checklist.md) | 交付清单 / 验收 | `docs/product/GA-DELIVERABLES.md` |
| [`onboarding-deploy.md`](onboarding-deploy.md) | 接管引导 / 部署运维（**高复用**） | `docs/onboarding/*` |

4. **app 内交付文档查看器**（可选） — 把 curated 子集 `?raw` 注入后台，随产品改动自动更新。本项目实现见 `src/pages/admin/DeliveryDocsView.jsx`，套用说明见下。

## 套用到新项目的步骤

```
1. 复制 docs/ 骨架：CONVENTIONS.md + _templates/ + 空的分类目录
   （product/ engineering/ onboarding/ decisions/ governance/ legal/ guides/ releases/）
2. 按模板逐篇起草：复制对应 _templates/*.md → 目标目录，改文件名，填 frontmatter + 内容。
3. 删掉所有 {{PLACEHOLDER}} 标记，替换为真实内容。
4. （可选）接 app 内查看器：复制 DeliveryDocsView.jsx，改 ?raw import 清单指向新项目 docs，
   在后台导航注册一个 tab。
5. 维护纪律：产品行为变更时，顺手更新对应 doc（单一来源在 repo md，viewer 构建即最新）。
```

## 占位符约定

模板里用 `{{双花括号}}` 标记待填内容，例如 `{{产品名}}` / `{{核心用户}}`。起草时全部替换并删除花括号。grep `{{` 复查零残留。

## 可复用性原则（写模板 / 改结构时遵守）

- **结构按「读者要回答什么问题」组织**（Diátaxis），不按团队组织架构。
- **目录 ≤3 层**，交叉维度（端类型 / 模块 / 负责人）交给 frontmatter `tags`，不开新目录。
- **单一来源**：一个事实只在一处写，别处用 `[[link]]` 引用。改一处全同步。
- **模板只给骨架不塞内容**，避免新项目误抄旧项目的具体事实。
