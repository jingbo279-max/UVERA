# 自动颜色提取功能

## 概述

该功能可以自动从媒体封面图中提取主色调，并将其匹配到 Tailwind CSS 的 100 级别颜色，用于生成媒体块的背景色。

## 工作原理

1. **颜色提取**: 使用 Canvas API 读取封面图像素数据，计算平均颜色
2. **颜色匹配**: 通过欧几里得距离算法，找到最接近的 Tailwind 100 级别颜色
3. **自动生成**: 基于匹配的颜色，自动生成以下属性：
   - `bgColor`: 背景色类名（如 `bg-cyan-100`）
   - `color`: 渐变色类名（如 `from-cyan-100 to-cyan-300`）
   - `badgeHex`: 徽章颜色十六进制值（使用 400 级别颜色）

## 使用方法

### 方法一：使用浏览器工具（推荐）

1. 启动开发服务器：
```bash
npm run dev
```

2. 在浏览器中打开：
```
http://localhost:5173/color-extractor.html
```

3. 操作步骤：
   - 拖拽封面图片到页面上（支持批量）
   - 工具会自动提取每张图片的主色调
   - 显示匹配的 Tailwind 颜色和预览
   - 复制生成的颜色属性代码
   - 手动粘贴到 `mediaItems.js` 对应的媒体项中

**优点**：
- ✅ 无需安装额外依赖
- ✅ 实时预览效果
- ✅ 可以单独处理新增的封面图
- ✅ 所见即所得

### 方法二：使用 Node.js 脚本（已弃用）

由于 `canvas` 库需要系统依赖，推荐使用浏览器工具。

~~```bash
npm run update-colors
```~~

### 在代码中使用

```javascript
import { processImageColors } from '@/utils/colorExtractor';

// 处理单个图片
const colors = await processImageColors('/assets/covers/mv/example.jpg');
console.log(colors);
// {
//   colorName: 'cyan-100',
//   bgColor: 'bg-cyan-100',
//   color: 'from-cyan-100 to-cyan-300',
//   badgeHex: '#22D3EE'
// }
```

## 支持的 Tailwind 颜色

系统支持以下 Tailwind CSS 100 级别颜色：

**中性色**:
- slate-100, gray-100, zinc-100, neutral-100, stone-100

**暖色**:
- red-100, orange-100, amber-100, yellow-100

**冷色**:
- lime-100, green-100, emerald-100, teal-100, cyan-100, sky-100, blue-100, indigo-100

**紫/粉色**:
- violet-100, purple-100, fuchsia-100, pink-100, rose-100

## 颜色匹配算法

使用 **欧几里得距离公式** 计算两个 RGB 颜色之间的相似度：

```
distance = √((r1-r2)² + (g1-g2)² + (b1-b2)²)
```

系统会选择距离最小的 Tailwind 颜色作为匹配结果。

## 文件结构

```
src/
  utils/
    colorExtractor.js          # 颜色提取工具（浏览器环境）
scripts/
  updateColors.js              # 批量更新脚本（Node.js 环境）
docs/
  COLOR_EXTRACTION.md          # 本文档
```

## 示例输出

运行 `npm run update-colors` 后，你会看到类似输出：

```
🎨 Starting color extraction...

✅ Crystal Waves: cyan-100
✅ Give Back to God: purple-100
✅ AI-HUA (吴爱花): pink-100
✅ From 0 to 100 years: emerald-100
...

✨ Color extraction complete!
📝 Updated 41 media items in src/data/mediaItems.js
```

## 注意事项

1. **图片格式**: 支持 JPG, PNG, WebP 等常见格式
2. **性能优化**: 脚本会将图片缩放到 100x100 进行处理，提高处理速度
3. **采样策略**: 每 4 个像素采样一次，平衡精度和性能
4. **颜色一致性**: 建议在添加新媒体项后运行一次脚本，保持颜色风格统一

## 手动调整

如果自动提取的颜色不满意，可以手动修改 `mediaItems.js` 中的颜色属性。下次运行脚本时会被覆盖，建议在脚本中添加跳过规则或使用配置文件。

## 技术栈

- **Node.js**: 运行批量处理脚本
- **canvas**: Node.js 图片处理库
- **Canvas API**: 浏览器端图片处理
- **Tailwind CSS**: 颜色系统
