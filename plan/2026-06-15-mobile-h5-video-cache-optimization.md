---
title: 手机端 H5 视频播放卡顿优化方案
status: proposed
created: 2026-06-15
author: Claude (接 fei 指令)
scope: src/components/UnifiedVideoPlayer.jsx + public/sw.js + SparkMode/MasonryGrid 加载策略
related: docs/engineering/TECH-STACK.md
---

# 移动端 H5 视频卡顿优化方案

> 目标：手机端 H5 浏览视频不卡。已经下载过的视频段不需要重新开头下载,
> 从断点处继续;浏览器侧建立按视频/按用户的持久缓存,减少重复网络请求。

---

## 0. 现状速览(改动前先理解瓶颈)

- **视频源**:全部走 Cloudflare Stream(UID → `https://videodelivery.net/<uid>/manifest/video.m3u8`)
- **播放路径**:
  - iOS Safari → 原生 HLS(`<video src={m3u8}>`)
  - Android Chrome / Firefox / Edge → hls.js + MSE
- **当前缓存策略**:
  - 浏览器 HTTP 缓存 → 仅按 URL 缓存,**Range 请求断点续传完全依赖 Server 是否支持 + 浏览器默认行为**
  - Service Worker(`public/sw.js`)→ **明确不拦截 Range / 媒体 / 206**(避免 206 → cache.put 失败)
  - hls.js buffer → 30s 前向 / 60s 硬顶 / 10s back-buffer(已经在用)
- **当前 prefetch**:SparkMode 已经在 `index+2` / `index+3` 预拉 manifest(0.5MB 级别)

**卡顿的真实成因(按概率排序)**:

| 序 | 成因 | 现状 | 修复方向 |
|---|---|---|---|
| 1 | hls.js segment 是 `.ts` 或 `.m4s` 文件,**每个 segment 都是独立 HTTP 请求**;移动网络下 RTT 高、握手慢,buffer 撑不住 | 默认 30s 缓冲不够覆盖弱网 | (a) 加大缓冲 + (b) 用 Service Worker 缓存已下载 segment |
| 2 | **重复下载** — 用户滑回之前看过的视频,浏览器 HTTP 缓存可能 hit,也可能 miss(m3u8 manifest 经常 no-cache;ts 走 200 整段而非 206 Range) | 没有持久化缓存 | 用 Cache Storage 按 URL 缓存 segment,**注意 206 必须直接 pass-through,不能 cache.put** |
| 3 | **冷启动第 1 帧** — 每次进入 SparkMode,新挂载的 `<video>` 都要重新走 manifest → segment 拉取 | `preload="auto"` + `startFragPrefetch` 已开 | (a) Spark 槽位持久化 `currentTime` + `src` 关联,back 时秒开;(b) SW 在 idle 时预热 manifest |
| 4 | 移动端 hls.js 默认 ABR 起手低 tier(240p),且 JS 解析 manifest 占用主线程 | `startLevel: 2/3` 已修,worker 已开 | (a) 进一步把 manifest 解析搬到 worker 线程(已是);(b) 节流 ABR 切换,避免频繁掉档 |
| 5 | manifest 解析在主线程(`hls.js` worker 仅解 segment,不解 manifest) | 默认 | 开启 `enableWorker: true` 同时打开 manifest parsing worker |

---

## 1. 方案总览(分四层,优先级从高到低)

```
┌──────────────────────────────────────────────────────────┐
│ L1. 浏览器端持久化缓存(改动最大、收益最大)               │
│     Service Worker Cache Storage 缓存 HLS segment(.ts/.m4s)│
│     + manifest(.m3u8)SWR,206 / Range 严格 pass-through    │
├──────────────────────────────────────────────────────────┤
│ L2. hls.js 调参 + 配置(零成本,改一行收益不低)            │
│     加大 buffer、cap level、ABR 策略                       │
├──────────────────────────────────────────────────────────┤
│ L3. 视频槽位状态持久化(back-forward 秒开)                │
│     内存 + sessionStorage 缓存 <video> 当前 src + time    │
├──────────────────────────────────────────────────────────┤
│ L4. 数据层:用户"已观看"记录(为以后做"看过的视频加载更快"   │
│     提供服务端依据;本期只打点,不做消费)                    │
└──────────────────────────────────────────────────────────┘
```

