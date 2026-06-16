# AWS 视频存储 POC — 分片播放是否比 Cloudflare Stream 更快/更稳

> 目的:验证「用 AWS（S3 + CloudFront + MediaConvert）预切片静态 HLS」能不能解决
> Cloudflare Stream 那个 ~1.26s 分片 TTFB 问题。结论先行 + 可直接跑的 demo。

---

## TL;DR（结论先行）

- **可行,而且对「冷打包」这个具体问题是真的更好。** CF Stream 的 HLS 分片是**按需现场打包**的——每个 `(视频,清晰度,分片)` 第一次被请求才打包(~1s),之后才缓存。AWS 的做法是**用 MediaConvert 提前把整条视频转码+切片成静态文件**放 S3,前面挂 CloudFront。这样一个分片请求要么是 **CloudFront 边缘命中(几十 ms)**,要么冷 miss 是**回源 S3 拉一个静态对象(几十~几百 ms)**——**全链路没有任何按需打包/转码**。最坏情况从「~1s 打包」降到「拉个静态文件」,**方差收敛**,这正是你要的「分片请求更稳/更快」。(研究 high 置信)

- **代价:不是 drop-in。** CF Stream 是「上传→转码→自适应 HLS→全球 CDN→播放器」一条龙;AWS 要你**自己拼**:MediaConvert 转码任务 + S3 存所有清晰度 + CloudFront(CORS / 缓存策略 / OAC 签名)+ 播放器支持任意 `.m3u8`。

- **成本:小规模能接近 $0,大流量会比 CF Stream 贵。**
  - CloudFront 有 **永久免费层 1TB/月出口 + 1000 万请求**(不是 12 个月限时,已确认)→ 小目录 + 轻流量可以 $0。
  - 但出口超过 1TB 后 **$0.085/GB(美/欧)、APAC ~$0.114/GB**,这是 AWS 视频大流量账单的大头。
  - MediaConvert **没有免费层**:SD $0.0075/min、HD ×2($0.015/min)、4K ×4。
  - CF Stream = $5/千分钟存储 + $1/千分钟播放(按观看分钟计,**重流量时反而比 AWS 出口费便宜**)。
  - 1000 条 × 30s 小目录 + ~250GB/月:**AWS ≈ $0–25/月**(大头在免费层内,一次性转码 ~$7.5) vs **CF Stream ≈ $3/月**。同数量级,谁更省看流量曲线。

- **⚠️ 公平对比的前提(很重要):** 你已经给 CF Stream 加了**服务端预热**。CF Stream **热了之后也快**,优势主要在「冷/首次」那一下。所以正确的对比是 **「CF Stream + 预热」 vs 「AWS 静态」**,而不是「CF Stream 冷」 vs「AWS」——否则对 CF Stream 不公平,会高估 AWS 的收益。

- **我的建议:先用这个 demo 实测海外分片 TTFB**(别用你国内 dev 机,会被绕路污染),再决定要不要做这次架构迁移。

---

## demo 里有什么

| 文件 | 作用 |
|---|---|
| `benchmark.html` | **核心**。同一视频左右各播一遍(CF Stream vs AWS CloudFront),用 hls.js 逐分片测 **TTFB / 下载 / 首帧时间**,直接回答「分片请求是否更快」。纯前端,双击即开。 |
| `transcode-to-hls.sh` | ffmpeg 把 mp4 → 多档自适应 fMP4(CMAF)HLS + `master.m3u8`(和 CF Stream 同格式)。横竖屏都支持。 |
| `upload-to-s3.sh` | 把转码产物传 S3,自动设对 HLS 的 `Content-Type` / `Cache-Control`(.m3u8 和 .m4s mime 设错是 S3 托管 HLS「播不了」的头号原因)。 |

---

## 怎么跑(端到端)

### 0. 准备一个 mp4
随便一条短视频。想和线上同一条对比,就从 DevTools Network 里下一个原始 mp4,或拿生成侧的源 mp4。

### 1. 本地转码（不花钱，不需要 AWS）
```bash
brew install ffmpeg          # 如果没装
cd demo/aws-video-poc
./transcode-to-hls.sh input.mp4 ./out
# 产物:./out/master.m3u8 + ./out/stream_0|1|2/(init.mp4 + seg_*.m4s)
```
> 想先看 demo 长什么样、不搭 AWS:可以直接 `npx serve ./out` 本地起个静态服务,
> 把 `benchmark.html` 的 B 填 `http://localhost:3000/master.m3u8` 先跑通(这只是本地,
> 测不出 CDN 效果,但能验证转码 + 播放器链路对)。

### 2. 传到 S3 + CloudFront（需要 AWS 账号）
> 这步需要你的 AWS 账号——**我不能替你输入 AWS 凭据**(安全规则:云密钥得你自己来)。
> 一次性准备:建一个 S3 bucket;建一个 CloudFront distribution 源指向该 bucket;
> 加一个响应头策略带 CORS(`Access-Control-Allow-Origin: *`、`Methods: GET,HEAD`)。

```bash
aws configure                                  # 配好你的 key
./upload-to-s3.sh ./out s3://你的bucket/vid1
# → https://<distribution>.cloudfront.net/vid1/master.m3u8
```

