---
title: 移动端 App P1(Capacitor 壳)Implementation Plan
type: plan
status: active
owner: fei
created: 2026-06-06
updated: 2026-06-06
tags: [mobile, capacitor, ios, android, app]
---

# 移动端 App P1(Capacitor 壳)Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把现有 UVERA web 全功能跑成可安装的原生 iOS + Android App(内部/TestFlight 轨,不提审),验证 webview 内视频播放与完整流程。

**Architecture:** Capacitor 把 `vite build` 产物打进原生包(bundled assets);打包版 web 经 `apiUrl()` 调 `https://uvera.ai/api/*`(绝对地址);Worker 加全局 CORS 预检;原生工程(`ios/` + `android/`)进仓库。

**Tech Stack:** Capacitor 6、Vite 7、React 19、Cloudflare Worker、`@capacitor/assets`。

设计依据:[`mobile-app-design.md`](mobile-app-design.md)。

---

## 工作假设(可改)

- **App ID / 包名**:`com.uvera.app`(iOS bundleId = Android applicationId)
- **App 显示名**:`UVERA`
- **最低 OS**:iOS 17(承接《2026-04-27-drop-ios16-support》)、Android `minSdk 24`(Android 7)
- **图标**:Leon 出的 App 专用图标(已通过 TeamChat 通知,thread `mobile-app`)未到位前,P1 先用现有 PWA icons 占位,到位后替换(Task 10)

## 前置(团队侧,非代码,需先备好)

- Apple Developer Program 账号($99/年)+ 本机 Xcode
- Google Play Console 账号($25 一次性)+ 本机 Android Studio + JDK 17
- `wrangler login` 已 OAuth(改 Worker 需要)

## CLAUDE.md 纪律(执行时必须遵守)

- **⛔ 禁止 `git add -A` / `.` / `commit -a`** —— 每次 commit 显式列本任务改的文件(本仓多 session 并行)。
- **⛔ 本计划不跑 `npm run deploy`**(那是 web 生产部署)。P1 只做 App 构建。
- 改 `index.jsx` 只 add `index.jsx` 且确认 staged diff 只含本段。

---

## Task 1: 安装 Capacitor + 初始化配置

**Files:**
- Modify: `package.json`(devDependencies + 不动现有 scripts)
- Create: `capacitor.config.ts`

- [ ] **Step 1: 装 Capacitor**

Run:
```bash
npm install --save-dev @capacitor/cli@^6 && npm install @capacitor/core@^6 @capacitor/ios@^6 @capacitor/android@^6
```
Expected: 安装成功,`package.json` 出现这四个依赖。

- [ ] **Step 2: 写 capacitor.config.ts**

Create `capacitor.config.ts`:
```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.uvera.app',
  appName: 'UVERA',
  webDir: 'dist',
  ios: {
    // HLS 需要内联播放(否则 iOS 进全屏原生播放器)
    contentInset: 'never',
  },
  android: {
    // 允许 http 资源混入(仅开发期排查用;生产资源都是 https)
    allowMixedContent: false,
  },
};

export default config;
```

- [ ] **Step 3: 验证 CLI 可用**

Run: `npx cap --version`
Expected: 打印版本号(如 `6.x.x`),无报错。

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json capacitor.config.ts
git commit -m "feat(app): 接入 Capacitor + capacitor.config.ts(com.uvera.app)"
```

---

## Task 2: API base 纯函数 `joinApiBase` + `apiUrl`(TDD)

**Files:**
- Create: `src/lib/joinApiBase.js`(纯函数,可 node 测)
- Create: `src/lib/apiBase.js`(Vite 感知,读 `import.meta.env`)
- Test: `scripts/test/joinApiBase.test.mjs`(无测试框架 → node 一次性脚本)

- [ ] **Step 1: 写失败测试**

Create `scripts/test/joinApiBase.test.mjs`:
```js
import assert from 'node:assert/strict';
import { joinApiBase } from '../../src/lib/joinApiBase.js';

