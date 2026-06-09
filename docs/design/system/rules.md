---
title: Design System Rules
type: reference
status: active
owner: Leon
created: 2026-05-08
updated: 2026-06-09
tags: [design-system]
---

# Design System Rules

> 复用于其他项目的 design system 提炼。每条规则记录 **错误案例** + **根因** +
> **检查清单**，避免下次类似低级错误。
>
> 「最后更新」时间见页面底部（VitePress 按 git 提交时间自动显示）；front-matter
> `updated:` 仅供侧边栏排序，改内容时顺手更新即可。

## R-001 · Pill content padding（内容与可见边缘的呼吸）

### 规则

**Pill / 圆角矩形容器的 content 与 VISIBLE 边缘最少留 ~12px padding。**

- 左右对称（除非有刻意非对称设计）
- 上下不卡内容（内容 vertical-center 后两边距 ≥ 4px）
- 12px 是 Apple HIG button 的标准呼吸值（Touch target hint guidelines）；
  视觉舒适下限是 8px，过紧 (< 6px) 显得 "压迫"

### 反面案例（2026-05-08 token pill）

**症状**：数字 "20" 与 token pill 右侧边缘只剩 1px 间距，视觉上数字
"贴墙"。

**根因**：当 pill **使用 mask / overlap 技巧创造层叠效果**时，CSS
`padding-right` 的"几何作用域"和"视觉作用域"分离 —

```
token width = padding-left + content + padding-right
            = 12 + 30 + 28 = 70

但 mask 让右 28px invisible（被 upgrade pill 覆盖）
visible right edge = token_right - 28 = 42 = content end
effective right pad = 0px ❌
```

`padding-right` 设了 28px 看起来对称，但实际 28px 全在 mask 切除区里 →
**effective padding-right = 0**。

### 检查清单（mask / overlap 类 layered pill）

| Check | Why |
|---|---|
| 是否使用 `mask-image` / `clip-path` / `marginRight` 负值 制造层叠？ | 这些会改变 visible 边缘位置，padding 几何 ≠ 视觉 |
| 计算 effective visible right edge = `token_right - mask_cutoff_width` | 不是 `token_right - padding-right` |
| Effective right pad = `visible_right_edge - content_end_x` ≥ 12 | 这是用户感知的 padding |
| 左右是否对称？`padding-left == effective_right_pad` | 视觉对称 |

### 正确做法（fix 已落地：commit `dcf537c`）

```js
// padding-right needs to absorb BOTH:
//   1. mask cutoff width (28px)
//   2. desired effective pad (12px)
padding: '0 40px 0 12px',  // = 12 effective right + 28 mask region
marginRight: '-28px',       // unchanged
```

公式：
```
padding-right = effective_pad + mask_cutoff_width
```

---

## R-002 · 层叠 pill 的圆角 tessellation

### 规则

**两个圆角 pill 直接 overlap 时，它们的圆弧 tessellation 数学上不可能
完美。** 必须用 SVG mask 配合 dual-layer 切出"按形状"的 mask 区域，
而不是粗暴的矩形 clip。

### 反面案例（2026-05-08 多次尝试）

| 尝试 | 问题 |
|---|---|
| `marginRight: -14`（小 overlap）| Token 圆角顶/底边可见 → "peek" |
| `clip-path: inset(0 18 0 0)`（矩形硬切）| Token 直角 cut vs upgrade 圆角 → 16px wedge gap 露 bg |
| `marginRight: -28`（overlap = 2*radius）| 中线 brightness 亮带（dark theme 两 pill alpha 叠加）|
| `mask-image: linear-gradient` 渐隐 | Fade 区域 50% alpha 残留，dark theme transparent upgrade pill 下仍 peek |
| **SVG dual-layer mask**（最终方案） | 严格按 upgrade pill 圆弧 shape 切，gap = 0 |

### 检查清单

| Check | Why |
|---|---|
| Container 的 vertical center 对齐 | 两个不同高度的 pill 必须 center align（`flex items-center`），mask 几何依赖此 |
| Mask 形状 是否匹配 covering pill 的实际 bg shape？（圆形 / pill / rect）| 矩形切只在 covering pill 也是矩形时奏效 |
| Mask 几何 shift 1px 缓冲 antialiasing | 避免 sub-pixel 渲染缝隙；overlap 1px 由 z-index 上层 pill 吸收 |

### 模式（成功 spec — commit `1b5f5a8`）

