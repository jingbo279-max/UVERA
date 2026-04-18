# Design System — 核心原则

> **定位**：本文档是 Uvera Design System 的最高层原则文件。
> 所有组件、token、文档的决策依据都应能追溯到这里。
> 这是一份 living document，随项目演进持续细化。

**创建**：2026-04-18
**维护**：每次架构决策后同步更新

---

## 一、为什么要有 Design System

Uvera 是面向千万级用户的国际化内容平台，系统将持续扩展。

在这个规模下，没有系统的设计会导致：
- 相同 UI 在不同页面出现 N 个不一致的实现版本
- 每新增一个功能模块都要重新做样式决策
- 主题切换、多语言、无障碍适配成倍放大维护成本
- Figma 与代码脱节，设计与开发沟通成本激增

**Design System 不是美化工程，是工程基础设施。**

### 可移植性目标（Portability）

**这套 Design System 必须能够独立存在**：

1. **第三方可复刻**：任何具备前端能力的团队，读完 `02-Design-System/` 目录，
   无需参照任何外部系统，能够独立实现一致的 Uvera 视觉风格
2. **新项目可实例化**：将来启动新项目时，可以 fork 这套 Design System，
   替换 token 值（颜色/字体/圆角），生成全新品牌的视觉系统，
   而无需改动任何 component 逻辑
3. **文档即规范**：Figma + Markdown 文档 + 代码三者的组合，
   构成完整的 specification，设计师、开发者、AI 均可直接使用

---

## 二、三大核心原则

### 原则 1：Token First（token 优先）

所有颜色、间距、字体、阴影，**必须通过 semantic token 引用**，禁止在 component 中硬编码具体值。

```
✅ className="text-label-secondary bg-background-secondary"
✅ style={{ color: 'var(--color-label)' }}

❌ className="text-stone-600 bg-stone-100"
❌ style={{ color: '#78716c' }}
```

Token 体系三层：
```
Primitive → Semantic → Component
  (raw)      (label,    (_glass-bg,
              bg,         _glass-blur)
              accent)
```

Dark mode 通过 `.dark` class 自动解析 semantic token，component 无需写 `dark:` 前缀。

---

### 原则 2：Component First（组件优先）

**任何 UI 元素出现 2 次以上，必须提取为 component。**

提取优先级判断：

| 情形 | 处理方式 |
|------|---------|
| 跨页面复用 | 立即提取到 `design-system/` |
| 同页面复用 ≥2 次 | 提取为页面内 sub-component |
| 仅用一次但逻辑复杂 | 提取为 page-level component，便于测试 |
| 仅用一次且简单 | 可 inline，但样式必须用 token |

**component 分层**：

```
design-system/primitives/   ← 最小粒度，无业务逻辑，高度通用
design-system/composites/   ← 组合 primitive，含交互逻辑，仍通用
src/components/             ← 业务组件，可含数据/状态
src/pages/                  ← 页面级，组合 component，含路由逻辑
```

新增 component 时，先问：**「这属于哪一层？」**

---

### 原则 3：Figma–Code Parity（设计代码一致）

Figma 是设计的 source of truth，Code 是实现的 source of truth。
两者必须保持可追踪的对应关系。

**每个 component 都应有**：
- Figma node ID（记录在 Component-Library.md）
- 对应的代码文件路径
- parity 状态（见 FIGMA-CODE-PARITY.md）

**同步节奏**：
- 新开发 component 前，先确认 Figma 稿存在
- 重大视觉改动后，在 FIGMA-CODE-PARITY.md 更新状态
- 每次 deploy 前，检查有无 Figma 已更新但代码未同步的项

---

## 三、强制约定（Mandatory Conventions）

### 命名

| 对象 | 规则 | 示例 |
|------|------|------|
| Component | PascalCase | `AuthInput`, `LangMenu` |
| CSS class | kebab-case | `btn-primary`, `liquid-glass` |
| CSS token | kebab-case with namespace | `--color-label-secondary` |
| Figma component | PascalCase / Title Case | `Button - Primary`, `Navigation Bar` |

### 图标

- 库：`@phosphor-icons/react`（唯一图标库，不混用其他）
- Size：`size={16}` 小 / `size={20}` 标准 / `size={32}` 大展示
- 激活态：`weight="fill"`

### 间距 / 尺寸

- 优先使用 token 或 `[arbitrary]` 值，**禁止**使用 Tailwind 命名间距（如 `max-w-sm`）
- 原因：项目 `@theme` 中 `--spacing-sm: 8px` 覆盖了 Tailwind 默认值，命名间距不可靠

### 响应式

- 断点通过 `isSmallScreen` prop 传递，不在 component 内部直接写 `sm:` / `md:` breakpoint
- 原因：Sidebar/Header 的折叠状态由父级统一控制

---

## 四、何时需要更新这份文档

- 新增一种 component 分层类型
- 发现现有约定有歧义或缺口
- 技术栈升级（React 19 → Next.js 迁移后需修订）
- 团队协作人员新增，需要统一共识

---

## 五、关联文档

| 文档 | 说明 |
|------|------|
| `Design-Tokens.md` | 所有 token 定义和用途 |
| `Component-Library.md` | 所有 component props、Figma 节点映射 |
| `FIGMA-CODE-PARITY.md` | Figma ↔ Code 对齐状态追踪 |
| `DESIGN-SYSTEM-ORIGIN.md` | 借用 Apple/visionOS 的部分 → 自有系统转化路线 |
| `DESIGN-SYSTEM-MIGRATION.md` | 具体迁移待办清单（技术债） |
| `src/design-system/tokens/index.css` | Token 代码 source of truth |
