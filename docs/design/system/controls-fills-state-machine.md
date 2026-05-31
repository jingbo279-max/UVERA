---
title: Controls / Fills State Machine + Selected-state Visual Feedback Pattern
type: reference
status: active
owner: Leon
created: 2026-05-21
updated: 2026-05-21
tags: [design-system]
---

# Controls / Fills State Machine + Selected-state Visual Feedback Pattern

> **Sync 给 Main session** · 来源：Session 4 (Create) · 日期：2026-05-21
> 起因：`/create/short/upload` drop-zone 从 ad-hoc `bg-accent/5` 改用 visionOS Controls/Fills tokens，过程中暴露多个 visionOS spec ↔ Web UX 适配的判断点，沉淀供后续 panel/control 类组件复用
> 配套：[`concentric-radii-pattern.md`](./concentric-radii-pattern.md) (5/19 落地的圆角嵌套规则)
> 状态：✅ 已在 Create scope 验证，建议作为 design system 全站 control 类组件参考

---

## 1. Controls / Fills 5 态 cheatsheet

`materials.css:140-213` 已 1:1 定义 Figma authoritative spec，alpha 直接走 `--fill-*-layer*-bg` SSOT vars（不手抄）。

| Class | Layer1 | Layer2 (color-dodge) | 用途 |
|---|---|---|---|
| `.fill-idle` | white **7%** normal | gray **18%** | 默认 visible control (control 该被看见但不抢焦点) |
| `.fill-hover` | white **10%** lighten | gray **24%** | pointer hover (Desktop adjusted, 比 Idle 略亮 — Figma 原值 0.04/0.06 是 visionOS gaze-hover spec, Desktop pointer-hover 直觉需要更明显) |
| `.fill-pinch` | white **16%** lighten | gray **36%** | active press (visionOS pinch ≈ web `:active`) — heaviest non-selected |
| `.fill-selected` | white **100%** single layer | — | ⚠️ visionOS spec = actively-selected control highlight，**不是** "completed task" / "data filled-in"。`fill-selected` 是 control 处于"被选中"态（如 picker 内当前项），不适合 "用户上传了文件" / "表单填完了" 类语义 |
| `.fill-disabled` | white **4%** lighten | gray **6%** | visually muted 不可交互 (visionOS 原值保留, Desktop 也用这个 — Hover 已被 Desktop adjustment 拉高分离开) |

`.fill-separator` 不在 button 5 态内（hairline overlay 用），见同文件 line 209-212。

## 2. Consumer state binding pattern — React state machine

`materials.css` 注释明确：

> ⚠️ 不做 :hover / :active auto-binding,consumer 按 UX 意图手动应用 class.

**为什么**：visionOS 的 hover/pinch 语义跟 Web `:hover`/`:active` 不完全对应（visionOS hover = gaze attention，与 pointer hover 强度不同），且单纯 CSS auto-bind 不能表达 selected/disabled 这类业务态。Consumer 必须用 React state 控制。

### 推荐实现 (3 态最常见)

```jsx
const [fillState, setFillState] = useState('idle'); // 'idle' | 'hover' | 'pinch'

<element
  className={
    isDisabled ? 'fill-disabled cursor-not-allowed'
    : fillState === 'pinch' ? 'fill-pinch cursor-pointer'
    : fillState === 'hover' ? 'fill-hover cursor-pointer'
    : 'fill-idle cursor-pointer'
  }
  onMouseEnter={() => !isDisabled && setFillState((s) => (s === 'pinch' ? s : 'hover'))}
  onMouseLeave={() => setFillState('idle')}
  onMouseDown={() => !isDisabled && setFillState('pinch')}
  onMouseUp={() => !isDisabled && setFillState('hover')}
>
```

### 几个边界 case

- **Drag-out 安全**：mouse down → drag 离开 element 不释放 → `onMouseLeave` 重置 idle，state 不会卡 pinch
- **Mobile touch**：touch 用户不触发 hover state (always idle/pinch)，无 regression — 触屏 tap 触发 onMouseDown → onMouseUp → onMouseLeave 一次性走完
- **Disabled guard**：`!isDisabled` 守在 onMouseDown/Enter/Up 三处，避免禁用态错状态切换
- **不传 selected 给这套**：见 §3

## 3. 反例 — 不要用 `.fill-selected` 表达 "task completed"

我们 drop-zone 最初版本（round-57）误用 `fill-selected` 表达"用户已选文件"，造成 3 个问题，最终 round-61 撤回：

