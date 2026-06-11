---
title: Uvera Subscription Plans & Token Top-ups — Source of Truth
type: doc
status: active
owner: Leon
created: 2026-05-12
updated: 2026-05-13
tags: [product, plans, pricing]
---

# Uvera Subscription Plans & Token Top-ups — Source of Truth

> **2026-05-12 Leon 建立**。Plan tier 配置、限制、特权矩阵 + token 补充包的 single source of truth。
> 任何 plan 相关变动必须先更新此文档，前端/后端代码再 sync。

---

## 🔄 现状更新（2026-06-09，已上线 prod）

> 本文下方多数章节写于 2026-05-12 的 planning 期。以下是**截至 2026-06-09 的真实现状**，与下文 planning 内容冲突时**以本块为准**。已用代码 / `system_settings` / 上线决策核对。

**① 单一货币 = Tokens（Ucoin 已并入）。** 原「Tokens（生成点数）+ Ucoin（短剧点数）」双货币体系**已合并为单一 Tokens**（决策 [2026-06-06-tokens-ucoin-merge](../decisions/2026-06-06-tokens-ucoin-merge.md)，2026-06-09 应用 prod，`system_settings.tokens_ucoin_merged=true`）。
- **统一汇率：$1 = 20 Tokens（1 Token = 5¢，`system_settings.ucoins_to_usd_cents=5`）。**
- 余额 canonical 表 = `public.user_credits`（钱包 RPC `wallet_unlock_episode` / `wallet_credit_purchase` / `wallet_refund_purchase` 均读写它）。存量 Ucoin 按 ÷5 折算并入。
- 短剧解锁价：**8 Tokens / 集**（原 40 Ucoin ÷5）。

**② Token Top-up：LITE 改阶梯定价 + 充值 packs。**
- **LITE**（一次性 +100 Tokens，可重复购买）现为**阶梯价**（决策 2026-05-14，`_worker.js LITE_PRICE_TIERS_CENTS`）：第 1 次 **$3.99** / 第 2 次 **$5.99** / 第 3 次起 **$7.99**（每次都 100 Tokens；越买越贵，引导转订阅）。下文「LITE = $3.99 / 100」是旧的 flat 价，已过时。
- **充值 packs**（`system_settings.ucoins_packages`，金额不变、数量 = 原 Ucoin÷5）：

  | package | 价格 | Tokens（base + bonus） |
  |---|---|---|
  | pkg_099_first（首充翻倍） | $0.99 | 40（20 + 20 bonus） |
  | pkg_199 | $1.99 | 40 |
  | pkg_499 | $4.99 | 104（100 + 4） |
  | pkg_999 | $9.99 | 220（200 + 20） |
  | pkg_1999 | $19.99 | 460（400 + 60） |
  | pkg_4999 | $49.99 | 1200（1000 + 200） |

**③ 「Character」概念已删除（2026-05-22 fei）。** 下文 tier 表里的「Char/Actor」「Total Char」列、Character 配额、`canCreateCharacter` 等**全部作废**。现在 Avatar 直接出分镜图，无中间 Character 记录、无配额。tier 只控：Actor 数 / 分辨率 / 水印 / Series / Flow（见 `src/data/plans.js`）。

**④ Studio 分辨率：4K → 1080p。** 4K 输出流水线未上线，Studio 当前封顶 **1080p**（`plans.js` 已降级；上线后再改回）。

**⑤ 订阅（价格 + 月 Token 配额，2026-06-11 Leon 确认）：**

| Tier | 价格 / mo | 月 Token 配额 |
|---|---|---|
| Starter | $25 | **500** |
| Creator | $69 | **1500** |
| Studio | $189 | **5000** |
| Free | $0 | 无月配额（靠每日 +6 领取 + welcome gift） |

> ⚠️ **订阅月 Token 配额 500 / 1500 / 5000 不受合并影响、保持不变** —— Tokens 本就是订阅货币，÷5 换算**只针对原 Ucoin**（短剧点数）那一侧。别把订阅配额也 ÷5。

