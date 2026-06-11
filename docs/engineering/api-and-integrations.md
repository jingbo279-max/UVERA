---
title: 前后端 API 与第三方接口 参考
type: reference
status: active
owner: Claude
created: 2026-06-11
updated: 2026-06-11
tags: [api, integrations, backend, third-party, worker]
---

# 前后端 API 与第三方接口

> UVERA 是 **React SPA(前端)→ Cloudflare Worker(`public/_worker.js`,单文件后端,if-链路由)→ Supabase + 一批第三方服务**。
> 本文列:① 前端调后端的 **`/api/*` 端点**;② 后端调的 **第三方 API + 所需 env/secret**。
> 端点鉴权/参数以 `public/_worker.js` 为准;本文给清单与约定。二创(ugc/remix/`/r/`)相关端点已 PARK 出 main,见 memory `project_ugc_remix`,**不在当前 worker**。

---

## 0. 鉴权图例

| 标记 | 含义 | 实现 |
|---|---|---|
| 🌐 | 公开 | 无需登录 |
| 🔑 | 登录 | `requireUser`/`requireUserLocal`(Supabase JWT,前端 `Authorization: Bearer <access_token>`) |
| 🛡️ | 管理员 | `isCallerAdmin`(`user_metadata.is_admin`)或 `X-Admin-API-Token`(脚本) |
| ✍️ | 签名/回调 | Stripe webhook 签名校验,非用户调用 |

前端统一封装见 `src/api/`(`supabaseClient.js` + 各 service:`neoaiService`/`walletService`/`creationGrant…` 等),都走 `authedHeaders()` 带 token。

---

## 1. 前后端 API 端点(worker `/api/*`)

### 钱包 / 积分 / 代币
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/wallet/balance` | GET | 🔑 | U-Coin 钱包余额 |
| `/api/wallet/checkout` | POST | 🔑 | U-Coin 充值 → Stripe Checkout Session(metadata 带 order_id) |
| `/api/credits/claim-daily` | POST | 🔑 | 领每日 credits |
| `/api/credits/claim-share` | POST | 🔑 | 分享领 credits |
| `/api/tokens/claim-daily` | POST | 🔑 | 领每日 token(Tokens×Ucoin 合并线) |
| `/api/lite/next-price` | GET | 🔑 | lite 阶梯价 |

### 支付(Stripe)
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/stripe/checkout` | POST | 🔑 | 订阅 Checkout Session |
| `/api/stripe/customer-portal` | POST | 🔑 | Stripe Customer Portal 链接 |
| `/api/stripe/webhook` | POST | ✍️ | Stripe 事件回调(`checkout.session.completed` 充值/买断到账、`charge.refunded` 退款级联)。验 `STRIPE_WEBHOOK_SECRET` 签名 |

### 短剧 / 系列 / 单集(drama paywall)
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/series/save` `/publish` `/archive` | POST | 🔑 | 剧集保存/发布/归档(owner) |
| `/api/series/:id/checkout-bundle` | POST | 🔑 | 整剧买断 → Stripe Checkout |
| `/api/episodes/:id/unlock` | POST | 🔑 | 单集解锁(走 `wallet_unlock_episode` RPC,扣 U-Coin) |
| `/api/episodes/:id/access` | GET | 🔑 | 是否已解锁/有权访问 |

### 用户上传视频
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/user-videos/init-upload` | POST | 🔑 | 校验版权确认 → mint CF Stream **tus** 一次性上传 URL(`Upload-Length`/`Upload-Metadata`) |
| `/api/user-videos/finalize` | POST | 🔑 | 上传完成 → 置 `status=pending_review` |
| `/api/internal-video/init-upload` | POST | 🔑 | 内部(series episode)上传,无 finalize 审核钩子 |

