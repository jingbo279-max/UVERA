---
title: 移动端 App(iOS + Android)— Design Spec
type: spec
status: draft
owner: fei
created: 2026-06-06
updated: 2026-06-06
tags: [mobile, capacitor, ios, android, app, iap]
---

# 移动端 App(iOS + Android)— Design Spec

> 本 spec 详细设计 **Phase 1(Capacitor 壳)**,并给出整个移动端工程的 4 阶段拆分作为上下文。
> P2–P4 各自会再出独立 design spec + plan。

## 背景

UVERA 当前是**纯 Web**(README + 产品文档明载"无 iOS/Android 客户端"):React 19 + Vite SPA,单个 Cloudflare Worker 后端(`public/_worker.js`,~12k 行,60+ 个 `/api/*`),Supabase 管登录(JWT)+ 数据。已具备:PWA(`manifest.json` + `sw.js`)、移动优先 UI(791px 断点、`BottomTabBar`、SparkMode 抖音式竖向沉浸刷视频)、hls.js + iOS 原生 HLS 视频、Quick Mode AI 创作链路、Stripe 支付。

**目标**:在现有基础上做原生 iOS + Android App,首版即全功能(含 AI 创作),上全球 App Store + Google Play。

## 已定决策(brainstorm 结论)

| 维度 | 决策 |
|---|---|
| 技术壳 | **Capacitor 封装现有 web**(方案 A);SparkMode 视频流真机实测不够顺时,再把该页原生化(方案 C,后备) |
| 支付 | **全量原生 IAP(RevenueCat,iOS + Google Play)**;web 端仍用 Stripe |
| 目标市场 | **全球 App Store + Google Play**(不做国产安卓商店) |
| v1 范围 | **全功能**,含 AI 创作 |

## 总架构

```
┌─────────────── 原生 App 壳(iOS Xcode / Android Gradle)───────────────┐
│  Capacitor 运行时                                                       │
│   ├─ WebView ── 加载打进包的 web(dist/,bundled assets,本地、可离线)  │
│   │            └─ 调用 https://uvera.ai/api/*(绝对地址,非同源)        │
│   └─ 原生插件桥:IAP(RevenueCat)/ 推送 / 相机相册 / deep-link / 分享   │
└───────────────────────────────────────────────────────────────────────┘
            │ HTTPS /api/*                         │ IAP 收据
            ▼                                       ▼
   Cloudflare Worker(public/_worker.js)── Supabase / R2 / Stream / BytePlus
```

- **加载方式**:`vite build` 产物**打进原生包**(bundled assets),WebView 本地加载 → 可离线、过审友好。发版链路 `vite build → npx cap sync`。v1 走商店发版,OTA 热更(如 Capgo)留作后续可选。
- **API base**:打包版 web 不能用同源 `/api/*`,需指向 `https://uvera.ai/api/*`。
- **原生能力层**:Capacitor 插件,web 代码按平台(web vs native)切换行为。
- App 内**隐藏 `/admin/*`**;手机壳里恒为移动沉浸模式(现有 ≤791px 逻辑天然命中)。

## 阶段拆分(各自独立 spec → plan → 实现)

| 阶段 | 内容 | 产出 |
|---|---|---|
| **P1 壳跑通(本 spec)** | Capacitor 接入 + bundled assets + API base + 图标/启动屏/安全区 + webview 视频验证。双端真机/TestFlight 跑现有全功能。**不提审** | 能装的 App |
| P2 原生 IAP | RevenueCat + 商店产品(token 包=消耗型、订阅=自动续订、剧集解锁映射)+ Worker 收据校验 + 购买抽象层(native→IAP / web→Stripe) | App 内能买 |
| P3 原生能力 | 推送(APNs/FCM)、原生相机/相册(创作上传)、deep-link/Universal Links、原生 Apple/Google 登录(满足 §4.8) | 原生体验 |
| P4 合规 + 上架 | UGC 举报/拉黑 + 内容审核、隐私标签/政策、商店素材、提审 | 正式上线 |
| P5(可选) | 方案 C:SparkMode 原生视频(仅当 P1 实测刷视频不够顺) | 热点优化 |

