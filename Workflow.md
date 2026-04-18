# U 工作流程指南

**最后更新**: 2026-02-05
**维护人**: Sun Jingbo

---

## 目录
---

## 验证状态

**最后更新**: 2026-02-05

| 工作流环节 | 状态 | 验证日期 | 备注 |
|-----------|------|---------|------|
| Google Drive 配置 | ✅ 已验证 | 2026-02-05 | Mirror files 模式，同步正常 |
| VS Code 配置 | ✅ 已验证 | 2026-02-05 | 含 Markdown 扩展，预览正常 |
| 工作区设置 | ✅ 已验证 | 2026-02-05 | U.code-workspace 正常 |
| 文档管理流程 | ✅ 已验证 | 2026-02-05 | 创建、编辑、同步流程顺畅 |
| NotebookLM 基础 | ✅ 已验证 | 2026-02-05 | 搜索、提问、引用功能正常 |
| NotebookLM 文档上传 | ✅ 已验证 | 2026-02-06 | Upload files 支持 .md，不自动同步 |
| Claude (Chat) 对话 | ✅ 已验证 | 2026-02-05 | 代码生成、文档讨论正常 |
| Claude Code | ⏳ 待验证 | - | 需要安装和测试 |
| Figma → Claude | ⏳ 待验证 | - | 需要实际设计项目测试 |
| Figma MCP 集成 | ⏳ 待研究 | - | 需要技术配置支持 |
| Claude Cowork | ⏳ 待评估 | - | 等团队规模扩大后考虑 |
| 完整设计到开发流程 | ⏳ 待验证 | - | 需要完整项目实践 |

**图例说明**:
- ✅ 已验证：功能正常，可以投入使用
- ⚠️ 部分可用：有局限但可用，需要变通方案
- ⏳ 待验证：尚未测试，需要后续验证
- ❌ 不可用：测试失败或不适合当前场景

