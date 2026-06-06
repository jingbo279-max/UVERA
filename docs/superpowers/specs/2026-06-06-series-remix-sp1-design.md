# SP1 设计:剧集二创闭环(素材库 + 授权 + 展示页 + 二创工作室)

> 状态:**已评审通过(fei 2026-06-06,经多轮校准)→ 待转 writing-plans**
> 作者:Claude(工程) · 甲方:fei
> 日期:2026-06-06
> 关联:`docs/product/2026-06-05-aigc-ugc-引流改造方案.md`(大计划 PRD)、`docs/product/2026-06-05-二创功能-PRD.html`(页面地图)

---

## 0. 背景与定位

「AIGC 二创引流大计划」拆成 5 个子项目:

| | 子项目 | 状态 |
|---|---|---|
| SP0 | 律师授权协议 v1(外部) | 待 |
| **SP1** | **剧集二创闭环:素材库 + 授权 + 展示页 + 二创工作室** | **本 spec** |
| SP3 | 分发短链 + 引流归因(`/r/:slug`、`referral_attributions`) | 后续 |
| SP4 | 二创收益结算(`ugc_settlements`、creator/admin 视图、分成) | 后续 |
| SP5 | 风控 + 灰度上线 | 后续 |

> 注:原 SP2「二创工作室」已并入 SP1(fei 2026-06-06 定:SP1 做端到端二创闭环)。

### 二创的本质(fei 校准,最终)
- 二创 = **基于所选剧集的素材做创作**;强制流程:**先选剧 → 进二创工作室 → 基于该剧素材生成**。
- 二创工作室是**新建的独立路由/页面**(不是直接复用 Quick Mode 页面),但**生成复用现有生成管线**(`generateConceptDesign` / `generateCharacterBoard` / `generateVolcengineVideo` 等服务),**不重建 Seedance 集成**。
- 素材**提前持久化登记**(方案 B),工作室拉真实存档素材(非临时重生成)。

---

## 1. 范围

### In scope(SP1)
- 新表 `creation_assets`(剧集二创素材库)+ `series.remix_enabled` 开关列。
- 三条素材登记路径:**Admin 后台 / 创作时自动落库 / Owner 自助**。
- 三种素材类型:**角色设定图(character)/ 场景图(scene)/ 世界观文案(worldview_doc)**。
- **可二创剧集展示页**:列出 `remix_enabled` 的剧集。
- **二创入口**:展示页选剧 + 剧集详情页「✦ 二创」按钮 → 都进工作室。
- **二创工作室**(新路由 `/create/studio`):4 步 —— 选素材 → 生成(复用管线)→ 预览 → 发布(站内)。
- 二创成品**发布到站内**:存 `recommended_content`(打 `#二创` 标 + `remix_series_id` 血缘),进 Library/Works + Discover。
- 灰度:首期仅官方自营剧 `remix_enabled`。

### Out of scope(后续子项目)
- 完整 `ugc_creations` 表(`share_slug`、`is_paid`、站内付费)→ SP3/SP4。
- 分发短链 `/r/:slug` + 引流归因 → SP3。
- 二创收益结算 `ugc_settlements` + creator/admin 结算视图 + 分成比例 → SP4。
- `series_creation_grants` 完整授权层(分成%、license 版本)→ SP3/4(SP1 用轻量 `remix_enabled`)。
- 原片片段(clip)作素材 → 暂不(版权敏感)。

### 已定决策(fei 2026-06-06)
- 方案 **B**(持久化登记真实素材)。
- 登记路径:**三条都要**。素材类型:**设定图 + 场景图 + 世界观**。
- 二创形态:**新建独立工作室**(复用生成管线)。
- **新增可二创剧集展示页**。
- SP1 范围:**全放**(展示页 + 素材库 + 授权 + 工作室,端到端)。
- 灰度:**仅官方自营剧**。

---

## 2. 数据模型(两份 migration:supabase/migrations + migrations 归档)

