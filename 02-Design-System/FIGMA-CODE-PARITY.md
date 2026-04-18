# Figma ↔ Code Parity — 一致性追踪

> 追踪每个 component 在 Figma 与代码之间的对齐状态。
> **状态说明**：✅ 完全对齐 | 🟡 部分对齐（有已知 gap）| ❌ 未对齐 | ⬜ 代码有，Figma 尚未建稿

**最后更新**：2026-04-18
**Figma 文件**：[UVERA.ai](https://www.figma.com/design/lKatfXIfgAii0NHTXenM71/UVERA.ai)（fileKey: lKatfXIfgAii0NHTXenM71）

---

## Tokens / 设计变量

| Token 类别 | Figma 节点 | 代码位置 | 状态 | 备注 |
|-----------|-----------|---------|------|------|
| Semantic color tokens | `longvv/Design Tokens` collection（⚠️ Figma 内 collection 名待改为 `Uvera/Design Tokens`）| `tokens/index.css` @theme | 🟡 | Light/Dark 双模式已同步；`color/label-disabled` 待补 |
| Glass variants | — | `tokens/glass.css` | ⬜ | 代码已有，Figma 中尚无对应 Token 集 |
| Button tokens | — | `tokens/buttons.css` | ⬜ | 同上 |
| Animation tokens | — | `tokens/animations.css` | ⬜ | 同上 |

---

## Primitives（最小粒度组件）

| Component | Figma 节点 ID | 代码路径 | 状态 | 已知 gap |
|-----------|-------------|---------|------|---------|
| GlassSurface | — | `primitives/GlassSurface.jsx` | ⬜ | Figma 尚无对应独立组件；液体玻璃在各 component 内直接使用 |
| GlassButton | — | `primitives/GlassButton.jsx` | ⬜ | 同上 |
| Toggle | — | `primitives/Toggle.jsx` | ⬜ | 待 Figma 建稿 |
| TextField | — | `primitives/TextField.jsx` | ⬜ | 待 Figma 建稿 |
| Tooltip | — | `primitives/Tooltip.jsx` | ⬜ | 待 Figma 建稿 |

---

## Composites（交互组合组件）

| Component | Figma 节点 ID | 代码路径 | 状态 | 已知 gap |
|-----------|-------------|---------|------|---------|
| NavigationBar | — | `composites/NavigationBar.jsx` | 🟡 | 响应式宽度、搜索展开动画待核对 |
| TabBar | — | `composites/TabBar.jsx` | 🟡 | Spring bounce 动画、激活态 pill 待核对 |
| SegmentedControl | `51:5972` | `composites/SegmentedControl.jsx` | 🟡 | 视觉已对齐；宽度由调用方传入（规则记录于 PRINCIPLES.md）|
| SearchField | — | `composites/SearchField.jsx` | ⬜ | 待 Figma 建稿 |
| Menu | — | `composites/Menu.jsx` | ⬜ | 待 Figma 建稿 |

---

## CSS 组件类（buttons.css）

| Class | Figma 节点 ID | 状态 | 已知 gap |
|-------|-------------|------|---------|
| `btn-primary` | — | ⬜ | 待 Figma 建稿（当前代码：violet→purple 渐变，全宽，圆角 2xl）|
| `btn-secondary` | — | ⬜ | 同上 |
| `btn-icon-ghost` | — | ⬜ | 同上 |
| `btn-icon-muted` | — | ⬜ | 同上 |
| `btn-pill` | — | ⬜ | 同上 |
| `btn-tag` / `btn-tag-active` | — | ⬜ | 同上 |
| `btn-segment` / `btn-segment-active` | — | ⬜ | 同上 |
| `btn-choice` / `btn-choice-active` | — | ⬜ | 同上 |
| `btn-ai` | — | ⬜ | 同上 |
| Join in（frosted pill）| `51:1784` | 🟡 | Figma: Not Tinted Dark；代码：`rgba(255,255,255,0.18)` + blur，视觉已接近，待精确量测 |

---

## Auth 系统组件（src/pages/AuthPage.jsx）

> 注：以下 sub-component 目前内联于 AuthPage.jsx，尚未迁移到 design-system/ 目录

| Component | Figma 节点 ID | 状态 | 迁移计划 |
|-----------|-------------|------|---------|
| `AuthInput`（带 icon 的输入框） | — | ⬜ | 应归入 `primitives/TextField` 或独立为 `AuthTextField`；待 Figma 建稿后迁移 |
| `LangMenu`（语言切换菜单） | — | ⬜ | 应归入 `composites/Menu` 的一种 variant；待整合 |
| `TurnstilePlaceholder` | — | ⬜ | 临时占位，Cloudflare Turnstile 接入后替换为真实 widget |
| Welcome 背景 + 视频层 | — | ⬜ | 待 Figma 建稿 |

---

## 页面级（Pages）

| 页面 | Figma Frame | 代码路径 | 状态 | 已知 gap |
|------|-----------|---------|------|---------|
| AuthPage — Welcome | `636:381` | `src/pages/AuthPage.jsx` | 🟡 | Logo、标题、Join in 按钮已对齐；背景视频/渐变待验证 |
| AuthPage — Login | — | 同上 | 🟡 | 表单布局已实现；Figma 精稿待核对 |
| AuthPage — Signup | — | 同上 | 🟡 | 同上 |
| Explore（首页）| — | `src/components/ExplorePage.jsx` | 🟡 | Hero、MasonryGrid 已实现；细节待核对 |
| LibraryPage | — | `src/components/LibraryPage.jsx` | ❌ | 当前为占位 skeleton，4 个 tab 尚无真实内容 |

---

## 追踪规则

**每次 component 有以下变动时，必须更新本表**：
1. 新增 component（无论是 primitive、composite 还是页面内 sub-component）
2. Figma 对应节点 ID 确认后，填入 node ID 列
3. 发现 Figma ↔ Code 有视觉差异，状态降级并注明 gap
4. gap 修复后，状态升级

**parity 评判标准**：
- ✅ 完全对齐：视觉像素级一致，props/variants 映射完整
- 🟡 部分对齐：整体布局一致，细节（间距/颜色/动画）有小偏差
- ❌ 未对齐：有明显视觉差异，或 component 已拆分但 Figma 未同步
- ⬜ 代码有，Figma 无：已实现但设计稿尚未建立（需补稿）