---

## 2. L1 — 浏览器端持久化缓存(核心)

### 2.1 关键约束(踩过的坑,先讲清楚)

**Cache API 不接受 206 Partial Content**(`sw.js` 注释 1-10 行明确说过)。原因是:
- `Response.clone()` 对 206 调用 `.blob()` / `.arrayBuffer()` 时,`Content-Length` 报的是**该次响应片段**的长度,不是整段资源长度
- 后面想用 `cache.match()` 取出来 range 到不同时刻播,会**对不上偏移**
- 直接 `cache.put(response)` 在 Cache API 实现里**会 throw TypeError**

→ **所以 Range / 206 必须**:
- 透传给 origin(不要 `event.respondWith`)
- 或者:把 206 response body 重新包装成 200 + 完整 body 再 cache

**本期选第一种**(透传)。原因:CF Stream 自带 CDN + 浏览器 HTTP 缓存已经能 cover 重复拉 segment 的场景;SW 这一层只 cache 200 OK 的小 manifest 和首次拉到的完整 segment。

### 2.2 缓存策略表

| 资源类型 | 示例 | 缓存策略 | 原因 |
|---|---|---|---|
| `.m3u8` (master + media) | `/manifest/video.m3u8` | **stale-while-revalidate**, 1h TTL | 体积小(~2-10KB),改了 CF Stream 会 invalid |
| `.ts` / `.m4s` (segment) | `/manifest/video_<n>.ts` | **cache-first, 30 天 TTL** | 内容 immutable(URL 变了 = 新内容) |
| `.mp4` (直链) | R2 / 第三方 | **network-first with Range 透传** | Range 透传;小文件 cache-first |
| `.jpg / .webp`(poster / thumbnail) | `/thumbnails/...` | **cache-first, 30 天** | 体积小、几乎不变 |
| `/api/...` | 业务 API | **不动**(已 network-first) | |

> 注意:对 segment 用 **cache-first** 而不是 network-first,因为:
> - segment URL 自带序列号(`/0.ts` `/1.ts` ...),变了 = 新内容,旧 cache 永远不过期但也永远不命中
> - 用户反复刷同一条视频,segment 100% 命中,0 网络请求
> - 30 天 TTL 设的是硬上限,实际用不到(SparkMode 单条视频几秒到 1 分钟)

### 2.3 Service Worker 改动

新策略(写在 `public/sw.js` 里,加 v100+ 版本号,逼用户重新激活 SW):

