# U Figma 资源索引

**最后更新**: 2026-02-10
**负责人**: Sun Jingbo

---

## 概述

本文档是 U 项目所有 Figma 文件的集中索引。每个业务模块的 Figma 详细信息存放在对应目录的 `Figma/` 子文件夹中。

---

## Figma 文件总览

| 模块 | Figma 文件 | 状态 | 本地索引 |
|------|-----------|------|---------|
| 品牌 | [待添加] | [待开始] | `01-Brand/Figma/` |
| 设计系统 | [待添加] | [待开始] | `02-Design-System/Figma/` |
| 产品 | [待添加] | [待开始] | `03-Product/Figma/` |

---

## Figma 工作规范

### 文件命名

```
U - [模块名] - [文件描述]

示例：
U - Brand - Logo & Identity
U - Design System - Components
U - Product - Landing Page
```

### 页面结构

每个 Figma 文件建议包含以下页面：
1. **Cover** — 封面，标注文件名称和状态
2. **Design** — 设计稿
3. **Components** — 组件（如适用）
4. **Archive** — 已弃用的版本

### 版本管理

- 重大修改前使用 Figma 的 Version History 创建命名版本
- 版本命名格式：`v1.0 - 描述`
- 定期更新本索引文件中的状态

---

## 与 Claude 的集成

### 方式 A：截图

1. 在 Figma 中选择画板
2. 截图或导出 PNG
3. 上传到 Claude 对话

### 方式 B：Figma 链接

1. 选中组件/画板
2. 右键 > Copy link
3. 分享给 Claude

### 方式 C：Figma MCP（待配置）

- 状态：⏳ 待研究
- 配置后 Claude 可直接读取 Figma 文件

---

## 相关文档

- [Figma 链接模板](00-Templates/Figma-Link-Template.md)
- [01-Brand/Figma/README.md](01-Brand/Figma/README.md)
- [02-Design-System/Figma/README.md](02-Design-System/Figma/README.md)
- [03-Product/Figma/README.md](03-Product/Figma/README.md)
