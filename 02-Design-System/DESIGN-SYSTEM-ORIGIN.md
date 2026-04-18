# Design System — 来源与自有化路线

> 记录 Uvera Design System 中哪些 pattern 借鉴自外部系统（Apple HIG / iOS / visionOS / iPadOS），
> 当前的适配状态，以及转化为完全自有系统的路线图。
>
> **目标**：Design System 最终不依赖任何外部系统的命名、规范或约束，
> 能够自洽描述、独立演进，第三方按此文档即可复刻出一致的产品。

**创建**：2026-04-18

---

## 一、为什么要做这件事

Uvera 早期原型（约 4 周）由一人独立完成，大量借用了 Apple 的设计语言以快速建立视觉质感：
- iOS / iPadOS 的 HIG 命名（NavigationBar、TabBar、SegmentedControl）
- visionOS 的 Liquid Glass 材质系统
- SF Pro 字体、苹果的字重变体（fontWeight 590 / 510）

这些借用在原型阶段是合理的——快速出效果。
但进入正式开发后，这些借用需要逐步消化，原因：

1. **命名歧义**：`NavigationBar` 在 Apple 语境有严格含义，在 Uvera 的语境可能需要扩展或调整
2. **约束过紧**：Apple HIG 有大量针对 App Store 产品的规范，Web 平台不适用
3. **无法自主演进**：若 Apple 的 Liquid Glass 风格改变，Uvera 的设计语言跟着被动漂移
4. **对外交付困难**：向第三方说明「我们的 design system」时，无法用「参照 Apple HIG」这种答案

---

## 二、来源清单与转化状态

### 2.1 命名体系（Component Naming）

| 当前命名 | 来源 | 转化方向 | 状态 |
|---------|------|---------|------|
| `NavigationBar` | Apple HIG | 保留（Web 通用名，无冲突）| ✅ 沿用 |
| `TabBar` | Apple HIG | 保留（但语义为左侧 Dock，非底部 Tab）| 🟡 需补充说明 |
| `SegmentedControl` | Apple HIG | 保留（Web 通用名，无冲突）| ✅ 沿用 |
| `Toggle` | Apple HIG | 保留 | ✅ 沿用 |
| `TextField` | Apple HIG | 保留 | ✅ 沿用 |
| Glass variant 命名（`clear / prominent / dark / tinted`）| Apple visionOS | 保留（已语义化，无 Apple 强依赖）| ✅ 沿用 |

> **结论**：命名层面，当前的借用均为 Web 生态通用词，无需强制改名。
> 补充必要的 Uvera 上下文说明即可。

---

### 2.2 Liquid Glass 材质系统

| 元素 | 来源 | 当前状态 | 转化方向 |
|------|------|---------|---------|
| `liquid-glass` CSS 类 | Apple visionOS Liquid Glass | 已封装为自有 CSS class | ✅ 已自有化，名称是 Uvera 的 |
| 4 层叠加结构（blur/noise/specular/border）| Apple visionOS 实现原理 | 已在 `glass.css` 封装 | ✅ 实现自有，与 Apple 无绑定 |
| `liquid-glass-react` Canvas 组件 | 第三方库 | 当前作为 optional 增强层 | 🟡 Next.js 迁移后需 dynamic import，长期考虑内化 |
| Glass 参数化（`--_glass-*` 私有变量）| 自研 | 完全自有 | ✅ |

> **结论**：Glass 材质已充分自有化。「Liquid Glass」是 Uvera 的 CSS class 名，不是 Apple 的商标。

---

### 2.3 字体系统

