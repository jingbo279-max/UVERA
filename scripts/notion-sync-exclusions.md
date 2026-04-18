# Notion 同步排除清单

> 以下文件不会被同步到 Notion。
> 修改此文件即可调整排除规则，无需修改同步脚本代码。
> 同步脚本路径：`scripts/sync-notion.js`

---

## 排除规则

| 文件路径 | 排除原因 | 类别 |
|---|---|---|
| `CLAUDE.md` | 含 API Token 和服务器 IP，安全敏感 | 🔒 安全 |
| `04-Development/changes.md` | 已单独通过部署工作流同步到「发布记录」数据库 | ♻️ 重复 |
| `04-Development/deploy/deploy.sh` | 可执行脚本，非文档内容 | ⚙️ 脚本 |
| `04-Development/deploy/upload-ssl.sh` | 可执行脚本，非文档内容 | ⚙️ 脚本 |
| `04-Development/deploy/nginx-config.conf` | 服务器运维配置文件，非文档 | ⚙️ 配置 |
| `U.code-workspace` | VS Code 工作区配置，非文档 | ⚙️ 配置 |
| `00-Figma-Index.md` | 仅含 Figma 链接，无实质文字内容 | 📎 链接 |
| `01-Brand/Figma/README.md` | Figma 资源链接页，无实质内容 | 📎 链接 |
| `01-Brand/Assets/README.md` | 资源管理链接页，无实质内容 | 📎 链接 |
| `02-Design-System/Figma/README.md` | Figma 设计系统链接页，无实质内容 | 📎 链接 |
| `03-Product/Figma/README.md` | Figma 产品设计链接页，无实质内容 | 📎 链接 |

---

## 硬编码排除（不可通过此文件覆盖）

以下文件类型由同步脚本硬编码排除，无论此文件如何配置均不会同步：

- `CLAUDE.md` — 安全文件，含 API Token
- `*.pem` / `*.key` — SSL 证书和私钥
- `scripts/notion-sync-map.json` — 映射表，是脚本的配置文件而非文档
- `node_modules/` — 依赖目录
- `dist/` — 构建输出目录
- `.git/` — Git 目录

## 特殊处理文件

以下文件**会**被同步，但行为与普通文档不同：

- `Wiki-Home.md` — **更新 Wiki 首页正文**（而非创建子页面）。内容替换 UWiki 页面的正文块，子页面和发布记录数据库保持不变。

---

## 如何添加新的排除规则

在上方「排除规则」表格中新增一行，格式：

```
| `文件路径或glob模式` | 排除原因 | 类别 |
```

支持的 glob 模式：
- `路径/文件名.md` — 精确匹配
- `目录/*.sh` — 匹配某目录下所有 .sh 文件
- `**/.DS_Store` — 匹配所有层级的 .DS_Store

---

*最后更新：2026-02-21*