```js
// Token pill style:
maskImage: [
  'linear-gradient(white,white)',  // Layer 1: 左侧全可见
  "url(\"data:image/svg+xml;utf8,<svg ...><rect ... fill='white'/><rect x='1' y='-2' rx='16' fill='black'/></svg>\")",  // Layer 2: 右 28px 按 upgrade pill shape mask
].join(', '),
maskSize: 'calc(100% - 28px) 100%, 28px 100%',
maskPosition: 'left center, right center',
maskRepeat: 'no-repeat, no-repeat',
maskMode: 'luminance',
```

`x='1'` 而非 `'0'` 是 antialiasing 缓冲（让 token 与 upgrade pill 在 1px
边界处重叠 1px，由 upgrade pill z-index 2 覆盖填补缝）。

---

## R-003 · backdrop-filter 在 transparent backdrop 上不可控

### 规则

**透明 glass 元素 (`glass-clear` / `bg-white/[0.05]` 等) 在
uniform / 静态 backdrop 上无法可靠遮盖底层元素。** 设计 layered glass
UI 时必须假设上层元素 NOT FULLY OPAQUE，依赖底层元素 hide 失效。

### 反面案例（2026-05-08 dark theme + Discover）

Spark right pane 上的 floating control 在 hero/card 上正常，但在
Discover 默认 browse 顶部（uniform dark bg）时 token pill 透出。

**根因**：dark theme `glass-clear` = 5% 白 → 底层 token pill
(10% 白 + 20% 白边) 在静态 dark bg 上边缘可见。content-rich backdrop
上 backdrop-filter 模糊后产生像素变化掩盖了 peek，但 uniform bg 上
没有这个掩盖。

### 检查清单

| Check | Why |
|---|---|
| Layered glass UI 上层是否 fully opaque？（≥80% alpha） | 否则不能遮盖底层 |
| 透明上层情况下，底层是否有 mask / clip 配合？ | 用 mask 切除 overlap 区不依赖上层 opacity |
| Test 在 uniform dark bg 静态背景上 | content-rich backdrop 会掩盖问题 |

### 正确做法

- 上层完全不透明：升级 glass class（`prominent` 28% / `tinted` 22%）
- 上层透明但用 mask 切底层 overlap 区（R-002 spec）
- 接受 trade-off：uniform bg 上 minor peek，textured bg 上完美

---

## R-004 · CSS Mask + backdrop-filter 注意事项

### 规则

**`mask-image` 应用于带 `backdrop-filter` 的元素时，mask 是 instant
clip（0/100），不是 fade。**

- `mask-image: linear-gradient(black A, transparent B)` 中 A→B 的过渡
  区是 partial alpha（fade），背景虚化仍可见
- 想要硬切（无 fade）必须 A 和 B 同 % 位置（step function）
- 或用 `clip-path` 直接切

### 检查清单

| Check | Why |
|---|---|
| mask gradient 是否需要 fade（柔和过渡）vs hard cut？ | 视觉需求决定 |
| 如果需要 hard cut，stop position 必须相同 (e.g., `calc(100% - 28px), calc(100% - 28px)`) | gradient 0 width = step |
| Webkit 兼容：`-webkit-mask-image` 必须同时设 | Safari 仍需 prefix |

---

## R-005 · 设计 token 命名规范（accumulated through 2026-04 ~ 05）

### 规则

| Prefix | 用途 |
|---|---|
| `glass-` | Glass material（带或不带 backdrop-filter） |
| `surface-` | 表面状态（sunken / raised — 视觉 3D 感）|
| `text-vision-*` | visionOS Text vibrancy palette（Spark dark glass） |
| `text-label-*` | iOS Labels palette（mobile / iPad iOS 体系） |
| `--radius-*` | Border radius scale |
| `--color-fill-*` | iOS systemFill family |

子分类约定：
- `glass-liquid-*` — T0 Liquid Glass family
- `glass-frosted-{edge,no-edge}-{light?}` — T-1a / T-1b family
- `glass-pane-*` — Container 大面板
- `surface-{sunken,raised}` — 表面深度

### 检查清单

| Check | Why |
|---|---|
| 新 token 是否符合命名前缀约定？ | 保持系统化 |
| 是否检查 dual-track（mobile iOS / desktop visionOS）选择？ | 区分 `--color-label-*` vs `--color-vision-*` |
| 是否需要 `pointer:coarse` 降 blur fallback？ | 移动端 GPU 性能 |
| 是否需要 `prefers-reduced-transparency` fallback？ | 可访问性 |

