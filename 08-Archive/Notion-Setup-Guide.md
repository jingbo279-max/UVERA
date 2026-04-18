# U 项目 Notion 设置指南

**最后更新**: 2026-02-20
**负责人**: Sun Jingbo

---

## 工作区访问

**Notion 工作区**: https://www.notion.so/U-Wiki-30dbdcea5b3680deb681c7c81a1b72b4

**权限设置**:
- Sun Jingbo: Owner
- 黄总: Admin（待邀请）
- Andy: Editor（待邀请）

---

## 核心页面结构

### 🏠 项目 Wiki（首页）
- 项目简介
- 快速链接
- 最近更新
- 团队介绍

### 🔗 快速链接
- 生产环境：https://u.mutao.xyz
- 开发环境：localhost:5173
- Google Drive、Figma、Claude

### 📊 项目管理
- 任务看板 Database
- 状态追踪
- 优先级管理

### 🎨 品牌 & 设计
- 品牌定义（待黄总和Andy决策）
- 调性指南
- Figma 文件索引

### 📱 产品
- PRD Database（待创建）
- 功能清单
- 用户反馈

### 💻 开发
- 技术文档
- 部署指南
- 代码规范

### 📚 知识库
- 决策记录
- 会议记录 Database
- 最佳实践

---

## Database 设置

### 任务管理 Database

属性：
- 任务名称 (Title)
- 状态 (Select): 待办 | 进行中 | 已完成 | 已暂停
- 优先级 (Select): 🔴高 | 🟡中 | 🟢低
- 负责人 (Person)
- 截止日期 (Date)
- 标签 (Multi-select): 品牌|设计|开发|文档|运营

视图：
- Board View（看板）
- Table View（表格）
- Calendar View（日历）

### 会议记录 Database（待创建）

属性：
- 会议主题 (Title)
- 日期 (Date)
- 参会人员 (Multi-person)
- 类型 (Select): 周会|设计评审|产品讨论|决策会议

### PRD Database（待创建）

属性：
- 功能名称 (Title)
- 版本 (Text)
- 状态 (Select): 规划中|设计中|开发中|已发布
- 优先级 (Select): P0|P1|P2|P3

### 发布记录 Database（已创建）✅

属性：
- 发布标题 (Title): YYYY-MM-DD - 描述
- 部署日期 (Date)
- 状态 (Select): 已部署|回滚|计划中
- 类型 (Select): 功能|修复|文档|重构
- 总结 (Text): 简短说明
- 变更清单 (Text): Checklist 格式
- 影响范围 (Multi-select): 品牌|设计|产品|开发|文档
- 部署链接 (URL): https://u.mutao.xyz
- 负责人 (Person)

---

### 实际配置

**Database 链接**：
https://www.notion.so/U-Wiki-30dbdcea5b3680deb681c7c81a1b72b4

**当前记录**：
- 2026-02-20 - 项目重组与首次部署 ✅

**同步流程**：
1. 编辑 04-Development/changes.md
2. 部署后移动到"已部署"部分
3. 打开 Notion Database
4. 创建新记录并复制内容
5. 确认所有字段填写完整

---

## 工具集成

### Google Drive
1. /embed → 粘贴 Drive 链接（实时预览）
2. 创建链接引用

推荐：Drive存完整文档，Notion做索引

### Figma
1. /figma → 粘贴 Figma 链接
2. 实时预览设计
3. 添加说明和讨论

### 生产环境
1. /embed → https://u.mutao.xyz
2. 实时预览网站

---

## 工作流程

### 日常
- 早上：查看任务看板
- 工作中：记录笔记、讨论设计
- 会议后：创建记录、提取行动项

### 决策流程
1. 讨论阶段：创建页面、@相关人员
2. 决策阶段：记录决策
3. 执行阶段：创建任务、分配责任

---

## 维护规范

每天：更新任务状态
每周：周会记录、回顾任务
每月：归档任务、更新状态

---

## 权限管理

工作区：Owner | Admin | Member
页面：公开 | 团队 | 私密
邀请：Share → 输入邮箱 → 选择权限

---

## 常见问题

Q: Notion会自动同步Drive吗？
A: 不会，需手动Embed或链接

Q: 如何备份？
A: Settings → Export → Markdown & CSV

Q: 免费版够用吗？
A: 够用，3人以上考虑Plus

---

## 相关资源

- [Notion官方文档](https://www.notion.so/help)
- [Notion模板库](https://www.notion.so/templates)

---

**最后更新**: 2026-02-20
