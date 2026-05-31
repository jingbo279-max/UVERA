---
title: Uvera Design System Context — Claude.ai Design Tool 协作包
type: reference
status: active
owner: Leon
created: 2026-05-09
updated: 2026-05-18
tags: [design-system, iterations]
---

# Uvera Design System Context — Claude.ai Design Tool 协作包

> **Date**: 2026-05-09
> **Status**: 上传给 Claude.ai design tool 用作 isolated preview baseline。
> **Scope**: Create 频道背景 6 步调节器 + Layout 重构（SegmentedControl-card pattern）。

---

## 🎯 当前调试目标

### Task A — Create 频道背景 6 步调节器（已 wire 好 6 个 CSS vars）
### Task B — Create 频道 Layout 重构
- 3 大块 (Create a Series / Quick Create / Creative Canvas) 改成 **SegmentedControl-style cards** 置于页面**中上部**
- 点击切换后**对应内容在页面中下部呈现**
- 前两块（Create a Series / Quick Create）会有大幅度调整

---

## 🎨 Task A: 6 个背景调节器（CSS Custom Properties）

### Selector 范围（仅修改这一段）
```css
[data-channel="create"] { /* 6 vars defined here */ }
.dark [data-channel="create"] { /* dark overrides */ }
```

### 6 个调节器变量

| Var | 当前 light | 当前 dark | 说明 |
|---|---|---|---|
| `--create-corner-vignette-alpha` | `0.12` | `0.22` | Step 1: 左上 + 左下 corner 暗角强度 |
| `--create-spotlight-y` | `67%` | `67%` | Step 2: 中心椭圆 Y 位置（0%=顶 / 100%=底）|
| `--create-spotlight-w` | `76%` | `76%` | Step 3: 椭圆宽度 |
| `--create-spotlight-h` | `58%` | `58%` | Step 3: 椭圆高度 |
| `--create-spotlight-alpha` | `0.42` | `0.16` | Step 4: spotlight 主 alpha |
| `--create-top-light-alpha` | `0.18` | `0.12` | Step 5: 顶部漫射光 alpha |
| `--create-fog-start` | `75%` | `75%` | Step 6: 雾起点 Y（从顶 0% 算）|
| `--create-fog-end-alpha` | `0.32` | `0.42` | Step 6: 雾底部 alpha |

### Color Tokens（一般不动）

```css
--create-bg                    /* base bg color: light #a8b4bd / dark #2c3138 */
--create-corner-color          /* RGB triplet: light "60,70,80" / dark "0,0,0" */
--create-spotlight-color       /* light "252,242,215" warm cream / dark "255,235,195" */
--create-top-light-color       /* light "252,245,225" / dark "255,240,200" */
--create-fog-color             /* light "80,88,95" / dark "0,0,0" */
--create-grain-opacity         /* grain layer override: 0.06 */
```

### 完整 CSS 实现（6-layer mesh）

定义在 `src/design-system/tokens/backgrounds.css` `[data-channel="create"]`。共 5 个 mesh layers + 1 grain layer：

1. **Top-center 漫射光**（Step 5）：`radial-gradient ellipse 32% 48% at 50% 0%`
2. **Top-left corner vignette**（Step 1）：`radial-gradient ellipse 50% 50% at 0% 0%`
3. **Bottom-left corner vignette**（Step 1）：`radial-gradient ellipse 50% 50% at 0% 100%`
4. **Fog fade**（Step 6）：`linear-gradient to bottom` 5-stop smooth
5. **Center warm spotlight**（Step 2/3/4）：`radial-gradient ellipse W H at 50% Y`

### Design Reference
- **orriso.com 浏览器窗口**（Leon 第一张参考）— light 高调灰 + atmospheric
- **Gemini 生成雾化背景**（Leon 第二张参考）— 冷蓝灰 + warm cream 大椭圆 + horizon
- **当前实测**（v5）— 介于两者之间，待 design tool 微调

---

## 🏗️ Task B: Create 频道 Layout 重构 baseline

### 当前 layout（要改的）
`src/pages/StoryGeneratorPage.jsx` 的 landing section（line 2015-2075）：

```jsx
{creationLevel === 'select' && !(isContinuation || isRecast) ? (
  <div>
    <h1>Start your creation</h1>
    <p>Choose a flow that fits the work you have in mind.</p>
    <div className="grid grid-cols-3 gap-X">
      <Card onClick={() => setCreationLevel('series')}>Create a Series</Card>
      <Card onClick={() => setCreationLevel('quick')}>Quick Create</Card>
      <Card disabled>Creative Canvas (BETA)</Card>
    </div>
  </div>
) : creationLevel === 'series' ? (
  <SeriesWizard />
) : (
  <QuickCreateWizard />
)}
```

### 新 layout 目标
```
┌────────────────────────────────────────┐
│           CREATE 频道                   │
│  ┌──────────────────────────────┐      │
│  │  ▼ SegmentedControl Cards    │      │ ← 中上部
│  │  [Series] [Quick] [Canvas]   │      │   3 段 segmented，
│  │   (active 高亮)              │      │   类似当前 SegmentedControl
│  └──────────────────────────────┘      │   但更大 / 卡片式
│                                        │
│  ┌──────────────────────────────┐      │
│  │   选中段对应的 content       │      │ ← 中下部
│  │   (Series wizard / Quick     │      │   前两块大改，
│  │    wizard / Canvas placeholder)│    │   Canvas 维持
│  └──────────────────────────────┘      │
└────────────────────────────────────────┘
```

