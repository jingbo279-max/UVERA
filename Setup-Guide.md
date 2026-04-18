# U 项目工具配置指南

**最后更新**: 2026-02-07
**适用人员**: 所有 U 团队成员
**预计配置时间**: 30-45 分钟

---

## 目录

1. [前置要求](#前置要求)
2. [Google Drive 配置](#google-drive-配置)
3. [VS Code 安装配置](#vs-code-安装配置)
4. [工作区设置](#工作区设置)
5. [前端开发环境配置](#前端开发环境配置)
6. [验证配置](#验证配置)
7. [常见问题](#常见问题)
8. [团队协作规范](#团队协作规范)

---

## 前置要求

### 硬件要求
- macOS 10.15 或更高版本
- 至少 50GB 可用硬盘空间（建议 100GB+）
- 稳定的网络连接

### 账号要求
- Google 账号（用于 Google Drive）
- 确认已被邀请加入 U 共享文件夹

---

## Google Drive 配置

### Step 1: 安装 Google Drive for Desktop

1. **下载安装包**
   - 访问：https://www.google.com/drive/download/
   - 点击 "Download Drive for desktop"
   - 下载 .dmg 文件

2. **安装应用**
   - 打开下载的 .dmg 文件
   - 拖动 Google Drive 图标到 Applications 文件夹
   - 等待安装完成

3. **启动应用**
   - 打开 "应用程序" 文件夹
   - 双击 "Google Drive"
   - 首次启动会要求登录

### Step 2: 登录和配置

1. **登录 Google 账号**
   - 输入你的 Google 邮箱
   - 完成身份验证

2. **选择同步模式**（重要）
````
   ○ Stream files（流式传输）
      - 节省空间，但需要联网访问
      - 不推荐用于开发工作

   ● Mirror files（镜像文件）← 选择这个
      - 文件完整保存在本地
      - 可离线访问和编辑
      - 推荐用于开发工作
````

3. **选择同步位置**
   - 保持默认位置
   - 路径会是：`/Users/你的用户名/Library/CloudStorage/GoogleDrive-你的邮箱`

4. **等待初始同步**
   - 首次同步可能需要 15-60 分钟
   - 确保 Mac 保持开机和联网
   - 菜单栏 Google Drive 图标会显示同步进度

### Step 3: 验证 Google Drive 安装

1. **检查菜单栏图标**
   - macOS 顶部菜单栏右侧应该有 Google Drive 图标（云朵形状）
   - 点击图标查看同步状态

2. **检查 Finder**
   - 打开 Finder
   - 左侧边栏应该显示 "Google Drive"
   - 点击后能看到文件夹列表

3. **检查文件夹**
   - 确认能看到 "U" 文件夹
   - 如果看不到，联系项目管理员获取访问权限

---

## VS Code 安装配置

### Step 1: 安装 VS Code

**方法 A: 官网下载（推荐）**

1. 访问：https://code.visualstudio.com
2. 点击 "Download for Mac"
3. 下载 .zip 文件
4. 解压后拖动到 Applications 文件夹

**方法 B: 使用 Homebrew**
````bash
# 如果已安装 Homebrew
brew install --cask visual-studio-code
````

### Step 2: 安装必需扩展

1. **打开 VS Code**

2. **打开扩展面板**
   - 按 `Cmd+Shift+X`
   - 或点击左侧边栏的扩展图标（四个方块）

3. **安装以下扩展**（必需）

   **Markdown All in One**
````
   作者: Yu Zhang
   功能: Markdown 编辑增强、快捷键、自动补全
````

   **Markdown Preview Enhanced**
````
   作者: Yiyi Wang
   功能: 实时预览、导出 PDF、图表支持
````

   **markdownlint**（可选但推荐）
````
   作者: David Anson
   功能: Markdown 语法检查和格式化
````

### Step 3: VS Code 设置

1. **打开设置**
   - 按 `Cmd+,`
   - 或 Code > Settings > Settings

2. **推荐设置**

   在搜索框中搜索并设置：
````
   Auto Save: afterDelay
   → 自动保存文件

   Font Size: 14
   → 舒适的字体大小

   Word Wrap: on
   → 自动换行

   Files: Trim Trailing Whitespace: true
   → 自动删除行尾空格
````

3. **选择主题**（可选）

   按 `Cmd+K Cmd+T` 打开主题选择器

   **Light 主题推荐：**
   - GitHub Light Default（VS Code 内置）
   - Quiet Light（VS Code 内置，更柔和）

   **Dark 主题推荐：**

   如果你喜欢 One Dark 风格，需要先安装扩展：

   a. 安装 One Dark Pro 扩展
      - 按 `Cmd+Shift+X` 打开扩展面板
      - 搜索 "One Dark Pro"
      - 作者：binaryify
      - 点击 Install

   b. 选择变体（按 `Cmd+K Cmd+T`）
      - **One Dark Pro**（经典版，推荐）
      - One Dark Pro Darker（更深色）
      - One Dark Pro Flat（扁平风格）
      - One Dark Pro Mix（混合风格）

   **或使用 VS Code 内置深色主题：**
   - Dark+（VS Code 默认深色主题）
   - Dark Modern（更现代的深色主题）
   - Monokai Dimmed（复古风格）
---

## 工作区设置

### Step 1: 找到 U 项目路径

1. **确认 Google Drive 同步完成**
   - 点击菜单栏 Google Drive 图标
   - 确认显示 "Everything is up to date"

2. **在 Finder 中定位**
   - 打开 Finder
   - 点击左侧 "Google Drive"
   - 找到：`我的云端硬盘` 或 `MyDrive`
   - 进入：`U`

3. **记录完整路径**
   - 右键点击 `U` 文件夹
   - 按住 `Option` 键
   - 选择 "Copy ... as Pathname"
   - 粘贴到备忘录，路径类似：
````
     /Users/你的用户名/Library/CloudStorage/GoogleDrive-你的邮箱/我的云端硬盘/U
````

### Step 2: 在 VS Code 中打开工作区

**方法 A: 双击工作区文件（推荐）**

1. 在 Finder 中找到 `U.code-workspace` 文件
2. 双击打开
3. VS Code 会自动打开工作区

**方法 B: 在 VS Code 中打开**

1. 打开 VS Code
2. File > Open Workspace from File...
3. 导航到：Google Drive > U
4. 选择 `U.code-workspace`
5. 点击 Open

**方法 C: 拖拽方式**

1. 在 Finder 中找到 `U` 文件夹
2. 直接拖到 VS Code 图标上
3. 然后 File > Save Workspace As...
4. 保存为 `U.code-workspace`

### Step 3: 设置终端路径快捷方式

为了方便使用终端，设置环境变量：

1. **打开终端配置文件**
````bash
   # 如果使用 bash
   nano ~/.bash_profile

   # 如果使用 zsh（macOS 默认）
   nano ~/.zshrc
````

2. **添加以下内容**（替换为你的实际邮箱）
````bash
   # U 路径
   export U_PATH="/Users/你的用户名/Library/CloudStorage/GoogleDrive-你的邮箱/我的云端硬盘/U"

   # 快捷命令
   alias u='cd "$U_PATH"'
````

3. **保存并生效**
````bash
   # 按 Ctrl+X，然后 Y，然后 Enter 保存

   # 使配置生效
   source ~/.zshrc  # 或 source ~/.bash_profile
````

4. **测试快捷命令**
````bash
   # 现在可以直接输入
   u

   # 会自动跳转到 U 目录
   pwd
   # 应该显示：/Users/.../U
````

---

## 前端开发环境配置

U.ai 前端使用 **Vite + React + Tailwind CSS** 技术栈，本地开发服务器支持热更新（修改代码后浏览器自动刷新）。

### Step 1: 安装 Node.js

1. **检查是否已安装**
````bash
node --version
npm --version
````
如果显示版本号（如 `v24.x.x`），说明已安装，跳到 Step 2。

2. **安装 Node.js**

**方法 A: 官网下载（推荐）**
   - 访问：https://nodejs.org
   - 下载 LTS（长期支持）版本
   - 运行安装程序，一路默认即可

**方法 B: 使用 Homebrew**
````bash
brew install node
````

3. **验证安装**
````bash
node --version   # 应显示 v20.x.x 或更高
npm --version    # 应显示 10.x.x 或更高
````

### Step 2: 安装项目依赖

1. **进入前端开发目录**
````bash
cd "$U_PATH/04-Development"
# 或使用完整路径：
# cd "/Users/你的用户名/Library/CloudStorage/GoogleDrive-你的邮箱/我的云端硬盘/U/04-Development"
````

2. **安装依赖**
````bash
npm install
````
首次安装需要约 1-2 分钟，完成后会生成 `node_modules` 文件夹。

### Step 3: 启动本地开发服务器

````bash
npm run dev
````

启动后终端会显示：
````
VITE vx.x.x  ready in xxx ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.x.x:5173/
````

### Step 4: 在浏览器中预览

1. 打开浏览器，访问 **http://localhost:5173**
2. 你将看到 U.ai 的完整界面
3. 修改 `index.jsx` 后，浏览器会自动刷新显示最新效果

### Step 5: 配置 Vite 开机自启动（macOS LaunchAgent）

为了省去每次重启电脑后手动启动开发服务器的步骤，已通过 macOS LaunchAgent 实现 Vite 自动启动。

**已配置的文件：**

| 文件 | 路径 | 用途 |
|------|------|------|
| 启动脚本 | `~/.local/bin/start-u-vite.sh` | 启动 Vite 的 shell 脚本 |
| LaunchAgent | `~/Library/LaunchAgents/com.u.vite-dev.plist` | macOS 开机自启配置 |
| 运行日志 | `/tmp/vite-dev.log` | 标准输出日志 |
| 错误日志 | `/tmp/vite-dev.err` | 错误输出日志 |

**工作原理：**
- 电脑启动/用户登录后，macOS 自动执行 LaunchAgent
- LaunchAgent 调用启动脚本，在后台运行 `vite --host`
- `KeepAlive` 设为 `true`，进程崩溃后会自动重启
- 服务启动后可通过 `http://localhost:5173` 访问

**管理命令：**
````bash
# 查看 Vite 服务状态
launchctl list | grep vite
# 输出示例：6625  0  com.u.vite-dev
# 第一列为 PID，第二列 0 表示正在运行

# 停止 Vite 服务
launchctl unload ~/Library/LaunchAgents/com.u.vite-dev.plist

# 启动 Vite 服务
launchctl load ~/Library/LaunchAgents/com.u.vite-dev.plist

# 查看运行日志
cat /tmp/vite-dev.log

# 查看错误日志
cat /tmp/vite-dev.err
````

**当前环境信息：**
````
Node.js:        v24.13.0
npm:            11.6.2
Vite:           7.3.1
React:          19.2.4
Tailwind CSS:   4.1.18
````

> **注意**: 启动脚本必须放在本地路径（`~/.local/bin/`），不能放在 Google Drive 上，否则 macOS 安全机制会阻止执行（`Operation not permitted`）。

### 常用命令速查

````
npm run dev       启动开发服务器（日常开发用这个）
npm run build     构建生产版本
npm run preview   预览构建后的生产版本
Ctrl+C            停止开发服务器
````

### 项目文件结构

````
04-Development/
├── index.html          # HTML 入口文件
├── index.jsx           # 主页面组件（主要编辑这个文件）
├── vite.config.js      # Vite 构建配置
├── package.json        # 项目依赖和脚本配置
├── src/
│   ├── main.jsx        # React 应用入口
│   └── index.css       # 全局样式（Tailwind CSS）
└── node_modules/       # 依赖包（自动生成，不要手动修改）
````

> **注意**: `node_modules` 文件夹体积较大，不需要手动管理。如果误删或出现问题，重新运行 `npm install` 即可恢复。

---

## 验证配置

### 完整验证清单
````
配置验证清单：

□ Google Drive 菜单栏图标显示 "Everything is up to date"
□ Finder 左侧能看到 "Google Drive"
□ 能在 Finder 中看到 U 文件夹
□ VS Code 已安装
□ VS Code 已安装 Markdown All in One 扩展
□ VS Code 已安装 Markdown Preview Enhanced 扩展
□ VS Code 能打开 U 工作区
□ VS Code 左侧 Explorer 能看到完整的文件夹结构
□ 终端中输入 u 能跳转到项目目录
□ Node.js 已安装（node --version 显示版本号）
□ npm install 在 04-Development 目录下执行成功
□ npm run dev 能启动开发服务器
□ 浏览器访问 http://localhost:5173 能看到 U.ai 界面
□ launchctl list | grep vite 显示 Vite LaunchAgent 正在运行
□ 重启电脑后 http://localhost:5173 自动可访问（无需手动启动）
````

### 测试文件创建和同步

1. **在 VS Code 中创建测试文件**
   - 在任意文件夹右键 > New File
   - 命名：`test-sync.md`
   - 输入内容：`# 同步测试 - 你的名字 - 日期`
   - 保存（Cmd+S）

2. **验证 Google Drive 同步**
   - 等待 10-30 秒
   - 打开浏览器访问：https://drive.google.com
   - 进入 U
   - 确认能看到 `test-sync.md`

3. **测试完成后删除测试文件**

---

## 常见问题

### Q1: Google Drive 图标不显示在菜单栏

**解决方案：**

1. 检查应用是否在运行
````bash
   # 启动 Google Drive
   open -a "Google Drive"
````

2. 如果还是看不到，重启 Mac

3. 检查菜单栏图标是否被隐藏
   - 按住 `Cmd` 键拖动其他图标调整位置

### Q2: 同步很慢或卡住

**解决方案：**

1. **暂停再恢复同步**
   - 点击 Google Drive 图标
   - Pause syncing
   - 等待 10 秒
   - Resume syncing

2. **检查网络连接**
   - 确保 WiFi 稳定
   - 尝试切换网络

3. **重启 Google Drive**
   - 退出 Google Drive 应用
   - 重新启动

### Q3: 在 VS Code 中看不到文件

**解决方案：**

1. **刷新文件列表**
   - 右键 U 文件夹
   - 点击 "Refresh"

2. **重新打开工作区**
   - File > Close Workspace
   - 重新打开 U.code-workspace

3. **检查 Google Drive 同步状态**
   - 确认文件已同步到本地

### Q4: 终端显示 "No such file or directory"

**解决方案：**

1. **检查路径中的中文**
   - 如果路径包含"我的云端硬盘"，需要用引号或转义

2. **使用完整路径**
````bash
   cd /Users/你的用户名/Library/CloudStorage/GoogleDrive-你的邮箱/我的云端硬盘/U
````

3. **使用设置好的快捷命令**
````bash
   u
````

### Q5: 文件冲突 "Conflicted copy"

**原因：**
- 多人同时编辑同一文件
- Google Drive 创建了冲突副本

**解决方案：**

1. **找到冲突文件**
   - 文件名包含 "Conflicted copy"

2. **对比内容**
   - 打开原文件和冲突副本
   - 手动合并内容

3. **删除冲突副本**
   - 确认合并完成后删除

4. **预防措施**
   - 编辑前先拉取最新版本
   - 协调好编辑时间
   - 使用版本控制（Git）

### Q6: VS Code 预览 Markdown 显示异常

**解决方案：**

1. **检查扩展是否安装**
   - Cmd+Shift+X 查看扩展列表
   - 确认已安装 Markdown All in One

2. **重新打开预览**
   - 关闭预览窗口
   - 按 Cmd+K V 重新打开

3. **重启 VS Code**

---

## 团队协作规范

### 文件编辑规范

1. **编辑前先同步**
   - 确保 Google Drive 同步到最新
   - 检查文件修改时间

2. **避免同时编辑**
   - 在团队沟通频道说明正在编辑哪个文件
   - 编辑完成后通知其他人

3. **及时保存**
   - VS Code 已设置自动保存
   - 重要修改后手动保存（Cmd+S）确认

### 文件命名规范

1. **文档文件**
   - 使用 Markdown 格式（.md）
   - 首字母大写，连字符分隔
   - 例：`Design-Tokens.md`

2. **文件夹命名**
   - 数字前缀 + 描述性名称
   - 例：`02-Design-System`

3. **避免使用**
   - 中文文件名（可能导致路径问题）
   - 空格（用连字符替代）
   - 特殊符号

### 文档更新规范

1. **每个文档顶部包含**
````markdown
   **最后更新**: YYYY-MM-DD
   **更新人**: 你的名字
````

2. **重大更新**
   - 在团队沟通频道通知
   - 说明更新内容

3. **定期检查**
   - 每周检查文档是否需要更新
   - 清理过时内容

### Markdown 编辑规范

1. **使用预览功能**
   - 按 Cmd+K V 查看实时预览
   - 确保格式正确

2. **标题层级**
````markdown
   # 一级标题（文档标题）
   ## 二级标题（主要章节）
   ### 三级标题（小节）
````

3. **代码块**
````markdown
```bash
   命令内容
```
````

4. **列表格式**
````markdown
   - 无序列表项
   - 无序列表项

   1. 有序列表项
   2. 有序列表项
````

---

## 快捷键速查

### VS Code 常用快捷键
````
文件操作：
Cmd+N              新建文件
Cmd+S              保存
Cmd+W              关闭当前文件
Cmd+Shift+P        命令面板

编辑操作：
Cmd+C              复制
Cmd+V              粘贴
Cmd+Z              撤销
Cmd+Shift+Z        重做
Cmd+/              注释/取消注释

Markdown 预览：
Cmd+K V            侧边预览
Cmd+Shift+V        新标签预览

导航：
Cmd+P              快速打开文件
Cmd+Shift+F        全局搜索
Cmd+B              切换侧边栏
````

---

## 获取帮助

### 遇到问题时

1. **查看本指南的常见问题章节**
2. **询问团队成员**
3. **联系项目负责人**: Sun Jingbo (leonsuen@gmail.com)

### 反馈改进

如果你发现：
- 本指南有错误或不清楚的地方
- 有更好的配置方法
- 需要添加新的内容

请联系项目负责人或在团队沟通频道提出。

---

**配置完成！欢迎加入 U 团队！** 🎉

---

**文档版本**: v1.2
**最后更新**: 2026-02-08
**维护人**: Sun Jingbo