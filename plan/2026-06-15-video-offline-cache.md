---
title: 视频「下载」= 离线缓存(边下边播,断网可看)
status: proposed
created: 2026-06-15
author: Claude (接 fei 指令)
scope:
  - src/utils/downloadVideo.js(重写主入口)
  - public/sw.js(v101+ 新增离线缓存策略)
  - src/components/LibraryPage.jsx(下载状态显示)
  - src/components/UnifiedVideoPlayer.jsx(离线检测 + 播放源选择)
related:
  - docs/plan/2026-06-15-mobile-h5-video-cache-optimization.md(视频播放的 SW 缓存,L1 方案)
  - plan/discover-video-loading-optimization.md(Discover 加载优化)
  - public/_worker.js(/api/stream/enable-download, download-proxy)
---

# 视频「下载」= 离线缓存方案(边下边播,断网可看)

> 用户场景:点 Library 里的「下载」后,视频**边拉边缓存到本地**,正在播的视频**边缓存边播放**
> (跟现在 HLS 在线播放体验一致,但断网后还能继续看);不维护"分片拼 mp4 → 保存为本地文件"这条路径,
> 因为 mp4 整段下载对用户没价值(手机上 100MB+ 视频塞相册是负担),只要「离线可看 + 进度可跳」就够。

---

## 0. TL;DR — 关键决策

| 决策点 | 选定 | 原因 |
|---|---|---|
| 「下载」的本质 | **离线缓存 + 边下边播** | 用户真正要的是「地铁里 / 飞机上能看,能跳进度」,**不是 mp4 文件** |
| 不存 mp4 整段 | **不维护分片拼 mp4 的状态机** | 拼接 mp4 需要:解 ts 容器 + remux + FileSystem Access API + 状态机 → 工作量 3x、价值低 |
| 复用 HLS 流 | **下载 = 把 HLS manifest + 全部 segment + poster 缓存到 SW** | segment 本来就是 4-6s 切片,SW 缓存了 = 离线可看;`<video>` / hls.js 无感使用 |
| 范围 | **只缓存 CF Stream 路径** | R2 签名 URL 有时效,缓存反而坑用户 |
| 用户感知 | 进度条 + 「下载中 / 已下载 / 失败」badge | 不再触发"保存到磁盘"流程 |
| 离线播放检测 | **统一入口**:`UnifiedVideoPlayer` 在播放前检查 `navigator.onLine` + SW cache 命中 → 优先用 cache,断网回退到 cache-first | 单一代码路径,在线/离线走同一播放器 |

> 这跟原来的"下载到相册"是两码事。`triggerLinkDownload` / `a[download]` / `URL.createObjectURL` 这条路径**本期全部砍掉**,因为:
> 1. 用户根本不会在手机相册里看视频(数据流量 + 占用空间)
> 2. 100MB+ 视频触发 OOM 风险(`fetch().blob()` 整段装内存)
> 3. 浏览器 `Content-Disposition: attachment` 触发保存对话框,**移动端很多浏览器直接拦截 / 用户取消率高**

---

## 1. 现状分析

### 1.1 现有下载链路(改动前)

```
[用户点 Download]
  ↓
downloadVideo(url, title)
  ├─ isStreamUrl → ensureStreamMp4Ready() → CF Stream /downloads
  │   (40 × 3s 轮询,等 CF Stream 生成 mp4,10-60s)
  │
  └─ triggerLinkDownload('/api/stream/download-proxy?url=...&filename=...')
      ↓
      [浏览器 GET → /api/stream/download-proxy]
      ↓
      [Worker 透传 Range + Content-Disposition: attachment]
      ↓
      [浏览器触发"保存到磁盘"对话框]
      ↓
      用户点击保存 → 视频到相册 / 下载文件夹
```

### 1.2 现有问题

| 问题 | 影响 |
|---|---|
| **整段一次性拉** | 100MB 视频:网络慢 = 进度条卡死,断网 = 0 字节,**无 resume** |
| **不播** | 拉的过程中用户看不到视频内容,只能干等 |
| **存到相册没意义** | 移动端用户很少在相册看下载的视频,占用空间 |
| **无断点续传** | 浏览器原生下载失败 = 重新来 |
| **CF Stream mp4 生成慢** | `ensureStreamMp4Ready` 10-60s 等待,只是为了让 mp4 整段可下 |
| **OOC / 拦截** | iOS Safari 经常拦截 `Content-Disposition: attachment` 自动下载,弹窗体验差 |