| 元素 | 来源 | 当前状态 | 转化方向 |
|------|------|---------|---------|
| **Inter**（全局主字体）| Google Fonts（OFL 开源）| ✅ 已在 `Typography.md` 正式选定为全局字体 | ✅ 完成 |
| SF Pro（`'SF Pro', -apple-system`）| Apple 专有字体 | ⚠️ 仍残留于 `AuthPage.jsx` 部分文字元素 | 🟡 需清理，统一换为 Inter |
| `fontWeight: 590 / 510` | Apple SF Pro variable font 轴值 | ⚠️ 仍残留于 `AuthPage.jsx`（Join in 按钮、标题）| 🟡 Inter 对应 600/500，需替换 |
| `fontVariationSettings: "'wdth' 100"` | Apple SF Pro variable axes | ⚠️ 同上 | 🟡 Inter 无此 axis，可移除 |
| Type scale 命名（Large Title / Headline / Callout…）| Apple HIG Typography | `Typography.md` 中标注为「Apple Typography Scale」，但 token 已定义 | 🟡 命名可沿用（为 web 通用），但「Apple Typography Scale」标题需改为「Uvera Type Scale」|

> **字体结论**：Inter 已是 Uvera 的全局字体决策，跨平台一致、免费开源、与 SF Pro 视觉参数高度一致。
> 剩余工作：清理代码中的 SF Pro 残留，并将 Typography.md 的 section 标题去掉 Apple 字样。

---

### 2.4 设计规范借用

| 规范 | 来源 | 适用性 | 处理方式 |
|------|------|-------|---------|
| 44px 最小点击目标 | Apple HIG | Web 同样适用（无障碍标准也推荐）| ✅ 保留为 Uvera 规范 |
| `rounded-2xl` / `rounded-xl` 圆角偏好 | Apple 设计风格 | 已成为 Uvera 视觉特征 | ✅ 纳入自有规范 |
| Separator 使用 `rgba(0,0,0,0.08)` | Apple HIG | 已封装为 `--color-separator` token | ✅ 自有 token |
| Spring 弹性动画（TabBar bounce）| Apple 系统动画曲线 | 已用 CSS keyframe 实现 | ✅ 自有实现 |
| `overscroll-y-none` | Apple Safari 惯性滚动处理 | Web 通用写法 | ✅ |

---

## 三、尚未消化的部分（待转化）

以下是仍然以「Apple 方式」存在、需要在迁移中转化为自有描述的部分：

| 项目 | 问题 | 优先级 | 计划 |
|------|------|-------|------|
| TabBar 语义 | 在 Apple 中 TabBar 是底部，Uvera 是左侧 Dock；文档中解释不足 | 低 | 在 Component-Library.md 补充 Uvera 的 TabBar 定义 |
| ~~字体选型~~ | ✅ 已完成（2026-04-18）：Inter 为全局字体，Noto Sans SC/TC 补充 CJK，详见 Typography.md | — | — |
| Figma 中仍使用 Apple 原生组件 | 部分 Figma frame 直接使用了 Apple Design Resources 组件 | 中 | 在 Figma 中逐步替换为 Uvera 自有 component（对应 FIGMA-CODE-PARITY.md 补稿项）|
| `liquid-glass-react` 外部依赖 | Canvas 层依赖第三方库，Next.js SSR 需特殊处理 | 低（当前可用）| Next.js 迁移时评估是否内化 |

---

## 四、自有 Design System 的完整性目标

当以下条件全部满足时，认为 Uvera Design System 完成自有化：

- [ ] **Token**：所有 token 在 Figma Design Tokens collection 和 `tokens/index.css` 完全双向同步
- [ ] **Component**：每个 component 在 Figma 有对应节点，在代码有对应文件，parity 状态为 ✅
- [ ] **字体**：全局主字体选定，Typography.md 有完整 type scale 规范
- [ ] **文档自洽**：任何第三方读完 `02-Design-System/` 目录下的文档，不需要参照 Apple HIG 或其他外部系统，能独立实现一致的 UI
- [ ] **Figma 补稿**：所有 FIGMA-CODE-PARITY.md 中 ⬜ 状态的 component，Figma 中均有对应设计稿

---

## 五、参考资料（仅供溯源，非依赖）

以下资料在早期借用阶段有参考价值，正式规范以 Uvera 文档为准：

- Apple Human Interface Guidelines: https://developer.apple.com/design/human-interface-guidelines/
- visionOS Design Resources
- Apple SF Pro 字体（仅在 Apple 设备上可用）
