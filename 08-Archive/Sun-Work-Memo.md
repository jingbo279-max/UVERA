# Sun Jingbo 个人工作备忘录

**创建日期**：2026-02-12
**角色**：总设计师、架构师、战略和策略、产品设计、视觉设计、Figma 负责人
**项目**：U.ai 多媒体内容创作平台

---

## 目录

1. [Figma 重建工作清单](#1-figma-重建工作清单)
2. [Design Tokens 快速提取表](#2-design-tokens-快速提取表)
3. [Figma 快速操作备忘](#3-figma-快速操作备忘)
4. [下一步工作计划](#4-下一步工作计划)
5. [工具配置备忘](#5-工具配置备忘)
6. [导出物清单](#6-导出物清单)
7. [个人备注](#7-个人备注)

---

## 1. Figma 重建工作清单

### Phase 1：Design Tokens 建立（2小时）

#### Figma Variables 设置
```
颜色（Colors）/
├── Brand/
│   ├── Violet-50: #F5F3FF
│   ├── Violet-500: #8B5CF6
│   ├── Violet-600: #7C3AED
│   └── Violet-700: #6D28D9
├── Channels/
│   ├── Clip-Flow: #F59E0B
│   ├── Sound: #8B5CF6
│   ├── Live: #EF4444
│   ├── Story: #475569
│   ├── Film: #F43F5E
│   └── Parallel-World: #4F46E5
└── Neutrals/
    ├── Stone-50: #FAFAF9
    ├── Stone-100: #F5F5F4
    ├── Stone-500: #78716C
    └── Stone-900: #1C1917

间距（Spacing）/
├── Space-4: 16px
├── Space-8: 32px
├── Space-12: 48px
├── Space-16: 64px
├── Space-18: 72px
├── Space-32: 128px
└── Space-60: 240px

字号（Typography）/
├── Text-XS: 12px
├── Text-SM: 14px
├── Text-Base: 16px
├── Text-LG: 18px
└── Text-5XL: 48px

圆角（Radius）/
├── Radius-LG: 8px
├── Radius-XL: 12px
├── Radius-2XL: 16px
├── Radius-3XL: 24px
└── Radius-Full: 9999px
```

#### 操作步骤

1. 打开 Figma → Variables 面板
2. 创建 Color Collection（颜色集合）
3. 创建 Number Collection（数值集合，用于间距/字号/圆角）
4. 批量导入上述数值

---

### Phase 2：组件库创建（1天）

#### 优先级 P0 组件

**1. Sidebar Component**
```
Component: Sidebar
Variants:
  - Mode: Full (240px) | Mini (84px)
  - State: Default | Hover

Layers:
├── Background (Fill: White 70%, Blur: 40px)
├── Border Radius: 0 24 24 0
├── Shadow: 25px 50px -12px rgba(139,92,246,0.1)
└── Content (Auto Layout Vertical)
    ├── Navigation (Fill Container)
    │   └── Nav Items (gap: 4px)
    └── User Profile (Height: 72px, mt-auto)
```

**2. Nav Item Component**
```
Component: Nav/Item
Variants:
  - State: Default | Hover | Active
  - Mode: Full | Mini

Properties:
  - Icon: Instance Swap (Lucide Icons)
  - Label: Text
  - Badge: Component (optional)

Auto Layout:
  - Direction: Horizontal
  - Padding: 16px
  - Gap: 12px
  - Border Radius: 12px
```

**3. Header Component**
```
Component: Header
Size: 100% × 72px

Layers:
├── Blur Backdrop (6 layers, gradient)
├── Grid Layout (3 columns: 1fr auto 1fr)
│   ├── Left: Hamburger + Logo
│   ├── Center: Search Bar
│   └── Right: Kebab + Avatar
```

**4. Search Bar Component**
```
Component: SearchBar
Variants:
  - State: Collapsed | Expanded | Focus

Default (Collapsed):
  - Width: 48px (icon only)
  - Border Radius: Full

Expanded:
  - Width: 400-600px (flex)
  - Border Radius: 24px
  - Show: Input + Filter + Actions
```

**5. Media Card Component**
```
Component: MediaCard
Variants:
  - Channel: Sound | Clip Flow | Live | Story | Film | P.W.
  - State: Default | Hover

Layers:
├── Image Container (aspect-ratio 1:1)
│   ├── Gradient Background (channel color)
│   ├── Type Badge (top-right, 32px radius)
│   └── Category Label (top-left)
└── Info Overlay (absolute bottom)
    ├── Title (font-semibold)
    ├── Artist (text-sm, stone-500)
    └── Actions (Heart + Share buttons, rounded-full)
```

---

### Phase 3：完整页面（1天）

**页面 1：Landing Page - Desktop (1920x1080)**
```
Frame: Landing - Desktop
├── Sidebar (240px, fixed left)
├── Header (1680px, sticky top)
└── Main Content (1680px)
    ├── Hero Section (padding-top: 64px)
    │   └── Hero Card (gradient, rounded-3xl)
    │       ├── "FEATURED NOW"
    │       ├── "U MAKES THE WORLD" (font-medium, 48px)
    │       ├── Description
    │       └── CTA Buttons (Watch Now | Let's Build)
    │
    └── Media Grid (4 columns, gap 24px)
        └── Media Cards × 12
```

**页面 2：Landing Page - Tablet (1024x768)**
```
Frame: Landing - Tablet
├── Sidebar Mini (84px, fixed left)
├── Header (940px, sticky top)
└── Main Content (940px)
    ├── Hero Section (adjusted padding)
    └── Media Grid (3 columns, gap 20px)
```

**页面 3：Landing Page - Mobile (375x812)**
```
Frame: Landing - Mobile
├── Sidebar Overlay (240px, hidden)
├── Header (375px, sticky top)
│   ├── Hamburger (left)
│   ├── Logo Icon Only
│   └── Avatar (right)
└── Main Content (375px, no left padding)
    ├── Hero Section (compact)
    └── Media Grid (1 column, full width)
```

---

### Phase 4：交互原型（0.5天）

#### Prototype Flows

**Flow 1：Sidebar Toggle (Desktop/Tablet)**
```
Click Hamburger → Sidebar Full ↔ Mini
Transition: Smart Animate, 300ms ease-in-out
```

**Flow 2：Sidebar Overlay (Mobile)**
```
Click Hamburger → Sidebar slide in from left
+ Backdrop fade in (bg-black/50)
Click Backdrop → Sidebar slide out + Backdrop fade out
```

**Flow 3：Search Expand**
```
Click Search Icon → Search bar expands (300ms)
Click Close → Search bar collapses (300ms)
```

**Flow 4：Media Card Hover**
```
Hover Card → Shadow xl + Scale 1.02 (200ms)
Show Overlay → rgba(0,0,0,0.3)
```

---

## 2. Design Tokens 快速提取表

### 从代码到 Figma 的映射

| Tailwind 类 | Figma 属性 | 数值 | 变量名 |
|------------|-----------|------|--------|
| `bg-violet-500` | Fill | #8B5CF6 | Brand/Violet-500 |
| `text-stone-900` | Text | #1C1917 | Neutrals/Stone-900 |
| `px-8` | Padding H | 32px | Space-8 |
| `py-3` | Padding V | 12px | Space-3 |
| `gap-4` | Gap | 16px | Space-4 |
| `rounded-xl` | Radius | 12px | Radius-XL |
| `rounded-3xl` | Radius | 24px | Radius-3XL |
| `rounded-full` | Radius | 9999px | Radius-Full |
| `shadow-2xl` | Effect | 0 25px 50px -12px rgba(0,0,0,0.25) | Shadow-2XL |
| `backdrop-blur-2xl` | Layer Blur | 40px | Blur-2XL |
| `font-medium` | Weight | 500 | Medium |
| `font-semibold` | Weight | 600 | Semibold |
| `text-5xl` | Font Size | 48px | Text-5XL |
| `w-60` | Width | 240px | Width-60 |
| `h-screen` | Height | 100vh | - |

---

## 3. Figma 快速操作备忘

### 创建圆角（右侧 only）

1. 选中 Frame
2. 点击 Border Radius 旁边的 Independent Corners 图标
3. 设置：Top-left: 0, Top-right: 24, Bottom-right: 24, Bottom-left: 0

### 创建渐变背景（6层 Progressive Blur）

1. 创建 6 个 Rectangle，堆叠
2. 每层设置 Linear Gradient：
   - Layer 1: rgba(245,245,244,0.1) → transparent
   - Layer 2: rgba(245,245,244,0.25) → transparent
   - ...
   - Layer 6: rgba(245,245,244,0.85) → transparent
3. 高度：130px，Position: Absolute

### 创建 Backdrop Blur

1. 选中图层
2. Effects → + → Layer Blur
3. 设置：40（对应 backdrop-blur-2xl）

### 批量创建 Media Cards

1. 创建一个 Component
2. Cmd + D 复制
3. 或使用 Plugin: "Content Reel" 批量填充

---

## 4. 下一步工作计划

### 本周（Week 1）

#### Day 1-2：Figma 基础搭建

- [ ] 创建 Design Tokens（Variables）
- [ ] 创建 5 个核心组件（Sidebar, Nav Item, Header, Search, Card）
- [ ] 建立组件库结构

#### Day 3-4：完整页面

- [ ] Landing Page - Desktop
- [ ] Landing Page - Tablet
- [ ] Landing Page - Mobile

#### Day 5：交互原型

- [ ] Sidebar Toggle 交互
- [ ] Search Expand 交互
- [ ] Card Hover 效果

---

### 下周（Week 2）

#### 前端开发

- [ ] Sound 频道页面设计（Figma）
- [ ] Sound 频道前端实现（React）
- [ ] 与后端 API 联调

#### 协调工作

- [ ] 后端开发 Onboarding
- [ ] API 接口规范评审
- [ ] 用户测试计划准备

---

## 5. 工具配置备忘

### Figma Plugins 安装

- [ ] Tailwind CSS（快速应用类名）
- [ ] Content Reel（批量填充内容）
- [ ] Unsplash（图片素材）
- [ ] Iconify（Lucide Icons）

### VS Code Extensions

- ✅ Tailwind CSS IntelliSense
- ✅ Prettier（代码格式化）
- ✅ ES7+ React Snippets

### Chrome DevTools

- ✅ React Developer Tools
- ✅ Lighthouse（性能测试）

---

## 6. 导出物清单

### 给后端开发

- [ ] API 接口文档
- [ ] 数据结构定义（JSON Schema）
- [ ] Postman Collection（API 测试）

### 给管理层

- [ ] 项目进度报告
- [ ] Figma 原型链接（View Only）
- [ ] 演示视频（3分钟）

### 给自己存档

- [ ] Design Tokens JSON
- [ ] Figma 源文件（Private）
- [ ] 代码仓库备份

---

## 7. 个人备注

### 注意事项

1. Figma 文件命名：`U.ai Design System v1.0`
2. 组件命名规范：`Category/Component/Variant`
   - 例：`Nav/Item/Active`
3. 颜色变量优先使用 Variables，避免硬编码
4. 所有组件必须支持 Dark Mode（未来）

### 时间管理

- Figma 工作：上午 9:00-12:00（专注时间）
- 前端开发：下午 2:00-6:00
- 协调会议：避免安排在上午

### 健康提醒

- 每 50 分钟休息 10 分钟
- 每天 8 杯水
- 晚上 11:00 前休息

---

**备忘录创建时间**：2026年2月12日
**下次更新**：完成 Figma 基础搭建后

---

**文档结束**