---

# Phase 1 详细设计(本 spec 实现范围)

## P1 目标 / 非目标

**目标**:把现有 web 全功能跑成**可安装的原生 iOS + Android App**(模拟器 + 真机 + TestFlight/内部轨),验证 webview 内的视频播放与完整流程。

**非目标(归后续阶段)**:原生 IAP(P2)、推送/原生相机/deep-link/原生登录(P3)、UGC 合规与提审(P4)、SparkMode 原生视频(P5)。**P1 产物不提交商店**。

## P1 组件/单元(各有单一职责 + 接口 + 依赖)

### 1. Capacitor 接入 + 原生工程
- **职责**:`capacitor.config.ts`(appId/appName/webDir=`dist`/server 配置)+ `ios/`(Xcode)+ `android/`(Gradle)原生工程,均提交进 uvera 仓库。
- **接口**:`npx cap sync` 把 `dist/` + 插件同步进原生工程;`npx cap open ios|android` 打开做商店构建。
- **依赖**:`@capacitor/core`、`@capacitor/cli`、`@capacitor/ios`、`@capacitor/android`;本机需 Xcode(iOS)+ Android Studio/JDK(Android)。

### 2. 构建流水线
- **职责**:在现有 `npm run build` 后增一步 `cap sync`,新增 App 构建脚本。
- **接口**:`npm run build:app`(= 带 `VITE_API_BASE=https://uvera.ai` 的 vite build + `cap sync`)。**web 部署链路(`npm run deploy`)不变**,`VITE_API_BASE` 默认空 = 同源。
- **依赖**:单元 1、单元 3。

### 3. API base 抽象(关键)
- **职责**:消除"同源 `/api/*`"假设。引入构建期 `VITE_API_BASE`(web=空、App=`https://uvera.ai`)+ 一个 `apiUrl(path)` helper,把现有所有 `/api/*` fetch 调用点统一加前缀。
- **接口**:`apiUrl('/api/wallet/balance')` → web 返回 `/api/wallet/balance`、App 返回 `https://uvera.ai/api/wallet/balance`。
- **依赖**:Worker 侧 CORS 需把 App 来源(`capacitor://localhost`(iOS)/ `https://localhost`(Android))加入允许列表;凡是 App 会调的 `/api/*` 端点都要回正确 CORS 头(含带 `Authorization` 的预检)。
- **影响面**:`src/api/*`、`index.jsx`、各页面里写死 `/api/...` 的 fetch(P1 plan 阶段需全量盘点替换;`neoaiService.js:17` 已有 localhost 分支可作参照)。

### 4. 平台判断模块
- **职责**:统一一个 `platform.js`:`isNative()` / `getPlatform()`(基于 `Capacitor.isNativePlatform()` / `getPlatform()`),供全站按平台切行为(支付、相机、分享等)。
- **接口**:`isNative()→bool`、`isIOS()`/`isAndroid()`。
- **依赖**:`@capacitor/core`。后续 P2/P3 大量依赖它。

### 5. WebView 配置
- **职责**:确保 webview 能内联播放 HLS:iOS `allowsInlineMediaPlayback`、`mediaTypesRequiringUserActionForPlayback` 放开自动播；Android WebView 媒体/MSE 设置;安全区(notch/底部 home bar)走现有 `env(safe-area-inset-*)`。
- **依赖**:单元 1 的 capacitor.config + 原生工程设置。

### 6. App 图标 / 启动屏 / 状态栏
- **职责**:用 `@capacitor/assets` 从一套源图生成双端图标 + 启动屏;`@capacitor/status-bar` 配状态栏样式(沉浸态深色)。现有 PWA `manifest.json` 的 icons 可作素材起点。
- **依赖**:单元 1。

### 7. App 内隐藏 admin
- **职责**:native 平台下不暴露 `/admin/*` 入口(用单元 4 的 `isNative()` gate 掉路由/入口)。
- **依赖**:单元 4。

