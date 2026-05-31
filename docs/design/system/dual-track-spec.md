---
title: 双轨 Design System Spec（Living Doc）
type: reference
status: active
owner: Leon
created: 2026-04-29
updated: 2026-05-18
tags: [design-system]
---

# 双轨 Design System Spec（Living Doc）

> **版本**：v0.1（2026-04-29 初稿，spec 表待 Phase A audit 后填）
> **决策来源**：`docs/decisions/2026-04-29-dual-track-design-system.md`
> **维护者**：Leon（spec 拍板）+ 主 session（落地 token / 组件）
> **状态**：🚧 Phase A audit 进行中

本文件是双轨 design system 的长期 living reference。决策固化在
`docs/decisions/2026-04-29-dual-track-design-system.md`，**本文件只填
具体 spec 数值 / 命名表 / 实施细节**。决策原则不在此修改。

## 0. 体系定位

| 端 | 断点 | 体系基底 | dark mode | light mode |
|---|---|---|---|---|
| Phone | < 792 | iOS 26 | iOS 26 dark | iOS 26 light |
| iPad | 792 - 1311（含外接键盘 1366+） | iOS 26 | iOS 26 dark | iOS 26 light |
| Desktop | ≥ 1312 + `pointer: fine` | visionOS 26（layout / 容器 / 内组件视觉），iOS 26（Liquid Glass 控件） | visionOS 26 dark | Web 自定（Web Dark 配色族系延伸） |

## 1. 断点 / Media Query

### 切换条件

```css
/* 默认（Phone + iPad） — iOS 26 体系 */
:root {
  /* iOS 26 token */
}

.dark {
  /* iOS 26 dark override */
}

/* Desktop only — visionOS 26 体系 */
@media (pointer: fine) and (min-width: 1312px) {
  :root {
    /* visionOS 26 token override */
  }

  .dark {
    /* Desktop dark override */
  }
}
```

### 为什么用 `pointer: fine` 而非 `hover: hover`

- `pointer: fine` 表示主输入设备是 mouse / trackpad（精确定位）
- `pointer: coarse` 表示主输入是 touch（手指）
- iPad 即使外接键盘鼠标，浏览器 UA 通常仍报 `pointer: coarse`（touch
  优先）
- macOS Safari + Chrome：`pointer: fine`
- 排除 hybrid device（Surface 等）：依赖 `min-width: 1312` 兜底

## 2. Token Namespace

### 已有（保留）

- `--color-{label|background|fill|separator|...}-{primary|secondary|tertiary}`
- `--color-accent-*`
- `--radius-*`
- `--spacing-*`
- `--font-*`
- `--_glass-*`（私有，组件内使用）

### 新增（双轨引入）

- `--surface-glass-{role}-{state}` — 容器面
  - role: `window` / `sheet` / `popover` / `overlay`
  - state: `default` / `prominent` / `subdued`
  - 例：`--surface-glass-window-default`
- `--control-glass-{role}-{state}` — 控件
  - role: `button` / `pill` / `chip` / `segmented`
  - state: `default` / `hover` / `active` / `disabled`
  - 例：`--control-glass-button-hover`

### 命名禁止

- 不出现：`mobile-*` / `desktop-*` / `ios-*` / `vision-*`（平台靠 media
  query 切）
- 不出现 primitive 颜色名：`gray-300` / `blue-500`（仅在 primitive 层
  允许）
- semantic 层不带 mode 后缀（不要 `bg-light` / `bg-dark`，靠 `.dark` class 切）

## 3. Glass 分类（Q3 关键拆分）

### Container Glass（容器面）

- 用途：window / aside / sheet / popover / overlay
- iOS 体系：light tinted background + 弱 blur (24-32px)
- Desktop 体系：visionOS 风厚 ambient（blur 50-80px）+ 高 specular
  highlight + 大面积漂浮感
- 对应 token：`--surface-glass-*`
- 当前对照：`glass-prominent` 类（待审计是否符合）

