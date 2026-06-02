---
title: 已知问题 / Bug 临时记录
type: doc
status: active
owner: Claude
created: 2026-05-30
updated: 2026-05-31
tags: [bug, ops, openai, sentry, frontend]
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

---

## Sentry 前端 triage · 2026-05-31(首轮)

接入 Sentry 只读 API(org `ughf-technology-inc` / project `javascript-react`)后,拉近 14 天未解决 issue 25 条逐个核对当前 main 源码。**总量约 600 个事件,其中 ~95% 是噪音/陈旧构建,只有 2 条是真·当前 bug。**

### 分类

| 家族 | 事件量 | 性质 | 处理 |
|---|---|---|---|
| **Supabase Web Locks**(`Lock "...auth-token" was released` / `'steal'`)| ~222 | 库级噪音:多 tab / 页面隐藏时 token 锁竞争,auth 仍成功 | ✅ 已加入 `ignoreErrors` 静音 |
| **React removeChild/insertBefore NotFoundError** | ~194 | DOM reconciliation vs 外部篡改(浏览器翻译 / 插件 / QQ 浏览器内核),userCount=0 | ✅ 已静音(见下方 caveat)|
| **陈旧构建**(`ReferenceError: X is not defined` + chunk `MIME`/`module script failed`)| ~110 | 用户缓存了旧 bundle:`profileTab`/`PROFILE_TABS`/`slideCls`/`RECAST_ENABLED`/`ratioMenuRef` 等符号当前 main **已全部不存在**;chunk hash 404 → 返回 HTML | ✅ chunk 类静音(main.jsx 已自动重载);ReferenceError 类**不按消息静音**(怕挡未来真错)→ 靠 source map + release 归组,见「需费配合」|
| **真·当前 bug** | ~73 | 见 BUG-002 / BUG-003 | 🔴 待查 |

### 已落地降噪(`src/sentry.js` `ignoreErrors`,纯前端)

补齐了之前漏掉的变体:`Lock "...auth-token" was released`、`Importing a module script failed`、`is not a valid JavaScript MIME type`、removeChild/insertBefore 系列、`DataCloneError`。
> ⚠️ **removeChild/insertBefore 的 caveat**:这批按经验是浏览器翻译噪音才静音。若哪天某页面**肉眼可见地崩**(不只是 Sentry 吵),把对应 regex 临时去掉重新观察,排查真的 reconciliation 回归。

---

## BUG-002 · RangeError: Maximum call stack size exceeded(/discover/browse)

- **状态**:🟡 OPEN · 待下次带 source map 的部署后复现即可定位
- **影响**:近 14 天 **68 次**,Chrome Mobile iOS 等
- **现象**:`/discover/browse` 页爆栈(疑似某处无限递归 / 渲染循环)
- **进展**:source map 上传管线 2026-06-01 已跑通(release 1.2.0)。**下一次 `npm run deploy`(带 token 构建)后,该错若再现,Sentry 堆栈即为可读源码行号** → 届时 Claude 可直接定位递归点。

## BUG-003 · NotSupportedError: 媒体元素无可用源(/create/short)

- **状态**:✅ 2026-05-31 已修(`src/pages/StoryGeneratorPage.jsx`)
- **影响**:近 14 天 **5 次**,Chrome desktop
- **现象**:`/create/short` preview `<video>` 播完后点 Replay → `The element has no supported sources`
- **根因**:Replay 用 `document.querySelector('video')` 抓「页面第一个 video」,多 video 时抓错(无源)元素;`v.play()` promise 被拒后没 `.catch()` → 未捕获 rejection 上报 Sentry。
- **修法**:① preview video 加专属 `previewVideoRef`,Replay 改用 ref;② 仅 `v.currentSrc` 有效时 replay 且 `play()` 加 `.catch()`;③ video 加 `onError` 兜底。纯前端。

## BUG-004 · 个人主页媒体点击不能播放(SelfProfilePage / UserProfilePage)

- **状态**:✅ 2026-06-01 已修(`index.jsx`)
- **来源**:甲方反馈
- **现象**:用户个人主页(自己 / `/u/:userId`)瀑布流媒体点击后无任何反应,进不了播放页
- **根因**:两处 `onPlay={(item) => setLightboxItem(item)}` 接的是 round-102 已掏空的 `LightboxPlayer` stub(`return null`)→ 点了没播放器。与 round-106 搜索结果 bug 同源(同一个废弃 stub)。
- **修法**:两个主页 onPlay 统一改用 round-106 同款 —— series → `/series/:realId`(paywall 页),否则 `openImmerse(item.id)` 开 SparkMode 沉浸态。纯前端。
- **2026-06-01 全仓审计(同源 stub)** —— 排查所有 `setLightboxItem(<具体 item>)` 入口,又发现并修:
  - ✅ **SeriesTreeOverlay 节点点击**(`index.jsx` L1741):沉浸态点剧集树图标 → overlay → 点节点 → 原 `setLightboxItem` 死 stub。节点是 `recommended_content` 行,改 `setActiveSeriesTree(null) + openImmerse(node.id)`。**活的真 bug,已修。**
  - ✅ **主 MasonryGrid 非-discover 兜底**(`index.jsx` L1527):`else { setLightboxItem(item) }` 改 `openImmerse(item.id)`(防御性,防任何挂此 grid 的 section 点击不播)。
  - ✅ **GridPlayer + Lightbox(整套旧播放器模型)死代码 = 2026-06-02 已清理**。背景:GridPlayer(迷你浮窗)+ Lightbox(全屏)是 SparkMode 沉浸态之前的旧模型,「频道页」概念 2026-04-23 已下线;GridPlayer 唯一渲染点的条件早已把当前全部 8 个 section 排除(条件恒假),`LightboxPlayer.jsx` 自 round-102 起也只是 `return null` stub。本次纯前端清理:删 `src/components/GridPlayer.jsx` + `src/components/LightboxPlayer.jsx` 两个文件;删 `index.jsx` 内 `lightboxItem`/`gridPlayerItem` state、`switchToGridView`/`switchToLightboxView`、两个播放器渲染块、`NO_PLAYER_SECTIONS` 兜底 effect、各处 prev/next 计算;并清理 MasonryGrid/SelfProfilePage/UserProfilePage 里随之失效的 `onCardHover` 插桩。`openImmerse → /discover/s/:id → SparkMode` 仍是全站唯一播放路径,未受影响。`npm run build` 绿,无用户影响。