### AI 生成(视频 / 图像 / 文本)
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/volcengine/video/submit` | POST | 🔑 | BytePlus Seedance 视频生成(文/图生),含真人降级→私有资产库 fallback |
| `/api/volcengine/video/status/:taskId` | GET | 🔑 | 轮询生成任务,`succeeded` 取 video_url |
| `/api/generate-image` | POST | 🔑 | GPT-image-2 多模态出图(prompt + 多参考图 + 画质/分辨率,服务端 3–6 credit 定价) |
| `/api/generate-storyboard` | POST | 🔑 | 分镜图(GPT-image) |
| `/api/generate-character-board` | POST | 🔑 | 角色设定图 |
| `/api/generate-ideas` | POST | 🔑 | 创意点子 |
| `/api/generate-multi-segment-script` | POST | 🔑 | 多段镜头脚本 |
| `/api/optimize-prompt` | POST | 🔑 | 提示词优化 |
| `/api/describe-image` | POST | 🔑 | 图片描述(Gemini) |
| `/api/expand-character-seed` | POST | 🔑 | 角色种子扩写 |
| `/api/extract-photo-demographics` | POST | 🔑 | 照片人口属性提取 |
| `/api/video-models` | GET | 🔑 | 可用视频模型/价格 |

### CF Stream / 媒体 / 代理
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/stream/direct_upload` | POST | 🔑 | mint CF Stream direct upload ticket |
| `/api/stream/upload-from-url` | POST | 🔑 | 远端 URL → CF Stream(成片永久化) |
| `/api/stream/enable-download` | POST | 🔑 | 开启 Stream 视频的 mp4 下载 |
| `/api/stream/download-proxy` | GET | 🔑 | 下载代理 |
| `/api/stream/set-poster-frame` | POST | 🔑 | 设封面帧 |
| `/api/mirror-to-r2` | POST | 🔑 | 把远端资源镜像到 R2 |
| `/api/proxy-image` `/api/proxy-asset` | GET | 🌐 | 图片/资源代理(绕 CORS / 防盗链 / 给 BytePlus 拉图) |
| `/api/neo-oss-sts` | POST | 🔑 | mint Neodomain 阿里云 OSS STS 临时凭证 |
| `/api/byteplus/certify-asset` | POST | 🔑 | 主动把素材认证进 BytePlus 私有资产库 → `asset://<id>` |

### 内容举报 / 帮助
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/content-reports/submit` | POST | 🔑 | 用户举报内容 |
| `/api/help/articles` | GET | 🌐 | 帮助中心文章 |

### 创作者结算
| 端点 | 方法 | 鉴权 | 说明 |
|---|---|---|---|
| `/api/creator/settlements` `/:id` | GET/POST | 🔑 | 创作者收益看板 / 确认结算 |

### 管理员(全 🛡️)
- **用户**:`/api/admin/users/{list,ban,update-role}`
- **订单**:`/api/admin/orders/{list,details,refund,refund-context,void}`
- **结算**:`/api/admin/settlements`、`/api/admin/settlements/generate`、`/api/admin/settlements/:id`
- **对账**:`/api/admin/stripe/reconcile`、`/api/admin/stripe/reconcile/import`、`/api/admin/drama/refund`
- **内容**:`/api/admin/user-videos/{list,review}`、`/api/admin/content-reports/resolve`、`/api/admin/check-stream-status`、`/api/admin/migrate-videos-to-stream`
- **系统设置**:`/api/admin/system-settings`、`/api/admin/system-settings/update`(AI key/model、汇率、白名单等)
- **发放**:`/api/admin/grant-credits`、`/api/admin/grant-tokens`
- **获客成本**:`/api/admin/acquisition-costs`、`/api/admin/acquisition-costs/:id`
- **第三方自测**:`/api/admin/byteplus/test`、`/api/admin/openai/test`、`/api/admin/email/test`
- **TeamChat(内部 IM)**:`/api/admin/team-chat/{filter,messages,send,set-status,mark-read}`(支持 `X-Admin-API-Token` 脚本路径)

> 静态/特殊:`/ffmpeg/ffmpeg-core.wasm`(前端 ffmpeg.wasm 资源)。SPA 路由与静态资源由 `env.ASSETS` 兜底。

---

## 2. 第三方 API 集成

| 服务 | Base URL | 用途 | 鉴权 / env(`*` = 也可在 `system_settings` 配,admin UI 可改) |
|---|---|---|---|
| **Supabase** | `…wjhdsodlxekvhpahascs.supabase.co` | Postgres(PostgREST `/rest/v1`)、Auth(`/auth/v1`)、Storage | `SUPABASE_URL`;写入用 `SUPABASE_SERVICE_ROLE_KEY`(绕 RLS),验 session 用 `SUPABASE_ANON_KEY` |
| **Stripe** | `api.stripe.com` | 订阅 + U-Coin 充值结账、Customer Portal、webhook | `STRIPE_SECRET_KEY`(Bearer);webhook 验 `STRIPE_WEBHOOK_SECRET`;价格 `STRIPE_PRICE_*`(7 个档位) |
| **Cloudflare API** | `api.cloudflare.com/client/v4` | CF Stream 管理:direct_upload、**tus 上传**、enable-download、poster、迁移 | `CF_API_TOKEN`(Bearer,**须含 Stream:Edit 权限**)+ `CF_ACCOUNT_ID` |
| **CF Stream(播放)** | `videodelivery.net` / `iframe.cloudflarestream.com` | HLS manifest(`/manifest/video.m3u8`)/ iframe 嵌入 | 公开(uid) |
| **Cloudflare R2** | `asset.uvera.ai`(public domain) | 对象存储(生成图/资产/成片) | Worker binding `env.BUCKET`(R2,名 `uvrera`) |
| **BytePlus Seedance(Ark)** | `ark.ap-southeast.bytepluses.com/api/v3` | AI 视频生成(文/图生视频) | `ARK_API_KEY`*(Bearer);模型端点 `seedance_fast/standard_endpoint`*(system_settings) |
| **BytePlus Asset Library** | `open.ap-southeast-1.byteplusapi.com` | 私有资产库:真人/敏感素材过审 → `asset://<id>`(绕 URL 抓取审核) | `ARK_AK`*+`ARK_SK`*(**V4 签名**);project `byteplus_asset_project`*(默认 HKBAIZE-005) |
| **Neodomain(Gemini relay)** | `ga.neodomain.cn` / `story.neodomain.cn` / `dev.neodomain.cn` | Gemini 图文生成(分镜/角色板/文案/图片描述);story=分镜流;OSS STS 中转 | `NEODOMAIN_GA_API_KEY`(Bearer);模型 `GEMINI_TEXT/IMAGE_MODEL`(+`_FALLBACKS` 自动降级链) |
| **OpenAI** | `api.openai.com` | GPT-image-2 出图(storyboard / freemode / character) | key/model 走 `system_settings`(`openai_api_key`/`openai_image_model`/`…quality`),env fallback |
| **Aliyun OSS** | `wlpaas.oss-cn-shanghai.aliyuncs.com` | Neodomain 侧图片上传中转 | 经 `/api/neo-oss-sts` mint 的 STS 临时凭证 |
| **Resend** | `api.resend.com` | 事务邮件(退款/审核通知等) | `RESEND_API_KEY`;`FROM_EMAIL`/`FROM_NAME`/`SUPPORT_EMAIL` |
| **Anthropic(Claude)** | `api.anthropic.com` | Claude(内部 admin/chat 辅助) | `ANTHROPIC_API_KEY`;`CLAUDE_CHAT_MODEL` |

