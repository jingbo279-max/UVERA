---
title: Material × Depth Reference — Uvera Design System
type: reference
status: active
owner: Leon
created: 2026-05-22
updated: 2026-05-27
tags: [design-system]
---

# Material × Depth Reference — Uvera Design System

> **Authoritative reference** · 最后更新:2026-05-22 (Leon round-70)
> 来源:tokens/glass.css + tokens/materials.css + MEMORY.md #9
> 用途:跨 page 落地时检索 class 命名 / alpha 数值 / 视觉语义 / 调用 snippet

---

## 0. 速查表 (Quick Reference)

| Class | Z 深度 | Light alpha | Dark alpha | Inset shadow | 主用途 |
|---|---|---|---|---|---|
| `.glass-pane-container` (`<GlassPane>`) | **d0** (基准面) | `rgba(255,255,255,0.40)` | `rgba(128,128,128,0.30)` | — (drop shadow) | 浮窗外壳,所有 panel |
| `.material-thin` | **lift** (反向 / 微亮) | `rgba(255,255,255,0.10)` | `rgba(255,255,255,0.06)` | — | 微浮起 wash,目前无 use site |
| `.material-regular` | **d1** (三深) | `rgba(0,0,0,0.05)` | `rgba(0,0,0,0.12)` | — | sub-card (Copyright affirmation 等) |
| `.material-thick` | **d2** (二深) | `rgba(0,0,0,0.08)` | `rgba(0,0,0,0.20)` | — | 重材质面 (尚未在 codebase 落地) |
| `.material-recessed` | **d3** (最深) | `rgba(0,0,0,0.12)` + 4-stack | `rgba(0,0,0,0.32)` + 4-stack | ✓ light+dark | 凹陷面 (form wrapper / well) |
| `<TextField>` primitive | **d2-ish** | `bg-black/8` + 4-stack inset | `bg-black/40` + 4-stack inset | ✓ light+dark | form input/textarea(visionOS 137:9597 spec, Idle/Typing state + Clear button + caret-accent + Pill/Rounded shape) |

**Depth 单调递增 ranking:**
```
GlassPane (d0)  <  Regular (d1)  <  Thick (d2)  <  Recessed (d3, + 凹陷 affordance)
                                      ▲
                                      Thin (lift) — 反向,不在 darken 梯度
```

---

## 1. GlassPane 外壳 — `<GlassPane>` 组件 / `.glass-pane-container` class

**Spec(round-70):**

| Mode | Background-color | Backdrop-filter | Stroke | Box-shadow |
|---|---|---|---|---|
| Light | `rgba(255, 255, 255, 0.40)` | `blur(50px)` | SVG 157°/4-stop gradient (white 0.40 → 0 → 0 → 0.10) | drop shadow `var(--glass-stroke-shadow)` |
| Dark  | `rgba(128, 128, 128, 0.30)` | `blur(50px)` | 同 light(white stops) | 同 |

**调用:**
```jsx
<GlassPane as="aside" className="..." radius={20} contentClassName="relative z-[3] p-4">
  {children}
</GlassPane>
```

**注意:**
- Light 30%→40% (round-70):30% 偏暗,40% 更接近 visionOS `.regularMaterial` 视觉权重
- Dark 30% 是 Figma authoritative,**不**调
- `contentClassName` 默认 `relative z-[3]` — 这是 SC barrier,但因 sub-card 用 Z-C 静态色不依赖 mix-blend-mode,barrier 无影响
- `radius`:默认 20 (Figma Windows/Glass authoritative);hero glass 用 32 (var `--radius-glass`)

---

## 2. Views Materials — `.material-*` 4 spec

**Spec(round-69 矫正后):**

### `.material-recessed` (d3 — 最深 + 凹陷)
```
Light: rgba(0, 0, 0, 0.12) + 4-stack inset shadow
Dark:  rgba(0, 0, 0, 0.32) + 4-stack inset shadow
```
**4-stack inset shadow** (Figma Effects node 139:23911 — "carved-in" depth cue):
```css
inset 0 1.5px 4px 0 rgba(0, 0, 0, 0.10),
inset 0 1.5px 4px 0 rgba(0, 0, 0, 0.08),
inset 0 -0.5px 1px 0 rgba(255, 255, 255, 0.25),
inset 0 -0.5px 1px 0 rgba(255, 255, 255, 0.30);
```
**调用:** `<div class="rounded-xl material-recessed p-4">…</div>`
**when to use:** 嵌入内容 / form wrapper / well / 需要明显凹陷 affordance 的容器

