# Color System

**最后更新**: 2026-03-21
**Source of Truth**: `src/design-system/tokens/index.css` @theme block

---

## 设计原则

- **visionOS 26 为视觉基准**，iPadOS 26 为布局基准
- **Semantic-only**: 组件中禁止直接使用 Tailwind 默认色，仅用语义 token
- **Dark mode 自动适配**: 通过 CSS 变量覆盖，组件无需 `dark:` 前缀

---

## 色板层级

### Primitive（内部引用）

| Token | 值 | 说明 |
|-------|-----|------|
| `raw-stone-50` | #fafaf9 | 最浅中性色 |
| `raw-stone-900` | #1c1917 | 最深中性色 |
| `raw-violet-600` | #7c3aed | 品牌主色（Light） |
| `raw-violet-400` | #a78bfa | 品牌主色（Dark） |

### Semantic（组件使用）

四级文字色阶：`label` → `label-secondary` → `label-tertiary` → `label-quaternary`
三级背景色阶：`background` → `background-secondary` → `background-tertiary`
功能色：`accent`（品牌）、`accent-bg`（浅底）、`destructive`（危险）、`separator`（分隔线）

### Channel Accents（频道识别色）

每个频道有唯一品牌色，不随主题切换：

| 频道 | 颜色 | 色相 |
|------|------|------|
| Home | #78716c | 暖灰 |
| Clips | #f59e0b | 琥珀 |
| Story | #64748b | 石板蓝 |
| Sound | #7c3aed | 紫罗兰 |
| Create | #06b6d4 | 青色 |
| Live | #ec4899 | 粉红 |

---

## Glass 材质配色

Glass 变体通过 `--_glass-*` 私有变量控制，详见 `glass.css`。

| 变体 | 背景色 | 模糊 | 饱和度 | 亮度 |
|------|--------|------|--------|------|
| Regular | rgba(255,255,255,0.18) | 40px | 1.8 | 1.05 |
| Clear | rgba(245,245,250,0.08) | 80px | 2.0 | 1.05 |
| Dark | rgba(0,0,0,0.45) | 60px | 1.4 | 0.92 |
| Prominent | rgba(255,255,255,0.28) | 48px | 1.4 | 0.88 |
| Tinted | rgba(124,58,237,0.12) | 48px | 1.6 | 1.02 |
| Morphing | rgba(255,255,255,0.22) | 100px | 2.2 | 1.08 |

---

## 使用规范

```jsx
// ✅ 正确：使用 semantic token
<p className="text-label">主文字</p>
<p className="text-label-secondary">副文字</p>
<div className="bg-background border-separator">容器</div>
<button className="bg-accent text-white">操作</button>

// ❌ 错误：直接使用 Tailwind 默认色
<p className="text-stone-900">不要这样</p>
<button className="bg-violet-600">不要这样</button>
```
