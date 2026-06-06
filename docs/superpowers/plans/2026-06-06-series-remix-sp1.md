# 剧集二创闭环 SP1（核心）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让用户从「可二创剧集展示页 / 剧集详情页」进入二创工作室，基于该剧**提前登记的素材**（角色设定图 / 场景图 / 世界观）创作二创视频并发布到站内。

**Architecture:** 新表 `creation_assets`（剧集二创素材库）+ `series.remix_enabled` 开关；Worker 端点做 CRUD + 展示页列表 + 开关；Admin 后台登记官方剧素材；新增 `/create/studio` 路由（无参=展示页，带 `?series=` = 4 步工作室）；工作室**生成复用现有服务**（`generateConceptDesign`/`generateCharacterBoard`/`generateVolcengineVideo`），发布存 `recommended_content`（`#二创` + `remix_series_id` 血缘）。

**Tech Stack:** Cloudflare Workers（`public/_worker.js`，单文件 if-链）+ Supabase（PostgREST + RLS）+ React/Vite SPA（`src/`，`index.jsx` 的 `activeSection↔URL` 机制）+ R2/CF Stream。

**关联 spec:** `docs/superpowers/specs/2026-06-06-series-remix-sp1-design.md`

**验证手段（本项目无测试框架）:** `node -c public/_worker.js`（worker 语法）、`npm run build`（前端编译，exit 0 即过；忽略 Sentry sourcemap 报错）、部署后 `curl` 冒烟、`wrangler deployments status` 确认激活版本、手动 UI 验证。

**部署纪律（CLAUDE.md）:** 每阶段末 `gh pr create`→`gh pr merge --squash`→切 main `git pull`→`npm run deploy`（+ 需要时 `supabase db push --linked`）。部署后必跑 `wrangler deployments status` 确认激活版本是本次（本仓库有并行部署互相覆盖的历史）。SW 改动需 bump `public/sw.js` 的 `CACHE_NAME`。

**本计划范围（SP1 核心闭环）:** 数据层 → Worker → 服务封装 → Admin 素材登记 → 展示页+详情页入口 → 二创工作室+站内发布。
**不在本计划（后续 plan）:** 创作时自动落库（source='auto'）、Owner 自助（MySeriesPage）—— 见末尾「后续计划」。

---

## 文件结构

| 文件 | 职责 | 新建/改 |
|---|---|---|
| `supabase/migrations/20260607000001_creation_assets.sql` | `creation_assets` 表 + `series.remix_enabled` + RLS | 新建 |
| `migrations/20260607_creation_assets.up.sql` | 归档副本 | 新建 |
| `public/_worker.js` | 5 个二创端点 + `VALID_GENERATION_TYPES` 无需改 | 改 |
| `src/api/remixService.js` | 封装二创素材/展示/开关端点 | 新建 |
| `src/pages/StudioPage.jsx` | `/create/studio`：无参=展示页；带参=4 步工作室 | 新建 |
| `src/main.jsx` | 注册 `/create/studio` 路由 | 改 |
| `index.jsx` | `SECTION_PATHS` + `pathToSection` 加 `studio` | 改 |
| `src/pages/SeriesDetailPage.jsx` | 操作栏「✦ 二创」按钮 | 改 |
| `src/pages/admin/AdminDashboard.jsx` | 「剧集二创素材」登记面板 | 改 |
| `public/sw.js` | 部署时 bump CACHE_NAME | 改 |

> **工作室架构决策（解 spec 里标的 writing-plans 决策点）:** `StudioPage` 是独立新组件（独立路由/壳/步骤条/选素材步），但**生成步直接调用现有服务**（`src/api/neoaiService.js` 的 `generateConceptDesign`/`generateCharacterBoard`/`generateVolcengineVideo`/`pollVolcengineVideoStatus`/`uploadUrlToCloudflareStream`），不重建 Seedance 集成、不改 `StoryGeneratorPage`。多场景图注入走 **Free Mode 多图通道**（`generateVolcengineVideo` 的 `imageUrls[]`，最多 4 张，与我们已上线的多参考图一致），主角设定图作首图/角色锚点。

---

## 阶段 1 — 数据层

### Task 1: `creation_assets` 表 + `series.remix_enabled`（两份 migration）

**Files:**
- Create: `supabase/migrations/20260607000001_creation_assets.sql`
- Create: `migrations/20260607_creation_assets.up.sql`

