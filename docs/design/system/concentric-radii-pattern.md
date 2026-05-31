---
title: Concentric Corner Radii — Panel × Sub-card Pattern
type: reference
status: active
owner: Leon
created: 2026-05-19
updated: 2026-05-19
tags: [design-system]
---

# Concentric Corner Radii — Panel × Sub-card Pattern

> **Sync 给 Main session** · 来源：Session 4 (Create) · 日期：2026-05-19
> 起因：`/create/short/upload` 上下两块 GlassPane 与内嵌 sub-card 圆角视觉不协调
> 状态：✅ 已在 Create scope 验证落地，建议沉淀为全站 Panel 类组件设计规则

---

## 1. 核心公式（Apple HIG concentric corner radii）

对任意嵌套的两个圆角矩形（outer panel + inner card），要让两者**视觉同心**：

```
inner_r = outer_r − padding
```

`padding` = 从 outer panel **内壁** 到 inner card **外壁** 的距离。

```
┌──────────────────────────────┐
│  ╱╲                          │ ← outer_r
│ │  padding                   │
│ │  ┌──────────────────────┐  │
│ │  │ ╱╲ ← inner_r         │  │
│ │  ││                     │  │
```

**偏差容忍**：±2px 视觉几乎不可辨。≥4px 偏差人眼一眼看到，会感觉"内陷"或"凸起"。

## 2. 实战案例 — `/create/short/upload` (StoryGeneratorPage.jsx ~3680-3810)

### 上块 (720×360 hero-ish panel)

```jsx
<GlassPane radius={32} contentClassName="... p-4 ...">
  <div className="grid grid-cols-[200px_1fr] ...">
    {/* Left: drop-zone */}
    <label className="... rounded-2xl ..." />  {/* ← 16px */}
    ...
```

| 层 | 值 | 校核 |
|---|---|---|
| Outer GlassPane | `radius={32}` | — |
| Content padding | `p-4` = 16px | — |
| Drop-zone inner | `rounded-2xl` = 16px | **32 − 16 = 16 ✅** |

### 下块 (512×~120 standard panel)

```jsx
<GlassPane radius={24} contentClassName="... p-3 ...">
  <div className="rounded-xl ... p-4">  {/* ← sub-card */}
    <Checkbox>...</Checkbox>
  </div>
  ...
```

| 层 | 值 | 校核 |
|---|---|---|
| Outer GlassPane | `radius={24}` | — |
| Content padding | `p-3` = 12px | — |
| Sub-card inner | `rounded-xl` = 12px | **24 − 12 = 12 ✅** |
| Sub-card 内 padding | `p-4` = 16px (对称) | Checkbox 距 sub-card 四边均 16px ✅ |

## 3. Tailwind 标准 token 配对 cheatsheet

只用以下两栏的值，保证全部数学严格 + 全部 Tailwind 标准 token（无 ad-hoc）：

| outer radius | content padding | inner radius | Tailwind 表达 |
|---|---|---|---|
| 32 (hero glass) | p-4 (16) | 16 | `rounded-2xl` |
| 24 (standard) | p-3 (12) | 12 | `rounded-xl` |
| 24 | p-2 (8) | 16 | `rounded-2xl` |
| 20 (default panel) | p-2 (8) | 12 | `rounded-xl` |
| 20 | p-1 (4) | 16 | `rounded-2xl` |
| 16 (chip card) | p-2 (8) | 8 | `rounded-lg` |
| 12 (sub-chip) | p-1 (4) | 8 | `rounded-lg` |

**避免**：outer radius **不在** {12, 16, 20, 24, 28, 32} 集合（不在 design system 标准档），inner 用 ad-hoc 数值（`rounded-[18px]` 等）。

⚠️ 28 不是标准 token — 我们今天试过 28 但 Leon 决定回 24（理由：维护成本 + 与上块 32 形成清晰主次层级，参见本文末决策记录）。

## 4. 视觉感知陷阱

### GlassPane 1.4px SVG stroke 让视觉边界外扩 1.4px

GlassPane (`composites/GlassPane.jsx`) 用 `strokeWidth="2.8"` center-aligned，外半 1.4px 被 `overflow:hidden` 裁掉，内半 1.4px 可见。**视觉感知 outer corner 时人眼倾向于看 stroke 外缘 (radius + 1.4)，不是 CSS boundary**。

- light mode：stroke 是 white gradient，在 light glass 上较突出 → 偏差感更强
- dark mode：stroke 在 dark bg 上 desaturate → 偏差感弱