### `.material-thick` (d2 — 二深)
```
Light: rgba(0, 0, 0, 0.08)  (无 inset)
Dark:  rgba(0, 0, 0, 0.20)  (无 inset)
```
**调用:** `<div class="rounded-xl material-thick p-4">…</div>`
**when to use:** 重材质面(playback control bg / action well 等)— **目前 codebase 尚无 use site**,未来上

### `.material-regular` (d1 — 三深)
```
Light: rgba(0, 0, 0, 0.05)  (无 inset)
Dark:  rgba(0, 0, 0, 0.12)  (无 inset)
```
**调用:** `<div class="rounded-xl material-regular p-4">…</div>`
**when to use:** sub-card / 嵌套内容面 (现 use site:`StoryGeneratorPage` 下块 Copyright affirmation sub-card)

### `.material-thin` (lift — 反向)
```
Light: rgba(255, 255, 255, 0.10)  (无 inset)
Dark:  rgba(255, 255, 255, 0.06)  (无 inset)
```
**调用:** `<div class="rounded-xl material-thin p-4">…</div>`
**when to use:** 微浮起 wash(对照 Figma 截图 dark mode 第二个 sub-card 比 pane 略亮)— **目前 codebase 尚无 use site**

---

## 3. Form Input — `<TextField>` primitive

**Round-71 升级:** 早期 ad-hoc className 堆砌已替换为 `<TextField>` design-system primitive(跟 `<Checkbox>` 同等级,见 `src/design-system/primitives/TextField.jsx`)。

**Spec 来源:** visionOS Figma node `137:9597` (Text Fields page),COMPONENT_SET 含 Idle/Hover/Typing/Disabled × Pill/Rounded Rect 共 8 variants。

**API:**
```jsx
import { TextField } from 'src/design-system/primitives/TextField';

<TextField
  value={title}
  onChange={(e) => setTitle(e.target.value)}
  placeholder="Title * (≤200)"
  maxLength={200}
  disabled={isSubmitting}
/>

// Multiline
<TextField
  multiline rows={3}
  value={description}
  onChange={(e) => setDescription(e.target.value)}
  placeholder="Description"
  className="flex-1 min-h-0"
/>

// Search field (with leading icon)
<TextField
  leadingIcon={<MagnifyingGlass size={16} />}
  shape="rounded"   /* or "pill" */
  value={query}
  onChange={...}
/>
```

**Props:**

| Prop | Type | Default | 说明 |
|---|---|---|---|
| `value`, `onChange` | `string`, `function` | — | controlled state(Clear 按钮合成 `{target:{value:''}}` event) |
| `placeholder` | `string` | — | |
| `disabled` | `bool` | `false` | |
| `maxLength` | `number` | — | |
| `multiline` | `bool` | `false` | `true` → `<textarea>`,`false` → `<input type="text">` |
| `rows` | `number` | `3` | multiline only |
| `showClear` | `bool` | `!multiline` | Typing state 显示 Clear button (multiline 默认关 — UX 风险) |
| `leadingIcon` | `ReactNode` | — | 28×28 `.fill-idle` 容器,Search Field 用 |
| `shape` | `'rounded' \| 'pill'` | `multiline ? 'rounded' : 'pill'` | corner 16 (`rounded-lg`) vs full pill。Default 跟 `multiline` 绑定:single-line input → pill,textarea → rounded。Consumer 显式 override OK (e.g. Search Field 单行用 rounded) |
| `className` | `string` | — | 追加到 outer wrapper(Layout 用:`flex-1`, `min-h-0` 等) |
| `id`, `name`, `onFocus`, `onBlur`, `...rest` | — | — | 透传 native element |

**视觉 spec(实现 vs Figma 对比):**