| 问题 | 现象 | 根因 |
|---|---|---|
| **语义错配** | fill-selected 在 visionOS 里是 active selection (control 处于"选中"态),不是"任务完成" | spec 抄了不对的语义槽 |
| **Dark mode 突兀** | 100% white + color-dodge 在 dark bg 上变纯白,视觉冲击过强 | fill-selected 单层 100% 设计上就是"high-impact attention",不适合稳定填充态 |
| **丢交互反馈** | selected 优先级压过 hover/pinch,user 选了文件后再 hover 没视觉变化,误以为不可点 | fill-selected 不是中间态,是 terminal 态 |

### 正确做法 — 让 fill 保持 idle/hover/pinch 三态，"完成"反馈靠内部内容承担

```jsx
<element className={getFillClass(fillState, isDisabled)}>  {/* fill 不受 completion 影响 */}
  {isCompleted ? (
    <>
      <CheckCircle weight="fill" className="text-emerald-500" />  {/* 语义 icon 换 */}
      <span>{completedSummary}</span>                              {/* 内容信息 */}
      <span className="text-label-secondary">{metadata}</span>
      <span className="inline-flex items-center gap-1">           {/* 操作 hint */}
        <ArrowsClockwise size={14} /> Click to change
      </span>
    </>
  ) : (
    <>
      <CloudArrowUp className="text-label-secondary" />
      <span>Select a file</span>
    </>
  )}
</element>
```

**Selected/Completed feedback 由内部内容承担的 4 个维度**：
1. **Icon 替换**：CloudArrowUp → CheckCircle，颜色升 emerald-500 (success 语义 token)
2. **文本内容变化**：empty hint → filled value (filename + metadata)
3. **添加操作 hint**：明示"还可以再点改"（避免用户以为这是 read-only 终态）
4. **保持交互反馈**：fill state machine 仍在工作，hover 时 fill 仍变化，确认 "可继续操作"

## 4. iOS Labels vs visionOS Text Vibrancy — 两套并行 token

`tokens/index.css:88-92, 259-262, 349-352` 定义 iOS Labels（`--color-label-*`），`tokens/index.css:270-273` 定义 visionOS Text Vibrancy（`--color-vision-*`）。**两套并存，用法不同**：

### iOS Labels (`text-label-*`)

| Token | Light | Dark | Tailwind |
|---|---|---|---|
| label | `#1c1917` | `#fafaf9` | `text-label` |
| label-secondary | `#78716c` (~47%) | `#a8a29e` (~66%) | `text-label-secondary` |
| label-tertiary | `#a8a29e` | `#78716c` | `text-label-tertiary` |
| label-quaternary | `#d6d3d1` | `#44403c` | `text-label-quaternary` |

**自动 light/dark 切换**（CSS variable 在 `.dark` 类下覆盖）。适用于**所有普通 surface** (page bg / card / standard panel)。

### visionOS Text Vibrancy (`text-vision-*`)

| Token | Value | Tailwind |
|---|---|---|
| vision-primary | `rgba(255,255,255,1.00)` | `text-vision-primary` |
| vision-secondary | `rgba(255,255,255,0.55)` | `text-vision-secondary` |
| vision-tertiary | `rgba(255,255,255,0.25)` | `text-vision-tertiary` |
| vision-quaternary | `rgba(255,255,255,0.10)` | `text-vision-quaternary` |

**纯白系列, alpha 阶梯**。**仅用于 dark glass / glass-heavy 浮窗**（Spark immerse / dark mode GlassPane）。**不适用于 light mode** — `rgba(255,255,255,0.55)` 在 light bg 上看不见。

### 选哪个？

| 场景 | 用 |
|---|---|
| `<GlassPane>` 上的文字 (light + dark 都要可读) | **iOS Labels** (自动两态切换) |
| Spark / dark immerse / fullscreen video overlay 文字 | **visionOS Vibrancy** (纯白阶梯) |
| Modal / popover 内文字 | **iOS Labels** |
| 任何 ad-hoc `text-white/80` `text-black/60` | **替换成上述 token** (不手抄) |

### 我们 drop-zone 用了 iOS Labels 的原因

drop-zone 在 GlassPane 内但需要 light/dark 双态可读 → 用 `text-label*` 自动切换。
visionOS Vibrancy 体系本来更"对"（毕竟 GlassPane 就是 visionOS Windows/Glass），但 light mode 不工作的硬伤压过了语义匹配。

## 5. Panel inner spacing 均匀 16px 原则 (round-66→67)

与 [`concentric-radii-pattern.md`](./concentric-radii-pattern.md) 配套：

**规则**：panel 内 padding = grid gap = flex gap，全部走单一值（16px 是 visionOS standard panel 黄金值）。

```
GlassPane (radius=32, content padding p-4 = 16)
├── 16px to all 4 edges
├── inner grid: gap-4 (= 16)
└── nested column: gap-4 (= 16)
```