- [ ] **Step 1: 写 migration（两份内容相同）**

```sql
-- 20260607000001_creation_assets.sql
-- §SP1 fei 2026-06-06 — 剧集二创素材库 + 二创开关。
BEGIN;

CREATE TABLE IF NOT EXISTS public.creation_assets (
  id           uuid primary key default gen_random_uuid(),
  series_id    uuid not null references public.series(id) on delete cascade,
  asset_type   text not null check (asset_type in ('character','scene','worldview_doc')),
  title        text,
  preview_url  text,
  content_text text,
  ref_id       uuid,
  source       text not null default 'admin' check (source in ('auto','admin','owner')),
  status       text not null default 'active' check (status in ('active','retired')),
  metadata     jsonb not null default '{}',
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS idx_creation_assets_series ON public.creation_assets(series_id, asset_type, status);

ALTER TABLE public.series ADD COLUMN IF NOT EXISTS remix_enabled boolean not null default false;

ALTER TABLE public.creation_assets ENABLE ROW LEVEL SECURITY;

-- 公开读:active 且其 series 已 remix_enabled(二创消费/展示页需读)
DROP POLICY IF EXISTS creation_assets_public_read ON public.creation_assets;
CREATE POLICY creation_assets_public_read ON public.creation_assets
  FOR SELECT USING (
    status = 'active'
    AND EXISTS (SELECT 1 FROM public.series s WHERE s.id = series_id AND s.remix_enabled = true)
  );

-- Owner 读写自己剧的素材
DROP POLICY IF EXISTS creation_assets_owner_all ON public.creation_assets;
CREATE POLICY creation_assets_owner_all ON public.creation_assets
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.series s WHERE s.id = series_id AND s.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.series s WHERE s.id = series_id AND s.user_id = auth.uid())
  );

-- 注:admin 走 Worker service_role(绕 RLS);本表不单独建 admin policy。

COMMIT;
```
`migrations/20260607_creation_assets.up.sql` 内容相同（去掉首行文件名注释即可）。

- [ ] **Step 2: 本地校验 SQL 可读**

Run: `head -40 supabase/migrations/20260607000001_creation_assets.sql`
Expected: 完整 SQL，无截断。

- [ ] **Step 3: 推到生产 Supabase**

Run: `supabase migration list --linked`（确认只有这条 `20260607000001` 待推，无其他分支遗留）
Run: `supabase db push --linked`
Expected: `Applying migration 20260607000001_creation_assets.sql... Finished supabase db push.`

- [ ] **Step 4: 验证表存在**