---

## R-006 · 测试 system theme mode 必须三层对齐

### 规则

**`prefers-color-scheme` 测试时 OS / 浏览器 / DevTools 三层任一不对齐都失效。**
QA 验收 system theme 时必须三层全核。

### 反面案例（2026-05-08）

报告 "desktop 选 System Default + OS dark mode → 页面浅色"。

排查链：
1. **代码层正确** — useEffect / matchMedia / .dark class 切换逻辑都对
2. **DevTools emulation** = "No emulation"（OK）
3. **macOS Appearance** = Dark（OK）
4. **Chrome `Settings → Appearance → Theme`** 是 "Light"（BUG！）

Chrome 浏览器的 Theme 设置 **凌驾于** OS prefers-color-scheme 之上。即便 OS
是 Dark，浏览器 Theme 设 Light 时 `window.matchMedia(...).matches` 返回
`false`。

### 检查清单（QA / 验收）

| Layer | Check |
|---|---|
| OS | `System Settings → Appearance` = Dark? |
| 浏览器 | Chrome: `chrome://settings/appearance` Theme = "Use system theme" / Edge: 类似 / Safari: 自动跟随 OS（无独立设置）|
| DevTools | `Show Rendering → Emulate CSS prefers-color-scheme` = "No emulation" |
| 验证 | DevTools console: `window.matchMedia('(prefers-color-scheme: dark)').matches` 返回 `true` |
| Auto OS 模式注意 | macOS Appearance 选 "Auto" 时跟时段切换。day 时段 = light，不论看上去 night 时间到没到 |

### 衍生规则

- 系统 theme bug 报告时**第一步**让用户在 console 跑 `window.matchMedia('(prefers-color-scheme: dark)').matches` 验证浏览器是否识别 OS dark
- 不要预设代码 bug 直接改代码 — 先验环境，再推代码

### 关联

- 项目用 `@custom-variant dark (&:where(.dark, .dark *))` 让 Tailwind v4 dark:
  类跟随 `.dark` class（与 CSS vars 同步）
- IndexPage useEffect 监听 matchMedia change 实时跟随 OS

---

## R-007 · 嵌套圆角必须 concentric（同心）

### 规则

**任何嵌套的 rounded container（外层 pill / card / panel + 内层 button /
chip / pill）的圆角必须满足 concentric 公式：**

```
outer_radius = inner_radius + padding_gap
```

外层圆心与内层圆心重合 → 外内圆弧从**同一圆心**展开 → 视觉上 nested 完美，
不会出现外圆"过尖"或"过钝"的违和感。

### 反面案例（2026-05-08 Sidebar nav pill）

**症状**：外层 pill `rounded-[34px]` (Figma spec) 包内层 active button
`rounded-full` (r=22 @ 44×44 square)，padding `p-2` (8)。Hover 展开看
"Discover" active 状态，外层 pill 左上角弧与内层 button 左上角弧明显
**圆心不重合**。

**根因**：

```
应满足：outer_r = inner_r + gap
                = 22 + 8 = 30

实际：outer_r = 34（多 4px）
→ 外圆比理论值"扁/钝"，相当于把外圆心往左上拉了 4px
→ 内外圆弧不同心 → 视觉违和
```

### 检查清单（嵌套 rounded UI）

| Check | Why |
|---|---|
| Inner element 是 rounded-full / 完美圆？计算实际 r = `min(width, height) / 2` | rounded-full 在非正方形上等于短边一半，不是"50%" |
| Padding gap = 外内 box 之间的实际距离（含 border / margin）| 多层嵌套时累加（pill p-2 + button border-1 = 9） |
| 应用公式 `outer_r = inner_r + gap`，得目标外层 radius | 缺一不可：少 padding 或不算 inner_r 都会得错值 |
| Inner 边长 < 2× outer_r 时，inner_r 上限 = inner 短边 / 2 | rounded-[26px] 在 44×44 square 上会被 clip 到 22 |

### 反例：方形按钮配错圆角

```jsx
{/* ❌ Wrong — outer rounded 太大，inner 被外圈"包住"过松 */}
<div className="p-3 rounded-[20px]">
  <button className="w-10 h-10 rounded-full" />  {/* r=20，但 gap=12 */}
</div>
{/* outer 应 = 20 + 12 = 32，所以 rounded-[32px] 才对 */}

{/* ✅ Correct */}
<div className="p-3 rounded-[32px]">
  <button className="w-10 h-10 rounded-full" />
</div>
```