**⑥ 生成消耗（现行，`plans.js`）：** 视频 480p=**4** / 720p=**6** / 1080p=**12** Tokens；每张分镜图 **+3** Tokens（`STORYBOARD_TOKEN_COST`）。每日登录领取 **+6** Tokens（`/api/tokens/claim-daily`，旧 `/api/credits/claim-daily` 为别名）。

**⑦ 命名：** 用户端 + admin 已全部 Tokens 化；后端内部仍保留部分 `credits` 标识（`user_metadata.credits`、`credit_grants` 表、`/api/credits/*` 别名）—— 「Tokens」是对外名、`credits`/`user_credits` 是内部实现，二者并存属设计，不是 bug。

---

## 目录

- [产品结构](#产品结构)
- [Subscription Tiers 总览](#subscription-tiers-总览)
- [Tier 详解](#tier-详解)
- [Token Top-up 产品](#token-top-up-产品)
- [Token 经济](#token-经济)
- [衍生作品 (Sequel / Branch / Recast)](#衍生作品-sequel--branch--recast)
- [实现层](#实现层)
- [Change Log](#change-log)

---

## 产品结构

Uvera 的付费体系分**两个并行轨道**：

1. **Subscription Tiers**（订阅层级 — 决定 feature gates）
   - 4 个层级：FREE / STARTER / CREATOR / STUDIO
   - 控制 Actor 数、Character/Actor、分辨率、Series/Flow 准入、月 token 配额、水印

2. **Token Top-up**（一次性 token 补充包 — 不影响 tier）
   - LITE = $3.99 / 100 tokens
   - 任何 tier 的用户都可购买，token 累加到余额
   - 不改变用户的 tier 或 feature gate

> ⚠️ **LITE 不是 tier**，是 top-up SKU。FREE 用户买 LITE 后仍是 FREE tier（feature gate 不变），只是 token 余额 +100。

---

## Subscription Tiers 总览

| Tier | Actors | 分辨率 | 水印 | Series | Flow | 月 Tokens | 价格 |
|---|---|---|---|---|---|---|---|
| **FREE** | 1 | 480p | ✓ | ✗ | ✗ | —（每日 +6） | $0 |
| **STARTER** | 2 | 720p | ✗ | ✗ | ✗ | **500** | $25 |
| **CREATOR** | 3 | 1080p | ✗ | ✓ | ✗ | **1500** | $69 |
| **STUDIO** | 4 | 1080p | ✗ | ✓ | ✓ | **5000** | $189 |

> **字段说明：**
> - ❌「Char/Actor」「Total Char」列已删除 —— Character 概念 2026-05-22 移除（见顶部现状更新 ③），tier 不再按 Character 数计。
> - 「Tokens」是单一计费单位（Ucoin 已并入，见现状更新 ①）。
> - Studio 分辨率封顶 1080p（4K 流水线未上线，见现状更新 ④）。
> - 月 Token 配额 500/1500/5000 不受合并影响（见现状更新 ⑤）。

---

## Tier 详解

### 🎬 FREE（免费）

**定位**：第一次试水，体验 AI 把自己 cast 成不同风格的角色

| 维度 | 配置 |
|---|---|
| Actor 上限 | **1** |
| 视频分辨率 | 480p |
| 水印 | ✓ Uvera watermark |
| Series 模式 | ✗ 不可用 |
| Flow 模式 | ✗ 不可用 |
| 月 Tokens | 无月配额（每日 +6 领取 + welcome gift） |
| 价格 | $0 |

---

### 🚀 STARTER（入门订阅）

**定位**：定期创作者、社媒玩家，按月续 Token

| 维度 | 配置 |
|---|---|
| Actor 上限 | **2** |
| 视频分辨率 | 720p |
| 水印 | ✗ |
| Series 模式 | ✗ |
| Flow 模式 | ✗ |
| 月 Tokens | **500 / 月** |
| 价格 | **$25 / 月** |

---

### ✨ CREATOR（专业创作者）

**定位**：IP 经营、剧集化输出、专业创作者

| 维度 | 配置 |
|---|---|
| Actor 上限 | **3** |
| 视频分辨率 | 1080p |
| 水印 | ✗ |
| Series 模式 | ✓ 解锁 |
| Flow 模式 | ✗ |
| 月 Tokens | **1500 / 月** |
| 价格 | **$69 / 月** |

---

### 🎞 STUDIO（工作室）

**定位**：工作室、品牌、agency、商业批量生产

| 维度 | 配置 |
|---|---|
| Actor 上限 | **4** |
| 视频分辨率 | 1080p（4K 流水线未上线，封顶 1080p） |
| 水印 | ✗ |
| Series 模式 | ✓ |
| Flow 模式 | ✓ 解锁（Beta） |
| 月 Tokens | **5000 / 月** |
| 价格 | **$189 / 月** |

---

## Token Top-up 产品

一次性付费的 token 补充包，与订阅 tier **正交**。任何 tier 的用户都可购买，token 直接累加到账户余额，**不影响 feature gate**。

### ⚡ LITE — Token Top-up

| 维度 | 配置 |
|---|---|
| 价格 | **阶梯价**：第 1 次 **$3.99** / 第 2 次 **$5.99** / 第 3 次起 **$7.99**（决策 2026-05-14，`_worker.js LITE_PRICE_TIERS_CENTS`） |
| Tokens | **100**（每次都 100，一次性 grant 到余额） |
| 续费 | ✗ 无（pay-as-you-go） |
| 自动转订阅 | ✗ 无（user 主动决定是否升级） |
| 适合 | 不想订阅的轻度用户；订阅用户临时加量 |

> 💡 越买越贵是有意设计：首次便宜做获客，重复购买贵到让 Starter $25/mo 成为理性选择（避免 flat $3.99 比订阅单价更便宜的倒挂）。另有 6 档充值 packs，见顶部现状更新 ②。

**官方描述**（首充版，保留 verbatim 用于 UI）：
> A simple top-up: 100 tokens added to your account, no recurring charge, no auto-conversion. Buy it again whenever you need more, or upgrade to a monthly plan for ongoing token allowance.

**关键设计意图：**
- FREE 用户买 LITE → 仍是 FREE tier，仍受 1 Actor / 5 Char / 480p / watermark 限制，只是 token +100
- STARTER 用户买 LITE → 当月 Token 配额 + 100
- 可以重复购买（无次数限制）
- 不触发 tier 变化（不自动升级 / 不强制订阅转化）

**未来可能扩展**（TBD，等甲方决策）：
- LITE+ / LITE++ 等更大 token 包
- 或保持 LITE 单一 SKU，依赖用户多次购买

---

## Token 经济

### 已知（费已实装，2026-05-11 同步）

**Short 视频生成 token 消耗**（commit `9b0ac4c`）：

| 分辨率 | Token 消耗 / video |
|---|---|
| 480p | **4** |
| 720p | **6** |
| 1080p | **12** |
| 4K | TBD（费未定，待 neodomain 支持） |

**比例**：2:3:6 阶梯。

**LITE 单 token 价**：首充 $3.99/100 = $0.0399/token，第 2/3+ 次更贵（$0.0599 / $0.0799），有意贵于订阅通道单价以鼓励订阅。标准汇率 $1=20 Tokens = $0.05/token。

**新用户 welcome gift**：20 Tokens（`getUserProfile()` 内 init）。

### 已对齐（2026-06-09 合并 + 2026-06-11 Leon 确认）

- ✅ 各 tier 月 Token 配额：FREE 无（每日 +6）/ STARTER 500 / CREATOR 1500 / STUDIO 5000（见顶部现状更新 ⑤，订阅配额不受合并影响）
- ✅ Top-up：LITE 阶梯价 + 6 档充值 packs（见现状更新 ②）
- ✅ 短剧 episode 消耗：8 Tokens/集（合并后，原 40 Ucoin ÷5）
- ⬜ Flow workflow 消耗：仍待定（Flow 为 Studio Beta 功能）

### 术语约定

**计费单位：**
- ❌ 不使用 "Credits"（与 Web3 credits 概念混淆）
- ✅ 用户端 + admin 统一显示 "Tokens"（已全部改名）
- ℹ️ **内部实现仍保留部分 `credits` 标识**（`user_metadata.credits`、`credit_grants` 表、`/api/credits/*` 端点）—— `/api/tokens/*` 已作为 canonical 别名上线（旧 credits 路径保留向后兼容）。合并后余额 canonical 表 = `public.user_credits`。「Tokens 是对外名 / credits 是内部实现名」二者并存属设计，不强求全量 rename。

**Actor / Character（产品术语，2026-05-12 敲定）：**

| 术语 | 定义 | DB 存储 |
|---|---|---|
| **Actor** | 用户通过摄像头拍摄的**真人形象照片**，作为身份源 | `characters.identity_features.createdVia = 'upload'`（或 null） |
| **Character** | 基于某一 Actor，通过 AIgen 生成的**风格化角色**（不同 Style） | `characters.identity_features.createdVia = 'generated_concept'`，`source_character_id` 指向 Actor |

关系：
- 1 Actor → N Character（一对多，每 Style 一个 Character）
- Cast = 集合术语，指一组 Actors（影视惯用 collective noun，例如 Series 的 cast）
- Tier limits 计数：`actors` = upload 类，`charactersPerActor` = 该 Actor 下 generated_concept 数

⚠️ 历史代码命名：`characters` 表同时存 Actor + Character 两类，靠 identity_features.createdVia 区分。`source_character_id` 字段名 misleading（实际应叫 `source_actor_id`，待 rename）。前端 `selectedCharacterId` 变量可能指 Actor 或 Character。

### Tier / Token 数据存储现状（2026-05-12 同步）

**位置：`auth.users.raw_user_meta_data` JSONB**（Supabase 管理的 schema，不在 `public.users`）

```js
// 读取
const { credits, tier } = user.user_metadata || {};
// tier ∈ {'free', 'starter', 'creator', 'studio'}（'lite' 不是 tier — see Token Top-up）
// 默认 tier='free', credits=20 (welcome gift)

// 写入
await supabase.auth.updateUser({ data: { tier, credits } });
```

**没有 public 表存 tier / credits 字段**——即`subscription_plans` 表、`users.current_tier` 字段、`token_packages` 表都**未建**。Phase B schema 草案需要相应调整。

---

## 衍生作品 (Sequel / Branch / Recast)

Uvera 支持三种从已有作品派生新作品的方式。三者**视觉风格统一**（圆角胶囊 + glass material），但**语义不同**，分别对应三种创作意图。

### 定义

| 概念 (Noun) | 含义 | 时间线 | 角色 | 剧情 |
|---|---|---|---|---|
| **Sequel** | 续集 — 故事时间线向前推进 | **延续** (Episode 2, 3...) | 同 Actor | 续写 |
| **Branch** | 分支 — "如果..." 平行版本 | **分叉** (from a node) | 同 Actor | 不同走向 |
| **Recast** | 换角 — 同剧情换演员 | 同 | **不同 Actor** | 同 |

**关系图：**

```
        原片 (Original)
           │
   ┌───────┼───────────┐
   │       │           │
 Sequel  Branch     Recast
 (续集)  (分支)     (换角)
   ▼       ▼           ▼
 同 Actor 同 Actor   不同 Actor
 时间→    时间分叉    剧情同
```

### CTA (动词) vs Noun 用法

| 场景 | Sequel | Branch | Recast |
|---|---|---|---|
| **按钮 CTA**（用户动作） | "Continue this story" | "Branch this story" | "Recast this story" |
| **Badge / Metadata** | "Sequel of \<title\>" | "Branch of \<title\>" | "Recast of \<title\>" |
| **Filter / Tab** | "Sequels" | "Branches" | "Recasts" |
| **Tooltip / 说明** | "续集，时间向前" | "分支，平行剧情" | "换角，同剧情" |

CTA 用动词遵循 Apple HIG（按钮告诉用户「点了会做什么」），Noun 用于描述结果。

### UI 入口

| 位置 | 出现的 CTA |
|---|---|
| **StoryGeneratorPage 生成完成卡片** | Continue this story |
| **LightboxPlayer**（看自己/他人作品 finished 后） | Branch this story / Recast this story |
| **SparkMode** end-of-play（沉浸观看完） | Branch this story |

视觉：圆角 pill + glass material（`rgba(255,255,255,0.14) + backdrop-blur` 浅色版 / `rgba(255,255,255,0.20)` 强调版），iconography 用 `TreeStructure` (Branch) / `VideoCamera` (Recast) / 文字 only (Continue)。

### 数据库支持

**`recommended_content` 表字段**（migration `20260425_branch_recast_authorization.up.sql`）：

| 字段 | 类型 | 含义 |
|---|---|---|
| `branch_of_id` | uuid FK self | 该作品是 `branch_of_id` 的 Branch |
| `recast_of_id` | uuid FK self | 该作品是 `recast_of_id` 的 Recast |
| `allow_branch` | bool | 原作者允许他人 Branch（发布时勾选） |
| `allow_recast` | bool | 原作者允许他人 Recast |
| `branch_count` | int | 已被 Branch 次数（缓存计数）|
| `recast_count` | int | 已被 Recast 次数 |

**Sequel 单独走 client-side flow**（无 FK，无授权字段）：
- 在 `localStorage.uvera_story_draft` 存 `isContinuation: true` + `continuationTitle` + `referenceVideoUrl`
- 刷新进 Quick mode 自动填 `[Continuation] Previously on "<title>"...` transcript
- 不写 DB FK（因为只能续自己的，无需"授权"概念）
- 未来如要"被他人续"功能再加 `sequel_of_id` 字段

### 授权 model

| 衍生类型 | 谁能创建 | 原作者授权字段 |
|---|---|---|
| **Sequel** | 仅原作者本人 | 无（自己续自己，不需要授权） |
| **Branch** | 原作 `allow_branch=true` 时，任何用户可 Branch | `allow_branch` 在 publish 时勾选 |
| **Recast** | 原作 `allow_recast=true` 时，任何用户可 Recast | `allow_recast` 在 publish 时勾选 |

⚠️ **Recast 隐含约束**：如果原作的 Actor 是某个用户的私有 Actor（未授权他人使用），即使作品 `allow_recast=true`，他人 Recast 时也得用**自己的 Actor**（替换）。这是 Recast 的本质——用自己的脸演别人的剧。

### Tier gates

衍生作品**不区分 tier**，任何 tier 用户都可创建。但每次衍生本质上是一次新 video gen，**消耗 token 按 resolution 价格**（480p=4 / 720p=6 / 1080p=12，per费 commit `9b0ac4c`）。

| Tier | Sequel 上限 | Branch 上限 | Recast 上限 |
|---|---|---|---|
| FREE | 受 token 余额限 | 受 token 余额限 | 受 token 余额限 |
| STARTER+ | 同上 | 同上 | 同上 |

未来如有 tier-specific 限制（如"FREE 不能 Branch 他人作品"），在此表加 row。

### 代码状态命名审计（待 Phase B rename）

完整 rename refactor 计划见独立 handoff：[`docs/archive/asks/2026-05-13-naming-consolidation-refactor.md`](../archive/asks/2026-05-13-naming-consolidation-refactor.md)

涵盖三组 rename：
- **A. `credits` → `tokens`** — DB columns + table + auth metadata key + API endpoints + 271 处前端 identifier
- **B. `source_character_id` → `source_actor_id`** — JSONB inner key（指 root Actor，原名 misleading）
- **C. `isContinuation` → `isSequel`** — frontend state + localStorage key + transcript prefix

4 阶段零中断迁移：dual-write → 前端切换 → backfill → 删旧。等费 ack 5 个决策点后启动。

---

## 实现层

### Phase A（前端 hardcode，2026-05-12 Leon）

**Source of truth (frontend)**：`src/data/plans.js`

```js
// Subscription tiers — control feature gates (β config 2026-05-12)
export const PLAN_LIMITS = {
  free:    { actors: 1, charactersPerActor: 3,  resolution: '480p',  watermark: true,  series: false, flow: false },
  starter: { actors: 2, charactersPerActor: 5,  resolution: '720p',  watermark: false, series: false, flow: false },
  creator: { actors: 3, charactersPerActor: 8,  resolution: '1080p', watermark: false, series: true,  flow: false },
  studio:  { actors: 4, charactersPerActor: 12, resolution: '4K',    watermark: false, series: true,  flow: true  },
};

// Token top-ups — orthogonal to tiers (don't change feature gates)
export const TOKEN_TOPUPS = {
  lite: {
    priceUsdCents: 399,
    tokens: 100,
    sku: 'LITE',
    oneTimePerUser: false,  // TODO 2026-05-12: 等费确认是否限购一次
  },
};
```

**Enforce 点**（client-side，可绕过，等 B 阶段补 server）：
- Actor 创建：`count(actors) < PLAN_LIMITS[tier].actors`，否则显示锁定 slot + upgrade CTA
- Character 创建：`count(characters where source_actor=X) < PLAN_LIMITS[tier].charactersPerActor`
- 进入 Series mode：`PLAN_LIMITS[tier].series === true`
- 进入 Flow mode：`PLAN_LIMITS[tier].flow === true`
- 视频生成 resolution 选项：按 `PLAN_LIMITS[tier].resolution` cap
- 视频水印：`PLAN_LIMITS[tier].watermark`

**当前 tier 来源（A 阶段）**：
- 短期：默认 `currentTier = 'free'`；从 `credit_grants` 最新 grant 的 `tier` 字段读 latest subscription tier
- 长期（B 阶段）：从 `users.current_tier` 字段读

---

### Phase B（后端落地，2026-05-12 Leon 已获费授权直接执行）

**Schema 改动**：

1. `users` 加 `current_tier` 字段：
   ```sql
   ALTER TABLE public.users
     ADD COLUMN current_tier text NOT NULL DEFAULT 'free'
     CHECK (current_tier IN ('free', 'starter', 'creator', 'studio'));
   ```

2. 建 `subscription_plans` 表（4 tiers，不含 LITE）：
   ```sql
   CREATE TABLE public.subscription_plans (
     tier text PRIMARY KEY,  -- 'free' | 'starter' | 'creator' | 'studio'
     actor_limit int NOT NULL,
     characters_per_actor int NOT NULL,
     max_resolution text NOT NULL,
     watermark boolean NOT NULL,
     series_access boolean NOT NULL,
     flow_access boolean NOT NULL,
     monthly_tokens int,
     price_usd_cents int,
     active boolean DEFAULT true,
     updated_at timestamptz DEFAULT now()
   );
   ```

3. 建 `token_packages` 表（一次性 top-up SKU，独立于 tier）：
   ```sql
   CREATE TABLE public.token_packages (
     sku text PRIMARY KEY,  -- 'LITE' | future 'LITE_PLUS' ...
     name text NOT NULL,
     price_usd_cents int NOT NULL,
     tokens int NOT NULL,
     active boolean DEFAULT true,
     updated_at timestamptz DEFAULT now()
   );
   INSERT INTO public.token_packages VALUES
     ('LITE', 'Lite Top-up', 399, 100, true, now());
   ```

4. `users` 加 `token_balance` 字段（如尚不存在）：
   ```sql
   ALTER TABLE public.users
     ADD COLUMN IF NOT EXISTS token_balance int NOT NULL DEFAULT 0;
   ```

5. RLS policy 在 `characters` INSERT 时 enforce limits（同时区分 Actor `createdVia='upload'` 与 Character `createdVia='generated_concept'`）

6. API 返回 `getMe()` 时附带：
   ```json
   { "currentTier": "starter", "tokenBalance": 350, "limits": { ... } }
   ```

**Migration 数据（2026-05-12 决策）**：
- 已付费用户（`credit_grants.tier IN ('starter','creator','studio')`）→ 保留对应 tier，**不重置**
  - 当前已识别：`839413c4` = STARTER（来自 $25 Stripe 已落账）
- 其他用户 → `current_tier = 'free'`
- **Grandfathering 策略**：超 tier 限的 Actor / Character 数据**清理删除**（保留按 createdAt 最早的 N 条，删除其余），全员从合规起步。已付费 STARTER 用户 `839413c4` 当前无数据，无需清理。

---

## Change Log

| 日期 | 变动 | 决策人 |
|---|---|---|
| 2026-05-12 | 文档建立。术语 Actor / Character 敲定。5 tier 命名 + Char/Actor 推荐版 + 特权矩阵敲定。Token/价格待甲方。LITE 定位推测为"配置同 STARTER 一次性付费"。 | Leon |
| 2026-05-12 | **LITE 重新定位**：从"STARTER 体验版 tier"修正为"$3.99 / 100 tokens 一次性 top-up SKU"，与订阅 tier 解耦。Tier 缩减为 4 个：FREE / STARTER / CREATOR / STUDIO。LITE 移入新 [Token Top-up 产品](#token-top-up-产品) 章节。 | Leon |
| 2026-05-12 | **Char/Actor 收紧 β 档**：FREE 5→3 / STARTER 10→5 / CREATOR 20→8 / STUDIO 40→12（UI friendly，总数 ≤ 48 单页可展）。Migration 决策：保留已付费 tier，不重置；仅清理超限 Actor/Character 数据。 | Leon |
| 2026-05-12 | **同步费 backend 已实装**：LITE = $3.99 / 100 tokens 可重复购买（commit `4c237d4` 与 verbatim 描述一致）。Short video token cost 已定：480p=4 / 720p=6 / 1080p=12（commit `9b0ac4c`）。tier 实际存 `auth.users.user_metadata`，非 public 表字段。代码命名仍是 credits，待 rename token。 | Leon |
| 2026-05-13 | **衍生作品体系章节落地**：Sequel / Branch / Recast 三类语义 + CTA verb form + DB schema 映射 + 授权 model 全部文档化。CTA 按钮统一动词式 "X this story"。`isContinuation` → `isSequel` rename 列入 Phase B。 | Leon |
| 2026-05-13 | **综合 rename refactor handoff 落地**：[docs/archive/asks/2026-05-13-naming-consolidation-refactor.md](../archive/asks/2026-05-13-naming-consolidation-refactor.md) 整合 credits→tokens + source_character_id→source_actor_id + isContinuation→isSequel 三组 rename，4 阶段零中断迁移计划。等费 ack 启动 Phase 1。 | Leon |
| 2026-05-14 | **LITE 改阶梯价**：$3.99 / $5.99 / $7.99（1st / 2nd / 3rd+，每次 100 tokens），修正 flat $3.99 比订阅更便宜的倒挂。 | fei |
| 2026-05-22 | **「Character」概念删除**（fei）：Avatar 直出分镜图，无中间 Character 记录 / 配额；tier 表 Char/Actor 列作废。分镜图改 +3 tokens/张。 | fei |
| 2026-06-09 | **Tokens × Ucoin 合并上线**（决策 [2026-06-06](../decisions/2026-06-06-tokens-ucoin-merge.md)）：单一 Tokens 货币，**$1 = 20 Tokens**，余额并入 `user_credits`，短剧 8 tokens/集，充值 packs ÷5。详见本文顶部「现状更新」块。 | Leon + fei |

---

## 待办

- [x] **月 Token 配额已定**（2026-06-11 Leon）：FREE 无（每日 +6）/ STARTER 500 / CREATOR 1500 / STUDIO 5000，不受合并影响（见现状更新 ⑤）
- [x] **价格点已定**：Starter $25 / Creator $69 / Studio $189（见顶部现状更新 ⑤）；LITE 阶梯 $3.99/$5.99/$7.99
- [x] **生成消耗已定**：480p=4 / 720p=6 / 1080p=12 + 分镜图 3（见现状更新 ⑥）；短剧 8 tokens/集
- [x] **充值包已定**：6 档 packs（见现状更新 ②）
- [x] **4K**：未上线，STUDIO fallback 1080p（见现状更新 ④）
- [x] **Grandfathering 策略**（2026-05-12 决策）：保留已付费 tier、清理超限 Actor/Char 数据。预览见下。
- [ ] **执行清理 DELETE SQL**（待 Leon 确认）：β 收紧后会删除 4 Actors + 59 Characters，仅影响 FREE 用户测试数据
- [ ] Phase A 实现：`src/data/plans.js` + 前端 enforce + UI 升级提示
- [ ] Phase B 实现：schema migration（4 tier subscription_plans + token_packages + users.current_tier）+ RLS + API
