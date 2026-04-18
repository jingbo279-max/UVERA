# Notion 同步说明

> 本文档记录 U 项目本地文档与 Notion 工作区同步的能力边界、使用建议和注意事项。
> 由 Claude Code 自动同步维护，最后更新：2026-02-21

---

## Q1：同步能力说明

### ✅ 可以做到

- **初始批量导入**：将约 40 个本地 Markdown 文档一次性创建为 Notion 页面
- **命令触发同步**：执行 `部署` 或 `同步到Notion` 命令时自动更新 Notion 内容
- **结构化目录**：Notion 页面层级与本地目录结构保持一致
- **基本格式转换**：标题、列表、代码块、粗体、斜体、链接等 Markdown 语法均可转换为 Notion blocks

### ⚠️ 限制说明

- **单向同步**：只能从本地同步到 Notion，Notion 内的手工修改不会反向同步到本地
- **非实时**：不会自动监听文件变化，需要显式触发（`部署` 命令或 `同步到Notion` 命令）
- **覆盖风险**：下次同步时会完全覆盖 Notion 页面内容，请勿在 Notion 内直接编辑文档

---

## Q2：Notion 模版使用建议

### 现有文档

**不套用 Notion 模版**。现有的 40 个 Markdown 文档有各自的格式和结构，强制套用模版会造成内容冲突。同步时以本地 Markdown 文件的原有结构为准。

### 新建文档

Notion 模版适合在以下场景使用：

| 场景 | 建议 |
|---|---|
| 在 Notion 内新建会议记录 | ✅ 使用「会议记录模版」 |
| 在 Notion 内新建 PRD | ✅ 使用「PRD 模版」 |
| 在 Notion 内新建周报 | ✅ 使用「周会同步模版」 |
| 同步已有本地 Markdown 文档 | ❌ 不使用模版，以本地结构为准 |

> 模版文件位于本地 `00-Templates/` 目录，已同步到 Notion 模版库页面。

---

## Q3：注意事项

| # | 事项 | 详细说明 |
|---|---|---|
| 1 | **单向同步** | Notion 内的修改在下次同步时会被覆盖。**请统一在本地 Markdown 文件中进行编辑**，再同步到 Notion |
| 2 | **映射文件入 Git** | `scripts/notion-sync-map.json` 记录了每个文件对应的 Notion page ID，**必须提交到 Git**。丢失此文件会导致重复创建页面 |
| 3 | **API 速率限制** | Notion API 限制约 3 req/s，全量同步约 40 个文件需要 30–60 秒，请耐心等待 |
| 4 | **格式损耗** | 部分 Markdown 语法在 Notion 中不完全支持：复杂表格、HTML 标签、嵌套引用等会降级为纯文本 |
| 5 | **排除文件可配置** | 见「同步配置 → 同步排除清单」，可按需添加/移除排除规则，无需修改脚本代码 |
| 6 | **安全文件永不同步** | `CLAUDE.md` 含 API Token 和服务器信息，已硬编码排除，此规则不可通过配置文件覆盖 |

---

## 同步触发方式

### 方式一：部署时自动同步

执行 `部署` 命令时，Claude Code 会在完成服务器部署后自动运行文档同步（可选步骤）。

### 方式二：手动触发

```bash
# 全量同步
node 04-Development/scripts/sync-notion.js

# 预览将同步哪些文件（不实际操作）
node 04-Development/scripts/sync-notion.js --dry-run

# 同步单个文件
node 04-Development/scripts/sync-notion.js --file "01-Brand/Brand-Terminology.md"
```

### 方式三：对话触发

在 Claude Code 中说「**同步到Notion**」或「**sync**」，Claude 会自动执行全量同步。

---

## 相关文件

| 文件 | 说明 |
|---|---|
| `scripts/sync-notion.js` | 主同步脚本 |
| `scripts/md-to-notion-blocks.js` | Markdown → Notion blocks 转换器 |
| `scripts/notion-sync-map.json` | 文件路径 → Notion page ID 映射表 |
| `scripts/notion-sync-exclusions.md` | 排除不同步的文件清单 |
