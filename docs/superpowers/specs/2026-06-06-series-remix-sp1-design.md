# SP1 设计:剧集二创素材库 + 二创入口

> 状态:**已评审通过(fei 2026-06-06)→ 待转 writing-plans**
> 作者:Claude(工程) · 甲方:fei
> 日期:2026-06-06
> 关联:`docs/product/2026-06-05-aigc-ugc-引流改造方案.md`(大计划 PRD)

---

## 0. 背景与定位

「AIGC 二创引流大计划」(PRD)拆成 5 个子项目:

| | 子项目 | 状态 |
|---|---|---|
| SP0 | 律师授权协议 v1(外部) | 待 |
| **SP1** | **剧集二创素材库 + 二创入口** | **本 spec** |
| SP2 | 二创工作室(深化) | 后续 |
| SP3 | 分发 + 引流归因 | 后续 |
| SP4 | 收益结算 | 后续 |
| SP5 | 风控 + 灰度上线 | 后续 |

**SP1 一句话**:在剧集详情页提供「二创」入口 —— 用户基于**该剧持久化登记的素材**(角色设定图 / 场景图 / 世界观),走现有 **Quick Mode** 创作流程做二创。

### 二创的本质(fei 校准)
二创 = **现有 Quick Mode + 所选剧集的素材**。强制流程:**先选一部剧 → 基于该剧素材走 Quick Mode 二创**。剧集创作(普通 Quick Mode)保持不变。

---

## 1. 范围

### In scope(SP1)
- 新表 `creation_assets`(剧集二创素材库)+ `series.remix_enabled` 开关列。
- 三条素材登记路径:**A 创作时自动落库 / B Admin 后台登记 / C Owner 自助**。
- 三种素材类型:**角色设定图(character)/ 场景图(scene)/ 世界观文案(worldview_doc)**。
- 二创入口:SeriesDetailPage「✦ 二创」按钮 → 注入素材 → Quick Mode。
- 灰度:首期仅官方自营剧开放(`remix_enabled` 由 admin/owner 控制)。

### Out of scope(后续子项目)
- 完整 `series_creation_grants`(分成比例、license 版本、引流分成)→ SP3/SP4。
- 引流归因(`/r/:slug`、`referral_attributions`)→ SP3。
- 二创收益结算(`ugc_settlements`)→ SP4。
- `generation_logs.source_series_id` 归因落库 → SP3。
- 原片片段(clip)作素材 → 暂不(版权敏感,fei 未选)。

### 已定决策(fei 2026-06-06)
- 方案 **B**(持久化登记真实素材,非临时重生成)。
- 登记路径:**三条都要**(Admin + 自动落库 + Owner 自助)。
- 素材类型:**角色设定图 + 场景图 + 世界观文案**。
- 灰度:**仅官方自营剧**先放。
- 实施顺序:`creation_assets` + `remix_enabled` → **B Admin 登记 + ③ 二创消费**(先跑通官方剧全链路)→ 再补 **A 自动落库 + C Owner 自助**。

---

## 2. 数据模型

遵循项目约定:**两份 migration** —— `supabase/migrations/<ts>_<name>.sql`(CLI push)+ `migrations/<date>_<name>.up.sql`(归档)。

### 2.1 新表 `creation_assets`
```sql
id            uuid pk default gen_random_uuid()
series_id     uuid not null references public.series(id) on delete cascade
asset_type    text not null check (asset_type in ('character','scene','worldview_doc'))
title         text
preview_url   text          -- character/scene 的图 URL(永久,asset.uvera.ai)
content_text  text          -- worldview_doc 文案(也可放结构化设定 JSON 文本)
ref_id        uuid          -- 可选软链(characters.id 等;无 FK)
source        text not null default 'admin' check (source in ('auto','admin','owner'))
status        text not null default 'active' check (status in ('active','retired'))
metadata      jsonb not null default '{}'
created_by    uuid references auth.users(id)
created_at    timestamptz not null default now()
updated_at    timestamptz not null default now()
```
索引:`(series_id, asset_type, status)`。

**RLS**:
- 公开读 `status='active'` 且其 series 已 `remix_enabled`(二创消费需读)。
- 写:series owner(`series.user_id = auth.uid()`)或 admin(`user_metadata.is_admin`)。Worker 用 service_role 走 admin endpoint 时绕过。

### 2.2 `series` 加列
```sql
ALTER TABLE public.series
  ADD COLUMN IF NOT EXISTS remix_enabled boolean not null default false;
```
二创开关。owner(MySeriesPage)或 admin 可开。SeriesDetailPage 已 `select('*')`,自动带出。

