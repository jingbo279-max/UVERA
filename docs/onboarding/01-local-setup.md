---
title: 接管引导 01 — 本地环境搭建
type: doc
status: active
owner: Claude + Leon
created: 2026-06-11
updated: 2026-06-11
tags: [onboarding, setup, dev]
---

# 01 · 本地环境搭建

把项目从零跑在本机的最短路径。

## 前置依赖

| 依赖 | 版本 | 说明 |
|------|------|------|
| **Node.js** | **20.19+ 或 22 LTS** | Vite 7 要求 Node 20.19+ / 22.12+。建议装 22 LTS。用 `nvm` 管理多版本。 |
| **npm** | 随 Node | 项目用 npm（有 `package-lock.json`）。不要混用 yarn / pnpm。 |
| **git** | 任意近版 | clone + 多人协作。 |
| **wrangler** | 随 devDependencies | Cloudflare 部署工具，`npm install` 自动装好，无需全局装。 |
| **Supabase CLI**（可选） | 最新 | 只有要 push DB migration 才需要：`brew install supabase/tap/supabase`。 |

> 没有 `.nvmrc` / `engines` 强制版本。若构建报 Node 版本错，先升到 22 LTS。

## 步骤

```bash
# 1. clone（仓库地址向项目负责人索取，私有仓库）
git clone <repo-url> uvera && cd uvera

# 2. 安装依赖
npm install

# 3. 配置本地环境变量（见 02-services-access.md 拿到各 key）
cp .dev.vars.example .dev.vars
#    然后编辑 .dev.vars 填入真实值。.dev.vars 已 gitignored，永不进 git。

# 4. 起开发服务器（Vite，端口固定 5176）
npm run dev
#    打开 http://localhost:5176/
#    局域网设备（手机 / iPad 真机调试）：http://<本机IP>:5176/

# 5. 生产构建（验证能否编译）
npm run build
#    产物在 dist/。build 链 = copy-ffmpeg → sync-legal-docs → generate-version → vite build
```

## 端口约定（固定，勿改）

| 服务 | 端口 | 命令 |
|------|------|------|
| Dev Server | **5176** | `npm run dev`（`vite.config.js` 硬编码 `strictPort`，禁读 `process.env.PORT`） |
| Preview（本地跑 Worker） | **4173** | `npm run preview`（= build + `wrangler dev`，能在本地模拟 Worker 后端） |

> `npm run dev` 只起前端 Vite，后端 API 调的是**生产 Worker**（或本地 `wrangler dev`）。要本地连带后端一起跑，用 `npm run preview`。

## 常见问题

- **`npm run dev` 端口被占**：5176 是 strictPort，被占会直接报错。查 `lsof -iTCP:5176 -sTCP:LISTEN` 杀掉旧进程。
- **构建慢 / watcher 丢事件**：确保仓库在**本地磁盘**，不要放在云盘同步目录（Google Drive / iCloud）下，文件系统事件会丢。
- **API 请求 401 / CORS**：检查 `.dev.vars` 的 `SUPABASE_URL` / `SUPABASE_ANON_KEY` 是否填对。
