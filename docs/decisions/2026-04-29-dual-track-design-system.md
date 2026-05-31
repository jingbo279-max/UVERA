---
title: 双轨 Design System：iOS 26 (Phone+iPad) + visionOS 26 (Web Desktop)
type: decision
status: active
owner: Leon
created: 2026-04-29
updated: 2026-05-18
tags: [decision, adr]
---

# 双轨 Design System：iOS 26 (Phone+iPad) + visionOS 26 (Web Desktop)

> **决策日期**：2026-04-29
> **触发**：实现 SparkMode 右侧 info pane 时遇到 Figma 原生 Variables 装
> 不下 gradient stroke + 桌面 dark 下 iOS 26 token 视觉效果不足；Leon
> 在比较各 Apple 平台 26 代设计语言后提出双轨方案
> **决策方**：Leon
> **状态**：✅ 已拍板，待 Phase A audit 启动

## 背景

### 项目用户分布

- **主要用户群**：手机用户（mobile-first）
- 必须支持 light / dark mode
- iPad 横屏 / Desktop 是次要但要求精致的端

### 单轨方案的局限

当前 token 单轨设计基于 iOS 26 体系：
- iOS 26 light/dark 在 Phone + iPad 表现到位
- iOS 26 在 Desktop dark 视觉效果不足（颜色对比 / glass 通透感不到位）
- visionOS 26 在 Web Dark mode 适配好，但部分组件尺寸 / 圆角偏大
- iOS 26 的 Liquid Glass 控件目前比 visionOS 26 的更精细（visionOS 还
  没同步跟进）

需要一套既能保留 iOS 26 mobile 优势、又能让 Web Desktop 用 visionOS 26
质感的混合方案。

## 决策（Q1-Q5 拍板结果）

### Q1：分层方式 = A（Token 分两套，组件代码不分）

- 同一个组件代码读不同 token；token 通过 media query 切换
- 不写 `<NavigationBarMobile />` / `<NavigationBarDesktop />` 两份
- Tailwind v4 `@theme` + `@media` 覆盖 :root variables 实现

### Q2：iPad = Phone（同一套 iOS 26 体系）

- iPad 不论横竖屏 / 不论是否外接键盘，永远走 iOS 26 体系
- 切换条件：`@media (pointer: fine) and (min-width: 1312px)`
  - `pointer: fine` 排除 touch device（iPad 即使外接 1366 屏仍 touch
    主导）
  - `min-width: 1312` 排除 Desktop 小窗口

### Q3：Web Desktop 体系混合规则

| Desktop 层级 | 风格基底 | 尺寸/圆角处理 |
|---|---|---|
| 容器层 (window / aside / sheet / popover) | visionOS 26 glass + 配色 + layout | 圆角缩小、blur 强度适配 web |
| 容器内组件 (button / list item / segmented / chip / pill) | visionOS 26 视觉 + 配色（简约不影响沉浸感） | 尺寸缩小（44pt → 32-40px），适配键鼠 |
| 需要 Liquid Glass 精细感的部位 | iOS 26 Liquid Glass spec | 沿用 iOS 原 spec |
| 圆角整体 | visionOS 圆角 scale 适配 web，不直接套 | 28-32px → 16-22px |

**关键拆分**：Container glass ≠ Liquid Glass。Container 是面（visionOS
风厚 ambient），Liquid Glass 是控件（iOS 26 风精细 specular），分两类
token。

### Q4：Web Light mode = Web Dark 配色族系延伸

- 不直接套 iOS 26 light（桌面屏幕背景往往无视觉趣味，照搬会"空"）
- 不照抄 visionOS 26 light（visionOS 没有真正的 light mode）
- 在 Web Dark mode 配色族系基础上调整出 light，**保持脉络一致**
- 部分元素仍用 Liquid Glass（iOS 26 风）
- Leon 后续给参考图，落地时保持组件化 + 命名系统化

### Q5：跨端一致性 vs 差异化