### 2.1 新表 `creation_assets`
```sql
id            uuid pk default gen_random_uuid()
series_id     uuid not null references public.series(id) on delete cascade
asset_type    text not null check (asset_type in ('character','scene','worldview_doc'))
title         text
preview_url   text          -- character/scene 图 URL(永久,asset.uvera.ai)
content_text  text          -- worldview_doc 文案
ref_id        uuid          -- 可选软链(characters.id 等;无 FK)
source        text not null default 'admin' check (source in ('auto','admin','owner'))
status        text not null default 'active' check (status in ('active','retired'))
metadata      jsonb not null default '{}'
created_by    uuid references auth.users(id)
created_at, updated_at timestamptz not null default now()
```
索引 `(series_id, asset_type, status)`。RLS:active + 所属 series `remix_enabled` 时公开读;写限 series owner 或 admin。

### 2.2 `series` 加列
```sql
ALTER TABLE public.series ADD COLUMN IF NOT EXISTS remix_enabled boolean not null default false;
```
二创开关(owner/admin 可开)。`series_creation_grants`(分成/license)留 SP3/4。

### 2.3 二创成品血缘(复用现有表,不建新表)
- 发布的二创存 `recommended_content`,`tags` 含 `#二创`,`metadata`/tag 记 `remix_series_id`(来源剧)。完整 `ugc_creations`(短链/付费)留 SP3。

---

## 3. 三条登记路径(都写入 `creation_assets`)
- **B. Admin 后台**(灰度首选,先做):AdminDashboard「剧集二创素材」面板 —— 对官方剧生成(调 `/api/generate-character-board`)/上传 设定图+场景图、编辑世界观文案(默认填 `series.description`)、开 `remix_enabled`。`source='admin'`。
- **A. 创作时自动落库**(后做):剧集编排把一集纳入 series 时(此刻 series_id 已知),把该集 characterBoardUrl(`StoryGeneratorPage.jsx:614`)+ finalConceptUrl(`:580`)upsert 进 `creation_assets`,`source='auto'`。
- **C. Owner 自助**(后做):MySeriesPage「二创素材」管理 + 开关,scope 到 owner 自己的剧。`source='owner'`。

---

## 4. 二创消费:展示页 → 工作室

### 4.1 可二创剧集展示页
- 路由:`/create/studio`(**无 series 参数 = 展示页**),列出 `remix_enabled=true` 的剧集卡(封面/标题/可二创素材数)。也可在 Discover 加「可二创」筛选/角标(轻量增强,可选)。
- 选一部剧 → `/create/studio?series=<id>`(工作室)。

### 4.2 剧集详情页入口
- `SeriesDetailPage.jsx`(操作栏 `391-413`):`series.remix_enabled` 时显示「✦ 二创」GlassButton → `/create/studio?series=<id>`。

### 4.3 二创工作室 `/create/studio?series=<id>`(新页面,4 步)
新建独立页面/组件(`StudioPage` 或 StoryGeneratorPage 的 remix 模式 —— 实现方式 writing-plans 定),**生成复用现有服务**:
1. **选素材**:加载该剧 `creation_assets`(active)。展示角色设定图(选主角)、场景图(可多选作参考)、世界观文案(预填进创意输入)。
2. **生成**:把选中的设定图作角色权威参考(`characterBoardUrl` 通道)、世界观+用户改写的点子作 `transcript`、场景图作参考,调现有 `generateConceptDesign` / `generateCharacterBoard` / `generateVolcengineVideo`。⚠️ 多场景图注入通道(Quick Mode 原生单张 vs 借 Free Mode 多图 `referenceImageUrls`)—— **writing-plans 定**。
3. **预览**:复用现有播放器预览成片。
4. **发布(站内)**:存 `recommended_content`(`#二创` + `remix_series_id`),进 Library/Works + Discover。分发短链/付费 = SP3。

> 角色一致性:用真实存档设定图 → 高度还原原剧人物。

---

## 5. Worker 端点(加在 `public/_worker.js` if 链)