| Property | Figma 137:9597 spec | TextField 实现 | 说明 |
|---|---|---|---|
| fill bg | `color-burn 208/0.50` + `luminosity 0/0.10` blend | `bg-black/8` (light) / `bg-black/40` (dark) | Z-C 静态色等效 (SC barrier 限制,见 §5) |
| inner shadow | 4-stack (2 NORMAL + 2 OVERLAY blend) | `shadow-[var(--material-recessed-inset-shadow)]` SSOT | CSS box-shadow 无 OVERLAY blend → 退化 NORMAL (~95% 一致) |
| corner radius | 16px | `rounded-lg` (codebase `--radius-lg=16`) | ✓ 1:1 |
| height | 44px | `py-2.5` + `text-sm` line-height | ✓ |
| caret-color | `#0091FF` (visionOS literal) | `caret-accent` = `#5B53FF` (Uvera brand) | 适配本品牌色保 SSOT |
| Clear button | 28×28 `.fill-idle` 风格 | 28×28 `.fill-idle` wrap pattern | ✓ |
| Hover Highlight | radial gradient (visionOS gaze) | focus ring (Desktop pointer-hover) | 简化 |

**等效 depth:** Light `d2-ish` (0.08 ≈ `.material-thick` light) / Dark `0.40` (比 `.material-recessed` dark 0.32 更深 — round-55 视觉补偿)。

**为什么不直接 use `.material-recessed`?**
- form element (`<input>` / `<textarea>`) 不渲染 `::before` pseudo,system class 失效
- `<TextField>` 退化方案:用 `box-shadow var(--material-recessed-inset-shadow)` 单独应用 inset(SSOT 一致),bg 通过 wrapper element 挂 Tailwind utility

---

## 4. 已落地 use case 索引

| Page | Element | Class | Mode |
|---|---|---|---|
| `/create/short/upload` 下块 | Copyright affirmation sub-card | `.material-regular` | light + dark |
| `/create/short/upload` 上块 | Title input | `<TextField>` primitive (round-71) | light + dark |
| `/create/short/upload` 上块 | Description textarea | `<TextField multiline>` primitive (round-71) | light + dark |

(其他 page 落地时在此追加)

---

## 5. 架构限制(empirical verified)

### 5.1 原 visionOS Figma spec **不兼容** Web HTML/CSS

**Figma authoritative spec** (e.g. node 865:1175 Regular):
- fill[0]: `rgba(214, 214, 214, 0.45)` COLOR_BURN
- fill[1]: `rgba(0, 0, 0, 0.08)` LUMINOSITY

**Chrome 实测 (verify-blend.html 8-cell pixel sampling, round-68):**
- `isolation:isolate` 或子 z-index 创建新 SC → 阻断 descendant `mix-blend-mode` (blend dst = transparent → NO-OP)
- GlassPane content wrapper 默认 `z-[3]` 就是 SC barrier
- 即使解锁 SC,Chrome blend dst 也只到 pane bg-color 单层(不含 backdrop-filter blur 后的 tinted 合成色)— 拿不到 backdrop tint

→ **Z-C 静态色版本**(`mix-blend-mode: normal` + rgba(0,0,0,α) cascade)是 W3C-compliant 唯一路径,直到上 X2 (SVG composite)。

### 5.2 视觉还原度

- Z-C 静态色 ≈ **80% Figma adaptive material**(等比例 darken,完全保留 backdrop tint)
- 跨 GlassPane 消费者**零风险**(不依赖 SC 是否 isolated)
- 跨 light/dark mode 一致(`:root` + `.dark` cascade)

---

## 6. 未来方向(deferred)

### 6.1 Depth utility 抽象(Leon round-69 提出)

现 `bg-black/8` ad-hoc 不是 system class。未来 Create 频道其他子页面落地时,统一抽:

**候选方案:**
- **A. 保 visionOS 命名 + Recessed flat modifier**:`.material-recessed.no-inset` 关闭 inset,允许 form input wrapper 用 system class
- **B. 新增 `.surface-d{1..N}` 独立 family**:纯 alpha darken,跟 `.material-*` 并存
- **C. Tailwind utility `.bg-depth-{1..N}`**:粒度细,组合灵活

**触发条件:** Create 频道其他子页面落地(`/create/series/*`, `/create/quick/*` 等)需要重复用到 form input depth 时,一次性决策 + 落地。

### 6.2 X2 SVG composite

100% Figma 还原路径:`<feBlend>` + `<feComposite>` SVG filter 实现真正的 backdrop-reaching blend。工作量 ~16-32h。届时回写 `.material-*` 实现为 SVG filter,保留 class 名 + use site,无 breaking change。

---