### 1.3 HLS 在线播放已经是"边下边播"

```
[用户在线点播放]
  ↓
UnifiedVideoPlayer → hls.js(Safari 走原生)
  ↓
GET manifest/video.m3u8 (master playlist)
  ↓
GET manifest/video_<n>.ts (segment, 4-6s 一个)
  ↓
buffer 30-60s → 解码 → 播放
```

**结论**:HLS 本身已经是"边下边播"。**只要把 manifest + segment 缓存到 SW,断网后 `<video>` / hls.js 从 cache 取数据,体验跟在线一样**。

---

## 2. 方案总览(三层)

```
┌────────────────────────────────────────────────────────────────┐
│ L1. "下载" = 触发 SW 预取整段 HLS(后台)                       │
│     · 点下载 → SW fetch 所有 manifest + segment(后台)         │
│     · IndexedDB 记录任务状态 + 已缓存 byte 数                 │
│     · UI 进度条 / 浮窗 / Library badge                        │
├────────────────────────────────────────────────────────────────┤
│ L2. Service Worker 缓存整段 HLS(sw.js v101+ 增量)             │
│     · manifest (m3u8) + segment (ts/m4s) + poster + thumbnail │
│     · Cache API 按 URL 缓存,首次拉完后永驻 30 天              │
│     · 已有 L1 视频播放优化的 segment cache(30d)直接复用       │
├────────────────────────────────────────────────────────────────┤
│ L3. UnifiedVideoPlayer 离线检测 + 缓存优先                     │
│     · 在线 → 正常走 hls.js (走 SW cache 也是 0ms)              │
│     · 离线 → hls.js 失败时,fallback 从 SW cache 拉 segment     │
│     · Library badge 显示"已下载",点击播放 = 离线可看           │
└────────────────────────────────────────────────────────────────┘
```

---

## 3. L1 — 下载 = 触发 SW 预取

### 3.1 用户体感

```
在线时点"下载":
  ┌──────────────────────────┐
  │  ⬇ 准备中...           │  ← 调 /api/stream/enable-download
  │  ⬇ 下载中  45%          │  ← SW 后台拉 segment,实时进度
  │  ✓ 已下载  23.4 MB     │  ← 全 segment 缓存完
  └──────────────────────────┘
                  ↓
Library 该视频右上角多一个 ⬇ 绿色 badge
                  ↓
下次进该视频:
  · 在线 → 跟之前一样看(0ms,SW cache 命中)
  · 断网 → 仍然能看,segment 全从 SW cache 拉
  · 退出再进 → 进度保留(走 UnifiedVideoPlayer currentTime 持久化)
```

### 3.2 拆文件

`downloadVideo.js` 拆成 3 个,职责单一:

```
src/utils/
  downloadVideo.js          ← 主入口(API 保持兼容)
  downloadFetcher.js        ← 触发 SW 后台拉 + 进度上报
  downloadIdb.js            ← IndexedDB 任务表 CRUD
```

> **砍掉**:`downloadChunker.js`(不需要 chunk 状态机)+ `downloadManager.js`(状态机简化)

### 3.3 IndexedDB Schema(简化版)

```typescript
// download-tasks store
{
  id: string,                    // UUID
  workId: string,                // 关联业务表
  streamUid: string,             // CF Stream UID
  proxyUrl: string,              // /api/stream/manifest/<uid>/... (新增,见 §3.5)
  filename: string,              // 显示用
  contentType: 'video/mp4',
  totalSize: number,             // 字节(从 master manifest sum 推算)
  cachedSize: number,            // 已缓存 byte 数
  status: 'preparing' | 'downloading' | 'completed' | 'failed' | 'cancelled',
  errorMessage?: string,
  createdAt: number,
  updatedAt: number,
  completedAt?: number,
}
```

跟上一版的关键差异:
- ❌ **不要** `downloadedRanges`(不需要精确到 byte range 的状态机)
- ✅ `cachedSize` 粗粒度即可(SW 异步 cache,前端拿到的是近似进度)
- ❌ **不要** 8MB chunk / 256KB sub-chunk(直接整段拉,SW 自己处理)

### 3.4 核心下载循环(`downloadFetcher.js`)