```javascript
// === v100+ video cache =========================================
//   Cache-first for HLS segments + thumbnails. Range requests pass
//   straight through (no event.respondWith) so 206 responses never
//   reach cache.put — which would throw.
//
//   Key shapes:
//     segment:  uvera-video-segments-v1 / https://videodelivery.net/<uid>/...
//     manifest: uvera-video-manifests-v1 / https://videodelivery.net/<uid>/...
//     poster:   uvera-image-cache-v1     / https://videodelivery.net/<uid>/thumbnails/...
const SEG_CACHE = 'uvera-video-segments-v1';
const M3U8_CACHE = 'uvera-video-manifests-v1';
const IMG_CACHE = 'uvera-image-cache-v1';
const SEG_TTL_DAYS = 30;
const M3U8_TTL_MS = 60 * 60 * 1000;

function isHlsSegment(url) {
  return /\.ts(\?|$)|\.m4s(\?|$)/.test(url.pathname);
}
function isHlsManifest(url) {
  return /\.m3u8(\?|$)/.test(url.pathname);
}
function isStreamThumb(url) {
  return url.host.endsWith('videodelivery.net') && url.pathname.includes('/thumbnails/');
}
function isVodHost(url) {
  return url.host === 'videodelivery.net'
      || url.host === 'iframe.cloudflarestream.com'
      || url.host.endsWith('.cloudflarestream.com');
}

// In fetch handler, add this branch BEFORE the existing handlers:
async function handleVideoCache(request) {
  const url = new URL(request.url);
  if (!isVodHost(url)) return null;

  // Range requests: pass through. Don't touch.
  if (request.headers.get('range')) return null;

  // ---- segment: cache-first, 30d ----
  if (isHlsSegment(url)) {
    const cache = await caches.open(SEG_CACHE);
    const hit = await cache.match(request);
    if (hit) {
      // Stale-while-revalidate would be nice but for streaming we want
      // instant play. Cache hit = 0ms network. Done.
      return hit;
    }
    try {
      const resp = await fetch(request);
      if (resp.ok) {
        // 206: don't cache (the response represents a partial, not full)
        // 200: cache. CF Stream normally serves 200 for whole segments.
        if (resp.status === 200) {
          cache.put(request, resp.clone()).catch(() => {});
        }
      }
      return resp;
    } catch (e) {
      // Offline + no cache: respond with a tiny placeholder so the SW
      // chain doesn't reject. <video> will show "network error" — fine.
      return new Response('', { status: 504, statusText: 'offline' });
    }
  }

  // ---- manifest: stale-while-revalidate, 1h ----
  if (isHlsManifest(url)) {
    const cache = await caches.open(M3U8_CACHE);
    const cached = await cache.match(request);
    const networkFetch = fetch(request).then(resp => {
      if (resp.ok) cache.put(request, resp.clone()).catch(() => {});
      return resp;
    }).catch(() => null);
    if (cached) {
      // Serve cached immediately, refresh in background.
      networkFetch; // fire-and-forget
      return cached;
    }
    const fresh = await networkFetch;
    if (fresh) return fresh;
    return new Response('#EXTM3U\n#EXT-X-ERROR:offline', {
      status: 504, headers: { 'Content-Type': 'application/vnd.apple.mpegurl' }
    });
  }

  // ---- thumbnail / poster: cache-first, 30d ----
  if (isStreamThumb(url)) {
    const cache = await caches.open(IMG_CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    try {
      const resp = await fetch(request);
      if (resp.ok) cache.put(request, resp.clone()).catch(() => {});
      return resp;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  }

  return null;
}
```

在 `fetch` 事件 listener 里:

```javascript
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // ... existing api/nav/static branches ...

  // NEW: video cache branch — returns null if not applicable
  if (event.request.method === 'GET') {
    event.respondWith(
      handleVideoCache(event.request).then(r => r || fetch(event.request))
    );
  }
});
```

并在 `activate` 事件里加:

```javascript
// v100+: clean up old non-video caches from previous SW versions (optional)
event.waitUntil((async () => {
  const keep = new Set([SEG_CACHE, M3U8_CACHE, IMG_CACHE, /* existing app cache names */]);
  const names = await caches.keys();
  await Promise.all(names.filter(n => !keep.has(n) && n.startsWith('uvera-')).map(n => caches.delete(n)));
})());
```

**注意:`public/sw.js` 顶部 CACHE_NAME bump 到 `v100+` 旧 SW 会被踢出** —— 必须先在本地 build + 跑 lighthouse / 真机测再 deploy。

### 2.4 hls.js 侧配合

为让 SW 能稳定 cache 整段 segment(200),hls.js 的 `xhrSetup` 里**显式删掉 `Range` header**:

```javascript
// 在 UnifiedVideoPlayer.jsx 第 ~430 行 new Hls({...}) 旁加:
const hls = new Hls({
  ...existingConfig,
  xhrSetup: (xhr, url) => {
    // 重要:删掉默认的 Range header,让 CF Stream 整段返回(200)而不是 206。
    // SW 的 Cache API 不收 206,只有 200 才能 cache.put。
    // SW 对 Range 请求的 pass-through 仍能命中这条路径上的旁路。
    //
    // 注意:这不影响 hls.js 内部从 cache 拉已下载 segment 时按 byte-range
    // 截取送进 MSE — MSE appendBuffer 不在乎 Response 是不是 206。
    try { xhr.setRequestHeader('Range', null); } catch {}
  },
});
```

⚠️ **风险**:删 Range 可能让某些不支持 HEAD 的 server 返回 416。这里 CF Stream 是支持的(它默认对 video segment 走 200 整段或 multipart),先在线下跑一遍。

**回滚方案**:`xhrSetup` 加 `if (location.hostname === 'localhost') ...`,只在 prod / staging 删 Range。

---

## 3. L2 — hls.js 调参(零成本)