## BUG-005 · 瀑布流某 card 只有底色、无视频且点击不能播(CF Stream 424)

- **状态**:✅ 2026-06-02 已处理(坏视频已下架 + 前端兜底已加)
- **来源**:甲方反馈(2026-06-02)
- **现象**:Discover 瀑布流里某张 card 不显示视频/缩略图、只有底色,点击进沉浸态也无法播放。
- **定位**:出问题的是 feed 条目 **"Ashes on My Shoes"**
  - `recommended_content.id` = `22adb06c-67c3-46f7-bf8c-c8df0dc359af`
  - `video` = `https://iframe.cloudflarestream.com/f5e924b140f31a288bb6e4e538e76d4f`(CF Stream UID `f5e924b140f31a288bb6e4e538e76d4f`)
  - `published=true`,`createdAt` 2026-05-28
- **根因**:该 Stream 视频在 Cloudflare 侧**整个不可用** —— 缩略图 `…/thumbnails/thumbnail.jpg` 与 HLS manifest `…/manifest/video.m3u8` **均返回 424 Failed Dependency**。DB 行仍 `published=true` → 照常进 feed,但前端拿不到缩略图(只剩底色)也拿不到 manifest(点了播不了)。
- **状态判定(2026-06-02 实测)**:**编码失败 / error 态**(最可能),**不是"已删"也不是"还在处理"**。依据:① 424 ≠ 404 → UID 在 CF Stream 仍存在(已删会 404);② 创建于 2026-05-28(~5 天前),而 CF Stream 编码仅需几分钟 → 不可能还卡在 processing(早该超时转 error)。100% 权威态需查 CF Stream Dashboard(搜该 UID 看 `status.state` + `errorReasonCode`)或 Stream API,但证据已足够指向 error。
- **全 feed 扫描结果(2026-06-02)**:用浏览器 fetch 探活了**全部 437 个已发布 Stream 视频的 manifest**,**只有这 1 个 424,其余 436 个全部 200 正常 —— feed 里没有其它 Stream 孤儿。**(注:本机/沙箱 DNS 解析不了 `videodelivery.net`,curl 探活全 000;改用真实浏览器 fetch 才探通,CF Stream manifest 带 CORS 可读 status。)
- **(噪音排除)**:同时打印的 `beforeinstallpromptevent.preventDefault()`(PWA 安装横幅)、`cdn-cgi/rum ERR_CONNECTION_CLOSED`(CF RUM 监控 beacon)与本 bug **无关**,可忽略。
- **处理(两层,均已完成 2026-06-02)**:
  1. ✅ **数据层下架**:确认是编码失败(见"状态判定")。已 `UPDATE recommended_content SET published=false WHERE id='22adb06c…'`(**下架,可逆,未硬删数据**)→ 移出 feed。全 feed 已扫,仅此 1 条孤儿,无需批量清理。
  2. ✅ **前端兜底**(`MasonryGrid.jsx`):卡片封面/缩略图 `onError` → 记 `coverErrors[id]` → 占位层显示 **"视频不可用"**(FilmSlate 图标 + 文字),不再只剩神秘底色;video 元数据加载成功(`onLoadedMetadata`)时清掉该标记,避免"封面挂了但视频其实能播"的误判。今后再出现 Stream 424 孤儿,用户会看到明确不可用提示而非空白彩色块。

---

## 🏛 需费配合(基建 / 高危区,非前端能独立完成)

1. ✅ **~~上传 source map 到 Sentry + 修 `release` 版本号~~ — 2026-06-01 已完成**。`@sentry/vite-plugin` 接入 `vite.config.js`(仅当本地 `.env.sentry-build-plugin` 提供 `SENTRY_AUTH_TOKEN` 才启用,无 token 对 fei 部署零影响);release 改用 vite 注入的 `__APP_VERSION__`(= pkg version,不再 `unknown`);上传后 `.map` 从 dist 删除不公开,靠 debug-id 匹配。首次上传 52 文件 / release 1.2.0 验证通过。**注意:谁跑 `npm run deploy` 谁的机器就要有 `.env.sentry-build-plugin`,否则那一版新代码堆栈不可读**(给 fei 的放置步骤见下方协作说明)。
2. **SW / Cloudflare 缓存策略** — 陈旧构建那 ~110 个事件根因是部署后旧 bundle 仍被缓存命中。`public/sw.js`(每次部署 bump `CACHE_NAME`)+ CF `_headers` 是费/部署域。可评估更激进的 cache-bust 或版本提示重载。
