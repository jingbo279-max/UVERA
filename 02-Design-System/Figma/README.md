# Uvera 设计系统 — Figma 资源

**最后更新**: 2026-03-21
**负责人**: Sun Jingbo

---

## 概述

本目录管理 Uvera 设计系统相关的 Figma 设计文件索引。
设计基准：**visionOS 26**（视觉）+ **iPadOS 26**（布局）。
Source of Truth：**Code-first**，Figma 为可视化镜像 + 精调补充。

---

## Figma 文件

| 文件名称 | 链接 | 描述 | 状态 |
|---------|------|------|------|
| Uvera Design | [打开](https://www.figma.com/design/lKatfXIfgAii0NHTXenM71/longvv-Design)（⚠️ Figma 文件名 `longvv-Design` 待在 Figma 内改为 `Uvera-Design`）| 组件库 + Materials + 设计参考 | 进行中 |
| Apple visionOS 26 | `4KdM2K516UKmQ5gHzANdqz` | Buttons, Keyboards, Materials 参考 | 参考源 |
| Apple iOS/iPadOS 26 | `R40wm64QBSdzQToL31fyjE` | Segmented Controls, Toggle, Navigation 参考 | 参考源 |

---

## Design Token 同步

Code → Figma 单向同步（Code 为 Source of Truth）：

```bash
node scripts/sync-design-tokens.js --out tokens   # 导出 7 个 JSON
node scripts/sync-design-tokens.js --summary       # 查看 60 个 token 摘要
```

输出 JSON 可在 Figma 中手动导入为 Variable Collections：
- `tokens/primitives.json` → Collection "Primitives"
- `tokens/semantic.json` → Collection "Semantic"
- `tokens/channel.json` → Collection "Channel"
- `tokens/typography.json` → Collection "Typography"
- `tokens/spacing.json` → Collection "Spacing"
- `tokens/radius.json` → Collection "Radius"
- `tokens/glass.json` → Collection "Glass"

命名规则：`--color-label-secondary` ↔ `color/label-secondary`

---

## Code ↔ Figma 组件映射

映射文件：`04-Development/tokens/code-connect-map.json`

> Code Connect（MCP 自动映射）需要 Figma Organization plan 的 Developer seat。
> 当前使用本地 JSON 文件维护映射关系。

---

## 设计系统核心内容

### 设计令牌

- [x] 颜色系统（品牌色、频道识别色、语义色、Glass 材质色）
- [x] 字体系统（Inter，Uvera Type Scale）
- [x] 间距系统（8pt Grid，9 级 token）
- [x] 圆角规范（sm/md/lg/xl/2xl/pill/glass）

### 组件库

- [x] GlassButton（圆形 glass 图标按钮）
- [x] Toggle（visionOS 开关）
- [x] TextField（Glass 输入框）
- [x] Tooltip（Glass 悬浮提示）
- [x] NavigationBar（顶部导航）
- [x] TabBar（左侧 Dock 导航）
- [x] SegmentedControl（分段选择器）
- [x] SearchField（可展开搜索 pill）
- [x] Menu（Glass 下拉菜单）

### 图标

- [x] Phosphor Icons（@phosphor-icons/react，已完成 Lucide 迁移）