| 端点 | 鉴权 | 说明 |
|---|---|---|
| `GET /api/creation/assets?series_id=` | 公开(active+remix_enabled)/owner/admin | 工作室 + 管理读 |
| `POST /api/creation/assets` | owner/admin | 登记/upsert(A/B/C 共用) |
| `PATCH /api/creation/assets/:id` | owner/admin | 改 title/status(retire) |
| `GET /api/remix/series` | 公开 | 展示页:列 `remix_enabled` 剧集 |
| `POST /api/series/:id/remix-toggle` | owner/admin | 开关 `remix_enabled` |
| 复用 `/api/generate-*` `/api/volcengine/*` `/api/stream/upload-from-url` | 登录 | 工作室生成 + 发布 |

鉴权沿用 `requireUser` + admin 校验(`user_metadata.is_admin`)。

---

## 6. 前端改动清单

| 位置 | 改动 | 复用 |
|---|---|---|
| `migrations/` ×2 | `creation_assets` + `series.remix_enabled` + RLS | 两份 migration 约定 |
| `public/_worker.js` | §5 端点 | requireUser/admin/R2 |
| `src/api/` 新 `creationAssetService.js` / `remixService.js` | 封装端点 | authedHeaders |
| `src/main.jsx` | 注册 `/create/studio` 路由(SPA section) | 现有 section 机制 |
| 新 `StudioPage`(或 StoryGeneratorPage remix 模式) | 展示页(无参)+ 工作室 4 步(有参) | **生成服务全复用** + 多参考图能力 |
| `SeriesDetailPage.jsx`(391-413) | 「✦ 二创」按钮 → `/create/studio?series=` | GlassButton |
| `AdminDashboard.jsx` | 「剧集二创素材」面板(B) | 剧集管理 tab + generate-character-board |
| `MySeriesPage.jsx` | 「二创素材」管理 + 开关(C) | 同 B |

---

## 7. 实施顺序(writing-plans 细化)
1. **数据层**:`creation_assets` + `series.remix_enabled`(migration + RLS)。
2. **Worker**:§5 端点 + service 封装。
3. **B Admin 素材登记面板**(灰度先登记官方剧素材)。
4. **展示页 + 详情页入口 + 二创工作室(复用生成管线)+ 站内发布** → **跑通官方剧端到端二创**(灰度可上)。
5. **A 创作时自动落库**。
6. **C Owner 自助**。

每阶段末:`gh pr` → merge → `npm run deploy`(+ `supabase db push`),按 CLAUDE.md;部署后 `wrangler deployments status` 确认激活版本为本次(防并行覆盖)。

---

## 8. 风险与依赖
| 风险 | 缓解 |
|---|---|
| 版权边界 | 首期仅官方自营剧;完整 license/授权 + 律师协议 SP3(SP0) |
| 工作室 vs 现有 Quick Mode 重复 | 生成全复用服务;工作室只是 二创-specific 新壳 + 选素材步;writing-plans 评估"新组件 vs StoryGeneratorPage remix 模式" |
| 多场景图注入 Quick-Mode-style 管线 | writing-plans 明确通道(单张 storyboard ref vs Free Mode 多图);不假定直接复用 |
| 老官方剧无自动素材 | B Admin 面板生成/上传补登 |
| `public.series` ↔ 创作关联(自动落库 A) | 钩子放"集纳入 series"处(series_id 已知);老剧靠 B/C |
| 钱包/结算回归 | SP1 不碰钱包/结算 |

---

## 9. 验收 checklist(SP1 阶段 4 端到端)
- [ ] Admin 给官方剧登记 设定图+场景图+世界观 → `creation_assets` 有 active 行;开 `remix_enabled`
- [ ] 展示页列出该剧;详情页出现「✦ 二创」按钮
- [ ] 进工作室:选素材步带出真实设定图/场景图/世界观
- [ ] 生成(复用管线)→ 预览 → 发布站内 → Library/Works + Discover 可见,带 `#二创` + `remix_series_id`
- [ ] 角色/场景还原原剧;非 remix_enabled 剧不出现在展示页/无按钮
- [ ] 部署后 `wrangler deployments status` 激活版本为本次 + curl 验证端点