### 3. 对比测速
打开 `benchmark.html`(双击或拖进浏览器):
- **A** 填线上 CF Stream 的 manifest:`https://videodelivery.net/<uid>/manifest/video.m3u8`
  (DevTools Network 里点一个正在播的视频就能复制到)
- **B** 填上一步的 CloudFront `master.m3u8`
- 点 **「同时跑两边」**,看每片的 **TTFB 中位数 / p95 / 首帧时间**。
- 点 **「清缓存重测」** 看冷/热差异。

### 4. ⚠️ 真实结论要用海外视角
你在国内测,两边都会被「中国→远端 PoP」污染。要可信结论:
- 用 **WebPageTest.org** 选 **Virginia / London / Frankfurt** 节点跑 `benchmark.html`(或分别跑两个 URL),或
- 从一台**海外服务器** `curl -w "%{time_starttransfer}\n" -o /dev/null -s <segment-url>`。
- 看响应头 `x-cache`(CloudFront:`Hit/Miss from cloudfront`)和 `cf-cache-status`(CF Stream)判断冷/热。

---

## 诚实的 caveat（⚠️ 对抗验证后：AWS 的「更好」很可能并不成立）

「预切片静态 HLS 消除了按需打包」这个**原理**没错（high 置信）。但我们对「**所以 AWS 实测更快/更稳**」这个**结论**做了对抗性验证（两个独立 reviewer 专门去 refute），**两个都判定结论不成立（holds=false）**，理由很扎实：

1. **CF Stream 并不是每个分片都现场打包。** Cloudflare 用了分层缓存 + 请求合并（coalescing）+ **预测性预取**（请求第 N 片会触发第 N+1 片的编码）。冷成本主要只在**第一片**，后续片大多已是边缘命中——和静态对象一样快。
2. **你已经把 CF Stream 的冷打包 penalty 在服务端干掉了。** `public/_worker.js` 的 `prewarmStreamRenditions()` 在转码 ready 后就预热起播档——正好抹平了 AWS 唯一的理论优势（冷首片）。
3. **热路径两者本质相同**：CF Stream 热 = CF 边缘命中；AWS 热 = CloudFront 边缘命中，都是几十 ms。
4. **AWS 反而可能更糟**：S3 单区域回源、没开 Origin Shield 时，远端 PoP 冷 miss 的回源 RTT 不小；小/冷门目录命中率低、回源更频繁。

**AWS 唯一真能赢的窄缝**：你**没法可靠预热**（预热失败 / 赛跑输给首个观众 / 只热了起播档但观众跳到没热的清晰度或靠后分片）时，CF Stream 那次真·冷打包（~0.5–1.3s）确实比 CloudFront 命中差。

### 所以这个 demo 现在的定位变了

不是「证明 AWS 更好」，而是 **「先部署你已写好的 CF Stream 预热，再用这个 benchmark 在海外节点量：CF Stream（已预热）和 AWS 静态 之间还有没有**有意义的残差**」**。
- 没有（很可能）→ **别迁**，CF Stream + 预热就够，省一次大工程。
- 海外实测仍有稳定可见差距 → 再认真评估迁移。

⚠️ **基准必须是「CF Stream **已部署预热**」，不是「CF Stream 冷」。** 拿冷的 CF Stream 比 AWS 不公平，会得出错误结论。

---

## 如果实测确实更好、要接进 App（最小代码改动，demo 不需要)

当前播放器只认 `videodelivery.net / cloudflarestream.com`(`isStreamUrl`),CloudFront 的 `.m3u8`
会被当普通直链丢给原生 `<video>`,Chrome 放不了。接入只需 ~6–10 行:

1. `src/utils/streamUrl.js` 加 `export const isHlsUrl = (u) => /\.m3u8(\?|$)/i.test(u || '');`
2. `src/components/UnifiedVideoPlayer.jsx`:让 hls.js 分支对「裸 .m3u8」也触发,并把
   `hls.loadSource(manifestUrl)` 的 `manifestUrl = hlsUrl || src`(CloudFront 的 URL 本身就是 manifest,
   不走 uid→manifest 映射)。CF Stream 老路径不受影响。

`recommended_content.video` 是纯字符串,存 CloudFront `.m3u8` 不用改 schema。
(注:别让迁移端点把它又 copy 回 CF Stream——那个 skip-filter 只认 CF 域名,CloudFront URL 会被当「待迁移」,接入时要把 `isHlsUrl` 也加进跳过条件。)

---

## 成本速算(数量级)

| 项 | AWS | Cloudflare Stream |
|---|---|---|
| 存储 | S3 $0.023/GB·月(短视频几乎可忽略) | $5 / 千分钟 |
| 转码 | MediaConvert SD $0.0075/min,HD ×2,4K ×4(**无免费层**,一次性) | 免费(含在产品里) |
| 出口/播放 | CloudFront **前 1TB/月永久免费**,超出 $0.085/GB(美欧)/ $0.114(APAC) | $1 / 千观看分钟 |
| 1000×30s 小目录 + ~250GB/月 | ≈ **$0–25/月** | ≈ **$3/月** |
| 重流量(如 10TB/月出口) | ≈ **$850/月** 出口费为主 | 按观看分钟,通常更省 |

> 一句话:**小规模 AWS 能蹭免费层接近 $0;重流量 CF Stream 的按分钟计费更划算。** 钱不是这次的核心,**分片 TTFB 才是**——所以先 benchmark。
