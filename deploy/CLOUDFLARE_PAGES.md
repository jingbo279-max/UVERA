# Cloudflare Pages 部署指南

本项目已全面支持通过 **Cloudflare Pages** 进行自动化构建与全球 CDN 边缘节点部署。这比传统的自建 Nginx/VPS 拥有更快的全球访问速度，且彻底免除了 SSL 证书续订与手动拉代码的繁琐操作。

---

## 🛠 方式 A：关联 GitHub 自动化部署 (推荐, CI/CD)

每次只要你向 GitHub 推送了更新代码，Cloudflare 将自动为你拉取并执行上线，全程自动化。

### 1. 准备操作
由于前端是 Vite + React 构建的大型单页应用，部分依赖需要现代的 NodeJS。
**请在你的代码库根目录下创建一个名为 `.node-version` 的文件，内容填入 `20`。或者在 Cloudflare 配置时设定环境变量。**

### 2. 在 Cloudflare 面板配置
1. 登录 [Cloudflare 控制台](https://dash.cloudflare.com/)，在左侧边栏进入 **Workers & Pages**。
2. 点击 **Create application (创建应用)** -> 选择 **Pages** -> 选择 **Connect to Git (连接到 Git)**。
3. 选择关联你存放本项目的 GitHub 仓库（如果是单独将 `04-Development` 作为根目录推上去的新仓库，例如 `feifeixp/uvera`，请选择该仓库）。

### 3. 构建配置参数填报 (关键)
请严格按下表进行设定，一旦填错会导致线上发布为空白或编译失败：

| 配置项 (Setting) | 填写值 (Value) | 说明 |
| :--- | :--- | :--- |
| **Framework preset** | `None` | Vite 项目选无 |
| **Build command** | `npm run build` | 执行打包 |
| **Build output directory** | `dist` | Vite 默认输出文件夹 |
| **Root directory** | `/` (*视情况*) | 如果你把 04-Development 独立建仓了即为 `/`（留空）；如果你的 Github 仓库是整个大项目，请填 `/04-Development` |

> **⚠️ 高级设置 - 环境变量 (Environment variables)**
> 展开下方的高级设置，务必添加一条环境变量，否则可能因为自带的老旧 Node 服务导致 Vite 构建失败：  
> `NODE_VERSION=20`

点击保存并部署，静待一分钟，线上也就发布成功了！

---

## 💻 方式 B：本地命令行手动秒推 (Direct Upload)

如果你不想绑定 Github，或者需要非常紧急地只上传你本地刚刚打包好的成品。可以直接使用 `wrangler` 终端工具。

1. **安装工具与登录**
   在你本机的 `04-Development` 目录下执行：
   ```bash
   npm install -D wrangler
   npx wrangler login
   ```
   *(执行 login 后会自动打开浏览器让你授权登录，授权完回到终端即可。)*

2. **一键打包并推云端**
   我们在 `package.json` 中已为你配好了快捷命令，执行：
   ```bash
   npm run deploy
   ```
   这会自动跑 `npm run build` 生成 `dist` 文件夹，并把它上传到以 `uvera` 命名的项目下。

---

## 🚨 极其重要的避坑事项：国内网络被墙阻断

当部署完成时，Cloudflare 会默认送你一个形如 `uvera.pages.dev` 的预览链接。
由于国内的 **防火墙 (GFW)** 长期针对 `*.pages.dev` 以及 `*.workers.dev` 这个后缀实施 SNI 阻断/DNS 污染。所以你在国内直接点开它，一定会看到 **打不开** 或者 **SSL握手失败 (SSL handshake failure)** 的报错！

**解决方法（彻底解决）：**
必须回到 Cloudflare 控制台，进入这个 `uvera` 项目设置中，找到 **Custom Domains (自定义域)**，为你绑定一个属于你自己的域名（比如 `uvera.ai`）。
只要国内请求走的是你自己的自定义域名后缀，防火墙的安全规则就会放行，你就能体验到国内丝滑秒开的快乐了！