```javascript
// 简化版:点下载 = 让 SW 把整段 HLS 拉完
async function downloadVideo(uid, { workId, onProgress, signal }) {
  // 1. 调 worker 让 CF Stream 准备 mp4(原 ensureStreamMp4Ready,保留)
  const readyUrl = await ensureStreamMp4Ready(uid, { onProgress: p => onProgress({ stage: 'preparing', pct: p }) });
  
  // 2. 创建 IDB 任务
  const task = await createTask({ workId, streamUid: uid, filename: ..., totalSize: 0 });
  
  // 3. 触发 SW 后台拉(关键:用 postMessage 而非前端 fetch,让 SW 接管)
  //    原因:浏览器 fetch() 不让 JS 静默"fire-and-forget"大流量;
  //         但 SW 内的 fetch() 可以,浏览器认为这是用户授权的预取
  const channel = new MessageChannel();
  channel.port1.onmessage = (e) => {
    const { type, cached, total } = e.data;
    if (type === 'progress') {
      onProgress({ stage: 'downloading', pct: total ? Math.round(cached / total * 100) : 0 });
      updateTask(task.id, { cachedSize: cached });
    } else if (type === 'complete') {
      updateTask(task.id, { status: 'completed', cachedSize: total, completedAt: Date.now() });
      onProgress({ stage: 'completed', pct: 100 });
    } else if (type === 'error') {
      updateTask(task.id, { status: 'failed', errorMessage: e.data.message });
      onProgress({ stage: 'failed', pct: 0, error: e.data.message });
    }
  };
  
  navigator.serviceWorker.controller.postMessage({
    type: 'PREFETCH_VIDEO',
    uid,
    taskId: task.id,
  }, [channel.port2]);
  
  return task.id;
}
```

### 3.5 SW 收到 `PREFETCH_VIDEO` 后做什么