### 例外

仅当 **设计明确要求外层"包裹感"更松** 时（比如 hero card 框 + 内部 chip
不强调 nested 关系），可放弃 concentric。但 sidebar / nav pill / button
group / segmented control 等紧密嵌套场景必须 concentric。

### 与 Figma spec 冲突时

Figma 设计稿可能给定 outer radius（如 Tab Bar `rounded-[34px]`），但若
Figma 自己的 inner 元素 + padding 不满足 concentric 公式，**优先 concentric**
（视觉准则）而非 Figma 数值。设计 lead （Leon）拍板。

### 关联

- `src/design-system/composites/TabBar.jsx` — Sidebar pill 实例
  （outer 30 / inner 22 / gap 8）
- commit `6747408` — Sidebar concentric 修复

---

## R-008 · 按钮组排布:数量 + 撑满 vs 不撑满（Apple HIG）

> 2026-06-09 Leon 申明 — 以后按此标准**直接选择**，不用每次问。多个 session 重复
> 在按钮组排布上犯错（横竖排、撑满与否），故落 git 供 fresh session 直接读。

### 规则

**① 数量决定排列方向**

| 数量 | 排列 | preferred / Cancel 位置 |
|---|---|---|
| 2 个 | 横向平分等宽 | preferred/确认在**右**(trailing)、Cancel 在**左** |
| ≥3 个 | 纵向堆叠全宽 | preferred 最上、Cancel 最下（+ 加粗/分隔线） |

**② fit fallback** — 即使只 2 个，文字太长横排放不下 → 自动转**纵向全宽**。口诀
「放得下就横排，放不下就竖排」。

**③ 2 个同级操作:撑满平分 vs 不撑满居中** — 看两点：
- **撑满平分（edge-to-edge）** ← 这俩是此界面的**终点/主决策**，或**窄容器**
  （Alert / Dialog / Sheet 底部动作条、mobile）。撑满 = "必须二选一 / 主 CTA" 的强调。
- **不撑满（content-sized + 封宽居中，`max-w-xs mx-auto`）** ← 从属于界面其它主体
  内容的**次要操作**，或**宽容器**（desktop 宽卡）。宽屏硬撑两按钮到边会又长又怪、
  点击目标过大。

**④ 组件例外** — Action Sheet / ConfirmationDialog **永远**全宽纵向堆叠、Cancel 分隔在底。

**⑤** 按钮样式（filled `bg-accent` / bordered secondary / destructive 红 / cancel
粗体）只决定**外观**，**不决定排布**。

### 活标本（2026-06-09）

Wallet「Current Subscription」卡的 `Manage` / `View Invoices` = 2 个**从属次要操作**
+ **desktop 宽卡** → 不撑满、`grid grid-cols-2 gap-4 max-w-xs mx-auto`（等宽 + 16px
gap + 居卡片水平中心）。commit `3a87862`。
反例：若以后这卡加第 3 个操作（如 Cancel subscription）→ 按 ① 转**纵向堆叠全宽**。

### 检查清单

- [ ] 2 个 → 横排;≥3 个 → 竖排;长文 2 个 → 竖排 fallback
- [ ] 这组是"终点决策 / 窄容器"吗?是 → 撑满平分;否（次要操作 / 宽容器）→ 不撑满封宽居中
- [ ] Cancel 位置:横排在左、竖排在底
- [ ] Action Sheet / ConfirmationDialog → 强制全宽竖排
- [ ] 别用 filled/颜色来"决定"横竖（样式 ≠ 排布）

---

## 待补充规则

（每次发现新的"低级错误"或"通用规律"补一条 R-XXX。）

---

## 关联

- `docs/design/system/dual-track-spec.md` — Mobile iOS vs Desktop visionOS
- `docs/decisions/2026-04-29-dual-track-design-system.md` — 双轨决策
- `docs/decisions/2026-05-03-glass-tier-system.md` — Tier 系统
- `docs/decisions/2026-05-03-liquid-glass-fidelity-deferral.md` — T3 暂缓
- `docs/decisions/2026-05-06-spark-glass-utility-classes.md` — Phase 1
  refactor
- `src/design-system/tokens/glass.css` — Glass utility classes
- `src/design-system/tokens/index.css` — Color / radius tokens