**不要** mix `gap-3` (12) + `p-4` (16) — 视觉 4px 跳变肉眼可见。

### 唯一例外：双层 padding 内 X 中心对齐

下块 GlassPane (radius=24, p-3=12) + sub-card (p-4=16) 是有意双层，让 sub-card 内 Checkbox 距 panel 内壁 = 12+16 = 28，与 action row 内 Info icon 距 panel 内壁 = 12+16 = 28 **X 中心对齐**。这种 case **保留双层 padding 不统一**，因为视觉对齐意义大于 spacing 均匀。

详见 [`StoryGeneratorPage.jsx`](../../../src/pages/StoryGeneratorPage.jsx) round-56 + round-67 决策。

## 6. Submit / Button cursor:pointer Tailwind Preflight bypass

Tailwind v4 `Preflight` reset 把所有 element cursor 重置为 `default`，包括 `<button>`。需要显式：

```jsx
<button className="... cursor-pointer disabled:cursor-not-allowed ...">
```

**常见漏掉**：写 `<button onClick={...}>` 默认 cursor 是 default 不是 pointer。每个 button 都要显式声明，否则 user hover 时看不到"小手"感觉不可点。

**建议**：在 design-system 加一个 base Button primitive 自带 cursor-pointer，避免每次手写。short term 在 consumer 端补上。

## 7. 决策记录 (round-56 → 68)

| Round | 改动 | 决策 |
|---|---|---|
| 56 | Action row 加 Info icon (Figma 877:4574, .fill-idle 28px circle, X 对齐 Checkbox) | ✅ |
| 57 | drop-zone fill 从 hover:bg-accent/5 → fill-idle/hover/pinch/disabled + React state machine | ✅ |
| 58 | drop-zone 移除 border-2 border-dashed (visionOS spec 无 hard border) | ✅ |
| 59 | Selected 态加 CheckCircle emerald + file size 升 12px + Click to change CTA pill | ✅ (CTA pill 后撤回) |
| 60 | CTA pill → inline hint (pill 误导单点 click) | ✅ |
| 61 | 移除 fill-selected (语义 + dark + hover 三问题, 见 §3) | ✅ |
| 62-63 | hint 颜色 tertiary → secondary → label (对比度递升) | ✅ |
| 64 | hint 字号升 text-sm font-medium 与空态对称 | ✅ |
| 65 | 空态 "MP4..." hint tertiary → secondary (与 selected 态副提示对称) | ✅ |
| 66 | 上块 grid gap-3 → gap-4 (与 p-4 一致) | ✅ |
| 67 | 上块 right column gap-3 → gap-4 (Title↔Desc 16px) | ✅ |
| 67-下块 | 下块 action row 右侧 28px 保留不动 (Leon 决策 C, 保 Info icon X 对齐 Checkbox) | ✅ |
| 68 | Submit cursor:pointer (Tailwind Preflight bypass) | ✅ |

## 8. 建议复用清单

Main session 后续动 panel / control 类组件时，可直接套用：

| 文件 | 建议套用项 |
|---|---|
| `src/components/SparkMode.jsx` | §1 Controls/Fills 5 态 + §4 visionOS Vibrancy (Spark immerse 是 dark glass-heavy 场景,可用 text-vision-*) |
| `src/components/LibraryPage.jsx` | §1 Controls/Fills (Avatar / Works / Drafts cards) + §5 spacing 16px 原则 |
| `src/components/InlineCharacterCreator.jsx` | §2 React state machine pattern (拍照 capture / preview 多态 control) |
| `src/pages/AuthPage.jsx` | §6 cursor:pointer audit 所有 button |
| `src/design-system/primitives/Button.jsx` (如尚未抽出) | §6 建议抽 base Button primitive 自带 cursor-pointer + fill state machine |

## 9. TL;DR for Main

- Controls/Fills 5 态 (idle/hover/pinch/selected/disabled) 全部由 SSOT token 定义,不手抄 rgba
- Consumer 端用 React state machine 切换 fill class,**不做 :hover/:active CSS auto-bind**
- `.fill-selected` 是 active selection,**不是** "task completed" — 后者用内部内容 (CheckCircle + emerald + filled hint) 承担反馈,fill 保持 idle/hover/pinch
- iOS Labels (`text-label-*`) 用于 light+dark 双态 surface,visionOS Vibrancy (`text-vision-*`) 仅 dark glass
- Panel inner spacing 全 16px 均匀 (与 concentric-radii pattern 配套), 唯一例外是双层 padding 内 X 中心对齐场景
- Tailwind v4 Preflight 让 `<button>` cursor 默认 default, 每个 button 显式声明 `cursor-pointer`

如果 Main session 后续动 control 类组件,可直接 ctrl+F 本文档对应章节套用。