> 这是 PRD `series_creation_grants` 的轻量前身。完整授权层(分成/license)在 SP3/4 引入,届时把 `remix_enabled` 迁移过去。

---

## 3. 三条登记路径(都写入 `creation_assets`)

### B. Admin 后台登记(灰度首选,先做)
- AdminDashboard 新增「剧集二创素材」面板(或挂到现有剧集管理 tab):
  - 选一部(官方)剧 → 看/管该剧 `creation_assets`。
  - 角色设定图:对该剧 cast 角色,调 `POST /api/generate-character-board`(已存在)生成风格化设定图,或上传;存 `creation_assets(asset_type='character', preview_url, ref_id=character.id, source='admin')`。
  - 场景图:上传/生成,存 `asset_type='scene'`。
  - 世界观文案:文本框编辑,存 `asset_type='worldview_doc', content_text`(默认可从 `series.description` 预填)。
  - 开关 `remix_enabled`。

### ③ 二创消费(与 B 一起做,先跑通)
见 §4。

### A. 创作时自动落库(后做)
- 剧集创作管线在生成 characterBoard / finalConceptUrl(storyboard)、且**当前创作归属某 series_id** 时,自动 upsert 进 `creation_assets`(`source='auto'`)。
- 关键:Quick Mode 产出的是 `recommended_content`,与 `public.series` 的关联在 **MySeriesPage 的剧集编排**处确立(episode → series)。自动落库的钩子放在「把一集纳入 series」时:此刻 series_id 已知,把该集的 characterBoardUrl(`StoryGeneratorPage.jsx:614`)+ finalConceptUrl(`:580`)写进 `creation_assets`。
- 老剧无自动素材 → 靠 B(Admin)或 C(Owner)补登。

### C. Owner 自助登记(后做)
- MySeriesPage 加「二创素材」管理(同 B 的能力,scope 到 owner 自己的剧)+ `remix_enabled` 开关。

---

## 4. 二创消费(入口 + 注入)

### 4.1 入口
- `SeriesDetailPage.jsx` 操作栏(`391-413`,`id`/`series`/`currentUser` 在 scope):当 `series.remix_enabled === true` → 显示「✦ 二创」玻璃按钮(GlassButton,Leon 风格)。

### 4.2 注入机制 —— 复用「续作草稿」模式(零改创作管线)
现有可复用模式(Explore 确认):写 `uvera_story_draft` 到 localStorage → 跳 `/create` → 挂载 draft-restore rehydrate。
- 参考:`SparkMode.jsx:805-823`(handleQuickBranch 写 draft)、`StoryGeneratorPage.jsx:1158-1296`(draft restore)、`1309-1364`(isSequel auto-skip —— **二创不复用此 auto-skip**)。

点「二创」时:
1. 读该剧 `GET /api/creation/assets?series_id=<id>`(active)。
2. 组装 `uvera_story_draft`:
   - `selectedCharacterId` = 角色素材的 `ref_id`(该剧主角);
   - `characterBoardUrl` = 角色**设定图**的 `preview_url`(真实存档)→ **角色一致性核心**;Quick Mode 把它作为 storyboard/video 的权威角色参考(单张,沿用现有 `characterBoardUrl` 通道,`StoryGeneratorPage.jsx:614/2110-2140`)。
   - **场景图**:作为「本剧场景」带入面板供用户选用作场景参考。注入通道二选一(**在 writing-plans 定**):①单张作 storyboard `referenceImageUrl`;②借 Free Mode 的多图参考通道(`referenceImageUrls`,我们刚做的多参考图能力)。⚠️ 注意:Quick Mode(storyboard→video)原生只吃单张参考,多场景注入需明确走哪条,**不要假定直接复用 Free Mode 多图**。
   - `transcript` 预填 = `「二创 ·《${series.title}》」\n世界观:${worldview content_text}\n角色:${castNames}\n\n(在此基础上写你的二创点子…)`;
   - `isRemix: true` + `remixSeriesId: <id>`(**新 draft 字段**;draft-restore 需识别,且**不触发** isSequel 的 auto-skip → 落在编辑步)。
3. `navigate('/create/short')` → draft-restore rehydrate → 用户编辑提示词 → 正常生成。

### 4.3 draft-restore 小改(StoryGeneratorPage `1158-1296`)
- 识别 `draft.isRemix` / `draft.remixSeriesId`:rehydrate `characterBoardUrl`(设定图)、`selectedCharacterId`、`transcript`、`selectedStyle`、场景参考(通道见 §4.2);**跳过** `1309-1364` 的 isSequel auto-pilot(二创要让用户编辑,不自动直奔渲染)。