---
1. [工作流程概览](#工作流程概览)
2. [设计阶段](#设计阶段)
3. [开发阶段](#开发阶段)
4. [文档管理](#文档管理)
5. [部署流程](#部署流程)
6. [知识管理](#知识管理)
7. [团队协作](#团队协作)

---

## 工作流程概览

### 完整流程图
```
1. Figma 设计
   ├─ 创建设计稿
   ├─ 建立设计系统
   └─ 标注和导出
        ↓
2. Claude 讨论和生成代码
   ├─ 上传设计稿截图/链接
   ├─ 描述需求和交互
   └─ Claude 生成 React 代码
        ↓
3. VS Code 编辑和完善
   ├─ 在本地项目中整理代码
   ├─ 调整和优化
   └─ 测试功能
        ↓
4. Google Drive 自动同步
   ├─ 实时同步到云端
   ├─ 团队成员可见
   └─ 自动备份
        ↓
5. NotebookLM 知识积累
   ├─ 整理重要决策
   ├─ 归档设计文档
   └─ 生成知识库
```

### 核心工具

| 工具 | 用途 | 负责阶段 |
|------|------|---------|
| **Figma** | 设计工具 | 设计阶段 |
| **Claude (Chat)** | AI 对话、代码生成 | 设计→开发 |
| **Claude Code** | 项目级代码管理 | 开发阶段 |
| **VS Code** | 代码编辑、文档管理 | 开发和文档 |
| **Google Drive** | 云存储、同步 | 全流程 |
| **Notion** | 协作中心、项目管理 | 全流程 |
| **NotebookLM** | AI 搜索、文档提炼 | 知识管理（辅助） |

---

## 设计阶段

### 在 Figma 中完成

#### Step 1: 建立/使用设计系统

参考 `02-Design-System` 文件夹中的规范：
```
设计系统核心文件：
├─ Design-Tokens.md    设计令牌（颜色、字体、间距）
├─ Color-System.md     颜色系统详解
├─ Typography.md       字体系统详解
└─ Component-Library.md 组件库规范
```

**关键要素：**
- 颜色：使用定义好的品牌色和频道识别色
- 字体：Crimson Pro (Serif), Work Sans (Sans)
- 间距：基于 4px 网格系统
- 圆角：统一使用 rounded-xl/2xl/3xl

#### Step 2: 创建页面设计

1. **使用 Figma 组件**
   - 从设计系统组件库中选择
   - 保持一致性

2. **标注交互**
   - Hover 状态
   - 点击效果
   - 动画过渡

3. **准备交付**
   - 整理图层命名
   - 创建规范标注
   - 导出设计规范

#### Step 3: 与 Claude 沟通

**方式 A: 截图 + 描述**
```
1. 截取 Figma 设计稿
2. 上传到 Claude
3. 描述：
   - 页面功能
   - 交互逻辑
   - 特殊效果
```

**方式 B: 分享 Figma 链接**
```
1. 在 Figma 中点击 Share
2. 复制链接
3. 发给 Claude
4. Claude 可以直接读取设计信息
```

**方式 C: 使用 Figma MCP**
```
如果配置了 Figma MCP 服务器：
- Claude 可以直接访问 Figma 文件
- 提取设计令牌
- 读取组件信息
```

---

## 开发阶段

### 使用 Claude 生成代码

#### Step 1: 描述需求

**清晰的需求描述示例：**
```
我想创建 U 的 Sound 频道页面：

1. 左侧：可折叠侧边栏（参考 Landing Page）
2. 顶部：搜索栏，可展开/收起
3. 主内容区：
   - Hero 区域：推荐专辑/单曲
   - 分类标签：BGM / Single / Album / MV
   - 网格布局：正方形专辑封面卡片
4. 底部：浮动播放器（Google Flow TV 风格）

设计系统：
- 使用 Crimson Pro 作为标题字体
- 主色调：Violet (#8B5CF6)
- 参考：landing-page.jsx
```

#### Step 2: Claude 生成代码

Claude 会：
1. 参考项目的设计系统（Claude Project 知识库）
2. 遵循编码规范
3. 生成完整的 React 组件代码
4. 包含 Tailwind CSS 样式

#### Step 3: 在 VS Code 中整理

**文件组织：**
```
04-Development/
├── landing-page.jsx
├── sound-channel.jsx
├── components/
│   ├── Sidebar.jsx
│   ├── SearchBar.jsx
│   ├── FloatingPlayer.jsx
│   └── AlbumCard.jsx
└── README.md
```

**操作流程：**

1. **创建新文件**
   - 在 04-Development 文件夹
   - 右键 > New File
   - 命名：`sound-channel.jsx`

2. **粘贴 Claude 生成的代码**
   - Cmd+V 粘贴
   - Cmd+S 保存

3. **测试预览**
   - 如果是 React 组件，使用 Artifact 预览
   - 或配置本地开发环境测试

4. **调整优化**
   - 根据实际效果调整
   - 与 Claude 继续对话优化

### 使用 Claude Code（未来）

当项目发展到需要完整开发环境时：
```bash
# 在终端中
cd "$U_PATH/04-Development"

# 启动 Claude Code
claude-code

# 与 Claude Code 对话
> 帮我创建完整的项目结构
> 配置 React + Vite
> 创建 Sound 频道的路由和页面
```

Claude Code 会：
- 直接操作项目文件
- 管理依赖安装
- 配置开发环境
- 运行测试

---

## 文档管理

### 文档类型和存放位置

#### 1. 设计系统文档
**位置**: `02-Design-System/`
```
创建时机：
- 设计系统建立时
- 设计规范变更时

文档类型：
- Design-Tokens.md
- Color-System.md
- Typography.md
- Component-Library.md
- Animation-Guidelines.md

更新频率：
- 每月检查一次
- 重大变更立即更新
```

#### 2. 产品文档
**位置**: `03-Product/`
```
创建时机：
- 新功能规划时
- 产品方向调整时

文档类型：
- Product-Vision.md
- Feature-Roadmap.md
- User-Stories.md
- Content-Categories/*.md

更新频率：
- 每周评审
- 功能上线后归档
```

#### 3. 开发文档
**位置**: `04-Development/`
```
创建时机：
- 代码文件创建时
- 技术决策时

文档类型：
- 代码文件 (.jsx, .js)
- Coding-Guidelines.md
- Component-Specs.md
- API-Documentation.md

更新频率：
- 代码更新时同步更新
- 每周整理一次
```

#### 4. 会议记录
**位置**: `06-Meetings/`
```
创建时机：
- 每次团队会议后

文档命名：
- YYYY-MM-DD-meeting-topic.md
- 例：2026-02-05-design-review.md

内容包含：
- 参会人员
- 讨论要点
- 决策结果
- 待办事项
```

#### 5. 决策记录
**位置**: `07-Decisions/`
```
创建时机：
- 重大技术决策
- 设计方向选择
- 架构调整

文档命名：
- YYYY-MM-DD-decision-topic.md

内容包含：
- 背景
- 可选方案
- 最终决策
- 决策原因
```

### 文档创建流程

#### 使用模板创建

1. **找到合适的模板**
   - 在 `00-Templates/` 文件夹

2. **复制模板**
   - 右键模板文件 > Copy
   - 粘贴到目标文件夹
   - 重命名

3. **填写内容**
   - 按照模板结构填写
   - 保持格式一致

4. **更新文档头部**
```markdown
   **创建日期**: YYYY-MM-DD
   **创建人**: 你的名字
   **最后更新**: YYYY-MM-DD
```

### 文档同步规则

#### 自动同步（Google Drive）
```
实时同步：
- VS Code 中保存后
- Google Drive 自动同步到云端
- 通常 10-30 秒完成

查看同步状态：
- macOS 菜单栏 Google Drive 图标
- Finder 中文件图标上的 ✓ 标记
```

#### 手动同步（Claude Project）
```
同步时机：
- 每月 1 号
- 重大更新后

同步步骤：
1. 检查哪些核心文档有更新
2. 从 Google Drive 下载最新版
3. 上传到 Claude Project
4. 更新完成后在 README 中记录

同步文档清单：
✓ Design-Tokens.md
✓ Color-System.md
✓ Typography.md
✓ Component-Library.md
✓ Coding-Guidelines.md
✓ Component-Specs.md
```

---

## 部署流程

### 部署前准备

**1. 更新变更记录**
```bash
cd "$U_PATH/04-Development"
code changes.md
```

在"待部署"部分填写：
- 描述性标题（YYYY-MM-DD - 标题）
- 总结（2-3句话）
- 主要变更清单
- 影响范围和类型

**2. 本地测试**
```bash
npm run build
npm run preview
# 在 http://localhost:4173 验证
```

---

### 执行部署

```bash
cd "$U_PATH/04-Development"

# 1. 构建
npm run build

# 2. 部署
./deploy/deploy.sh

# 3. 验证
open https://u.mutao.xyz
```

---

### 部署后操作

**1. 更新 changes.md**
- 将记录从"待部署"移到"已部署"
- 勾选所有完成的变更
- 添加部署时间和链接

**2. 同步到 Notion**
- 打开 Notion 发布记录 Database
- 点击 "New" 创建新记录
- 从 changes.md 复制内容填写：
  - 发布标题
  - 部署日期
  - 状态：✅ 已部署
  - 类型
  - 总结
  - 变更清单
  - 影响范围
  - 部署链接
  - 负责人

**3. 通知团队（如需要）**
- 在 Notion 中 @相关人员
- 说明主要变更

---

### Notion 发布记录 Database

**访问链接**：
https://www.notion.so/U-Wiki-30dbdcea5b3680deb681c7c81a1b72b4

**字段说明**：

| 字段 | 类型 | 说明 |
|------|------|------|
| 发布标题 | Title | YYYY-MM-DD - 描述 |
| 部署日期 | Date | 部署日期 |
| 状态 | Select | 已部署/回滚/计划中 |
| 类型 | Select | 功能/修复/文档/重构 |
| 总结 | Text | 简短说明 |
| 变更清单 | Text | Checklist 格式 |
| 影响范围 | Multi-select | 品牌/设计/产品/开发/文档 |
| 部署链接 | URL | https://u.mutao.xyz |
| 负责人 | Person | Sun Jingbo |

---

## 知识管理

### 工具栈

Google Drive（源文件）→ Notion（协作中心）→ NotebookLM（AI搜索）

---

### Notion（主要）⭐⭐⭐⭐⭐

核心功能：
1. 项目Wiki - 项目简介、快速链接
2. 任务管理 - 看板、表格、日历视图
3. 知识库 - 品牌、设计、产品、技术文档
4. 会议协作 - 记录、行动项、决策

工具集成：
- Google Drive: /embed 实时预览
- Figma: /figma 设计预览
- 生产环境: /embed https://u.mutao.xyz

工作流：
- 日常：任务看板 → 记录笔记 → 分配任务
- 设计：Figma完成 → Embed到Notion → 收集反馈
- 开发：创建任务 → 开发 → 部署 → 更新状态

---

### Google Drive（存储）⭐⭐⭐⭐

角色：
- 源文件唯一来源
- 自动同步和版本控制
- 离线访问

与Notion协作：
- Drive: 完整.md文档
- Notion: 摘要、组织、讨论

---

### NotebookLM（辅助）⭐⭐

用途：
- 快速查找历史信息
- 跨文档搜索
- 生成项目总结
- Audio Overview（播客式回顾）

不作为主要协作工具

---

### 三者分工

| 工具 | 用途 | 频率 |
|------|------|------|
| Notion | 协作中心、项目管理 | 每天多次 |
| Google Drive | 源文件存储 | 被动同步 |
| NotebookLM | AI搜索 | 按需使用 |

---

### 维护节奏

每天：Notion更新任务、Drive自动同步
每周：Notion周会记录、Drive检查同步
每月：Notion归档、Drive整理、NotebookLM生成总结

---

详细指南：05-Research/Notion-Setup-Guide.md

---

## 团队协作

### 协作规范

#### 文件编辑

**1. 编辑前沟通**
```
在团队频道（Slack/微信/飞书）说明：
"我正在编辑 Design-Tokens.md"

等待确认没有其他人在编辑
开始编辑
```

**2. 编辑时专注**
```
一次只编辑一个文件
完成后立即保存
编辑完成后通知团队
```

**3. 避免冲突**
```
如果出现 "Conflicted copy"：
1. 立即停止编辑
2. 与团队沟通
3. 手动合并内容
4. 删除冲突副本
```

#### 代码协作

**1. 文件组织**
```
个人工作：
04-Development/[你的名字]/
└── 正在开发的功能

完成后移动到：
04-Development/
└── 完成的组件/页面
```

**2. 命名规范**
```
组件文件：PascalCase.jsx
- Button.jsx
- AlbumCard.jsx
- FloatingPlayer.jsx

页面文件：kebab-case.jsx
- landing-page.jsx
- sound-channel.jsx
- user-profile.jsx
```

**3. 代码审查**
```
完成功能后：
1. 在团队频道分享
2. 请团队成员查看
3. 收集反馈
4. 迭代优化
```

### 沟通渠道

#### 日常沟通
- 团队群组（Slack/微信/飞书）
- 即时讨论和快速决策

#### 重要决策
- 创建文档记录在 `07-Decisions/`
- 团队会议讨论
- 会议记录归档到 `06-Meetings/`

#### 技术讨论
- Claude 对话记录
- 保存关键内容到文档
- 在 NotebookLM 中索引

### 知识共享

#### 新成员入职
```
1. 阅读 README.md
2. 按照 Setup-Guide.md 配置环境
3. 阅读 Workflow.md（本文档）
4. 浏览 02-Design-System 了解设计规范
5. 查看 04-Development 中的示例代码
6. 在 NotebookLM 中搜索常见问题
```

#### 定期分享
```
每周：
- 分享本周学到的技巧
- 讨论遇到的问题和解决方案

每月：
- 总结项目进展
- 分享最佳实践
```

---

## 常见工作场景

### 场景 1: 创建新页面
```
1. 在 Figma 中设计页面
   └─ 遵循设计系统

2. 截图并与 Claude 讨论
   └─ 上传设计稿
   └─ 说明功能需求
   └─ Claude 生成代码

3. 在 VS Code 中保存代码
   └─ 04-Development/new-page.jsx
   └─ 测试预览

4. 更新文档
   └─ 在 Component-Specs.md 中记录组件
   └─ 更新 README.md 项目状态

5. 自动同步到 Google Drive
   └─ 团队成员可见
```

### 场景 2: 修改设计系统
```
1. 在 Figma 更新设计规范

2. 更新 Design-Tokens.md
   └─ 在 VS Code 中编辑
   └─ 记录变更原因
   └─ 标注更新日期

3. 通知团队
   └─ 在团队频道说明变更
   └─ 影响范围

4. 更新相关代码
   └─ 修改使用旧规范的组件

5. 同步到 Claude Project
   └─ 下个月 1 号统一同步
```

### 场景 3: 团队会议
```
会议前：
1. 准备议题
2. 查看上次会议的待办事项

会议中：
1. 实时记录要点

会议后：
1. 整理会议记录
2. 创建文件：06-Meetings/YYYY-MM-DD-topic.md
3. 分发给团队成员
4. 更新待办事项
```

### 场景 4: 解决问题
```
1. 在 NotebookLM 中搜索
   └─ 查看是否有类似问题的记录

2. 咨询 Claude
   └─ Claude 可以参考项目知识库

3. 团队讨论
   └─ 在团队频道提问

4. 记录解决方案
   └─ 更新相关文档
   └─ 或创建 FAQ
```

---

## 效率提升技巧

### VS Code 技巧

1. **快速切换文件**
```
   Cmd+P → 输入文件名 → 回车
```

2. **全局搜索**
```
   Cmd+Shift+F → 搜索内容
   快速找到相关文档
```

3. **多光标编辑**
```
   Option+Click → 多个位置放置光标
   同时编辑多处
```

4. **Markdown 预览**
```
   Cmd+K V → 侧边实时预览
   所见即所得
```

### Claude 对话技巧

1. **提供足够上下文**
```
   好的提问：
   "参考 landing-page.jsx 的风格，
   创建 Sound 频道页面，
   使用相同的侧边栏和浮动播放器，
   主内容区显示专辑网格"

   不好的提问：
   "帮我做个音乐页面"
```

2. **分步骤进行**
```
   复杂任务分解：
   1. 先创建基础布局
   2. 再添加交互功能
   3. 最后优化样式
```

3. **提供设计稿**
```
   上传 Figma 截图或链接
   比纯文字描述更准确
```

### Google Drive 技巧

1. **离线访问**
```
   右键文件/文件夹
   → Make available offline
   → 可以在无网络时访问
```

2. **版本历史**
```
   右键文件 → Version history
   → 查看所有历史版本
   → 可以恢复到任意版本
```

3. **快速搜索**
```
   在 drive.google.com 搜索框
   输入关键词
   快速找到文档
```

---

## 质量检查清单

### 设计交付前
```
□ 遵循设计系统规范
□ 所有状态都有设计（hover, active, disabled）
□ 响应式设计完整
□ 标注清晰准确
□ 图层命名规范
□ 已导出必要资源
```

### 代码提交前
```
□ 代码格式正确
□ 遵循命名规范
□ 组件功能完整
□ 在 VS Code 中测试通过
□ 相关文档已更新
□ 文件保存并同步
```

### 文档更新后
```
□ 内容准确完整
□ 格式符合规范
□ 标注更新日期和人员
□ Markdown 预览正常
□ 已保存并同步
□ 团队已通知
```

---

## 持续改进

这个工作流会随着项目发展不断完善。

**如果你发现：**
- 流程中有不合理的地方
- 有更好的工作方法
- 需要添加新的工具或流程

**请：**
1. 在团队中讨论
2. 更新本文档
3. 通知所有成员

---

**文档版本**: v1.0
**最后更新**: 2026-02-05
**维护人**: Sun Jingbo
**反馈**: leonsuen@gmail.com