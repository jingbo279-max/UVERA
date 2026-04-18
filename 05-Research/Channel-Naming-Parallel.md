# UWorld 频道命名决策记录：Parallel World vs. Universe

**日期：** 2026-02-05
**参与者：** Sun Jingbo
**状态：** 已定稿 (Finalized)

---

## 1. 核心命名决策
最终选定频道名称为：**Parallel World (平行世界)**。

### 决策依据 (Rationales)
在针对“第二人生/电子穿越”这一产品核心心智进行分析后，**World** 优于 **Universe** 的理由如下：

* **品牌连贯性 (Brand Alignment):** 项目名为 **UWorld**，沿用 **World** 词根能强化品牌心智（"UWorld is made of many Worlds"）。
* **交互暗示 (Interaction):** * *World* 象征具体、可到达、拟人化的空间。它暗示用户可以在这里“居住、社交、改变剧情”。
    * *Universe* 更偏向宏大、冷峻的物理概念，暗示一种“宏观观测者”视角，与“第二人生”的沉浸感不符。
* **设计隐喻 (Design Metaphor):** * *World* 允许 UI 使用“传送门”、“窗户”、“地图”等具有温度的视觉入口。
    * *Universe* 往往会被局限在“星图”、“星座”等冷色调、空旷的视觉风格。

---

## 2. 多语言规范 (Bilingual Specifications)

| 场景 | 英文名 | 中文名 | 备注 |
| :--- | :--- | :--- | :--- |
| **App Tab / 频道页标题** | Parallel World | 平行世界 | 保持标准命名 |
| **品牌 Slogan** | Unlock Your Second Life | 开启第二人生 | 强调参与感 |
| **技术/代码 ID** | `Channel-Parallel-World` | N/A | 用于数据库与代码实现 |
| **非正式简称 (Inner Circle)** | P-World / U-Parallel | 平行世界 | 内部沟通或营销文案 |

---

## 3. 设计执行建议 (UX/UI Implementation)

1.  **视觉入口 (Entry Point):**
    * **不要**使用传统的地球仪或深空星图。
    * **建议**使用“时空裂隙 (Rifts)”、“数字传送门 (Gateways)”或“层叠的视窗”。强调从现实世界（UWorld 主流）“穿越”进入平行逻辑的动效。
2.  **内容呈现:**
    * 在该频道下，卡片设计应带有“时间线 (Timeline)”或“分支点 (Branching Point)”的视觉暗示。
3.  **颜色系统:**
    * 建议使用“故障艺术 (Glitch Art)”风格的色彩偏移，暗示这是一个电子生成的、与现实平行的空间。

---

## 4. 下一步行动 (Next Steps)
- [ ] 将此 .md 文件上传至 NotebookLM 作为 Source。
- [ ] 在 Figma 中创建 `Parallel World` 的低保真原型入口。
- [ ] 交由 Claude Code 尝试编写基于 Framer Motion 的“穿越感”转场组件。