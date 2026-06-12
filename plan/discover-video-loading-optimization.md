# Discover 视频加载慢优化方案

updated: 2026-06-12
owner: Codex
status: draft

## 背景

用户反馈 `https://uvera.ai/discover` 与 Discover 沉浸播放页视频加载特别慢，移动端更明显。现场通过 Chrome DevTools 与代码检查确认：这不是单条视频损坏，也不是 Cloudflare Stream 全局不可用，而是当前前端预加载策略过于激进，导致页面同时抢占大量视频带宽、解码资源和缓存空间。

## 现场证据

- DevTools 当前页面约 `1090` 个请求。
- 已传输约 `166 MB`，资源总量约 `470 MB`。
- 大量 `videodelivery.net/.../seg_*.mp4` 请求出现在 `Fetch/XHR` 下，因为非 Safari 走 hls.js + MSE，而不是浏览器原生 `Media` 请求。
- 直连 Cloudflare Stream 抽样：
  - master manifest TTFB 约 `0.84s`。
  - 1080p playlist TTFB 约 `0.51s`。
  - 1080p 首个 4 秒分片约 `1.23 MB`，TTFB 约 `1.11s`，总下载约 `2.09s`。
- Discover 页面还出现 `ensure_user_credits` 400，但每次只有约 `0.5 KB`、百毫秒级，不是视频慢的主因。

## 根因判断

当前策略是“为了滑动丝滑，提前加载很多未来视频”。在内容量、移动网络、Chrome hls.js 路径叠加后，收益被反噬：

1. Discover 网格卡片进入可视区附近就挂载 `UnifiedVideoPlayer`，并使用 `preload="auto"`。
2. 网格隐藏 audio 也使用 `preload="auto"`。
3. SparkMode 移动端同时挂当前、上一条、下一条 3 个播放器，其中当前和下一条使用 `preload="auto"`。
4. SparkMode 还有 10 条 lookahead 预取 manifest / cover / direct mp4 range。
5. hls.js 配置 `startFragPrefetch: true`，播放器 attach 后立即抓首段。
6. hls.js 当前强制首段从 720p 起步，画质稳定，但弱网和移动端首播成本更高。

## 相关代码位置

- `src/components/MasonryGrid.jsx`
  - 网格视频播放器挂载：约 `867`
  - 网格视频 `preload="auto"`：约 `882`
  - 隐藏音频 `preload="auto"`：约 `915`
- `src/components/SparkMode.jsx`
  - 10 条 lookahead：约 `700`
  - 移动端 slot 播放器：约 `1466`
  - 当前/下一条 `preload="auto"`：约 `1496`
- `src/components/UnifiedVideoPlayer.jsx`
  - hls.js `startFragPrefetch: true`：约 `430`
  - hls.js `startLevel: 3`，即首段优先 720p：约 `452`

## 优化目标

- Discover 首屏不要因为后台预加载拉走数十到数百 MB。
- 当前正在播放的视频优先获得带宽。
- 移动端首帧速度优先于“未来 10 条都很顺”。
- 保留基础滑动体验：下一条能快速出封面和元数据，但不提前重度拉分片。
- 不改变 Cloudflare Stream 存储与播放架构。

## Phase 1：低风险止血

目标：先把无谓带宽降下来，不大改播放器架构。

### 1. 网格缩略视频改轻量预加载

改动：

- `MasonryGrid` 中非 hover 的卡片视频从 `preload="auto"` 改为 `preload="metadata"`。
- 只有当 `hoveredCard === item.id` 时，允许切换到 `auto` 或触发播放。
- 移动端没有 hover，网格卡片应默认只加载封面，不主动拉视频分片。

建议实现：

```jsx
const shouldWarmVideo = hoveredCard === item.id;

<UnifiedVideoPlayer
  preload={shouldWarmVideo ? 'auto' : 'metadata'}
  autoPlay={shouldWarmVideo}
/>
```

注意：

- 如果为了 AR 修正依赖视频 metadata，保留 `metadata` 足够。
- 移动端网格可以更激进：不挂 video，只显示 cover，点击进入 SparkMode 后再加载。

### 2. 隐藏 audio 改为 metadata 或按需挂载

改动：

- `MasonryGrid` 隐藏 audio 从 `preload="auto"` 改为 `preload="metadata"`。
- 如果音频只在播放态需要，直接延迟到 hover / play 时再挂载。

收益：

- 避免每张卡额外拉音频流。

### 3. SparkMode lookahead 从 10 降到 2 或 3

改动：

- `lookaheadOffsets` 从 `[1,2,3,4,5,6,7,8,9,10]` 改为 `[1,2,3]`。
- 移动端建议先用 `[1,2]`，桌面可 `[1,2,3]`。

收益：

- 避免用户刚进沉浸态就预取大量未来内容。
- 对连续快滑仍保留 1-2 条缓冲。

### 4. lookahead 只预取 manifest + cover

改动：

- Stream URL：只 fetch master manifest 或 variant manifest，不主动拉 segment。
- direct mp4：保留 Range 0-256KB 只在非移动端使用。
- cover 预取保留，因为体积小且对视觉反馈帮助大。

注意：

- 当前 hls.js attach 后会通过 `startFragPrefetch` 拉首段，所以 lookahead 不应该再做重度视频预热。