Run: `supabase migration list --linked | tail -3`
Expected: `20260607000001` Local 与 Remote 都有。

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260607000001_creation_assets.sql migrations/20260607_creation_assets.up.sql
git commit -m "feat(remix): creation_assets 表 + series.remix_enabled(SP1 数据层)"
```

---

## 阶段 2 — Worker 端点

> 全部加在 `public/_worker.js` 的 if-链里（参考现有 `/api/creation/...` 风格不存在，仿 `/api/admin/system-settings` 的鉴权 + `requireUser`）。`supabaseUrl`/`SERVICE_ROLE_KEY` 取法见现有端点（如 5813 行）。

### Task 2: `GET /api/remix/series` — 展示页列表

**Files:** Modify: `public/_worker.js`（加在某个 `if (url.pathname === ...)` 后，建议紧邻其他 GET 列表端点）

- [ ] **Step 1: 加端点**

```js
// §SP1 fei — 可二创剧集展示页:列出 remix_enabled 的剧集(公开)
if (url.pathname === '/api/remix/series' && request.method === 'GET') {
  const corsHeaders = { 'Access-Control-Allow-Origin': '*' };
  try {
    const supabaseUrl = env.SUPABASE_URL || 'https://wjhdsodlxekvhpahascs.supabase.co';
    const r = await fetch(
      `${supabaseUrl}/rest/v1/series?select=id,title,cover_url,description&remix_enabled=eq.true&status=eq.published&order=updated_at.desc&limit=60`,
      { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } }
    );
    const rows = r.ok ? await r.json() : [];
    // 附 active 素材数(单查聚合,best-effort)
    const ids = rows.map(s => s.id);
    let counts = {};
    if (ids.length) {
      const cr = await fetch(
        `${supabaseUrl}/rest/v1/creation_assets?select=series_id&status=eq.active&series_id=in.(${ids.join(',')})`,
        { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } }
      );
      if (cr.ok) for (const a of await cr.json()) counts[a.series_id] = (counts[a.series_id] || 0) + 1;
    }
    const out = rows.map(s => ({ ...s, asset_count: counts[s.id] || 0 }));
    return new Response(JSON.stringify({ success: true, series: out }), { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, errMessage: err.message }), { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  }
}
```

- [ ] **Step 2: 语法检查**

Run: `node -c public/_worker.js`
Expected: 无输出（通过）。

- [ ] **Step 3: Commit**

```bash
git add public/_worker.js
git commit -m "feat(remix): GET /api/remix/series 展示页列表端点"
```

### Task 3: `GET /api/creation/assets?series_id=` — 读素材

**Files:** Modify: `public/_worker.js`

- [ ] **Step 1: 加端点**

```js
// §SP1 fei — 读某剧二创素材(工作室 + 管理共用)。公开只回 active+remix_enabled;owner/admin 回全部
if (url.pathname === '/api/creation/assets' && request.method === 'GET') {
  const corsHeaders = { 'Access-Control-Allow-Origin': '*' };
  try {
    const seriesId = url.searchParams.get('series_id');
    if (!seriesId) throw new Error('series_id required');
    const supabaseUrl = env.SUPABASE_URL || 'https://wjhdsodlxekvhpahascs.supabase.co';
    // 判定调用方是否 owner/admin → 决定是否回 retired
    let privileged = false;
    const auth = request.headers.get('Authorization');
    if (auth) {
      const ur = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { 'Authorization': auth, 'apikey': env.SUPABASE_ANON_KEY || '' } });
      if (ur.ok) {
        const u = await ur.json();
        if (u?.user_metadata?.is_admin === true) privileged = true;
        else {
          const sr = await fetch(`${supabaseUrl}/rest/v1/series?select=user_id&id=eq.${seriesId}`, { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } });
          const srow = sr.ok ? (await sr.json())[0] : null;
          if (srow && srow.user_id === u.id) privileged = true;
        }
      }
    }
    const statusFilter = privileged ? '' : '&status=eq.active';
    const r = await fetch(
      `${supabaseUrl}/rest/v1/creation_assets?select=*&series_id=eq.${seriesId}${statusFilter}&order=asset_type.asc,created_at.asc`,
      { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } }
    );
    const assets = r.ok ? await r.json() : [];
    return new Response(JSON.stringify({ success: true, assets }), { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, errMessage: err.message }), { status: 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  }
}
```

- [ ] **Step 2: 语法检查** — `node -c public/_worker.js` → 通过。
- [ ] **Step 3: Commit** — `git commit -am "feat(remix): GET /api/creation/assets 读素材"`

### Task 4: `POST /api/creation/assets` + `PATCH /api/creation/assets/:id` — 写/改素材

**Files:** Modify: `public/_worker.js`

- [ ] **Step 1: 加写端点（owner 或 admin）**

```js
// §SP1 fei — 登记/改一条二创素材。鉴权:series owner 或 admin
if (url.pathname === '/api/creation/assets' && request.method === 'POST') {
  const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST,OPTIONS' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  try {
    const caller = await requireUser(request, env);
    const body = await request.json();
    const { series_id, asset_type, title, preview_url, content_text, ref_id, source } = body;
    if (!series_id || !['character','scene','worldview_doc'].includes(asset_type)) throw new Error('series_id + valid asset_type required');
    const supabaseUrl = env.SUPABASE_URL || 'https://wjhdsodlxekvhpahascs.supabase.co';
    // 校验 owner/admin
    const isAdmin = caller.user_metadata?.is_admin === true || (await isCallerAdmin(caller, env));
    if (!isAdmin) {
      const sr = await fetch(`${supabaseUrl}/rest/v1/series?select=user_id&id=eq.${series_id}`, { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } });
      const srow = sr.ok ? (await sr.json())[0] : null;
      if (!srow || srow.user_id !== caller.id) { const e = new Error('Not series owner'); e.httpStatus = 403; throw e; }
    }
    const row = { series_id, asset_type, title: title || null, preview_url: preview_url || null, content_text: content_text || null, ref_id: ref_id || null, source: source || (isAdmin ? 'admin' : 'owner'), created_by: caller.id };
    const r = await fetch(`${supabaseUrl}/rest/v1/creation_assets`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json', 'Prefer': 'return=representation' },
      body: JSON.stringify(row),
    });
    if (!r.ok) throw new Error('insert failed: ' + (await r.text()).slice(0, 200));
    return new Response(JSON.stringify({ success: true, asset: (await r.json())[0] }), { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, errMessage: err.message }), { status: err.httpStatus || 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  }
}
```

- [ ] **Step 2: 加 `isCallerAdmin` 小工具**（若 `requireUser` 返回的 caller 不含 is_admin，则查 auth）。放在文件顶部工具区（如 `creditSpend` 附近）：

```js
// §SP1 — 判定 caller 是否 admin(user_metadata.is_admin)
async function isCallerAdmin(caller, env) {
  try { return caller?.user_metadata?.is_admin === true; } catch { return false; }
}
```
> 注:若 `requireUser` 已返回完整 user(含 user_metadata),`isCallerAdmin` 直接读即可;否则改为用 caller 的 token 调 `/auth/v1/user`。实现 Task 时先 `grep -n "async function requireUser" public/_worker.js` 确认其返回结构,据此调整。

- [ ] **Step 3: 加 PATCH（改 title/status，retire 用）**

```js
if (url.pathname.startsWith('/api/creation/assets/') && request.method === 'PATCH') {
  const corsHeaders = { 'Access-Control-Allow-Origin': '*' };
  try {
    const caller = await requireUser(request, env);
    const id = url.pathname.replace('/api/creation/assets/', '');
    const body = await request.json();
    const supabaseUrl = env.SUPABASE_URL || 'https://wjhdsodlxekvhpahascs.supabase.co';
    // 取该素材的 series owner 校验(admin 直过)
    const isAdmin = await isCallerAdmin(caller, env);
    if (!isAdmin) {
      const ar = await fetch(`${supabaseUrl}/rest/v1/creation_assets?select=series_id&id=eq.${id}`, { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } });
      const arow = ar.ok ? (await ar.json())[0] : null;
      if (arow) {
        const sr = await fetch(`${supabaseUrl}/rest/v1/series?select=user_id&id=eq.${arow.series_id}`, { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } });
        const srow = sr.ok ? (await sr.json())[0] : null;
        if (!srow || srow.user_id !== caller.id) { const e = new Error('Not owner'); e.httpStatus = 403; throw e; }
      }
    }
    const patch = {};
    if (typeof body.title === 'string') patch.title = body.title;
    if (['active','retired'].includes(body.status)) patch.status = body.status;
    if (typeof body.content_text === 'string') patch.content_text = body.content_text;
    patch.updated_at = new Date().toISOString();
    const r = await fetch(`${supabaseUrl}/rest/v1/creation_assets?id=eq.${id}`, {
      method: 'PATCH', headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
      body: JSON.stringify(patch),
    });
    if (!r.ok) throw new Error('patch failed');
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, errMessage: err.message }), { status: err.httpStatus || 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  }
}
```

- [ ] **Step 4: 语法检查** — `node -c public/_worker.js` → 通过。
- [ ] **Step 5: Commit** — `git commit -am "feat(remix): creation_assets 写/改端点(owner/admin)"`

### Task 5: `POST /api/series/:id/remix-toggle` — 开关

**Files:** Modify: `public/_worker.js`

- [ ] **Step 1: 加端点**

```js
// §SP1 fei — 开关剧集二创(owner 或 admin)
if (url.pathname.startsWith('/api/series/') && url.pathname.endsWith('/remix-toggle') && request.method === 'POST') {
  const corsHeaders = { 'Access-Control-Allow-Origin': '*' };
  try {
    const caller = await requireUser(request, env);
    const seriesId = url.pathname.replace('/api/series/', '').replace('/remix-toggle', '');
    const { enabled } = await request.json();
    const supabaseUrl = env.SUPABASE_URL || 'https://wjhdsodlxekvhpahascs.supabase.co';
    const isAdmin = await isCallerAdmin(caller, env);
    if (!isAdmin) {
      const sr = await fetch(`${supabaseUrl}/rest/v1/series?select=user_id&id=eq.${seriesId}`, { headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY } });
      const srow = sr.ok ? (await sr.json())[0] : null;
      if (!srow || srow.user_id !== caller.id) { const e = new Error('Not owner'); e.httpStatus = 403; throw e; }
    }
    const r = await fetch(`${supabaseUrl}/rest/v1/series?id=eq.${seriesId}`, {
      method: 'PATCH', headers: { 'Authorization': `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'apikey': env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json', 'Prefer': 'return=minimal' },
      body: JSON.stringify({ remix_enabled: !!enabled, updated_at: new Date().toISOString() }),
    });
    if (!r.ok) throw new Error('toggle failed');
    return new Response(JSON.stringify({ success: true, remix_enabled: !!enabled }), { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  } catch (err) {
    return new Response(JSON.stringify({ success: false, errMessage: err.message }), { status: err.httpStatus || 500, headers: { 'Content-Type': 'application/json', ...corsHeaders } });
  }
}
```

- [ ] **Step 2: 语法检查 + 部署阶段 1-2**

Run: `node -c public/_worker.js`
然后走部署纪律(PR→merge→deploy)。部署后冒烟:
Run: `curl -s -o /dev/null -w "%{http_code}\n" "https://uvera.ai/api/remix/series"` → 期望 200。
Run: `curl -s -X POST -o /dev/null -w "%{http_code}\n" https://uvera.ai/api/series/test/remix-toggle -H "Content-Type: application/json" -d '{}'` → 期望 401(requireUser 挡)。

- [ ] **Step 3: Commit** — `git commit -am "feat(remix): remix-toggle 开关端点"`

---

## 阶段 3 — 前端服务封装

### Task 6: `src/api/remixService.js`

**Files:** Create: `src/api/remixService.js`

- [ ] **Step 1: 写服务（仿 neoaiService 的 authedHeaders 模式）**

```js
import { supabase } from './supabaseClient';

const authedHeaders = async (extra = {}) => {
  const headers = { ...extra };
  try { const { data: { session } } = await supabase.auth.getSession(); if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`; } catch {}
  return headers;
};

export const listRemixSeries = async () => {
  const res = await fetch('/api/remix/series');
  const d = await res.json().catch(() => ({}));
  return d.success ? d.series : [];
};

export const listCreationAssets = async (seriesId) => {
  const res = await fetch(`/api/creation/assets?series_id=${encodeURIComponent(seriesId)}`, { headers: await authedHeaders() });
  const d = await res.json().catch(() => ({}));
  return d.success ? d.assets : [];
};

export const upsertCreationAsset = async (payload) => {
  const res = await fetch('/api/creation/assets', { method: 'POST', headers: await authedHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(payload) });
  const d = await res.json().catch(() => ({}));
  if (!d.success) throw new Error(d.errMessage || 'save failed');
  return d.asset;
};

export const patchCreationAsset = async (id, patch) => {
  const res = await fetch(`/api/creation/assets/${id}`, { method: 'PATCH', headers: await authedHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(patch) });
  const d = await res.json().catch(() => ({}));
  if (!d.success) throw new Error(d.errMessage || 'patch failed');
  return true;
};

export const toggleRemix = async (seriesId, enabled) => {
  const res = await fetch(`/api/series/${seriesId}/remix-toggle`, { method: 'POST', headers: await authedHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ enabled }) });
  const d = await res.json().catch(() => ({}));
  if (!d.success) throw new Error(d.errMessage || 'toggle failed');
  return d.remix_enabled;
};
```

- [ ] **Step 2: build** — `npm run build` → exit 0。
- [ ] **Step 3: Commit** — `git add src/api/remixService.js && git commit -m "feat(remix): remixService 前端封装"`

---

## 阶段 4 — Admin 素材登记面板

### Task 7: AdminDashboard「剧集二创素材」面板

**Files:** Modify: `src/pages/admin/AdminDashboard.jsx`

- [ ] **Step 1: 定位挂载点**

Run: `grep -nE "剧集管理|series|tab|TAB|setActiveTab" src/pages/admin/AdminDashboard.jsx | head`
找到 tab 注册处,新增一个 tab key `remix-assets`「剧集二创素材」。

- [ ] **Step 2: 写面板组件（同文件内或新组件）**

实现要点（用现有 admin 暗色风格 + `remixService`）：
- 顶部:剧集选择器(下拉/搜索,选一部官方剧)+ `remix_enabled` 开关(调 `toggleRemix`)。
- 三个 sub-tab:角色设定图 / 场景图 / 世界观文案。
  - **角色设定图**:列该剧 cast(`supabase.from('characters').in('id', series.cast_ids)`)→ 每个角色 [生成设定图](调现有 `/api/generate-character-board` 后 `upsertCreationAsset({asset_type:'character', preview_url, ref_id:charId})`)/[上传](走现有 R2 上传 `uploadToSecureOSS` → upsert)。展示已登记的(`listCreationAssets` filter character)+ 来源标 + [停用](`patchCreationAsset(id,{status:'retired'})`)。
  - **场景图**:[上传/生成] → `upsertCreationAsset({asset_type:'scene', preview_url})`;网格展示 + 停用。
  - **世界观**:`<textarea>` 预填 `series.description`,[保存] → `upsertCreationAsset({asset_type:'worldview_doc', content_text})`(或 patch 已有那条)。

核心交互代码骨架:

```jsx
const [remixSeriesId, setRemixSeriesId] = React.useState('');
const [assets, setAssets] = React.useState([]);
const reload = async () => setAssets(await listCreationAssets(remixSeriesId));
React.useEffect(() => { if (remixSeriesId) reload(); }, [remixSeriesId]);
const addScene = async (url) => { await upsertCreationAsset({ series_id: remixSeriesId, asset_type: 'scene', preview_url: url }); reload(); };
const retire = async (id) => { await patchCreationAsset(id, { status: 'retired' }); reload(); };
// 角色设定图生成:复用 generateCharacterBoard(import from neoaiService),拿 imageUrl 后 upsert character
```

- [ ] **Step 3: build** — `npm run build` → exit 0。
- [ ] **Step 4: 部署阶段 1-4 + 手动验证**

部署后:Admin → 「剧集二创素材」→ 选官方剧 → 生成/上传设定图+场景图、存世界观、开 `remix_enabled` → 刷新仍在。
Run（验数据）: `curl -s "https://uvera.ai/api/creation/assets?series_id=<官方剧id>" | head -c 300` → 期望 `success:true` 且 assets 有行。

- [ ] **Step 5: Commit** — `git commit -am "feat(remix): Admin 剧集二创素材登记面板"`

---

## 阶段 5 — 展示页 + 详情页入口 + 路由

### Task 8: 注册 `/create/studio` 路由（SPA section）

**Files:** Modify: `src/main.jsx`、`index.jsx`

- [ ] **Step 1: main.jsx 加 Route**

`src/main.jsx` 在 `/create/*` 那组后加:
```jsx
<Route path="/create/studio" element={<IndexPage />} />
```

- [ ] **Step 2: index.jsx 的 section 机制识别 studio**

Run: `grep -nE "SECTION_PATHS|pathToSection|create/short" index.jsx | head`
在 `SECTION_PATHS` 加 `studio: '/create/studio'`;确认 `pathToSection` 能把 `/create/studio` → `'studio'`(它按 path 第一段匹配,studio 是 `/create/studio` 第二段 → 需在 create 分支里处理,或单独 section)。**实现时按现有 create 子路由(short/series/flow)的写法照搬一个 studio 分支。**

- [ ] **Step 3: IndexPage 渲染 StudioPage**

在 IndexPage 的 section 渲染处(`activeSection === 'create'` 等附近)加:`activeSection === 'studio'` → 渲染 `<StudioPage />`(下一 Task 创建,先占位 `lazy`)。

- [ ] **Step 4: build** — `npm run build` → exit 0(StudioPage 先建空壳避免 import 报错,见 Task 9)。
- [ ] **Step 5: Commit** — `git commit -am "feat(remix): 注册 /create/studio 路由"`

### Task 9: StudioPage — 展示页（无 series 参数）

**Files:** Create: `src/pages/StudioPage.jsx`

- [ ] **Step 1: 写展示页（读 URL series 参数决定展示页 vs 工作室）**

```jsx
import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { listRemixSeries } from '../api/remixService';

export default function StudioPage() {
  const [params] = useSearchParams();
  const seriesId = params.get('series');
  if (seriesId) return <StudioWorkshop seriesId={seriesId} />;   // Task 11
  return <RemixShowcase />;
}

function RemixShowcase() {
  const navigate = useNavigate();
  const [series, setSeries] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { listRemixSeries().then(s => { setSeries(s); setLoading(false); }); }, []);
  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h2 className="text-2xl font-medium text-label mb-1">✦ 二创工作室 · 选一部剧开始</h2>
      <p className="text-sm text-label-secondary mb-6">只显示已开放二创的剧集</p>
      {loading ? <p className="text-label-tertiary">加载中…</p> : series.length === 0 ? (
        <p className="text-label-tertiary">暂无可二创的剧集。</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {series.map(s => (
            <button key={s.id} onClick={() => navigate(`/create/studio?series=${s.id}`)}
              className="text-left rounded-xl overflow-hidden border border-background-tertiary bg-white dark:bg-background-secondary hover:border-accent transition group">
              <div className="aspect-[2/3] bg-background-tertiary overflow-hidden">
                {s.cover_url && <img src={s.cover_url} className="w-full h-full object-cover group-hover:scale-105 transition" />}
              </div>
              <div className="p-2.5">
                <div className="text-sm text-label truncate">{s.title}</div>
                <div className="text-[11px] text-label-tertiary mt-0.5">{s.asset_count} 个可用素材</div>
                <div className="mt-2 text-center text-xs py-1.5 rounded-lg bg-accent text-white">✦ 二创</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StudioWorkshop({ seriesId }) {  // Task 11 完善
  return <div className="p-8 text-label-tertiary">工作室加载中…（series {seriesId}）</div>;
}
```

- [ ] **Step 2: build** — `npm run build` → exit 0。
- [ ] **Step 3: 部署阶段 1-5 + 验证**

部署后访问 `https://uvera.ai/create/studio`(登录态)→ 看到展示页,列出已 `remix_enabled` 的官方剧(需 Task 7 已登记+开开关)。

- [ ] **Step 4: Commit** — `git commit -am "feat(remix): StudioPage 展示页(/create/studio)"`

### Task 10: SeriesDetailPage「✦ 二创」按钮

**Files:** Modify: `src/pages/SeriesDetailPage.jsx`（操作栏 391-413）

- [ ] **Step 1: 加按钮**

```jsx
// 在操作栏(currentUser/series 在 scope 处),series.remix_enabled 时:
{series?.remix_enabled && (
  <button onClick={() => navigate(`/create/studio?series=${id}`)}
    className="px-3 py-1.5 rounded-lg text-sm font-medium text-white"
    style={{ background: 'linear-gradient(90deg,#6c8cff,#c084fc)' }}>
    ✦ 二创
  </button>
)}
```
（`navigate` 来自 `useNavigate`；若未引入则加 import。）

- [ ] **Step 2: build** — `npm run build` → exit 0。
- [ ] **Step 3: 部署 + 验证** — 打开一部 `remix_enabled` 官方剧详情页 → 出现「✦ 二创」→ 点击进 `/create/studio?series=id`。
- [ ] **Step 4: Commit** — `git commit -am "feat(remix): 剧集详情页二创按钮"`

---

## 阶段 6 — 二创工作室（4 步，复用生成管线）

### Task 11: StudioWorkshop — 选素材 → 生成 → 预览 → 发布

**Files:** Modify: `src/pages/StudioPage.jsx`（完善 `StudioWorkshop`）

- [ ] **Step 1: Step 1「选素材」UI**

```jsx
import { listCreationAssets } from '../api/remixService';
// 在 StudioWorkshop:
const [assets, setAssets] = useState([]);
const [step, setStep] = useState(1);
const [protagonist, setProtagonist] = useState(null);   // character asset
const [sceneRefs, setSceneRefs] = useState([]);          // scene asset urls(≤4)
const [idea, setIdea] = useState('');
useEffect(() => { listCreationAssets(seriesId).then(a => {
  setAssets(a);
  const wv = a.find(x => x.asset_type === 'worldview_doc');
  setIdea(wv ? `世界观:${wv.content_text}\n\n（在此基础上写你的二创点子…）` : '');
}); }, [seriesId]);
const characters = assets.filter(a => a.asset_type === 'character');
const scenes = assets.filter(a => a.asset_type === 'scene');
// 渲染:步骤条 + 角色单选(setProtagonist)+ 场景多选(toggle into sceneRefs,≤4)+ idea textarea + [下一步:生成]
```

- [ ] **Step 2: Step 2「生成」复用现有服务**

```jsx
import { generateCharacterBoard, generateConceptDesign, generateVolcengineVideo, pollVolcengineVideoStatus, uploadUrlToCloudflareStream } from '../api/neoaiService';
// 生成流程(复用,与 StoryGeneratorPage 同):
// 1) 角色锚定:用 protagonist.preview_url 作 characterBoardUrl(已是设定图,无需重生成)
// 2) storyboard: generateConceptDesign({ summary: idea, sourceImageUrl: protagonist.preview_url, referenceImageUrl: protagonist.preview_url })
// 3) 视频: generateVolcengineVideo({ prompt: idea, imageUrls: [protagonist.preview_url, ...sceneRefs].slice(0,4), duration, ratio, resolution, model })
//    → pollVolcengineVideoStatus 轮询 → uploadUrlToCloudflareStream 永久化
// 复用 StoryGeneratorPage 的轮询/错误/退款提示模式(t('videoFailTitle') 等)
const [genStatus, setGenStatus] = useState('idle');
const handleGenerate = async () => {
  setGenStatus('running'); setStep(2);
  try {
    const taskId = await generateVolcengineVideo({ prompt: idea, imageUrls: [protagonist.preview_url, ...sceneRefs].filter(Boolean).slice(0,4), duration: 5, ratio: '16:9', resolution: '720p', model: /* 现有默认 model id */ 'ep-20260507183959-d7mr2' });
    let url = null;
    for (;;) { await new Promise(r => setTimeout(r, 6000)); const st = await pollVolcengineVideoStatus(taskId); if (st.status === 'succeeded') { url = st.videoUrl; break; } if (['failed','cancelled','timeout'].includes(st.status)) throw new Error(st.errorMessage || st.status); }
    const permanent = await uploadUrlToCloudflareStream(url, { taskId });
    setPreviewUrl(permanent); setStep(3); setGenStatus('done');
  } catch (e) { setGenStatus('error'); alert('二创生成失败:' + e.message + '(失败已自动退款)'); }
};
```
> 注:`duration/ratio/resolution/model` 先用合理默认,或加一行选择器(可选)。退款由现有 video/status 异步逻辑兜底(我们已做)。

- [ ] **Step 3: Step 3「预览」+ Step 4「发布」**

```jsx
const [previewUrl, setPreviewUrl] = useState(null);
// 预览:<video src={previewUrl} controls> 或复用 UnifiedVideoPlayer
const handlePublish = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  await supabase.from('recommended_content').insert([{
    artist: session.user.id,
    title: `二创 · ${idea.slice(0, 30)}`,
    video: previewUrl,
    cover: null,
    media_kind: 'Video',
    published: false,
    tags: ['#二创', `#RemixSeries:${seriesId}`],
  }]);
  setStep(4);
  alert('已发布到我的 Works');
};
```
> 血缘:tag `#RemixSeries:<seriesId>` 记来源剧(SP3 归因用)。完整 ugc_creations 留 SP3。

