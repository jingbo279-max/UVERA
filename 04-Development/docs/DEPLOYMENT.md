# U 项目部署指南

**更新时间**: 2026-02-20

---

## 项目概览

- **项目名**: u
- **技术栈**: React 19 + Vite 7 + Tailwind CSS 4
- **媒体项目**: 59 个（Single 23 / Clips 8 / Album 7 / MV 7 / Parallel World 6 / Story 4 / Film 2 / Live 2）
- **媒体总大小**: 863MB

---

## 部署架构

```
本地开发 (localhost:5173)
    │
    ├── npm run build → dist/
    │
    └── deploy/deploy.sh (rsync) → 阿里云 ECS (47.102.201.142)
                                      │
                                      ├── u.mutao.xyz → /var/www/u
                                      └── mutao.xyz → /data/wwwroot/mutao
```

---

## 阿里云 ECS 部署（当前方案）

### 服务器信息
| 项目 | 值 |
|------|-----|
| IP | 47.102.201.142 |
| SSH | `root@47.102.201.142` |
| Nginx 配置 | `/etc/nginx/conf.d/` |
| 网站根目录 | `/var/www/u` |
| SSL 证书 | `/etc/nginx/ssl/mutao.xyz/`（有效期至 2026-05-13） |
| 防火墙 | ufw，80/443 端口已开放 |

### 部署流程

```bash
# 1. 进入项目目录
cd /Users/sunjingbo/Library/CloudStorage/GoogleDrive-leonsuen@gmail.com/我的云端硬盘/U/04-Development

# 2. 构建生产版本
npm run build

# 3. 上传 SSL 证书（首次或证书更新时）
./deploy/upload-ssl.sh

# 4. 部署到服务器（需手动输入 SSH 密码）
./deploy/deploy.sh
```

### 部署脚本

| 脚本 | 功能 |
|------|------|
| `deploy/deploy.sh` | 上传 dist、配置 Nginx、测试并重启 |
| `deploy/upload-ssl.sh` | 上传 SSL 证书到服务器 |
| `deploy/nginx-config.conf` | Nginx 配置（gzip、缓存、SPA路由、SSL） |

手动部署步骤参见 `deploy/MANUAL_DEPLOY.md`。

---

## 本地开发

```bash
# 开发模式（热更新）
npm run dev          # → http://localhost:5173

# 预览构建结果
npm run build && npm run preview  # → http://localhost:4173
```

---

## 配置文件

| 文件 | 说明 |
|------|------|
| `vite.config.js` | Vite 构建配置（React + Tailwind），Base URL: `/` |
| `deploy/nginx-config.conf` | Nginx 服务器配置 |
| `deploy/deploy.sh` | 自动部署脚本 |
| `deploy/upload-ssl.sh` | SSL 证书上传脚本 |

- **构建输出目录**: `dist/`
- **环境变量**: 无（纯静态站点）

---

## 访问链接

| 环境 | URL |
|------|-----|
| **生产环境** | https://u.mutao.xyz |
| **域名首页** | https://mutao.xyz |
| **本地开发** | http://localhost:5173 |
| **本地预览** | http://localhost:4173 |

---

## 媒体文件压缩规范

所有新增音视频文件必须压缩后再添加：

```bash
# 视频压缩
ffmpeg -i input.mp4 -c:v libx264 -crf 28 -preset medium \
  -c:a aac -b:a 128k -movflags +faststart output.mp4

# 封面提取（避免全黑帧，选择亮度足够的时间点）
ffmpeg -ss 10 -i video.mp4 -frames:v 1 -q:v 2 cover.jpg
```

详见 `docs/VIDEO_COMPRESSION.md`。

---

## 部署后检查清单

- [ ] 主页能正常访问
- [ ] 所有媒体卡片能显示
- [ ] Hover 视频/音频能播放
- [ ] 全局静音按钮工作正常
- [ ] 响应式布局正常
- [ ] Like 按钮动画正常
- [ ] 移动端显示正常
- [ ] SSL 证书有效（浏览器显示锁图标）

---

## 故障排查

### Nginx 配置错误
```bash
ssh root@47.102.201.142
nginx -t
tail -f /var/log/nginx/u.mutao.xyz.error.log
```

### 网站无法访问
```bash
systemctl status nginx
ufw status
nslookup u.mutao.xyz
```

### SSL 证书问题
```bash
ls -la /etc/nginx/ssl/mutao.xyz/
# 证书有效期至 2026-05-13
```

---

## 快速命令参考

```bash
# 开发
npm run dev

# 构建
npm run build

# 预览
npm run preview

# 部署到阿里云
./deploy/deploy.sh
```

---

**最后更新**: 2026-02-20