**对策**：严格 concentric 数学已经默认 stroke center 算，可接受。如果用户报"inner 看起来偏小"，**优先增加 outer→inner padding 让 gap 显眼**（4px → 8px → 12px），而不是把 inner 改 ad-hoc 值 (`rounded-[18px]` 等)。下块 case 用了这个对策：p-2 → p-3 让 gap 从 6.6 视觉 → 10.6 视觉，吸收 1.4px stroke 偏差。

### `--glass-stroke-shadow` 0 2px 4px 让底部 + 左右 shadow 不对称

`tokens/glass.css:95` 定义：`--glass-stroke-shadow: 0 2px 4px 0 rgba(0,0,0,0.10)` — y-offset 2px 让 shadow 偏底部。light mode 下：
- 顶边：几乎无 shadow
- 底边：~3px shadow 拖尾
- 左右：~1-2px shadow

可能引起用户感觉 "top gap ≠ bottom gap" 但**通常不显著**。如果报告"左+上不等"且经查 padding 对称，再考虑 shadow 影响。

### Sub-card 内 padding 必须四边对称（不是 px-N py-M）

内嵌 control（Checkbox / button row）距 sub-card 边缘的视觉间距由 sub-card 自身 padding 决定。**不对称 padding (如 `px-4 py-3`) 会让用户立刻感知到 "上 ≠ 左"** — 即使 outer concentric 完美。

我们今天 case：sub-card 原本 `px-4 py-3` (16h × 12v) → 改 `p-4` (16 对称) → Checkbox 上左距均 16 ✅

## 5. 建议复用到的其他位置

Main session 接下来动 panel 类组件时，建议跑一遍 concentric 校核：

| 文件 | 行 | Outer | Inner 候选 | 建议校核 |
|---|---|---|---|---|
| `src/components/SparkMode.jsx` | line ~2050 GlassPane | round-49 已改 32 | right pane 内 sub-cards | 看 sub-card rounded-_? 是否 = 32 − sub-card outer padding |
| `src/components/LibraryPage.jsx` | series cards / appearance cards | 待查 | 内嵌 thumbnail / chip | 同上 |
| `src/pages/StoryGeneratorPage.jsx` | line ~2945 SegmentedControl wrapper | 内 SegmentedControl 自身 | — | SegmentedControl 是 chip 级别，本规则只对 panel × sub-card 适用 |
| `src/components/InlineCharacterCreator.jsx` | 整个 modal/card | 待查 | — | 同模式 |

**chip / control 级别不强制走本规则** — Pills、SegmentedControl、Toggle 等小尺度元素的圆角通常按视觉手感独立 tune，不必与外层 panel concentric。

## 6. 决策记录（5/19 round-50+）

| Round | 改动 | 决策 | 理由 |
|---|---|---|---|
| 50 | 下块 outer 20 → 24 | ✅ | 与上块 32 形成 size-proportional 主次 |
| 51 | 下块 outer 试 28 | ❌ Revert 24 | 28 非标准 token，concentric 偏差 −8 破坏 system 一致性 |
| 52 | 下块 sub-card rounded-xl → rounded-2xl (12 → 16) | ❌ Revert → 改 padding 路径 | 16 数学对但 stroke 视觉偏差让 inner 仍偏小 |
| 53 | 下块 content padding p-2 → p-3 + sub-card 维持 rounded-xl | ✅ | 24 − 12 = 12 严格 concentric，gap 增大吸收 stroke 视觉偏差 |
| 54 | 上块 drop-zone rounded-xl → rounded-2xl | ✅ | 32 − 16 = 16 严格 concentric，与下块对齐 system rule |
| 55 | 下块 sub-card 内 `px-4 py-3` → `p-4` | ✅ | Checkbox 四边距对称（用户报上左间距不一致的根因） |

## 7. TL;DR for Main

- Panel × sub-card 嵌套圆角用公式 `inner_r = outer_r − padding`，全部走 Tailwind 标准 token（避免 ad-hoc 值）
- 视觉感知偏差优先靠**加大 padding** 解决，而不是 inner radius ad-hoc tune
- Sub-card 内部 padding 强制四边对称（不要 `px-N py-M`）
- 大 panel (hero) 用 radius 32 / standard panel 用 24 / chip card 用 16 — 形成清晰 size-proportional 层级

如果 Main session 后续动 SparkMode/Library/Character creator 等，建议跑本文 §3 cheatsheet 快速校核一遍。
