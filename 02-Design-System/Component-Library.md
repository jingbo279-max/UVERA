# Component Library

**最后更新**: 2026-03-21
**命名规范**: Web 通用命名（参照 Apple HIG 选词，但以 Uvera Design System 为准，见 DESIGN-SYSTEM-ORIGIN.md）

---

## 目录结构

```
src/design-system/
  tokens/                    ← CSS Token 文件
  primitives/                ← 最小粒度、无业务逻辑
    GlassSurface.jsx         ← Glass 材质容器
    GlassButton.jsx          ← 圆形 glass 图标按钮
    Toggle.jsx               ← visionOS 开关
    TextField.jsx            ← Glass 输入框/文本域
    Tooltip.jsx              ← Glass 悬浮提示
  composites/                ← 组合多个 primitive，有交互逻辑
    NavigationBar.jsx         ← 顶部导航（原 Header.jsx）
    TabBar.jsx                ← 左侧 Dock 导航（原 Sidebar.jsx）
    SegmentedControl.jsx      ← 分段选择器
    SearchField.jsx           ← 可展开搜索 pill
    Menu.jsx                  ← Glass 下拉菜单
```

---

## Primitives

### GlassSurface

Apple Liquid Glass 材质容器。4 层叠加实现。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| variant | `'clear'\|'prominent'\|'dark'\|'tinted'\|'morphing'` | `'clear'` | Glass 变体 |
| className | string | `''` | 附加 CSS 类 |

### GlassButton

圆形 glass 图标按钮，对应 visionOS Button - Symbol。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| size | `'mini'\|'small'\|'regular'\|'large'\|'xl'` | `'regular'` | 按钮尺寸 |
| variant | `'clear'\|'prominent'\|'tinted'` | `'clear'` | Glass 变体 |
| active | boolean | `false` | 选中态（使用 glass-ctrl-on） |

### Toggle

visionOS 风格开关，glass-ctrl-on/off 轨道 + 白色旋钮。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| on | boolean | `false` | 当前状态 |
| onToggle | function | — | 切换回调 |
| size | `'regular'\|'small'` | `'regular'` | 开关尺寸 |
| disabled | boolean | `false` | 禁用状态 |

### TextField

Glass 背景输入框，支持 label 和 error 状态。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| label | string | — | 标签文字 |
| multiline | boolean | `false` | 多行文本域 |
| rows | number | `4` | 文本域行数 |
| error | string | — | 错误信息 |

### Tooltip

liquid-glass-clear 悬浮提示。

| Prop | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| content | string | — | 提示内容 |
| position | `'top'\|'bottom'` | `'top'` | 位置 |
| delay | number | `400` | 显示延迟 (ms) |

---

## Composites

### NavigationBar (原 Header)

顶部导航栏，包含 Logo、搜索、主题切换、静音、升级 CTA。
支持 Hero 区域自适应颜色（overDarkBg）。

### TabBar (原 Sidebar)

左侧 Dock 式主导航，频道图标 + glass pill 激活态 + spring bounce 动画。

### SegmentedControl

分段选择器，使用 btn-segment CSS 类。`role="tablist"` 无障碍。

| Prop | 类型 | 说明 |
|------|------|------|
| segments | `Array<{value, label}>` | 段项 |
| value | string | 当前选中 |
| onChange | function | 切换回调 |

### SearchField

独立可展开搜索 pill，支持分类筛选。
NavigationBar 保留自己的内联实现（Hero 颜色适配）。

### Menu

Glass 下拉菜单，支持 `pill`（紧凑水平）和 `list`（垂直列表）布局。

---

## CSS 组件类

定义在 `tokens/buttons.css`：

| 类名 | 说明 |
|------|------|
| `btn-primary` | 主按钮（渐变） |
| `btn-pill` | 药丸按钮 |
| `btn-tag` / `btn-tag-active` | 标签按钮 |
| `btn-segment` / `btn-segment-active` | 分段按钮 |
| `btn-choice` / `btn-choice-active` | 选择按钮 |
| `btn-ai` | AI 操作按钮 |
| `btn-icon-ghost` / `btn-icon-muted` | 图标按钮 |

---

## 向后兼容

原路径保留 re-export 文件：
- `src/components/Header.jsx` → `NavigationBar`
- `src/components/Sidebar.jsx` → `TabBar`
- `src/components/GlassSurface.jsx` → `GlassSurface`