## Phase 2：播放优先级优化

目标：确保当前视频不会被下一条、网格、后台预取抢带宽。

### 1. 下一条 slot 从 auto 降为 metadata

现状：

- 移动端 SparkMode 当前与下一条都是 `preload="auto"`。

建议：

- 当前 active：`auto`
- 下一条：`metadata`
- 上一条：`metadata`

如果担心切换黑屏，可做“封面 + manifest 预热”，不要直接拉首段。

### 2. hls.js startFragPrefetch 加 caller 控制

现状：

- `UnifiedVideoPlayer` 全局 `startFragPrefetch: true`。

建议：

- 新增 prop：`prefetchFirstFragment = autoPlay || preload === 'auto'`。
- 只有 active player 或明确 `preload="auto"` 的播放器才开启 `startFragPrefetch`。
- 网格缩略、隐藏预览、非 active slot 不开启。

示例：

```jsx
const shouldPrefetchFirstFragment = prefetchFirstFragment ?? (autoPlay || preload === 'auto');

const hls = new Hls({
  startFragPrefetch: shouldPrefetchFirstFragment,
});
```

### 3. hls.js 起播质量按网络降级

现状：

- `startLevel: 3`，首段优先 720p。

建议：

- 桌面 Wi-Fi / 4g：保留 720p 起步。
- 移动端、`saveData`、`effectiveType` 为 `3g` 或更低：用 480p 或 auto。
- 让首帧更快，后续 ABR 再升档。

示例策略：

```js
const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
const constrained = conn?.saveData || ['slow-2g', '2g', '3g'].includes(conn?.effectiveType);
const startLevel = constrained ? 2 : 3;
```

## Phase 3：结构性优化

目标：把 Discover 浏览态和沉浸播放态的资源策略彻底分开。

### 1. 浏览态只展示封面

Discover 网格主要是浏览和选择内容，不应该默认创建大量播放器。

建议：

- 网格默认只渲染 cover image。
- 桌面 hover 延迟 150-250ms 后再挂载 video preview。
- hover 离开后 1-2s 销毁 video，释放 hls.js / MSE / decoder。
- 移动端网格不做 hover preview。

### 2. 沉浸态建立小型播放池

建议：

- 移动端最多保留 3 个 DOM video：prev/current/next。
- 只有 current 拥有 hls.js 完整 buffer。
- prev/next 只保留 poster + metadata。
- 切换完成后销毁离开范围的 hls instance。

### 3. 加入资源预算

建议设置硬限制：

- Discover 浏览态首屏视频 segment 下载量：`0 MB`。
- 沉浸态初始 5 秒内视频请求数：不超过当前视频 manifest + audio/video init + 1-2 个首段。
- 后台预取总预算：移动端不超过 `2 MB`，桌面不超过 `5 MB`。

## 验证方案

### 本地验证

1. `npm run build`
2. `npm run preview`
3. Chrome DevTools Network：
   - Disable cache 勾选。
   - Throttling 分别测 `No throttling`、`Fast 4G`、`Slow 4G`。
   - 过滤 `videodelivery.net`。

### 核心指标

Discover 首页：

- 首屏 5 秒内 transferred 从当前百 MB 级降到低 MB 级。
- 浏览态不应出现大量 `seg_*.mp4`。
- 网格滚动不应触发批量视频 segment 下载。

沉浸态：

- 当前视频首帧时间目标：桌面 < `2s`，移动端 < `3s`。
- 切下一条不黑屏，有 poster/loading 兜底。
- 快速连续滑 5 条，不出现播放器卡死或“无法播放媒体”。

### 线上验证

部署后用：

```bash
curl -sL https://uvera.ai/ | grep -oE 'index-[A-Za-z0-9_]+\.js'
ls dist/assets/index-*.js
curl -sL https://uvera.ai/sw.js | grep "CACHE_NAME"
curl -sI https://uvera.ai/api/wallet
```

注意：本项目生产部署必须使用 `npm run deploy`，不要用 `wrangler pages deploy`。

## 风险与回滚

风险：

- 预加载减少后，极快滑动时下一条可能短暂显示 loading。
- 低网速下首段降级会让第一秒画质略低，但 ABR 会升档。
- 销毁播放器过早可能影响返回上一条的即时性。

回滚方式：

- Phase 1 改动可逐项回滚：
  - `MasonryGrid` preload 恢复 `auto`。
  - `lookaheadOffsets` 恢复 10。
  - SparkMode next slot 恢复 `auto`。
- 建议不要一次性回滚全部，先看是哪项影响体验。

## 推荐执行顺序

1. 先做 Phase 1：网格 `metadata`、audio `metadata`、lookahead 10 降 3。
2. 用 DevTools 对比首页 5 秒内 transferred 和 `seg_*.mp4` 数量。
3. 再做 Phase 2：`startFragPrefetch` caller 控制、next slot 降级。
4. 最后评估是否需要 Phase 3 的结构性播放池。

## 预期收益

- Discover 首页不再一进来就消耗上百 MB。
- 当前播放视频首帧更稳定，移动端卡住概率下降。
- Cloudflare Stream 带宽浪费明显减少。
- 用户体感从“打开就转圈等视频”变成“封面先可用，点开当前视频优先播放”。