> CDN(非 API):`unpkg.com`(前端 ffmpeg.wasm 等)、`platform.openai.com`(文档链接)。

---

## 3. worker 所需 env / secret(部署必配)

`wrangler secret put <NAME>` 配以下(敏感),非敏感(模型名等)可在 `wrangler.jsonc` 的 `vars` 或 `system_settings` 表配:

- **Supabase**:`SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`SUPABASE_ANON_KEY`
- **Stripe**:`STRIPE_SECRET_KEY`、`STRIPE_WEBHOOK_SECRET`、`STRIPE_PRICE_*`(creator/starter/studio 月年 + lite_trial)
- **Cloudflare**:`CF_API_TOKEN`(Stream:Edit)、`CF_ACCOUNT_ID`
- **BytePlus**:`ARK_API_KEY`、`ARK_AK`、`ARK_SK`(或在 system_settings:`byteplus_ark_api_key`/`byteplus_ark_ak`/`byteplus_ark_sk`/`byteplus_asset_project`)
- **Neodomain/Gemini**:`NEODOMAIN_GA_API_KEY`、`GEMINI_TEXT_MODEL`、`GEMINI_IMAGE_MODEL`(+`_FALLBACKS`)
- **OpenAI**:`system_settings.openai_api_key`(env fallback)
- **邮件**:`RESEND_API_KEY`、`FROM_EMAIL`、`FROM_NAME`、`SUPPORT_EMAIL`、`SMTP_PASS`
- **Claude**:`ANTHROPIC_API_KEY`、`CLAUDE_CHAT_MODEL`、`CLAUDE_ADMIN_API_TOKEN`(TeamChat 脚本)
- **其它**:`STREAM_WATERMARK_UID`(free/lite 水印)
- **bindings**(`wrangler.jsonc`):`ASSETS`(静态资源)、`BUCKET`(R2)

> 相关:私有资产库流程见 `docs/engineering/seedance-private-asset-library.md`;部署纪律见 CLAUDE.md / `docs/engineering/DEPLOY-POLICY.md`。