### 关键约束
- **使用现有 SegmentedControl 组件** (`src/design-system/composites/SegmentedControl.jsx`) 作为基底
  - 但样式扩大为 "card" 级别（含 icon + title + description）
  - 现有 SegmentedControl 是纯文字 iOS spec，需要 design 一个 "card variant"
- **State 沿用**：`creationLevel` ('select' | 'series' | 'quick')，但新 layout 没有 'select' 中间态 — 改默认 'series' (or 'quick')
- **Sub-flow content 在下半页**：选中 segment 对应的 wizard 即时显示
- **回到 landing reset 机制保留**：`location.state.freshNav` 监听已经在（commit a86dd10）

### 给 Claude.ai 的 free-hand 改造空间
- Series + Quick wizard 内容**大改**（Leon 没限制具体方向，design 自由发挥）
- Canvas 暂保留 placeholder（"Coming soon" / BETA）
- Layout、间距、动画、cards 视觉全部可以重做

---

## 🎨 Design System Tokens

### 1. Color Tokens (`src/design-system/tokens/index.css`)

#### Semantic colors (auto-resolve light/dark via `.dark` class)
- `--color-label` / `--color-label-secondary` / `--color-label-tertiary` / `--color-label-quaternary`
- `--color-background` / `--color-background-secondary` / `--color-background-tertiary`
- `--color-accent` / `--color-accent-bg`
- `--color-destructive` (iOS systemRed: light `#ef4444` / dark `#ff453a`)
- `--color-fill` / `--color-separator`

#### Tailwind 用法
```html
<p class="text-label-secondary bg-background-tertiary">...</p>
```

### 2. Glass System (`src/design-system/tokens/glass.css`)

- `glass-regular` / `glass-clear` / `glass-prominent` (不同 alpha 层)
- `glass-frosted-edge` / `glass-frosted-no-edge` / `glass-frosted-no-edge-light`
- `glass-pane-base` (大面板 backdrop-filter)
- `glass-nav-pill` (沉浸态 floating nav pill)
- `.segmented-control` (SegmentedControl base — Apple HIG iOS spec)

### 3. Composite Components

#### SegmentedControl (`src/design-system/composites/SegmentedControl.jsx`)
- iOS / visionOS 双轨 (mobile=iOS / desktop=visionOS via `@media (pointer: fine) and (min-width: 1312px)`)
- light / dark mode 自动 (via `.dark` class)
- `overDark` prop — 强制白玻璃 spec（Hero / Spark immerse）
- 当前是纯文字 spec，无 icon support。

```jsx
<SegmentedControl
  segments={[{value: 'a', label: 'A'}, {value: 'b', label: 'B'}]}
  value={currentValue}
  onChange={setCurrentValue}
  className="w-[360px]"
/>
```

### 4. 视觉准则（`docs/design/system/rules.md`）

- **R-001** Pill content padding 12px breathing
- **R-002** 层叠 pill 圆角 tessellation
- **R-003** backdrop-filter 在 transparent backdrop 上不可控
- **R-004** CSS Mask + backdrop-filter 注意事项
- **R-005** Token 命名规范
- **R-006** Theme system mode 三层对齐
- **R-007** ⭐ **Concentric 圆角** — 嵌套圆角必须满足 `outer_r = inner_r + padding_gap`

R-007 对 SegmentedControl-card layout 关键 — 卡片内 elements 嵌套时圆角要 concentric。

---

## 🔧 协作流程

### Claude.ai 端（你做的）
1. 上传本文件 + 当前 `backgrounds.css` (Create 段) + Leon ref 图
2. Isolated React preview，6 个 CSS vars 作为 knob slider
3. 调试到满意后输出 unified diff（CSS only for Task A，CSS + JSX for Task B）

### 本地端（我做的）
1. 接收 diff
2. apply、build verify、commit + push
3. 全栈联调（验证不破其他 channel / sections）

### 数据传递
- Task A 输出：`backgrounds.css` 中 `[data-channel="create"]` block 的更新值
- Task B 输出：`StoryGeneratorPage.jsx` landing section 的 JSX + 必要的新组件（如 `CardSegmentedControl.jsx`）

---

## 📦 必上传文件清单

```
src/design-system/tokens/index.css                      ← 全 token 系统
src/design-system/tokens/glass.css                      ← glass utility classes
src/design-system/tokens/buttons.css                    ← 按钮样式
src/design-system/tokens/animations.css                 ← bgBreathe 等
src/design-system/tokens/backgrounds.css                ← 当前 Create 段 ⭐
src/design-system/composites/SegmentedControl.jsx       ← 现有组件
src/design-system/composites/TabBar.jsx                 ← Sidebar (展示既有 nav pattern)
src/pages/StoryGeneratorPage.jsx                        ← 要改 layout 的 page (line 2015-2075)
docs/design/system/rules.md                             ← R-001~R-007
docs/design/iterations/DESIGN_SYSTEM_CONTEXT.md         ← 本文件
```

参考图：
- orriso.com 第一张原图
- Gemini 生成雾化 ref
- 任何 Leon 自己的 inspiration screenshots

---

## 🚦 落地后回 main 流程

Claude.ai 输出最终 diff 后：
1. Leon 把 diff 给我（贴 / git apply）
2. 本地 `npm run build` 验证
3. `git add -A && git commit -m "..." && git push origin main`
4. 等 Cloudflare Workers 自动部署 → uvera.ai 验