assert.equal(joinApiBase('', '/api/x'), '/api/x');                                  // web 同源
assert.equal(joinApiBase('https://uvera.ai', '/api/x'), 'https://uvera.ai/api/x');  // app
assert.equal(joinApiBase('https://uvera.ai/', '/api/x'), 'https://uvera.ai/api/x'); // base 尾斜杠
assert.equal(joinApiBase('https://uvera.ai', 'api/x'), 'https://uvera.ai/api/x');   // path 无前斜杠
console.log('joinApiBase: all pass');
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node scripts/test/joinApiBase.test.mjs`
Expected: FAIL —— `Cannot find module '.../src/lib/joinApiBase.js'`。

- [ ] **Step 3: 写纯函数实现**

Create `src/lib/joinApiBase.js`:
```js
// 纯函数:web 同源时 base 为空 → 原样返回;app 构建时 base=绝对地址 → 拼前缀。
// 无 import.meta,故可在 node 下直接测。
export function joinApiBase(base, path) {
  if (!base) return path;
  const b = String(base).replace(/\/+$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${b}${p}`;
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node scripts/test/joinApiBase.test.mjs`
Expected: PASS —— 打印 `joinApiBase: all pass`。

- [ ] **Step 5: 写 Vite 感知封装**

Create `src/lib/apiBase.js`:
```js
import { joinApiBase } from './joinApiBase.js';

// web 部署:VITE_API_BASE 未设 → 空 → 同源 /api/*
// app 构建:build:app 注入 VITE_API_BASE=https://uvera.ai → 绝对地址
export const API_BASE = (import.meta.env?.VITE_API_BASE || '').replace(/\/+$/, '');

export const apiUrl = (path) => joinApiBase(API_BASE, path);
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/joinApiBase.js src/lib/apiBase.js scripts/test/joinApiBase.test.mjs
git commit -m "feat(app): apiUrl/joinApiBase —— /api 绝对地址抽象(web 同源 / app 指向 uvera.ai)"
```

---

## Task 3: 把 81 处 `/api/` fetch 调用点改走 `apiUrl()`

**Files:**(12 个,共 81 处 bare `/api/` fetch)
- Modify: `src/api/supabaseClient.js`、`src/api/neoaiService.js`、`src/api/dramaPayService.js`
- Modify: `src/pages/SubscriptionPage.jsx`、`src/pages/SettingsPage.jsx`、`src/pages/CreatorEarningsPage.jsx`、`src/pages/StoryGeneratorPage.jsx`、`src/pages/LegalIndexPage.jsx`
- Modify: `src/pages/admin/AdminDashboard.jsx`、`src/pages/admin/DramaAdminViews.jsx`(admin 在 App 内隐藏,但一并改保持一致)
- Modify: `src/components/ReportContentModal.jsx`、`src/components/LegalDocModal.jsx`

- [ ] **Step 1: 列出所有调用点**

Run: `rg -n "fetch\(\s*[\`'\"]/api/" src index.jsx --no-ignore -g '!node_modules'`
Expected: 列出 81 处。

- [ ] **Step 2: 逐文件改写 + 加 import**

转换规则(对每处):`fetch('/api/foo', …)` → `fetch(apiUrl('/api/foo'), …)`;模板串同理 `fetch(\`/api/foo/${id}\`)` → `fetch(apiUrl(\`/api/foo/${id}\`))`。
每个被改文件顶部加(相对路径按文件位置):
```js
import { apiUrl } from '../lib/apiBase';     // src/pages/*、src/components/* 用 '../lib/apiBase'
// src/api/* 用 './apiBase' ; index.jsx 用 './src/lib/apiBase'
```
另外 `src/api/neoaiService.js:17` 的 `UPLOAD_WORKER_URL` 常量也改:
```js
const UPLOAD_WORKER_URL = apiUrl('/api/upload');
```
（删掉原来的 `window.location.hostname === 'localhost' ? ...` 三元 —— 本机开发用 `npm run dev` 仍同源,app 构建走 apiUrl 前缀,统一。）

- [ ] **Step 3: 完成度检查 —— 不能再有裸 `/api/` fetch**

Run: `rg -n "fetch\(\s*[\`'\"]/api/" src index.jsx --no-ignore -g '!node_modules' | wc -l`
Expected: `0`。

- [ ] **Step 4: 构建不破**

Run: `npm run build`
Expected: `✓ built`,无报错(验证所有 import 路径正确、无语法错)。

- [ ] **Step 5: Commit**

```bash
git add src/api/supabaseClient.js src/api/neoaiService.js src/api/dramaPayService.js \
  src/pages/SubscriptionPage.jsx src/pages/SettingsPage.jsx src/pages/CreatorEarningsPage.jsx \
  src/pages/StoryGeneratorPage.jsx src/pages/LegalIndexPage.jsx \
  src/pages/admin/AdminDashboard.jsx src/pages/admin/DramaAdminViews.jsx \
  src/components/ReportContentModal.jsx src/components/LegalDocModal.jsx
git commit -m "refactor(app): 全部 /api fetch 走 apiUrl() —— 支持 app 跨源调 uvera.ai"
```

---

## Task 4: Worker 全局 CORS 预检(app 跨源 + Authorization)

**问题:** app 从 `capacitor://localhost`(iOS)/ `https://localhost`(Android)跨源调 `https://uvera.ai/api/*`,带 `Authorization` header 会触发 preflight。现有各端点 OPTIONS 返回的 `corsHeaders` **缺 `Access-Control-Allow-Headers`** → 预检失败。最小且低风险的修法:在 Worker 路由最前面加**全局 OPTIONS 短路** + 给所有响应补 CORS 头。

**Files:**
- Modify: `public/_worker.js`(fetch handler 顶部,URL 路由链之前)

- [ ] **Step 1: 定位 fetch handler 入口**

Run: `rg -n "async fetch\(|export default \{" public/_worker.js | head`
记下 `async fetch(request, env` 那一行的行号 N，以及紧随其后 `const url = new URL` 的位置。

- [ ] **Step 2: 在路由链之前插入全局 CORS 预检短路**

在 `const url = new URL(request.url)` 之后、第一个 `if (url.pathname === ...)` 之前,插入:
```js
    // ── 全局 CORS:支持移动 App(capacitor://localhost / https://localhost)跨源调用 ──
    //   现有各端点 Allow-Origin 多为 '*',但 OPTIONS 预检缺 Allow-Headers → 带
    //   Authorization 的请求会被浏览器/WebView 拦。这里统一短路所有 OPTIONS 预检。
    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      });
    }
```
（实际 GET/POST 响应已带 `Access-Control-Allow-Origin: '*'`,故只需补全预检即可。）

- [ ] **Step 3: 本地起 Worker**

Run: `npm run preview`
Expected: `wrangler dev` 起在本地(记下端口,通常 8787 或 8976)。

- [ ] **Step 4: curl 验证预检通过**

Run(把 PORT 换成上一步端口):
```bash
curl -s -i -X OPTIONS "http://localhost:PORT/api/wallet/balance" \
  -H "Origin: https://localhost" \
  -H "Access-Control-Request-Method: GET" \
  -H "Access-Control-Request-Headers: authorization,content-type" | grep -i "access-control"
```
Expected: 看到 `Access-Control-Allow-Origin: *` + `Access-Control-Allow-Headers: Authorization, Content-Type` + `204`。

- [ ] **Step 5: Commit**

```bash
git add public/_worker.js
git commit -m "feat(worker): 全局 /api OPTIONS 预检(补 Allow-Headers)—— 支持移动 App 跨源调用"
```

---

## Task 5: `build:app` 构建脚本（注入 VITE_API_BASE）

**Files:**
- Modify: `package.json`(scripts)

- [ ] **Step 1: 装 cross-env(跨平台传环境变量)**

Run: `npm install --save-dev cross-env`

- [ ] **Step 2: 加 build:app 脚本**

在 `package.json` 的 `scripts` 加:
```json
"build:app": "cross-env VITE_API_BASE=https://uvera.ai npm run build && cap sync",
```
（`npm run build` 已含 copy-ffmpeg + generate-version + gen-zhtw-locales + vite build;此处仅注入 VITE_API_BASE 并在 build 后 `cap sync` 同步进原生工程。**web 部署的 `npm run deploy` 不变**,VITE_API_BASE 默认空=同源。）

- [ ] **Step 3: 验证 web 构建仍同源(没被 app 变量污染)**

Run: `npm run build && grep -rc "https://uvera.ai/api" dist/assets/*.js | head`
Expected: 普通 `npm run build` 产物里**不应**出现写死的 `https://uvera.ai/api`(因为 VITE_API_BASE 为空)。

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "feat(app): build:app 脚本(VITE_API_BASE=https://uvera.ai + cap sync)"
```

---

## Task 6: 添加 iOS + Android 原生工程

**Files:**
- Create: `ios/`(Xcode 工程,提交进仓库)
- Create: `android/`(Gradle 工程,提交进仓库)

- [ ] **Step 1: 先出一份 app 构建产物(cap add 需要 webDir 存在)**

Run: `npm run build:app`
Expected: `dist/` 生成;`cap sync` 提示尚无平台(正常,下一步加)。

- [ ] **Step 2: 加 iOS + Android 平台**

Run:
```bash
npx cap add ios && npx cap add android
```
Expected: 生成 `ios/App/…`(Xcode)+ `android/…`(Gradle),并自动 `cap sync`(把 dist 拷进去)。

- [ ] **Step 3: 设最低 OS 版本**

- iOS:`ios/App/App.xcodeproj` → 在 Xcode 里把 `IPHONEOS_DEPLOYMENT_TARGET` 设 `17.0`(或改 `ios/App/Podfile` 顶部 `platform :ios, '17.0'`)。
- Android:`android/app/build.gradle` 里 `minSdkVersion 24`。

- [ ] **Step 4: Commit 原生工程**

```bash
git add capacitor.config.ts ios android .gitignore
git commit -m "feat(app): 添加 iOS(Xcode)+ Android(Gradle)原生工程,minOS iOS17/Android24"
```
（注:Capacitor 默认 `.gitignore` 会忽略 `ios/App/Pods` 等;保留工具生成的 ignore。）

---

## Task 7: WebView 内联视频播放配置（HLS）

**Files:**
- Modify: `ios/App/App/Info.plist`
- Modify: `capacitor.config.ts`(如需)

- [ ] **Step 1: iOS 允许内联 + 自动播放**

在 `ios/App/App/Info.plist` 加(若 Capacitor 未默认开):
```xml
<key>WKAppBoundDomains</key>
<array><string>uvera.ai</string></array>
```
并确认 Capacitor 的 WKWebView `allowsInlineMediaPlayback=true`、`mediaTypesRequiringUserActionForPlayback` 不含 video(Capacitor 6 默认内联开启;如被全屏接管再显式配)。

- [ ] **Step 2: Android WebView 媒体设置**

确认 `capacitor.config.ts` 不强制要求用户手势播放(Capacitor 默认 `android` WebView `mediaPlaybackRequiresUserGesture` 为 false 走自动播)。如发现需手势,在原生 `MainActivity` 配 `webView.settings.mediaPlaybackRequiresUserGesture = false`。

- [ ] **Step 3: 同步 + 验证(真机/模拟器,留到 Task 11 统一验)**

Run: `npx cap sync`
本步验证并入 Task 11 的"Discover 刷视频能播"。

- [ ] **Step 4: Commit**

```bash
git add ios/App/App/Info.plist capacitor.config.ts
git commit -m "feat(app): WebView 内联 HLS 播放配置(iOS WKAppBoundDomains + 内联媒体)"
```

---

## Task 8: 平台判断模块 + App 内隐藏 admin

**Files:**
- Create: `src/lib/platform.js`
- Modify: `src/main.jsx:113-114`(admin 路由)

- [ ] **Step 1: 平台模块**

Create `src/lib/platform.js`:
```js
import { Capacitor } from '@capacitor/core';

export const isNative = () => Capacitor.isNativePlatform();      // app 壳内 = true
export const getPlatform = () => Capacitor.getPlatform();        // 'ios' | 'android' | 'web'
export const isIOS = () => getPlatform() === 'ios';
export const isAndroid = () => getPlatform() === 'android';
```

- [ ] **Step 2: native 下不注册 admin 路由**

在 `src/main.jsx` 顶部加 `import { isNative } from './lib/platform';`,把 admin 两条路由用条件渲染包起来:
```jsx
{!isNative() && <Route path="/admin" element={<AdminLogin />} />}
{!isNative() && <Route path="/admin/dashboard" element={<AdminDashboard />} />}
```
（App 内访问 `/admin` 将落到默认/404,不暴露后台。）

- [ ] **Step 3: 构建不破**

Run: `npm run build`
Expected: `✓ built`。

- [ ] **Step 4: Commit**

```bash
git add src/lib/platform.js src/main.jsx
git commit -m "feat(app): platform 模块 + App 内隐藏 /admin 路由"
```

---

## Task 9: 购买 provider 抽象占位（P2 IAP 接缝）

**Files:**
- Create: `src/lib/purchase/index.js`

- [ ] **Step 1: 写抽象 + web 占位实现**

Create `src/lib/purchase/index.js`:
```js
import { isNative } from '../platform';

// P1 占位:web 与 native(内部测试)都委托现有 Stripe 流程。
// P2 将注入 RevenueCat 实现替换 native 分支 —— 调用方只认这层接口,无需再改。
// 红线:带 Stripe 购买 UI 的 native 包绝不提交 App Store/Play(P1 不提审)。
export function getPurchaseProvider() {
  // P2: if (isNative()) return revenueCatProvider;
  return webStripeProvider;
}

const webStripeProvider = {
  kind: 'stripe-web',
  // 现阶段调用方仍直接走各自的 Stripe checkout(createUcoinsCheckout 等);
  // 此对象只作 P2 替换锚点 + 平台标记,P1 不改变现有购买行为。
  isNativePlaceholder: isNative(),
};
```

- [ ] **Step 2: 构建不破**

Run: `npm run build`
Expected: `✓ built`。

- [ ] **Step 3: Commit**

```bash
git add src/lib/purchase/index.js
git commit -m "feat(app): 购买 provider 抽象占位(P2 RevenueCat 接缝;P1 仍走 Stripe,不提审)"
```

---

## Task 10: App 图标 + 启动屏（@capacitor/assets）

**Files:**
- Create: `assets/`(源图)+ 工具生成的 iOS/Android 图标资源

- [ ] **Step 1: 装 assets 工具**

Run: `npm install --save-dev @capacitor/assets`

- [ ] **Step 2: 放源图**

把 Leon 的 5 个 PNG 放进 `assets/`:`icon-only.png`(1024²,不透明无圆角)、`icon-foreground.png`+`icon-background.png`(1024² 安卓自适应两层)、`splash.png`+`splash-dark.png`(2732²)。
**若 Leon 图标未到位**:先从 `public/`(现有 PWA 512² icon)放大/补一张 `icon-only.png` 占位,到位后重跑本任务覆盖。

- [ ] **Step 3: 生成双端图标/启动屏**

Run: `npx capacitor-assets generate`
Expected: 生成 `ios/App/App/Assets.xcassets/...` + `android/app/src/main/res/...` 全套图标 + 启动屏。

- [ ] **Step 4: 同步**

Run: `npx cap sync`

- [ ] **Step 5: Commit**

```bash
git add assets ios/App/App/Assets.xcassets android/app/src/main/res
git commit -m "feat(app): App 图标 + 启动屏(@capacitor/assets 生成)"
```

---

## Task 11: 构建 + 真机/模拟器验证（P1 完成判据）

**Files:** 无(验证任务)

- [ ] **Step 1: 出最新 app 构建**

Run: `npm run build:app`
Expected: `✓ built` + `cap sync` 完成。

- [ ] **Step 2: iOS 跑模拟器 + 真机**

Run: `npx cap open ios` → Xcode 选模拟器/真机 Run。
（真机需 Apple Developer 账号签名;首次在设备「设置→通用→VPN与设备管理」信任开发者。）

- [ ] **Step 3: Android 跑模拟器 + 真机**

Run: `npx cap open android` → Android Studio Run。

- [ ] **Step 4: 逐项手测完成判据(双端各跑一遍,记录结果)**

- [ ] App 能装、能启动、加载现有 web 应用
- [ ] 邮箱登录通(拿到 JWT,能调通 `/api/wallet/balance` 等)
- [ ] Discover/SparkMode 刷视频能播 —— **录屏记录真机顺滑度**(作为是否上 P5 方案 C 的依据)
- [ ] 创作流(Quick Mode)能进、能发起生成、能出片
- [ ] App 内访问 `/admin` 不暴露后台
- [ ] 图标/启动屏/状态栏/安全区(notch/底部条)正常
- [ ] OAuth(Google/Apple)登录:**记录 webview 内是否可用**;不可用是已知项,归 P3 原生登录

- [ ] **Step 5: 验证 web 未受影响**

Run: `npm run build && curl -s http://localhost:4173/ >/dev/null 2>&1 || true`
更可靠:确认普通 `npm run build` 产物不含写死 `https://uvera.ai/api`(同 Task 5 Step 3)。web 生产由独立的 `npm run deploy` 负责,**P1 不部署 web**。

- [ ] **Step 6: 记录 P1 结论**

把"刷视频顺滑度 / OAuth-in-webview 是否可用 / 待 P2-P4 项"记进 `docs/engineering/mobile-app-design.md` 或一条 TeamChat,作为 P2 起点。

---

## Self-Review(plan 对 spec 的覆盖核对)

- **Capacitor 接入 + bundled assets**:Task 1、6 ✓
- **API base 抽象 + 81 调用点 + Worker CORS**:Task 2、3、4 ✓
- **构建流水线 build:app**:Task 5 ✓
- **平台判断 + 隐藏 admin**:Task 8 ✓
- **WebView 视频配置**:Task 7 ✓
- **图标/启动屏/安全区**:Task 10(+ 安全区走现有 CSS env())✓
- **支付占位接缝**:Task 9 ✓
- **完成判据验证**:Task 11 ✓
- **外部依赖(账号/工具链)**:前置段 ✓
- 类型/命名一致性:`apiUrl`/`joinApiBase`/`isNative`/`getPurchaseProvider` 跨任务一致 ✓
- 无占位符:每步含可执行命令或完整代码 ✓