```javascript
const hls = new Hls({
  // 现有:
  maxBufferLength: 30,
  maxMaxBufferLength: 60,
  enableWorker: true,
  startFragPrefetch: shouldPrefetchFirstFragment,
  maxBufferHole: 0.5,
  startLevel: initialStartLevel,
  testBandwidth: false,
  abrEwmaDefaultEstimate: 5_000_000,
  backBufferLength: 10,

  // 新增 / 调整:
  // ① 移动端强行把 forward buffer 拉到 60s(默认 30),弱网下不卡顿优先
  maxBufferLength: isCoarsePointer ? 60 : 30,
  maxMaxBufferLength: isCoarsePointer ? 120 : 60,

  // ② 限制最高 tier — 移动端不喂 1080p,720p 顶天
  //   CF Stream ladder 顺序 [240, 360, 480, 720, 1080],cap 到 index 3
  //   注意:clamp 到 ladder.length-1,小源(只有 3 tier)自动降
  capLevelToPlayerSize: false,    // 关闭 hls.js 的 element-size-based cap
  // 用 onLevelsChange 后手动 cap:
  //   const mobileMaxIdx = Math.min(ls.length - 1, 3);
  //   ls.forEach((l, i) => { if (i > mobileMaxIdx) /* skip */ });

  // ③ 更激进的 back-buffer 清理 — 移动端内存更紧
  backBufferLength: isCoarsePointer ? 5 : 10,

  // ④ 加快 buffer refill — 默认 10s,移动端降到 5s,看到 gap 立刻补
  maxBufferHole: 0.3,

  // ⑤ manifest 解析也在 worker(默认已是 enableWorker,这里显式确认)
  enableWorker: true,
});
```

`isCoarsePointer` 已经在 `UnifiedVideoPlayer.jsx` 里算过(第 426-428 行),直接复用。

**额外小改**:`<video>` 标签上加 `preload="auto"`(已有)+ `crossOrigin="anonymous"`(若走 HLS + canvas 截图需要,本期不强求)。

---

## 4. L3 — 视频槽位状态持久化(back-forward 秒开)

**背景**:SparkMode 用户上下滑时,槽位组件 unmount → mount 会丢失 `<video>` 的 decoded frames 和 currentTime。即使 `src` 不变,新挂的 `<video>` 也要从 segment 0 开始解码。

**方案**:**用 Map 缓存最近 N 个槽位的 `<video>` element 状态**(src + currentTime + paused),back-forward 时直接 reuse。

```javascript
// 在 SparkMode 的父组件里加:
const slotStateCache = useRef(new Map()); // key: workId, value: {src, currentTime, paused, muted}

// <video> onTimeUpdate 节流写入(每 5s):
const onTimeUpdate = useMemo(() => throttle((t) => {
  if (workId) slotStateCache.current.set(workId, { src, currentTime: t, paused: videoRef.current?.paused, muted: videoRef.current?.muted });
}, 5000), [src, workId]);

// 挂载新槽位时:
useEffect(() => {
  const cached = slotStateCache.current.get(workId);
  if (cached && cached.src === src) {
    videoRef.current.currentTime = cached.currentTime;
    if (!cached.paused) videoRef.current.play().catch(() => {});
  }
}, [workId, src]);
```

**Trade-off**:内存里多 3-5 个 `<video>` element 引用 + 几个数字字段,体积可以忽略。

**进一步**:`sessionStorage` 持久化最近一次浏览的视频 id 列表,刷新页面后第一帧秒开(从 segment 0 重新拉,但 manifest 和前 3 个 segment 从 SW cache 命中,网络 0 ms)。

```javascript
// 离开页面/组件 unmount 时:
const recentIds = JSON.parse(sessionStorage.getItem('spark:recent') || '[]');
sessionStorage.setItem('spark:recent', JSON.stringify([workId, ...recentIds.filter(x => x !== workId)].slice(0, 10)));

// 进入页面时,主动 prefetch(低优先级):
recentIds.slice(0, 3).forEach(id => {
  const work = works.find(w => w.id === id);
  if (work?.video) {
    fetch(streamUidToHlsUrl(extractStreamUid(work.video)), { priority: 'low' });
  }
});
```

---

## 5. L4 — 数据层"已观看"打点(本期只埋点,不消费)