## 7. 决策历史链(主要 commits)

| Round | Commit | 内容 |
|---|---|---|
| round-60 X1 | `659a185~e4855c1` | GlassPane 改单层 pane container(drop pseudo blend stack)— X1 prototype,visual ~95% Figma |
| round-68 Z-C | `e4855c1` | `.material-*` 改 Z-C 静态色 + sub-card 用 `.material-regular`,删 sanity-* 测试类 + verify-blend.html |
| round-69 | `fc9f161` | 矫正 `.material-recessed`/`.material-thick` alpha ranking + Title/Desc input light 凹陷 |
| round-70 | `9049de0` | GlassPane light bg `white/30 → white/40` |
| round-71 | (this commit) | 抽 `<TextField>` design-system primitive 替换 round-69 ad-hoc。Figma 137:9597 spec (Idle/Typing state + Clear button + caret-accent + Pill/Rounded shape) |

完整 round 历史见 git log + MEMORY.md #9 "设计系统纪律" + materials.css 头部 Z-C doc block。

---

## 8. Interactive States — 统一规则(2026-05-27 Leon round-79)

**Principle:同元素同视觉,跨 component 一致**。所有 interactive state 用 brand `--color-accent` (`#5B53FF` Uvera purple),禁混 macOS 系统蓝 / Tailwind 默认 `indigo-*` / `violet-*` / `purple-*`。

| State | 视觉 | 用法示例 |
|---|---|---|
| **Selected**(menu/picker/list active item) | `bg-accent text-white` pill highlight(+ optional Check icon `<Check size={12} weight="bold" />` absolute left) | Ratio dropdown 选中 option |
| **Hover**(menu/chip/button non-active) | `hover:bg-white/10` dark / `hover:bg-black/8` light — subtle wash,**不**用 accent | menu items hover |
| **Active toggle**(chip toggled on) | `bg-accent/15 text-accent` — softer accent fill | "Pick Actor" chip 展开 picker 时 |
| **Primary CTA**(form submit / generate) | `bg-accent text-white shadow-md shadow-accent/20` | "Generate" / "Submit" button |
| **Focus ring**(input/textarea) | `ring-2 ring-accent` | `<TextField>` focus state |
| **Disabled**(any clickable) | `disabled:bg-background-tertiary disabled:text-label-tertiary disabled:cursor-not-allowed disabled:shadow-none` | Generate CTA empty-state |
| **Cursor**(every clickable) | `cursor-pointer disabled:cursor-not-allowed` | 所有 button / label / `<a>` (Tailwind preflight reset cursor → 必须显式加) |

### 禁忌列表

❌ `bg-indigo-*` / `bg-violet-*` / `bg-purple-*` / `text-indigo-*` / `text-violet-*` / `border-indigo-*`(Tailwind 默认 palette)— **必须**用 `--color-accent` token (`bg-accent` / `text-accent` / `border-accent` / `ring-accent`)。

### 例外保留(装饰/区分配色,非 accent 语义)

✅ 以下场景保留 hard-code 颜色 OK:
- Placeholder gradients(`MasonryGrid` cover fallback)
- Skeleton loaders(`LibraryPage` pulse animation)
- Multi-stat charts(`CreatorEarningsPage` violet 是多色 chart 一支)
- Mock data files(`data/mediaItems.js` / `data/styles.js`)
- Dev test pages(`HeroARTest.jsx`)
- Markdown article links(`LegalPage.jsx` / `SettingsPage.jsx` Help markdown renderer)

### Audit 历史

2026-05-27 audit:发现 30+ 处 hard-code indigo/violet/purple,11 处 patch 到 `--color-accent` (SparkMode CTAs / SettingsPage CTAs / LibraryPage badge / VideoEditorPage label),其余按"例外保留"原则留 hard-code。详 git log `round-79`。

---

## 9. 设计原则(SSOT)

- 所有 alpha / shadow / inset 抽到 `:root --material-*` 或 `:root --glass-*` vars
- 调一处全同步,不手抄 rgba
- 跨 page consumer 直接 import class,不重写
- light/dark 通过 `.dark` cascade override,**不**用 Tailwind `dark:` prefix(non-utility design-system class 不识别)
- 任何新 use case **先查本文档** → 优先用现有 class → 不够再考虑抽象新 class(走 §6 流程)
