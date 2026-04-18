# Design Tokens

**最后更新**: 2026-03-21
**Source of Truth**: Code (`src/design-system/tokens/index.css`)

---

## 架构

三层 Token 体系，通过 Tailwind v4 `@theme` 定义，自动生成 utility class。

```
Tier 1: Primitive（原始值，仅内部引用）
  --color-raw-stone-50, --color-raw-stone-900
  --color-raw-violet-600, --color-raw-violet-400

Tier 2: Semantic（Apple HIG 命名，组件直接使用）
  --color-label, --color-background, --color-accent, ...

Tier 3: Component（特定组件绑定）
  --_glass-bg, --_glass-blur, --_glass-border, ...
```

**规则**: 组件中**禁止**直接使用 Tailwind 默认色（stone-500, violet-600 等），仅用 semantic token。

---

## Semantic Color Tokens

| CSS Variable | Tailwind Class | Light | Dark | 用途 |
|-------------|---------------|-------|------|------|
| `--color-label` | `text-label` | #1c1917 | #fafaf9 | 主文字 |
| `--color-label-secondary` | `text-label-secondary` | #78716c | #a8a29e | 副文字 |
| `--color-label-tertiary` | `text-label-tertiary` | #a8a29e | #78716c | 占位/禁用 |
| `--color-label-quaternary` | `text-label-quaternary` | #d6d3d1 | #44403c | 极弱元素 |
| `--color-background` | `bg-background` | #fafaf9 | #1c1917 | 主背景 |
| `--color-background-secondary` | `bg-background-secondary` | #f5f5f4 | #292524 | 次背景 |
| `--color-background-tertiary` | `bg-background-tertiary` | #e7e5e4 | #44403c | 三级背景 |
| `--color-separator` | `border-separator` | rgba(0,0,0,0.08) | rgba(255,255,255,0.08) | 分隔线 |
| `--color-accent` | `text-accent` / `bg-accent` | #7c3aed | #a78bfa | 品牌主色 |
| `--color-accent-bg` | `bg-accent-bg` | #f5f3ff | rgba(124,58,237,0.15) | 品牌浅底 |
| `--color-destructive` | `text-destructive` | #ef4444 | #ef4444 | 危险操作 |

## Channel Accent Tokens

| CSS Variable | Tailwind Class | 值 |
|-------------|---------------|-----|
| `--color-channel-home` | `text-channel-home` | #78716c |
| `--color-channel-clips` | `text-channel-clips` | #f59e0b |
| `--color-channel-story` | `text-channel-story` | #64748b |
| `--color-channel-sound` | `text-channel-sound` | #7c3aed |
| `--color-channel-create` | `text-channel-create` | #06b6d4 |
| `--color-channel-live` | `text-channel-live` | #ec4899 |

---

## Dark Mode

通过 `.dark` class 覆盖 semantic 变量值，零 JS 开销。组件无需 `dark:` 前缀。

```css
.dark {
  --color-label: var(--color-raw-stone-50);
  --color-background: var(--color-raw-stone-900);
  --color-accent: var(--color-raw-violet-400);
  /* ... */
}
```

---

## Token 同步

```bash
node scripts/sync-design-tokens.js --summary     # 查看摘要
node scripts/sync-design-tokens.js --out tokens   # 导出 Figma JSON
```

**Code ↔ Figma 命名**: `--color-label-secondary` ↔ `color/label-secondary`

---

## 文件结构

```
src/design-system/tokens/
  index.css         ← @theme + .dark + imports
  glass.css         ← liquid-glass-* 变体（变量化）
  buttons.css       ← btn-* 组件类
  animations.css    ← @keyframes + 动画 utility
  backgrounds.css   ← channel mesh gradients + 结构层
```
