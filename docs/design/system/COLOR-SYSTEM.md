---
title: Color System（颜色系统）
type: reference
status: active
owner: Leon
created: 2026-04-18
updated: 2026-04-18
tags: [design-system, color]
---

# Color System（颜色系统）

> 自动从媒体封面图提取主色调，并映射到 Tailwind CSS 100 级别颜色，用于生成媒体块背景色和渐变。

---

## 工作原理

1. **颜色提取** — 使用 Canvas API 读取封面图像素数据，缩放至 100×100 后按 4 像素间隔采样，计算平均 RGB
2. **颜色匹配** — 通过欧几里得距离算法找到最接近的 Tailwind 100 级别颜色

   ```
   distance = √((r1-r2)² + (g1-g2)² + (b1-b2)²)
   ```

3. **自动生成三个属性**：
   - `bgColor` — 背景色类名（如 `bg-cyan-100`）
   - `color` — 渐变色类名（如 `from-cyan-100 to-cyan-300`）
   - `badgeHex` — 徽章颜色十六进制值（使用 400 级别颜色，如 `#22D3EE`）

---

## 使用工具

### 方法一：`/color-extractor.html` 批量提取工具（推荐）

```bash
npm run dev
# 然后访问：http://localhost:5173/color-extractor.html
```

1. 拖拽一张或多张封面图到页面
2. 工具自动提取颜色，实时预览
3. 点击"复制到剪贴板"获取属性代码
4. 粘贴到 `src/data/mediaItems.js` 对应媒体项中

### 方法二：页面浮动按钮（快速单图测试）

1. 访问 `http://localhost:5173`，点击右下角紫色浮动按钮
2. 上传封面图，等待 2–3 秒查看效果
3. 复制生成的颜色属性代码

### 方法三：在代码中调用

```javascript
import { processImageColors } from '@/utils/colorExtractor';

const colors = await processImageColors('/assets/covers/mv/example.jpg');
// 返回值：
// {
//   colorName: 'cyan-100',
//   bgColor:   'bg-cyan-100',
//   color:     'from-cyan-100 to-cyan-300',
//   badgeHex:  '#22D3EE'
// }
```

> **Node.js 批量脚本**（`npm run update-colors`）已弃用，因 `canvas` 库需要系统依赖；统一使用浏览器工具。

---

## 支持的 Tailwind 颜色（100 级别）

| 类别 | 颜色 |
|------|------|
| 中性色 | slate, gray, zinc, neutral, stone |
| 暖色 | red, orange, amber, yellow |
| 冷色 | lime, green, emerald, teal, cyan, sky, blue, indigo |
| 紫/粉色 | violet, purple, fuchsia, pink, rose |

使用格式：`bg-{color}-100`，渐变：`from-{color}-100 to-{color}-300`

---

## 示例

```javascript
// mediaItems.js 中的完整颜色属性
{
  id: 3,
  title: 'AI-HUA (吴爱花)',
  cover: '/assets/covers/mv/ai-hua.jpg',
  bgColor:  'bg-pink-100',
  color:    'from-pink-100 to-pink-300',
  badgeHex: '#F472B6',
}
```

### 批量处理参考映射

| 封面图 | 媒体 ID | 提取结果 |
|--------|---------|---------|
| `covers/mv/crystal-waves.jpg` | 1 | cyan-100 |
| `covers/mv/give-back-to-god.jpg` | 2 | purple-100 |
| `covers/mv/ai-hua.jpg` | 3 | pink-100 |
| `covers/clip/from-0-to-100.jpg` | 4 | emerald-100 |

---

## 颜色命名规范

- 背景：`bg-{color}-100`（仅用 100 级别）
- 渐变：`from-{color}-100 to-{color}-300`
- 徽章：十六进制，对应 400 级别颜色
- 手动调整时，只选择 100 级别颜色，保持整体风格一致

---

## 文件结构

```
src/
  utils/
    colorExtractor.js        # 颜色提取工具（浏览器 Canvas API）
  data/
    mediaItems.js            # 媒体数据（含 bgColor / color / badgeHex）
public/
  color-extractor.html       # 批量提取工具页面
scripts/
  updateColors.js            # 弃用的 Node.js 批量脚本
```