- [ ] **Step 4: build** — `npm run build` → exit 0。
- [ ] **Step 5: 部署 + 端到端手动验证（核心验收）**

部署后:官方剧详情页 → ✦二创 → 选主角设定图 + 场景 + 改 idea → 生成 → 预览 → 发布 → 去 Library/Works 看到带 `#二创` 的成片;角色还原原剧。

- [ ] **Step 6: Commit** — `git commit -am "feat(remix): 二创工作室 4 步(复用生成管线)+ 站内发布"`

---

## 自检结果（spec 覆盖）

- 数据(creation_assets + remix_enabled)→ Task 1 ✓
- 读/写/改素材 + 展示列表 + 开关 端点 → Task 2-5 ✓
- 服务封装 → Task 6 ✓
- Admin 登记(三类型)→ Task 7 ✓
- 展示页 → Task 9 ✓;详情页入口 → Task 10 ✓;路由 → Task 8 ✓
- 工作室 4 步(复用生成)+ 站内发布(#二创 血缘)→ Task 11 ✓
- 多场景注入:走 `generateVolcengineVideo` 的 `imageUrls[]`(已上线多图能力)✓
- 灰度(仅官方剧)= 靠 remix_enabled 只在官方剧开 ✓

## 后续计划（不在本计划，另起 plan）
- **SP1-enhance**:创作时自动落库(source='auto',剧集编排保存钩子)+ Owner 自助(MySeriesPage 素材管理 + 开关)。
- **SP3**:分发短链 `/r/:slug` + 引流归因;完整 `ugc_creations`(短链/付费)。
- **SP4**:`ugc_settlements` 结算 + creator/admin 视图 + 分成。
