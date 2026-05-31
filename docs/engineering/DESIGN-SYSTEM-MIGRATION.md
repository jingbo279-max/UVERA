---
title: Design System — 迁移待办清单
type: plan
status: active
owner: Leon
created: 2026-04-18
updated: 2026-04-18
tags: [design-system, migration]
---

# Design System — 迁移待办清单

> 已识别、尚未执行的 Design System 架构升级项。每项记录上下文、影响面、执行条件，按优先级排序。

---

## 1. Phosphor Icons 填充色绑定 Figma 变量（Disabled / 状态色语义化）

**状态**：🟡 Phase 1 已落地（2026-04-17），Phase 2 待执行
**发现时间**：2026-04-17
**对应 Figma**：`_Phosphor Icons` (`541:211`)、`Button - Phosphor` (`498:2707`)

### 执行记录

- **2026-04-17 Phase 1**：`_Phosphor Icons` 全部 12 variants 的 VECTOR path fill 已绑定到 `color/label`（longvv/Design Tokens 集合 `VariableCollectionId:226:171` / `VariableID:226:176`）。Light 模式 ≈ #1C1917 / Dark 模式 ≈ #FAFAF9。
  - 副作用：Mode=Dark 和 Mode=Light 两组 variant 现在渲染同色（都跟随主题）。Mode axis 在视觉上已失效。
  - 待修复：`Button - Phosphor` 的 `State=Selected` 原本依赖 `Mode=Light` 反色，Phase 1 后反色丢失。需 Phase 2 用变量 scope override 修复。

### 背景

`_Phosphor Icons` ComponentSet 当前结构：
- 2 轴：`Icons` (6 个) × `Mode` (Dark / Light) = 12 variants
- 每个 variant 内部 SVG path 的 fill 为硬编码 `#FFFFFF`（Dark）/ `#000000`（Light）

`Button - Phosphor` 的 `State=Disabled` 5 个 variant 当前通过在 Icon instance 上设 `opacity: 0.35` 实现禁用态视觉（方案 A — 2026-04-17 已落地）。

### 为什么需要迁移

1. **Opacity 方案的局限**：
   - 遇到 Light 模式 Disabled 时，`opacity: 0.35` 施加在黑色图标上，视觉对比度与 Dark 模式白图标 @ 35% 不对等
   - 无法响应语义 token 主题切换（如果将来 `--color-icon-disabled` 在 OLED / 高对比模式下有不同值，opacity 无法自动跟随）
   - 与 `--color-label-*` 体系不对齐（目前 label 用语义色变量，icon 用 opacity，两套机制）

2. **正在堆积的 hardcode 填充**：每次新加 Phosphor icon 都硬编码白/黑，且 `Mode=Light` 是 2026-04-17 才加的第二种 mode。将来若增加高对比主题、Sepia 主题等，需要重新打所有 path 的 fill。

### 目标架构（修正后：复用已存在的 Semantic token）

**原方案 B 提到虚构的 `--color-icon-*` token 名，实际检查 Figma 发现 `longvv/Design Tokens` collection (226:171) 已经具备双模式 (Light/Dark) 的 `color/label`**。直接复用，无需新增命名空间。

1. **复用现有 Semantic token**（`longvv/Design Tokens` collection）：
   - `color/label` — 通用前景色（图标、主要文字）→ Icon primary 用途
   - `color/label-secondary / tertiary / quaternary` — 次级层次
   - `color/background` — Icon 反色（用于 Selected state 反色）

2. **`_Phosphor Icons` 重构**：
   - ✅ Phase 1 (2026-04-17 已完成)：所有 VECTOR path fill 绑定 `color/label`
   - ⏳ Phase 2：删除 `Mode` 变体轴（Dark/Light 由主题自动解析），12 variants → 6 variants

3. **Button - Phosphor 重构**：
   - ⏳ Phase 2：`State=Selected` variant 上用 variable scope override → icon fill 绑定 `color/background`（替代原 `Mode=Light` 反色机制）
   - ⏳ Phase 2：移除 `Icons - Button Icon` 上的 `Mode` 变体暴露
   - ⏳ Phase 3（将来 token 升级）：如需更细粒度 Disabled 色（非 opacity），新增 `color/label-disabled`，用 scope override 替代当前的 `opacity: 0.35`

### Phase 2 执行步骤（待执行）

1. **修复 Selected 反色**：遍历 `Button - Phosphor` 的 5 个 `State=Selected` variant，在 Icon instance（及其嵌套 Phosphor）上设置 variable scope override：`color/label → color/background`
2. **验证 Phase 1 + Selected 反色**：在 Figma Page 里切换 Light/Dark 主题，确认所有 6 个 icon 在 3 种状态 × 2 种主题 = 36 组合视觉对齐
3. **删除 Mode axis**：验证通过后，用 Figma Plugin API 从 `_Phosphor Icons` 删除 `Mode` variant property，12 variants → 6 variants（或把 `Mode=Light` 的 6 个 variant 直接删除，保留 `Mode=Dark` 改名为默认）
4. **清理上游**：`Icons - Button Icon` 嵌套的 Phosphor instance 的 `Mode` 属性暴露一并移除

### Phase 3 执行步骤（待 Disabled 语义化时）

1. 在 `longvv/Design Tokens` collection 添加 `color/label-disabled` 变量（Light=rgba(0,0,0,0.35) / Dark=rgba(255,255,255,0.35) 或类似）
2. `src/design-system/tokens/index.css` 同步添加 `--color-label-disabled`
3. `Button - Phosphor` 的 5 个 `State=Disabled` variant 上，用 variable scope override 把 Icon 的 `color/label` → `color/label-disabled`
4. 删除 Icon instance 的 `opacity: 0.35`

### 影响面

- **代码**：`src/design-system/tokens/index.css`、可能涉及 `glass.css` 中引用 icon 色的地方
- **Figma**：`_Phosphor Icons`、`Icons - Button Icon`、`Button - Phosphor`
- **文档**：`docs/design/system/COLOR-SYSTEM.md` 补充 icon 色系说明、MEMORY.md 的图标库标准条目

### 相关记录

- 2026-04-17 方案 A 落地：Button Disabled variant 设 Icon `opacity: 0.35`（本文件记录之前完成）
- Symbol TEXT 当前 Disabled fill：`#FFFFFF @ 10%` + `#5E5E5E @ 45%` 双层 —— 可作为 `--color-icon-disabled` 目标值的参考

---

<!-- 后续新增迁移项追加到此处，保持按优先级 + 发现日期排序 -->