### Liquid Glass（控件）

- 用途：button / pill / chip / segmented control / floating control
- 不分端，统一用 iOS 26 Liquid Glass spec（visionOS 还没跟进精细度）
- 特征：精细 specular highlight + 折射 + 高边缘对比
- 对应 token：`--control-glass-*`

### 区分原则

容器是面（passive surface），控件是物（active object）。同一页面中
两者并存：
- 桌面 SparkMode 右侧 aside = container glass（visionOS 风）
- aside 内的 follow button / action chip = liquid glass（iOS 26 风）

## 4. 圆角 Scale

待 Phase A audit 填具体数值。原则：

| 用途 | iOS 26 | visionOS 26 原 spec | Desktop 适配后 |
|---|---|---|---|
| Container 大窗 | 16-20px | 28-32px | **20-24px**（待定） |
| Container 中等 | 12-16px | 20-24px | **16-20px**（待定） |
| Control 按钮 | 8-12px | 16-20px | **10-14px**（待定） |
| Control pill / chip | 9999px (full) | 9999px (full) | 9999px（不变） |

## 5. Spacing Scale

待 Phase A audit 填。原则：
- iOS 体系沿用现有 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 系列
- Desktop visionOS 原本可能 6 / 12 / 18 / 24 / 36 等，适配 web 后**靠拢
  iOS scale**（避免两端 spacing 概念分裂）
- 仅在 container padding / list row gap 个别地方放大

## 6. Typography Scale

待 Phase A audit 填。原则：
- 字体 family 跨端共用（保持 brand identity）
- iOS 体系：13 / 15 / 17 / 20 / 28 / 34 系列（已有）
- Desktop 体系：基本沿用 iOS scale，仅在长 paragraph / large display 个
  别处放大（不照抄 visionOS 远距阅读尺寸）

## 7. Liquid Glass Spec（iOS 26，跨端共用）

待 Phase A 整理现有 `glass-regular-*` 6 base + 4 ctrl 变体，并对照 iOS
26 真实 spec 校准。当前文件：`src/design-system/tokens/glass.css`。

## 8. 跨端一致 vs 可变 边界

| 维度 | 一致（跨端不变） | 可变（按端切） |
|---|---|---|
| 色相 hue 谱 | ✅ | |
| brand accent 色 | ✅ | |
| typography family | ✅ | |
| icon family（Phosphor） | ✅ | |
| icon weight 默认 | ✅ | |
| 字号 scale | 大体一致 | 个别放大 |
| spacing scale | 大体一致 | container / list 放大 |
| 圆角 scale | | ✅ 按端切 |
| glass 厚度（blur 强度） | | ✅ 按端切 |
| 控件高度 | | ✅ 按端切（44pt → 32-40px） |
| surface treatment（容器视觉） | | ✅ 按端切 |

## 9. Phase A Audit Checklist

待主 session 执行：

- [ ] 列出当前 60 token 全清单（按 namespace 分组）
- [ ] 标记每个 token 是 "Phone OK + Desktop OK" / "Phone OK Desktop 缺" /
      "两端缺"
- [ ] 列出 `glass-regular-*` 6 base + 4 ctrl 变体在 Desktop dark 下的具
      体视觉问题
- [ ] 截图对比：Uvera Desktop dark vs Apple visionOS app dark vs iOS app
      dark（取相同组件 — 例如 modal / list / segmented control）
- [ ] 列 gap 清单填入本文件第 4 / 5 / 6 / 7 节
- [ ] 列 Phase B 应新增 / 修改的 token 优先级排序

## 10. 验收

参见决策文件 `docs/decisions/2026-04-29-dual-track-design-system.md` 第
"验收标准" 节。

## 11. 修订历史

| 日期 | 版本 | 修改 |
|---|---|---|
| 2026-04-29 | v0.1 | 初稿，决策落地 + 框架建立，spec 数值表待 Phase A audit |