> 设定图用真实存档(不重生成)→ 角色/场景高度还原原剧。

---

## 5. Worker 端点(加在 `public/_worker.js` 的 `if (url.pathname === ...)` 链)

| 端点 | 鉴权 | 说明 |
|---|---|---|
| `GET /api/creation/assets?series_id=` | 公开(仅返回 active + remix_enabled 剧)/ owner / admin | 二创消费 + 管理读 |
| `POST /api/creation/assets` | series owner 或 admin | 登记/upsert 一条素材(B/C/A 共用) |
| `PATCH /api/creation/assets/:id` | owner/admin | 改 title/status(retire) |
| `POST /api/series/:id/remix-toggle` | owner 或 admin | 开关 `remix_enabled`(或并入现有 series update) |

- 自动落库(A)走内部 upsert(在剧集编排保存路径调 `POST /api/creation/assets` 或直接 service_role 写)。
- 鉴权沿用现有 `requireUser` + admin 校验(`user_metadata.is_admin`)。

---

## 6. 前端改动清单

| 位置 | 改动 | 复用 |
|---|---|---|
| `migrations/` ×2 | `creation_assets` 表 + `series.remix_enabled` | 项目两份 migration 约定 |
| `public/_worker.js` | §5 端点 | `requireUser` / admin 校验 / R2 上传 |
| `src/api/` 新 `creationAssetService.js` | 封装 §5 端点 | `authedHeaders` 模式 |
| `SeriesDetailPage.jsx`(391-413) | 「✦ 二创」按钮 → 组装 draft → navigate | GlassButton;`series.cast_ids`/`description` 已在手 |
| `StoryGeneratorPage.jsx`(1158-1296) | draft-restore 识别 `isRemix/remixSeriesId`;跳过 isSequel auto-pilot | 现有 draft-restore + 多参考图能力 |
| `AdminDashboard.jsx` | 「剧集二创素材」面板(B) | 现有剧集管理 tab + `generate-character-board` |
| `MySeriesPage.jsx` | 「二创素材」管理 + 开关(C) | 同 B 能力 scope owner |

---

## 7. 实施顺序(writing-plans 细化)

1. **数据层**:`creation_assets` 表 + `series.remix_enabled`(两份 migration + RLS)。
2. **Worker**:§5 端点 + `creationAssetService.js`。
3. **B Admin 登记面板** + **③ 二创消费**(按钮 + draft 注入 + draft-restore 小改)→ **跑通官方剧全链路**(灰度可上)。
4. **A 创作时自动落库**(剧集编排保存钩子)。
5. **C Owner 自助**(MySeriesPage 素材管理)。

每阶段末:`gh pr` → merge → `npm run deploy`(+ 需要时 `supabase db push`),按 CLAUDE.md 部署协议;部署后确认 `wrangler deployments status` 激活版本为本次(防并行部署覆盖)。

---

## 8. 风险与依赖

| 风险 | 缓解 |
|---|---|
| 版权(开放二创边界) | 首期仅官方自营剧;完整 license/授权层 + 律师协议在 SP3(SP0) |
| `public.series` ↔ Quick Mode 创作的关联(自动落库 A) | A 的钩子放在「集纳入 series」处(此时 series_id 已知);老剧靠 B/C 补登 |
| 设定图/场景图存量(老官方剧无自动素材) | B Admin 面板可生成/上传补登 |
| 二创草稿与现有 draft 冲突 | 复用同一 `uvera_story_draft` 通道;新增 `isRemix` 字段隔离 auto-pilot 行为 |
| 钱包/结算回归 | SP1 不碰钱包/结算;仅新表 + 前端注入 |

---

## 9. 验收 checklist(SP1 阶段 3 跑通点)

- [ ] 官方剧 admin 登记设定图+场景图+世界观 → `creation_assets` 有 active 行
- [ ] 该剧 `remix_enabled=true` → 详情页出现「✦ 二创」按钮
- [ ] 点二创 → 落 Quick Mode 编辑步,参考图带入真实设定图+场景图,transcript 预填世界观
- [ ] 编辑提示词 → 正常生成二创视频,角色/场景还原原剧
- [ ] 非 remix_enabled 剧不显示按钮;未登记素材的剧给空态提示
- [ ] 部署后 `wrangler deployments status` 激活版本为本次 + curl 验证端点存在