- 两端用户群本就不同，差异化合理
- **一致**（不可变）：色相 hue 谱 / brand accent / typography family /
  icon family（Phosphor）
- **可变**（按端切）：surface treatment / spacing scale / glass 厚度 /
  圆角 scale / 控件高度

## 命名约束（防止 light mode 引入后越加越乱）

### Token 命名规则

- **不在 token 名里写平台**：`mobile-*` / `desktop-*` 都不要 — 平台靠
  media query 切，token 名跨端共用
- **不在 token 名里写颜色具体值**：`gray-300` 不出现在 semantic / component
  层（primitive 层除外）
- **mode 后缀（`-light` / `-dark`）只在 primitive 层**；semantic 层靠
  `.dark` class 切换
- **新增两个 namespace**：
  - `--surface-glass-{role}-{state}` — 容器面（window / sheet /
    popover / overlay）
  - `--control-glass-{role}-{state}` — 控件（button / pill / chip /
    segmented）

### 组件命名规则

- 沿用 Apple HIG 标准（NavigationBar / TabBar / SegmentedControl /
  Sidebar / Sheet / Popover / Toolbar / Window 等）
- 不加平台前缀（组件代码统一）
- 视觉差异通过 token 切换驱动，不通过组件 prop 控制

## 落地路径

### Phase A — 现状 audit（约 1 天，可并发启动）

1. 列当前 60 token 在 Phone vs Desktop 实际差异（已有的 / 缺失的）
2. 列 `glass-regular-*` 6 base + 4 ctrl 变体在 Desktop dark 下的具体问题
3. 截图对比：Uvera Desktop dark vs Apple visionOS app dark vs iOS app dark
4. 输出 gap 清单 → `docs/design/system/dual-track-spec.md` 填表

### Phase B — 双轨 token spec（约 1-2 天）

1. `tokens/index.css` 内建立两组 :root：默认 mobile，`@media (pointer:
   fine) and (min-width: 1312px)` 覆盖 desktop
2. `dual-track-spec.md` 锁定具体 token 数值表
3. 不动组件代码 — 仅 token 层

### Phase C — 试点组件验证（约 1 天）

- 选 1-2 个组件试点（建议 NavigationBar + SparkMode right info pane）
- 验证 token 切换是否自动生效、视觉是否符合预期
- 不 OK 回 Phase B 调

### Phase D — 全量灰度切换（按需）

- 按 component 灰度推进，不一次全切
- 优先级：高频可见组件先（Navigation / Tab / Card / Button），次级后

## 不在本决策范围

- 切 Tokens Studio（已在 `2026-04-29-tokens-studio-deferral.md` 决策暂缓）
- 改 Tailwind 主版本
- 改组件库选型（仍 Phosphor icons + 自研 DS）
- 改 Phone iOS 26 体系（保留现状）

## 关联

- `docs/design/system/dual-track-spec.md` — 长期 living spec（token 数值
  表、断点规则、glass 分类细节）
- `docs/decisions/2026-04-29-tokens-studio-deferral.md` — 同日决策，token
  工具链暂不切
- `docs/decisions/2026-04-27-drop-ios16-support.md` — 浏览器基线（iOS 18+）
- `02-Design-System/MOBILE.md` — Mobile 规范（断点：< 792 / 792-1311 /
  ≥ 1312）
- `src/design-system/tokens/index.css` — 当前 token source
- `~/.claude/memory/MEMORY.md` — design system 架构小节

## 验收标准

Phase D 完工时满足：
1. Phone + iPad 体验视觉延续 iOS 26 体系，无回归
2. Desktop dark 视觉接近 visionOS 26 的细腻 / 通透感（不抄尺寸）
3. Desktop light 与 Desktop dark 配色族系一致，脉络可识别为同源
4. Liquid Glass 控件在两端均用 iOS 26 spec
5. 跨端 brand identity 一致（hue / typography / icon），细节差异化合理
6. 新增任何 token 必须有 namespace（`surface-glass-*` /
   `control-glass-*` / 既有 semantic），不允许散落
