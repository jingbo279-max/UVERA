# Typography

**最后更新**: 2026-03-21
**字体**: Inter（Google Fonts，最接近 SF Pro 的开源替代）

---

## 字体栈

```css
/* 完整字体栈（定义于 tokens/index.css --font-family-sans） */
font-family:
  "Inter",            /* Latin、数字、符号（主字体）*/
  "Noto Sans SC",     /* 简体中文 */
  "Noto Sans TC",     /* 繁體中文 */
  "PingFang SC",      /* Apple 设备系统兜底 */
  "Microsoft YaHei",  /* Windows 兜底 */
  -apple-system, BlinkMacSystemFont, sans-serif;
```

Tailwind class: `font-sans`（继承自全局 `body`，通常无需显式声明）

### 加载方式

通过 Google Fonts 加载（`index.html`），按 `unicode-range` 自动分片，
只下载页面实际出现的字符 subset，CJK 字库不会全量加载：

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Noto+Sans+SC:wght@300;400;500;600;700&family=Noto+Sans+TC:wght@300;400;500;600;700&display=swap" />
```

### 字重映射（Inter）

| 语义 | fontWeight | Tailwind class |
|------|-----------|----------------|
| Regular | 400 | `font-normal` |
| Medium | 500 | `font-medium` |
| Semibold | 600 | `font-semibold` |
| Bold | 700 | `font-bold` |

> ⚠️ 不使用 SF Pro variable font 的 590/510 轴值，这些值仅在 Apple 设备上有效。
> Inter 对应使用标准字重 600（semibold）/ 500（medium）。

---

## Uvera Type Scale

字号体系参照 Apple HIG 标准制定，以 Inter 为载体，已完全适配为 Uvera 自有规范：

| Token | CSS Variable | 大小 | 建议字重 | Tailwind Class |
|-------|-------------|------|---------|---------------|
| Large Title | `--font-size-large-title` | 34px (2.125rem) | Bold | `text-large-title` |
| Title 1 | `--font-size-title1` | 28px (1.75rem) | Bold | `text-title1` |
| Title 2 | `--font-size-title2` | 22px (1.375rem) | Bold | `text-title2` |
| Title 3 | `--font-size-title3` | 20px (1.25rem) | Semibold | `text-title3` |
| Headline | `--font-size-headline` | 17px (1.0625rem) | Semibold | `text-headline` |
| Body | `--font-size-body` | 17px (1.0625rem) | Regular | `text-body` |
| Callout | `--font-size-callout` | 16px (1rem) | Regular | `text-callout` |
| Subheadline | `--font-size-subheadline` | 15px (0.9375rem) | Regular | `text-subheadline` |
| Footnote | `--font-size-footnote` | 13px (0.8125rem) | Regular | `text-footnote` |
| Caption 1 | `--font-size-caption1` | 12px (0.75rem) | Regular | `text-caption1` |
| Caption 2 | `--font-size-caption2` | 11px (0.6875rem) | Regular | `text-caption2` |

---

## Glass 上的文字

在 glass 背景上使用 **semibold 或 medium** 字重，以提升可读性。

```jsx
// Glass 背景上的文字
<div className="liquid-glass-clear">
  <p className="font-medium text-label">清晰可读</p>
</div>
```

---

## Inter vs SF Pro

| 特性 | Inter | SF Pro |
|------|-------|--------|
| x-height | 一致 | 基准 |
| 授权 | OFL（免费开源） | Apple 设备限定 |
| 分发 | Google Fonts CDN | 系统内置 |
| OpenType 特性 | 完整 | 完整 |

选择 Inter 的原因：跨平台一致性 + 免费开源 + 与 SF Pro 视觉参数高度一致。

---

## 字体冲突处理规则（强制）

**代码中**遇到以下情形，直接替换，不需讨论：

| 冲突项 | 替换为 |
|-------|-------|
| `fontFamily: 'SF Pro'` / `'-apple-system'` 单独使用 | 移除（由全局 `body` font-family 继承）|
| `fontWeight: 590` | `font-semibold`（600）|
| `fontWeight: 510` | `font-medium`（500）|
| `fontVariationSettings: "'wdth' 100"` | 移除 |
| `fontFeatureSettings: "'ss16' 1"` | 移除 |
| `fontFamily: 'Work Sans'` | 移除（字体已从项目删除）|

**Figma 中**遇到以下情形，同样规则：

| 冲突项 | 替换为 |
|-------|-------|
| Text layer 字体 = SF Pro | Inter |
| Typography variable 字体族 = SF Pro | Inter |
| 字重 variable = 590 / 510 | 600 / 500 |
| 从 Apple 原生组件库（iOS/visionOS）拖入的组件 | detach 后检查所有 text layer 和 variable binding，统一替换 |

> 根本原则：SF Pro 是 Apple 专有字体，仅在 Apple 设备上渲染。
> 在 Web 产品中使用会导致跨平台字体不一致，与 Uvera 全平台体验目标冲突。
