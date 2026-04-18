# Mobile 规范

> 客户确认（2026-04-18）：移动端浏览器（非 iOS 原生 App）是核心目标平台。
> 所有新开发的 component 和页面必须同时考虑手机端体验。

**最后更新**：2026-04-18

---

## 一、目标平台

| 平台 | 优先级 | 说明 |
|------|-------|------|
| 手机浏览器（Android Chrome / iOS Safari）| 🔴 核心 | 客户明确要求，与桌面端同等重要 |
| 平板浏览器（iPad Safari / Android Tablet）| 🟡 重要 | 现有 Tablet 断点已覆盖基础适配 |
| 桌面浏览器（Chrome / Safari / Firefox）| 🟡 重要 | 现有基础完善 |
| iOS / Android 原生 App | ⬜ 暂不在范围 | 当前阶段仅做 Web |

---

## 二、Breakpoint 体系

```
Phone   < 792px   → isSmallScreen = true,  SIDEBAR_MODE.OVERLAY
Tablet  792–1311px → isMediumScreen = true, SIDEBAR_MODE.MINI
Desktop ≥ 1312px  → isDesktop = true,      SIDEBAR_MODE.FULL
```

代码定义：`src/hooks/useMediaQuery.js` + `src/hooks/useSidebarState.js`

**约定**：
- 所有 layout-level 的响应式逻辑通过 `isSmallScreen` prop 传递，**不在 component 内部写 Tailwind breakpoint**
- 例外：device-specific 的 CSS 修复（如 iOS input zoom）可以直接在 `@layer base` 里用 media query

---

## 三、主导航模式

> ✅ 已确认并实施（2026-04-18）：方案 B — 底部 Tab Bar

| 方案 | 描述 | 状态 |
|------|------|------|
| **A — 汉堡抽屉** | 保留 sidebar overlay，NavigationBar 左侧汉堡按钮 | 保留作为辅助入口（Profile/Settings 等）|
| **B — 底部 Tab Bar** ✅ | 手机端渲染底部浮动 Tab Bar（5 个主导航项）| **已实施** |

**实施细节**：
- 组件：`src/design-system/composites/BottomTabBar.jsx`
- 布局：左 pill（4 个 nav tab）+ 右 pill（Profile 独立圆形按钮）
- Tab 顺序（左→右）：Spark (StarFour) / Explore (SquaresFour) / Library (CardsThree) / Create (MagicWand)
- 右侧独立 pill：Profile (UserCircle)
- **图标风格：纯图标，无文字标签**（参考 Instagram / X / Seed Dance，2026-04-18 确认）
- `glass-nav-pill`：高不透明毛玻璃，light `rgba(248,248,252,0.90)` / dark `rgba(28,28,36,0.92)`
- 激活态：indigo-600 颜色 + `fill` weight + 轻透明 pill 背景
- 仅在 `isSmallScreen && !lightboxItem` 时渲染
- Sidebar 在手机端保留 overlay 模式，作为辅助入口（汉堡按钮）

---

## 四、已实施的移动端修复

| 日期 | 修复内容 | 文件 |
|------|---------|------|
| 2026-04-18 | `h-screen` → `h-dvh`，修复 iOS Safari 地址栏截断 | `index.jsx` |
| 2026-04-18 | 全局 `input { font-size: max(16px, 1em) }`，防止 iOS 输入框 zoom | `tokens/index.css` |
| 2026-04-18 | 全局 `-webkit-tap-highlight-color: transparent`，移除点击灰色闪烁 | `tokens/index.css` |
| 2026-04-18 | Auth 页 globe 按钮改用 `btn-icon-muted`，修复方形 artifact | `AuthPage.jsx` |
| 2026-04-18 | BottomTabBar 组件（方案B）实施，手机端主导航 | `composites/BottomTabBar.jsx`, `index.jsx` |

---

## 五、开发约定（Mobile-First Rules）

### 新建 component 必须考虑

- [ ] 在 iPhone 14 Pro（390px）下是否正常显示？
- [ ] touch target 最小 44×44px（适用于所有可交互元素）
- [ ] 没有依赖 hover 的核心功能（hover 在 touch 设备无效）
- [ ] 滚动容器使用 `overflow-y-auto` + `overscroll-y-none`（防止穿透滚动）
- [ ] 不使用 `position: fixed` + `height: 100vh`，改用 `h-dvh` 或 `inset-0`

### 字体 & 间距

- 输入框 `font-size` 最小 16px（全局已设，通常无需额外处理）
- 手机端正文建议 ≥ 14px（`text-sm`），标题 ≥ 16px（`text-base`）
- 点击区域 padding 在手机端适当增大（用 `isSmallScreen` 条件控制）

### 性能

- `backdrop-filter` 在低端 Android 设备性能较差，避免在 critical path 上叠加过多 glass 层
- 视频背景：`.mov` 仅支持 Apple 设备，`.mp4` 才是跨平台标准，所有背景视频替换为 `.mp4`
- 首屏动画在 `prefers-reduced-motion: reduce` 时应降级

### iOS Safari 特殊处理

| 问题 | 解决方案 | 状态 |
|------|---------|------|
| 100vh 含地址栏高度 | 改用 `h-dvh` / `min-h-dvh` | ✅ 已修 |
| 输入框 focus 自动 zoom | `font-size: max(16px, 1em)` | ✅ 已修 |
| 点击 tap highlight | `-webkit-tap-highlight-color: transparent` | ✅ 已修 |
| 视频 autoplay | `muted` + `playsInline` 属性 | ✅ 已有 |
| 橡皮筋滚动穿透 | `overscroll-y-none` 滚动容器 | ✅ 已有 |
| `position: fixed` 键盘弹出位移 | 避免在 fixed 容器内放输入框，或用 `interactive-widget=resizes-content` meta | 🟡 待验证 |

---

## 六、待办事项

- [x] 确认主导航模式（方案 B）→ 已实施 BottomTabBar
- [ ] 验证 Hero 区域在手机端的性能和布局
- [ ] 所有背景视频素材替换为 `.mp4` 格式
- [ ] NavigationBar 在窄屏（< 400px）的溢出问题排查
- [ ] Lightbox / GridPlayer 在手机端的交互验证
- [ ] `prefers-reduced-motion` 降级处理
- [ ] 建立移动端 Figma frame（目前设计稿以桌面为主）