### 8. 支付占位策略(P1)
- **职责**:P1 不接 IAP,但要为 P2 留干净接缝。引入 `purchaseProvider` 抽象的**占位**:web → 现有 Stripe;native → P1 暂复用同一 Stripe 实现(仅供内部测试,**P1 不提审故合规**),并经抽象接缝标注"native 购买待 P2 IAP 接管"。
- **接口**:`getPurchaseProvider()`(P1 返回 stub/web 实现,P2 注入 RevenueCat 实现)。
- **理由**:确保 P2 只替换 provider 实现、不动调用方。**红线:带 Stripe 购买 UI 的 native 包绝不提交 App Store/Play。**

## 数据流(P1)

1. 用户开 App → Capacitor 加载包内 `dist/index.html` → React 应用启动。
2. 应用所有 `/api/*` 调用经 `apiUrl()` → `https://uvera.ai/api/*` → Worker → Supabase/R2/Stream/BytePlus(与 web 完全一致的后端,零改动)。
3. 登录:Supabase JWT(邮箱密码在 webview 内可直接工作);OAuth(Google/Apple)回跳在 P1 视为**待验证风险**(见下),原生化归 P3。
4. 视频:Discover/SparkMode 经 hls.js(Android WebView)/ 原生 HLS(iOS WKWebView)在 webview 内播放。

## 关键风险 + 缓解

| 风险 | 缓解 |
|---|---|
| **webview 刷视频性能**(尤其低端安卓) | P1 真机实测;不够顺 → P5 方案 C 把 SparkMode 原生化(不影响其它页) |
| **OAuth 在 webview 回跳**(Google/Apple 登录) | P1 优先验证邮箱登录;若 OAuth 在 webview 不通,记为已知项,原生登录(ASWebAuthenticationSession / 原生 Apple Sign-In + `supabase.signInWithIdToken`)在 P3 解决 |
| **iOS WKWebView 并发视频解码器上限** | SparkMode 3 槽设计已为此优化;保留 C 作后备 |
| **CORS / 预检**:App 跨源调 Worker | 单元 3 在 Worker 给 App 来源加白名单 + 正确预检响应;P1 plan 阶段逐端点核对 |

## P1 验证(完成判据)

双端各出一个可安装包,在**模拟器 + 至少一台真机**上:
- ✅ App 能装、能启动、加载现有 web 应用;
- ✅ 邮箱登录通(拿到 JWT、能调通 `/api/*`,如 `/api/wallet/balance`);
- ✅ Discover/SparkMode 刷视频能播(记录真机顺滑度,作为是否要 C 的依据);
- ✅ 创作流(Quick Mode)能进、能发起生成、能出片;
- ✅ `/admin/*` 在 App 内不可见;
- ✅ 图标/启动屏/状态栏/安全区正常;
- ✅ `npm run deploy`(web)不受影响(`VITE_API_BASE` 默认空 = 同源)。

## P1 外部依赖 / 前置(需团队侧准备,我无法代办)

- **Apple Developer Program** 账号($99/年)— iOS 构建/签名/TestFlight 必需。
- **Google Play Console** 账号($25 一次性)— Android 内部轨必需。
- 本机工具链:Xcode(iOS)、Android Studio + JDK(Android)。
- 签名证书 / provisioning(P1 用开发证书 + 内部分发即可,正式签名归 P4)。

## P1 未决小项(实现前需你确认)

- **App ID / 包名**:建议 `com.uvera.app`(iOS bundle id + Android applicationId 一致)?
- **App 显示名**:`UVERA`?
- **最低 OS 版本**:已有 decision《drop iOS16》→ iOS 最低取 17?Android `minSdk` 取多少(如 24 = Android 7)?
- **图标素材**:直接用现有 PWA icons 起手,还是 Leon 出一套 App 专用图标?

## 测试策略

- 单元 3(apiUrl):小型纯函数测 + 全量调用点盘点清单(plan 阶段产出)。
- 端到端:模拟器 + 真机手测上面"完成判据"清单;视频顺滑度真机录屏留证。
- 回归:`npm run deploy` 后 `curl https://uvera.ai/` 验证 web 未被 App 改动影响(`VITE_API_BASE` 默认空)。