```javascript
// public/sw.js (新增,基于 v101+)
self.addEventListener('message', (event) => {
  const { type, uid, taskId } = event.data || {};
  if (type !== 'PREFETCH_VIDEO' || !uid) return;
  const port = event.ports[0];
  
  prefetchStreamVideo(uid, taskId, port).catch(err => {
    port.postMessage({ type: 'error', message: err.message });
  });
});

async function prefetchStreamVideo(uid, taskId, port) {
  // 1. 拉 master manifest
  const masterUrl = `https://videodelivery.net/${uid}/manifest/video.m3u8`;
  const masterResp = await fetch(masterUrl);
  const masterText = await masterResp.text();
  
  // 解析出 video 720p (level 3) 的 media playlist
  // (master playlist 里 #EXT-X-STREAM-INF 标 bandwidth + resolution)
  const variantUrl = pickBestVariant(masterText); // 简化:固定 720p
  
  // 2. 拉 variant manifest
  const variantResp = await fetch(variantUrl);
  const variantText = await variantResp.text();
  const segUrls = parseSegmentUrls(variantText, variantUrl); // [url, url, ...]
  
  const cache = await caches.open('uvera-downloads-v1');
  let cached = 0;
  const total = segUrls.length; // 粗粒度,不用 byte
  
  for (let i = 0; i < segUrls.length; i++) {
    const segUrl = segUrls[i];
    let resp = await cache.match(segUrl);
    if (!resp) {
      resp = await fetch(segUrl);
      if (resp.ok) await cache.put(segUrl, resp.clone());
    }
    cached += 1;
    if (i % 3 === 0) port.postMessage({ type: 'progress', cached, total });
  }
  
  // 3. 缓存 poster
  const posterUrl = `https://videodelivery.net/${uid}/thumbnails/thumbnail.jpg?time=2s&width=640`;
  const posterResp = await fetch(posterUrl);
  if (posterResp.ok) await cache.put(posterUrl, posterResp.clone());
  
  port.postMessage({ type: 'complete', cached: total, total });
}
```

> **注意**:`xhrSetup` 删 `Range` header 的逻辑(上一版方案 §2.4)**这里仍然要保留**,否则 SW 拿到的全是 206,Cache API 装不下。

### 3.6 进度上报精度

- master manifest 拉 → 0-5%(`stage: 'preparing'`)
- variant manifest 拉 → 5-10%
- segment 拉 → 10-95%(每拉 1/N 上报一次,N = segUrls.length)
- poster 拉 → 95-100%
- 全部完成 → `stage: 'completed'`

**不追求 byte 级精度**(用户感知不到 segment-bytes 和 total-bytes 的差异),只追求"看起来在动"。

### 3.7 主入口(API 兼容旧调用方)

```javascript
// src/utils/downloadVideo.js (新)
export const downloadVideo = async (videoUrl, title, hooks = {}) => {
  const { onPrepare, onProgress, onDownload, onDone } = hooks;
  
  if (!isStreamUrl(videoUrl)) {
    // R2 / 第三方:这版**直接抛错**提示不支持
    // (R2 签名 URL 不缓存,见 §0 决策)
    throw new Error('Only Cloudflare Stream videos are supported for offline download in this version. R2 / external videos cannot be cached reliably.');
  }
  
  onPrepare?.();
  try {
    const uid = extractStreamUid(videoUrl);
    if (!uid) throw new Error('Could not parse Stream UID from URL.');
    
    // 找已存在的任务
    const existing = await findTaskByStreamUid(uid);
    if (existing?.status === 'completed') {
      hooks.onDownload?.();
      return; // 直接走离线播放
    }
    
    // 创建/恢复任务
    await downloadFetcher.downloadVideo(uid, {
      workId: ...,
      onProgress: ({ stage, pct, error }) => {
        if (stage === 'preparing') {
          hooks.onProgress?.(Math.min(pct, 5));
        } else if (stage === 'downloading') {
          hooks.onProgress?.(5 + Math.round(pct * 0.9)); // 5-95
        } else if (stage === 'completed') {
          hooks.onProgress?.(100);
          hooks.onDownload?.();
        } else if (stage === 'failed') {
          throw new Error(error);
        }
      },
    });
  } finally {
    onDone?.();
  }
};
```

**caller 改动**:`LibraryPage.jsx` / `SparkMode.jsx` / `SeriesDetailPage.jsx` 三个调用方
- ✅ `onProgress` / `onDownload` / `onDone` 回调名字不变,内部行为变了(不再触发"保存到磁盘")
- ⚠️ UI 文案要改:`"Downloading..."` → `"下载中..."` 不变,`"Save to Disk"` 类按钮文案移除
- ⚠️ 失败提示:`"Browser blocked the save"` → `"网络异常,请稍后重试"`

---

## 4. L2 — SW 缓存策略(sw.js v101+)

### 4.1 复用 L1 视频播放方案的 cache

L1 优化方案(见 `docs/plan/2026-06-15-mobile-h5-video-cache-optimization.md`)已经在 SW v100+ 加了:
- `uvera-video-segments-v1`:cache-first 30d,所有 .ts/.m4s
- `uvera-video-manifests-v1`:SWR 1h,.m3u8
- `uvera-image-cache-v1`:cache-first 30d,thumbnail

**这版 v101+ 的离线下载,直接复用上面 3 个 cache,新增一个 `uvera-downloads-v1` 存 poster + 完整 segment 列表(也走相同 cache 名也行,见 §4.2)。**

**结论**:**不需要新增 cache 名**,L1 已经在存 segment,L2 离线下载 = 让 L1 缓存**所有** segment 而非"用户当前播放位置附近的 segment"。

### 4.2 主动预取 vs 被动缓存

| 维度 | L1(被动,边播边缓存) | L2 离线下载(主动,后台全拉) |
|---|---|---|
| 触发 | `<video>` 播到哪拉到哪(浏览器自然行为 + SW 拦截 cache.put) | 用户点"下载"按钮 |
| 范围 | 用户实际看的部分(buffer 30-60s + back 10s) | **整段所有 segment** |
| 生命周期 | 30d 滑动窗口 | 同 L1,共用 cache |
| UI | 无(用户无感) | 进度条 + badge |

**两者用同一 cache,实现极简**:L1 已经在做 `cache.put(seg)`,L2 离线下载只是主动遍历 `segUrls[]` 触发 N 次 `fetch()`,L1 顺手就 cache 了。

### 4.3 Quota 管理

- L1 已经做了 256MB / cache LRU(详见 L1 方案 §4.2 伪代码)
- L2 离线下载**强制上限**:单个视频 > 500MB 时**拒绝离线**(`errorMessage: 'Video too large for offline (max 500MB)'`)
- 用户在 Library 看到"无法离线"提示,可仍在线播放

### 4.4 缓存失效

- CF Stream 视频被作者删除 / 改源 → 下次 `fetch(seg)` 404 → cache 里旧数据仍在,但**不会自动清**。用户播到那一段会失败 → UnifiedVideoPlayer 显示 "无法播放该段" → 提示「视频源已更新,需要重新下载」
- 视频重新编码(同一 UID):CF Stream 会换 segment URL(带 hash),旧 cache 命中但 Content-Type 还是 `video/mp4`,**实际上仍能播**(CF Stream 段内容是 immutable)

---

## 5. L3 — UnifiedVideoPlayer 离线检测 + 缓存优先

### 5.1 现状

- `UnifiedVideoPlayer` 不感知在线/离线,hls.js 拉 segment 失败就 `MEDIA_ERR` 抛错 → UI 显示"无法播放"

### 5.2 新增离线 fallback

```javascript
// UnifiedVideoPlayer.jsx — 在 useEffect 里加
useEffect(() => {
  if (!useHlsJs) return; // Safari 原生 HLS 自己处理
  const hls = hlsInstanceRef.current;
  if (!hls) return;
  
  hls.on(Hls.Events.ERROR, async (event, data) => {
    if (data.fatal && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
      // 致命网络错误 → 可能是断网
      // 检查 SW cache:有的话 → 强制走 cache-first
      if (!navigator.onLine) {
        console.info('[UVP] offline detected, switching to cache-first');
        // 触发 SW 把所有未缓存的 segment 拉一次(走 cache)
        navigator.serviceWorker.controller?.postMessage({
          type: 'FORCE_CACHE_PREFETCH',
          uid: extractStreamUid(src),
        });
        // 等 2s 让 SW 拉完,再 retry
        setTimeout(() => hls.startLoad(), 2000);
      }
    }
  });
}, [useHlsJs]);
```

但这有个**前提**:offline 时 `fetch()` 仍能命中 SW cache(SW 拦截后,Cache API 不需要网络)。所以**只要 segment 之前被 cache 过,offline 拉 hls.js segment 也能成功**——不需要特殊处理,hls.js 自然成功。

**真正需要做的是**:确保 **「点过下载的视频」= SW 已预拉所有 segment**,那 offline 播放就 0 网络。

### 5.3 播放前检测

```javascript
// 进入 Library 某条视频的播放页面前
useEffect(() => {
  if (!('serviceWorker' in navigator)) return;
  
  // 查 IDB:这个视频是否在「已下载」状态
  const task = await findTaskByWorkId(workId);
  if (task?.status === 'completed') {
    setOfflineAvailable(true);  // UI 显示"⬇ 离线可看"badge
  }
}, [workId]);
```

UI 上给个绿色 badge(类似 YouTube Premium 的「已下载」)。

### 5.4 进度保留

- 离线播放时,`currentTime` 跟在线一致(都是 `<video>.currentTime`)
- 已有的 sessionStorage 槽位状态持久化(见 L1 方案 L3)继续生效
- 关页面重开:从 sessionStorage 恢复 `currentTime` → 跳到对应 segment → SW cache 命中 → 继续播

---

## 6. UI 改动

### 6.1 下载浮窗(`src/components/download/DownloadFloatingPanel.jsx`)

跟之前方案基本一致,只把文案改一下:

```
┌──────────────────────────────┐
│ ▼ 下载中 (1)             ✕  │
├──────────────────────────────┤
│ ━━━━━━━━━━━░░░░░░░  62%     │
│ my-video.mp4 · 24MB / 38MB  │
│ 剩余约 12s · ⏸ 暂停         │
└──────────────────────────────┘
```

完成后:
```
┌──────────────────────────────┐
│ ✓ 已下载 · 离线可看     ✕  │
│ my-video.mp4 · 38 MB         │
└──────────────────────────────┘
```

**不再有"保存到磁盘"按钮**。

### 6.2 Library 列表

新增分组「**已下载 / 离线可看**」(在「我的作品」下方):

- 列表项:封面 + 标题 + ⬇️ 绿色 badge + 大小
- 点击播放:在线 / 离线都能看(走同一播放路径)
- 滑卡片删除:调 `cache.delete(segUrl)` 释放空间

### 6.3 详情页 / SparkMode 顶部

- 在线:正常播
- 离线 + 已下载:顶部多一条"⬇ 离线可看"绿色标签
- 离线 + 未下载:全屏占位"网络不可用,无法观看" + 「返回」按钮

### 6.4 文案 / i18n 调整

| 旧文案 | 新文案 |
|---|---|
| "Downloading..." | "下载中..." (不变) |
| "Save to Disk" | (移除) |
| "Download failed" | "下载失败,网络异常" |
| "Saved to Downloads" | "已下载,可离线观看" |

---

## 7. 边界 / 边界 / 边界

| 场景 | 处理 |
|---|---|
| R2 直链视频 | **不支持离线**(`downloadVideo` 抛错),但仍可在线看;UI 给用户明确提示 |
| 用户登录态过期 | 任务 `status='failed'`,`errorMessage='Login expired'`,不自动重试 |
| iOS Safari Private Mode | SW 不可用 → 走 fallback「此浏览器模式不支持离线下载」 |
| 多个 Tab 同时下同一视频 | IDB `streamUid` 唯一检测,第二个 tab 订阅 IDB changes 显示同一进度 |
| CF Stream 视频被作者删除 | 下载中 404 → 任务标 `failed`,不退避重试;已下载的视频再次播放时,缺失段会失败,UI 提示「视频源已更新」 |
| 用户取消下载 | `status='cancelled'`,保留 IDB 记录 24h,SW cache 里的部分 segment 30d 后自然过期 |
| Storage Quota 超限 | `navigator.storage.estimate()` 检查 → 超 80% 弹窗让用户清理;新下载任务拒绝 |
| 单视频 > 500MB | 拒绝离线,提示「视频过大,暂不支持离线」 |
| 视频被重新编码(同 UID) | CF Stream segment URL 改 hash,旧 cache 失效;hls.js 拉新 URL → 走 SW cache 流程重新缓存 |
| Manifest 里的 segment URL 是相对路径 | `parseSegmentUrls` 解析时用 `new URL(seg, variantUrl)` 转绝对,避免 SW 缓存相对路径键名错位 |

---

## 8. 实施步骤 + 风险评估

| 步骤 | 文件 | 风险 | 收益 | 工时 |
|---|---|---|---|---|
| 1 | `public/sw.js` v101+ 新增 `PREFETCH_VIDEO` message handler + manifest 解析 | **中** — manifest 解析器要写对 | 大 | 1 天 |
| 2 | 新建 `src/utils/downloadIdb.js`(IDB CRUD) | 低 | 基础 | 0.5 天 |
| 3 | 新建 `src/utils/downloadFetcher.js`(触发 SW postMessage) | 低 | 基础 | 0.5 天 |
| 4 | 重写 `src/utils/downloadVideo.js`(主入口,API 兼容) | 中 — 3 个 caller 要回归 | — | 0.5 天 |
| 5 | `LibraryPage.jsx` / `SparkMode.jsx` / `SeriesDetailPage.jsx` UI 文案调整 + badge | 低 | 中 | 0.5 天 |
| 6 | `UnifiedVideoPlayer.jsx` 离线检测 + 进度条 fallback | 中 — hls.js 错误处理边界条件 | 中 | 1 天 |
| 7 | `DownloadFloatingPanel.jsx` 新建 | 低 | 大(UX) | 1 天 |
| 8 | 真机测:断网 / 切 WiFi / 杀进程 / 跨 Tab / 隐私模式 | — | 验收 | 1 天 |

**总计**:**6 天**。比上一版(8-9 天)少 2-3 天,核心原因:
- ❌ 不再需要 `downloadChunker.js`(8MB chunk 状态机)
- ❌ 不再需要 `downloadManager.js`(暂停/恢复/重试的复杂状态机)
- ❌ 不再需要 IndexedDB 的 byte range 精确追踪
- ✅ 直接复用 L1 SW cache,**新 SW 代码量极小**

---

## 9. 验收

### 9.1 自动化(可写 Playwright 测,后续)

- 点下载 → 等 100% → 杀网络 → 仍能播完
- 下载中关闭页面,重开 → Library 看到"已完成"
- 同一视频下 2 次:第 2 次秒完成(SW cache 命中)

### 9.2 手动测 checklist(部署后)

```bash
# 1. 在线点下载
# 期望:浮窗出现,进度 0% → 100%,完成后 "已下载,可离线观看"

