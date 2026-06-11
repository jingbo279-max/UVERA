---
title: Uvera Compliance Baseline
type: legal
status: active
owner: Leon
created: 2026-04-25
updated: 2026-06-11
tags: [legal, compliance]
---

# Uvera Compliance Baseline

> **本文件为合规基准文档(Compliance Baseline)。**
> 沉淀:产品层合规红线(Avatar / Branch / AI 训练)+ 对外法律文书体系的索引与关键参数。
> **修改需经 Leon 确认。** 其他 memory(Claude 私有)与本文件冲突时,以本文件为准。
>
> **2026-06-11 重构**:律师正式文书(21 份 × 中英)已上线,本文件由"草稿期决策记录"
> 重构为"现行体系基准"。早期 DRAFT 时代的假设(longVV Ltd 主体、16 岁门槛、
> 7 天无理由退款、独立 Content License)均已被律师正式文书取代,见 §5 对照表。

**Last updated**: 2026-06-11
**Maintainer**: Leon(产品主导)+ 费(乙方 CEO,后端/法务对接)
**Purpose**: 供甲方验收、法务审查、团队交接、版本回溯使用

---

## Table of Contents

0. [对外法律文书体系(现行,2026-06-11 上线)](#0-对外法律文书体系)
1. [Avatar 形象权(Personality Rights + Copyright)](#1-avatar-形象权)
2. [Branch 接龙授权契约](#2-branch-接龙授权契约)
3. [Recast 出镜 —— 产品已取消(历史记录)](#3-recast-出镜产品已取消)
4. [AI 训练数据边界](#4-ai-训练数据边界)
5. [律师正式文书 vs 早期草稿 — 关键参数对照](#5-律师正式文书-vs-早期草稿)
6. [用户数据收集 & 隐私 — 文书覆盖映射](#6-用户数据收集--隐私)

---

## 0. 对外法律文书体系

**状态**: ✅ 现行(2026-06-11 上线,生效日期 2026-05-08)
**法律主体**: **UGHF Technology Inc.** | 360 W. 253rd St., Bronx, NY 10471, USA

### 0.1 体系结构

| 层 | 位置 | 角色 |
|---|---|---|
| `legal_docs` 表(Supabase) | 运行时**单一来源**,21 份 × en/zh 成对(slug 共享) | 前台渲染 + 后台编辑的 SoT |
| 后台编辑 | `/admin/dashboard?tab=help` → Terms & Legal documents 区 | 法务/运营改文书,即时生效,无需部署 |
| 前台入口 | `/legal`(公开索引,免登录)· `/legal/:slug`(单篇,EN/中文切换)· Settings → Support → Terms & Legal · 弹窗组件 `<LegalDocLink slug="…" />` | 用户阅读 |
| Repo 归档 | `docs/legal/library/<slug>.<lang>.md` | 律师交付原文的 git 存档(改表不自动回写;重灌用 `scripts/seed-legal-docs.mjs`) |

旧路由兼容:`/terms` `/privacy` `/content-license` → 重定向进 `/legal/:slug`。

### 0.2 文书清单(编号 = doc_no,缺 20 为律师侧编号跳号)

01 Terms of Service · 02 Privacy Policy · 03 AI Content Policy · 04 Community Guidelines ·
05 DMCA Copyright Complaint · 06 Account Deletion Policy · 07 Third-Party Data Sharing ·
08 App Permissions Disclosure · 09 AI Transparency Disclosure · 10 Cookie Policy ·
11 Refund & Cancellation Policy · 12 Creator Revenue Sharing · 13 Enterprise Terms (B2B) ·
14 Acceptable Use Policy · 15 Law Enforcement Guidelines · 16 CCPA Privacy Notice ·
17 Vulnerability Disclosure Policy · 18 Data Subject Rights Guide · 19 EU DSA Compliance Notice ·
21 Virtual Currency Policy · 22 Accessibility Statement

### 0.3 关键参数(摘自正式文书,以文书原文为准)

| 参数 | 现行值 | 出处 |
|---|---|---|
| 法律主体 | UGHF Technology Inc.(NY, USA) | ToS §1 / 各文书页眉 |
| 最低年龄 | **18 岁** | ToS §2.1 |
| 地理范围 | 全球,**不含中国大陆** + OFAC 受限辖区 | ToS §2 / Privacy Policy |
| 争议解决 | 强制仲裁 + class action waiver | ToS §17 |
| 退款 | 购买后 **14 天内**申请(有条件,见文书);原路退回 7 个工作日内处理 | Refund & Cancellation Policy |
| 虚拟货币 | T-Token(不可转让、注销即作废) | ToS §6 / Virtual Currency Policy |
| 语言效力 | **英文版为准**,翻译仅供参考 | ToS §22.9 |
| 联系矩阵 | support / dmca / privacy / enterprise / creators / legal @uvera.ai | ToS §23 |
| DMCA 代理 | 已向美国版权局登记;48h 内移除有效通知 | ToS §11 / DMCA 文书 |

### 0.4 维护纪律

- 文书内容变更走**后台编辑**(法务确认后操作);产品行为变更若触碰文书所述(定价、退款、数据流向、AI 模型供应商等),**必须同步评估对应文书是否需更新**,由 Leon 报律师。
- UI 引用文书一律用 `<LegalDocLink slug="…">` 或 `/legal/:slug` 链接(2026-06-11 已清扫全部坏 slug / legacy 链接),**不得**再造静态副本。

---

## 1. Avatar 形象权

**决策日期**: 2026-04-25 **决策人**: Leon **状态**: ✅ 红线持续有效

### 1.1 红线

**私有 Avatar**(用户自建的数字分身)**只能由 owner 本人调用**。其他用户不可使用、不可用于 AI 训练。属于**形象权 (personality rights) + 版权 (copyright)** 层面的合规要求,**不是**产品 UX 偏好。

### 1.2 权限矩阵

| Avatar 类型 | 归属 | 他人可复用 | 可用于训练 |
|---|---|:---:|:---:|
| 私有 Avatar(用户自建) | owner | ❌ | ❌ |
| 官方公共 Avatar(Uvera 发布) | 平台 | ✅ | ✅ |

### 1.3 唯一例外:官方公共 Avatar 库

由 Uvera 官方发布的公共 Avatar 可被任意用户复用、可用于训练。合规基座:
- 平台持有 **model release**(被拍摄者肖像授权)
- 平台持有 **IP agreement**(内容与衍生使用权利)
- 发布流程由官方/法务线负责审核
- 对外条款依据:ToS §4.9(UGHF Content 需单独 license)+ §8(平台 IP)

### 1.4 Why(动机与风险)

- Avatar 是用户个人形象的数字化载体;未经 owner 授权使用构成**侵权**(人格权 + 肖像权 + 版权)
- 平台若放任,面临**法律风险 + 品牌声誉崩塌**双重打击

### 1.5 How to apply(产品层落点)

1. **Avatar 库分层**:`My Avatars` 只显示 owner 自己的;`Public / Official` 只列 `is_official=true`。**禁止**任何"浏览他人私有 Avatar → 拿来生成"的 UX
2. **API 层**:任何使用 avatar 的接口,后端校验 `avatar.owner === userId OR avatar.is_official === true`,**不依赖前端 UI 屏蔽**
3. **分享/下载**:他人观看/下载含私有 Avatar 的作品时,不得提供"一键提取该人物形象"功能
4. ~~Recast 流程约束~~ — Recast 产品已取消(见 §3),对应入口已不存在;红线本身仍约束未来任何"形象进他人作品"类功能

### 1.6 触发高危提醒的变更

- 新增 `avatar_usage` / `avatar_shared` / `is_official` / `public_avatars` 等 DB 字段/表
- API 新增接受"非 owner 调用**私有** avatar"的接口
- UI 出现"他人私有 Avatar 库 / 未标记官方身份的公共形象池"等入口
- 与 AI 训练 / 分发相关的 avatar 素材流向(尤其私有与官方混流)
- 官方 Avatar 发布流程(admin UI / license 录入)

### 1.7 安全区(不触发提醒)

- 官方 Avatar 库的**前端消费侧 UI**(浏览 / 筛选 / 应用)
- `My Avatars` 本人 CRUD(不跨用户)

---

## 2. Branch 接龙授权契约

**决策日期**: 2026-04-25 **决策人**: Leon **状态**: 🟡 授权采集已上线;Branch 创建流程未上线

### 2.1 定义

**Branch(接龙)**:其他用户基于**我发布的作品**,继承风格 / 场景 / 角色设定 / 剧情方向,续拍**分支剧情**。Cross-author 动作,涉及作者间授权让渡。

### 2.2 核心契约

发布时**主动勾选** `Allow Branch`(**默认 OFF**,opt-in 原则),才允许他人 Branch。发布后可随时关闭(已创建的 Branch 不回溯删除,但禁止新建)。

### 2.3 权利让渡范围

授权:风格 / 场景 / 角色设定(archetype,**不含 Avatar 身份**)/ 故事发展方向。
**不授权**:原作者 Avatar 形象身份(§1 红线);原音频/视频资产直接复制(Branch 是续拍,不是 re-post)。

### 2.4 落地状态(2026-06-11 核对)

| 层 | 状态 |
|---|---|
| DB:`recommended_content.allow_branch`(默认 false)+ `branch_of_id` FK + partial index | ✅ migration `20260425_branch_recast_authorization.up.sql` |
| 发布 UI:`Allow Branch` checkbox(StoryGeneratorPage 发布设置区,opt-in 持久化) | ✅ 已上线 |
| **Branch 创建/消费流程**(他人基于源作品发起接龙) | ⏳ **未上线** — `branch_of_id` 尚无写入路径 |
| 后端校验:未来 Branch 创建接口**必须**校验源作品 `allow_branch === true`(前端隐藏 CTA 不充分,worker 侧才是 source of truth) | 📌 硬性要求,实现时落地 |
| 对外条款依据 | ToS §4(User Contents 授权)— 早期独立 Content License DRAFT 已废,见 §5 |

派生关系表(`branches` 带元数据)未建 — 设计意图是 `branch_of_id` 反查实现 social proof,未来有需要再升级。

---

## 3. Recast 出镜(产品已取消)

**取消日期**: 2026-05-29(Leon round-105) **状态**: ⛔ 已取消,仅留历史记录

- 原设计:owner 用自己的 Avatar 替换他人作品中的角色出演;双侧授权(源作品 `Allow Recast` + Recaster 只能用自己/官方 Avatar)。
- 现状:发布流 `Allow Recast` checkbox **已删除**;产品无任何 Recast 入口。
- **DB 遗留**:`recommended_content.allow_recast` / `recast_of_id` 列仍在(默认 false / NULL,无写入路径)。属无害遗留;若未来做 schema 清理可与费一并评估删除。
- 若产品复活此功能:必须重新过 §1 红线 + 本节原双侧授权结构(git 历史 2026-04-25 版本有完整 spec),并评估 ToS 是否需补条款。

---

## 4. AI 训练数据边界

**决策日期**: 2026-04-25(产品红线)/ 2026-06-11(对齐律师文书) **决策人**: Leon

| 素材类型 | 可用于模型 / LoRA 训练 |
|---|:---:|
| 私有 Avatar 影像 | ❌ |
| 官方公共 Avatar 影像 | ✅(model release 兜底) |
| 用户个人数据 | ❌(**No personal data for AI training** — AI Transparency Disclosure) |
| 去标识化聚合数据(de-identified aggregated) | ✅ 仅限改进算法,用户可邮件 support@uvera.ai opt-out |
| 用户生成作品(含他人私有 Avatar) | ❌ |

对外承诺(以文书为准):
- **AI Transparency Disclosure**:个人数据不入训练;第三方模型供应商**合同禁止**留存我方请求用于其自身训练。
- **AI Content Policy**:禁止用户拿平台输出训练竞品模型(对用户的反向约束)。

训练管道 ingestion 脚本必须按此矩阵过滤素材。**任何放宽**(如要训练用户作品)= 触发文书修订 + Leon/费/律师三方对齐,不是工程决定。

---

## 5. 律师正式文书 vs 早期草稿

早期草稿(2026-05-05,v0.1 DRAFT)的假设已**全部废止**。三份 DRAFT 文件(TERMS-OF-SERVICE / PRIVACY / CONTENT-LICENSE)已于 2026-06-11 从 repo 删除(git 历史可溯),`/content-license` 路由重定向至 ToS。

| 维度 | 草稿假设(已废) | 律师正式版(现行) |
|---|---|---|
| 法律主体 | longVV Ltd(Delaware,待确认) | **UGHF Technology Inc.**(NY) |
| 最低年龄 | 16(GDPR-friendly) | **18** |
| 退款 | 7 天无理由(首购) | **14 天内申请,有条件**(Refund & Cancellation Policy) |
| Content License | 独立文书 | **并入 ToS §4 / §8**,无独立文书 |
| 虚拟货币条款 | 无 | Virtual Currency Policy(T-Token)|
| 文书数量 | 3 份草稿 | **21 份 × 中英**(§0.2 清单) |
| 地理范围 | 全球不含中国大陆 | 同(+ OFAC 受限辖区,正式化) |
| AI 训练 | "仅训练官方 Avatar 库" 意向 | §4 矩阵 + AI Transparency Disclosure 正式承诺 |

早期草稿的遗留待办(Delaware 注册确认、DMCA agent 登记、EU representative 等)随律师交付解决或转入律师侧跟踪,工程侧无 open item。

---

## 6. 用户数据收集 & 隐私

**状态**: ✅ 已由正式文书体系覆盖(原"待系统性整理"完成)

| 原待整理项 | 现行覆盖文书 |
|---|---|
| 注册收集字段用途 | 02 Privacy Policy |
| Cookie 使用声明 | 10 Cookie Policy(+ 前端 CookieBanner) |
| 第三方数据流向(Cloudflare / Supabase / Stripe / AI 供应商) | 07 Third-Party Data Sharing(含服务商矩阵表) |
| 应用权限(摄像头 / 麦克风 / 相册等) | 08 App Permissions Disclosure |
| GDPR / CCPA 对齐 | 02 Privacy + 16 CCPA Notice + 18 Data Subject Rights Guide + 19 EU DSA Notice |
| 账号注销与数据删除 | 06 Account Deletion Policy + ToS §20 |
| Avatar 训练素材收集/存储/删除流程 | §4 矩阵(内部)+ 09 AI Transparency(对外);**工程实现细节仍在产品侧演进,变更时按 §0.4 评估文书** |

---

## Appendix A — 变更日志

| Date | Author | Change |
|---|---|---|
| 2026-04-25 | Leon + Claude | 初稿:§1 Avatar 形象权 / §2 Branch / §3 Recast / §4 训练边界落位 |
| 2026-04-25 | Leon + Claude | §2/§3 DB schema 落地(4 列 + 2 partial index);publishHandler 接线 |
| 2026-05-05 | 费 + Claude | v0.1 草稿三件套(ToS / Privacy / Content License)落地,待律师终审 |
| 2026-05-29 | Leon | Recast 产品取消(round-105),发布流 checkbox 删除 |
| 2026-06-11 | Leon + Claude | **全文重构**:律师正式文书 21 份上线(legal_docs 表 + 前后台),§0 体系总览新增;§3 改历史记录;§4 对齐文书;§5 草稿假设废止对照;§6 覆盖映射;DRAFT 三件套删除 |

---

## Appendix B — 相关 Memory 文件(Claude 私有上下文)

以下 memory 文件与本文档内容同步,用于 Claude 工作引导(冲突时以本文档为准):

- `project_avatar_rights.md` — §1 对应
- `project_terminology_branch_continue.md` — §2 术语与触发时机
- `project_terminology_chujing.md` — §3 Recast 术语(产品已取消,术语存档)
- `legal-docs-library.md` — §0 文书库架构与运维
- `feedback_compliance_documentation.md` — 本文档的维护规则
