# Spacing & Grid

**最后更新**: 2026-03-21
**基准**: 8pt Grid（Apple HIG 标准）

---

## Spacing Tokens

| Token | CSS Variable | 值 | Tailwind Class |
|-------|-------------|-----|---------------|
| xs | `--spacing-xs` | 4px | `p-xs` / `gap-xs` / `m-xs` |
| sm | `--spacing-sm` | 8px | `p-sm` / `gap-sm` / `m-sm` |
| md | `--spacing-md` | 12px | `p-md` / `gap-md` / `m-md` |
| lg | `--spacing-lg` | 16px | `p-lg` / `gap-lg` / `m-lg` |
| xl | `--spacing-xl` | 20px | `p-xl` / `gap-xl` / `m-xl` |
| 2xl | `--spacing-2xl` | 24px | `p-2xl` / `gap-2xl` / `m-2xl` |
| 3xl | `--spacing-3xl` | 32px | `p-3xl` / `gap-3xl` / `m-3xl` |
| 4xl | `--spacing-4xl` | 40px | `p-4xl` / `gap-4xl` / `m-4xl` |
| 5xl | `--spacing-5xl` | 48px | `p-5xl` / `gap-5xl` / `m-5xl` |

---

## Radius Tokens

| Token | CSS Variable | 值 | Tailwind Class | 用途 |
|-------|-------------|-----|---------------|------|
| sm | `--radius-sm` | 8px | `rounded-sm` | 小元素 |
| md | `--radius-md` | 12px | `rounded-md` | 按钮、输入框 |
| lg | `--radius-lg` | 16px | `rounded-lg` | 卡片、面板 |
| xl | `--radius-xl` | 20px | `rounded-xl` | 大面板 |
| 2xl | `--radius-2xl` | 24px | `rounded-2xl` | 对话框 |
| pill | `--radius-pill` | 9999px | `rounded-pill` | 药丸形 |
| glass | `--radius-glass` | 32px | `rounded-glass` | Glass 材质面板 |

---

## Touch Target

```css
--spacing-touch-target: 44px;
```

所有可交互元素最小触摸区域 44×44px（Apple HIG 标准）。

---

## 8pt Grid 使用原则

1. 所有间距使用 spacing token，不使用任意值
2. 组件内部间距：`sm`(8) 或 `md`(12)
3. 组件之间间距：`lg`(16) 或 `xl`(20)
4. 区块之间间距：`2xl`(24) 或 `3xl`(32)
5. 页面边距：`2xl`(24) 或 `3xl`(32)