```javascript
// 视频 ended 或 visible 时长 > 5s 时上报:
await fetch('/api/analytics/video-viewed', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    work_id: workId,
    duration_watched: Math.round(durationWatched),
    completed: ended,
  }),
});
```

`/api/analytics/video-viewed` endpoint 暂存 Worker log + (可选) Supabase `video_views` 表。

**消费**:**本期不做**。等数据积累后,后续可以:
- 推荐排序加权(用户看过的优先推相似风格)
- 客户端预热 "已看过的同作者视频"

---

## 6. 实施步骤(从低风险到高风险)

| 步骤 | 文件 | 风险 | 预期收益 | 工时 |
|---|---|---|---|---|
| 1 | `public/sw.js` 加 v100+ + video cache branch | **中** — 需真机测 | **大** — segment 二次访问 0 ms | 1 天 |
| 2 | `UnifiedVideoPlayer.jsx` L2 调参 | 低 — 默认值变更 | 中 — 起播 + 弱网体验 | 0.5 天 |
| 3 | `UnifiedVideoPlayer.jsx` 加 `xhrSetup` 删 Range header | 中 — 416 风险 | 大 — 让 SW cache 真正生效 | 0.5 天 |
| 4 | SparkMode L3 槽位状态 + sessionStorage | 低 | 中 — back-forward 秒开 | 1 天 |
| 5 | `public/_worker.js` 加 `/api/analytics/video-viewed` + 前端埋点 | 低 | 无(数据层) | 0.5 天 |

**总计**:3.5 天。第 1 + 第 3 步是核心,做完应能看到:
- 重复进入同一条视频 / 滑动往返 → **network 0 ms**
- 弱网下 forward buffer 撑到 60s,大幅减少 stalling
- iOS Safari 也享受 manifest + thumbnail 缓存(原生 HLS path 浏览器 HTTP 缓存没 SW 配合,这次也能命中)

---

## 7. 验收指标

部署后跑以下 lighthouse / 手动测,前后对比:

```bash
# 1. 视频再次加载延迟(network panel 看 segment 是否 (memory cache)/(disk cache))
# 期望:第 2 次访问,所有 segment 走 (ServiceWorker)

# 2. 弱网模拟(DevTools → Network → Slow 3G),测 forward buffer
# 期望:30s 视频不卡,buffer 在 60s 顶

# 3. 离线测试(DevTools → Application → Service Workers → Offline)
# 期望:重新打开看过一次的 SparkMode 视频,poster + 第一个 segment 仍能渲染
```

> 注:SW 在 Cloudflare Workers Static Assets 部署模式下**支持**(Worker script 在 `public/_worker.js`,SW 独立走 `/sw.js`)。需要 `Cache-Control: no-cache` 在 HTML 上(已是)以保证 SW 升级被用户拉到。

---

## 8. 已知未做 / 风险

- **iOS Safari 内存限制**:iOS Safari 对每个 tab 的 decoder slot 限制很严(~4-6),槽位预渲染 + 多视频 cache 叠加,可能 OOM 杀 video。需要灰度 + 看 crash rate。
- **CF Stream 段大小**:CF Stream 默认 segment 长度 4-6s,移动网络下 206 Range 命中率低。删 Range header 整段拉 200,首屏慢 ~500ms,后续全 0 ms,trade-off 可接受。
- **SW 与长缓存冲突**:`/assets/*` 已经设了 long cache,SW 介入不会冲突(走的是不同 cache 名)。`/index.html` 走 no-cache,SW 重新 fetch 时拿到新 bundle hash,自然升级。
- **隐私**:`video_views` 数据点需符合 Privacy Policy(已有"为了改进推荐"的条款,但 L4 上线前要 lawyereye 过一下文案)。

---

## 9. 参考资料

- [hls.js 文档 - maxBufferLength / capLevelToPlayerSize](https://github.com/video-dev/hls.js/)
- [Cloudflare Stream 文档 - HLS delivery](https://developers.cloudflare.com/stream/webm/)
- MDN - [Cache API 限制 (206 不可缓存)](https://developer.mozilla.org/en-US/docs/Web/API/Cache/put)
- 项目内 `public/sw.js` 第 1-15 行(206 风险的历史注释)
- 项目内 `src/components/UnifiedVideoPlayer.jsx` 第 432-479 行(当前 hls.js 配置)