# 2. 关闭网络(DevTools → Network → Offline)
# 期望:已下载的视频仍能播;未下载的视频播不了

# 3. 杀浏览器进程,重开
# 期望:Library → 已下载列表保留,点击播 → 离线可看

# 4. 跨 Tab:Tab A 下载到 50%,Tab B 进入 Library
# 期望:Tab B 订阅 IDB 看到 A 的进度;无重复请求

# 5. R2 直链视频点下载
# 期望:报错"此视频暂不支持离线"

# 6. iOS Safari Private Mode
# 期望:浮窗提示"此模式不支持离线",但仍可在线看

# 7. 500MB+ 大视频点下载
# 期望:拒绝 + 提示"视频过大"
```

### 9.3 Metrics 埋点

```javascript
// /api/analytics/download-completed
{
  work_id, file_size, time_to_complete_ms, network_type,
  retries: 0,  // 简化为只数整体重试次数,不做 byte range 重试
}

// /api/analytics/download-failed
{ work_id, error_type, partial_cached_bytes }
```

---

## 10. 与原方案(L1 视频播放 + L2 断点续传)的差异

| 维度 | 上一版(断点续传) | 本版(离线缓存) |
|---|---|---|
| **本质** | 下载 mp4 整段,断点续传 | 把 HLS segment 全缓存,边下边播 |
| **存到磁盘** | ✅ 触发"保存到相册" | ❌ **不触发**,只是浏览器 cache |
| **状态机** | preparing / downloading / paused / completed / failed / cancelled | preparing / downloading / completed / failed / cancelled(去掉 paused) |
| **断点续传** | byte range 精确恢复 | 不需要,SW 自然 0ms 命中 |
| **拼 mp4** | 完成后 `assembleFromCache` → Blob | **不要** |
| **IndexedDB schema** | 含 `downloadedRanges: [start, end][]` | 只有 `cachedSize: number` |
| **L1 SW 复用** | 独立 `uvera-downloads-v1` cache | **完全共用 L1 的 3 个 cache** |
| **工时** | 8-9 天 | **6 天** |
| **复杂度** | 高(mp4 拼接 + 状态机 + 暂停) | 低(走 HLS 边播边下,只是把"被动缓存"变"主动预取") |

**核心简化点**:
- 上一版试图用 `Range` 断点续传拼 mp4 整段 → 复杂
- 本版承认 mp4 整段没价值,只缓存 HLS 流 → 用浏览器原生的「流式下载 + 边播」即可

---

## 11. 已知未做 / 风险

| 项 | 说明 |
|---|---|
| 跨设备续传 | 本期不做,需要服务端任务表 |
| 视频源更新自动重下 | 本期不做,用户点重新下载按钮触发 |
| 下载时显示视频预览 | 本期不做,SparkMode 进该视频时直接走预取的 segment 播(可能延迟 1-2s) |
| 多视频并发下载 | 默认 1 个,后续可加 2-3 并发 |
| 视频可"收藏"而非"下载" | 这是另一种产品形态,本期不做(让用户区分"收藏"+"下载") |
| Storage Quota 不准确 | `navigator.storage.estimate()` 在 Safari 上报告值偏小,误判可能让用户无法下载 |
| iOS Safari PWA 切后台 SW 暂停 | iOS SW 后台运行限制 ~30s,长视频下载到一半会被杀;需用 Background Sync API 续(本期不做) |
| SW 解析 HLS manifest 跟 hls.js 解析不一致 | hls.js 可能选不同 variant tier(我们选 720p),导致 SW 缓存的 segment 跟播放 tier 不一致 → 用户切 1080p 时,1080p segment 仍需在线拉。**Mitigation**:SW 也缓存所有 variant 的 segment(成本翻倍)或强制用 720p variant 离线(产品决策) |

---

## 12. 参考资料

- [MDN - Service Worker message 协议](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_service_workers#custom_messages)
- [HLS 规范 - RFC 8216](https://datatracker.ietf.org/doc/html/rfc8216)
- [Cloudflare Stream - HLS variants](https://developers.cloudflare.com/stream/viewing-videos/displaying-videos/)
- [Background Sync API](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)
- 项目内 `src/utils/downloadVideo.js`(当前实现,本方案会重写)
- `public/_worker.js` `/api/stream/enable-download` + `/api/stream/download-proxy` 路由
- `docs/plan/2026-06-15-mobile-h5-video-cache-optimization.md`(L1 视频播放优化,共用 SW v101)
- `plan/discover-video-loading-optimization.md`(Discover 加载优化,协同)
