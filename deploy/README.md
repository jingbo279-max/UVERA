# 部署指南导航

本项目提供了两种不同的线上部署方案，请根据实际需求和场景选择最适合您的文档阅读：

🔥 **[方案一：Cloudflare Pages 全球化部署指南（推荐最新）](./CLOUDFLARE_PAGES.md)** 
> 免除手动管理服务器，一次性全自动流水线整合，自带免费 HTTPS、全球加速接入与版本无缝回退功能。

💻 **[方案二：阿里云/Nginx 传统服务器手动部署指南（旧版）](#阿里云服务器部署指南)**
> 适用于有定制化 Nginx 配置需要或受政策合规要求、必须绑定国内备案大容量服务器的场景。

---

## 阿里云服务器部署指南

**域名**: mutao.xyz
**子域名**: u.mutao.xyz
**SSL**: 90天免费证书

---

## 📋 部署前准备

### 1. 服务器要求
- ✅ 阿里云服务器（已有）
- ✅ 域名 mutao.xyz（已有）
- ✅ SSL 证书（申请中）
- ⏳ Nginx 安装（需确认）
- ⏳ 防火墙开放 80/443 端口

### 2. 本地准备
- ✅ 项目已构建（dist/ 目录，458MB）
- ✅ Nginx 配置文件已生成
- ✅ 部署脚本已准备

---

## 🚀 部署方式

### 方式 A：自动部署脚本（推荐）

#### 1. 修改配置

编辑 `deploy/deploy.sh`，修改这些变量：

```bash
SERVER_IP="your-server-ip"              # 你的服务器 IP
SERVER_USER="root"                       # SSH 用户名
REMOTE_PATH="/var/www/u"                # 部署路径
```

#### 2. 执行部署

```bash
cd /Users/sunjingbo/Library/CloudStorage/GoogleDrive-leonsuen@gmail.com/我的云端硬盘/U/04-Development

./deploy/deploy.sh
```

脚本会自动：
- ✅ 检查 dist 目录
- ✅ 上传文件到服务器
- ✅ 配置 Nginx
- ✅ 测试配置
- ✅ 重启 Nginx

---

### 方式 B：手动部署（更灵活）

#### 步骤 1: 上传文件

```bash
# 上传 dist 目录到服务器
scp -r dist/ root@your-server-ip:/var/www/u/
```

#### 步骤 2: 上传 Nginx 配置

```bash
# 上传配置文件
scp deploy/nginx-config.conf root@your-server-ip:/etc/nginx/sites-available/u.mutao.xyz
```

#### 步骤 3: SSH 登录服务器

```bash
ssh root@your-server-ip
```

#### 步骤 4: 配置 Nginx

```bash
# 创建 SSL 证书目录
mkdir -p /etc/nginx/ssl/mutao.xyz

# 上传 SSL 证书文件到这个目录
# cert.pem - 证书文件
# key.pem - 私钥文件

# 创建软链接
ln -s /etc/nginx/sites-available/u.mutao.xyz /etc/nginx/sites-enabled/

# 测试配置
nginx -t

# 重启 Nginx
systemctl reload nginx
```

---

## 🔐 SSL 证书配置

### 证书文件位置

阿里云 SSL 证书下载后，通常包含：
- `cert.pem` - 证书文件
- `key.pem` - 私钥文件

### 上传证书

```bash
# 方式 1: 使用 scp
scp cert.pem root@your-server-ip:/etc/nginx/ssl/mutao.xyz/
scp key.pem root@your-server-ip:/etc/nginx/ssl/mutao.xyz/

# 方式 2: 在服务器上直接创建
# SSH 登录后，使用 vim 或 nano 编辑器粘贴证书内容
```

### Nginx 配置中的证书路径

配置文件 `deploy/nginx-config.conf` 中：

```nginx
ssl_certificate /etc/nginx/ssl/mutao.xyz/cert.pem;
ssl_certificate_key /etc/nginx/ssl/mutao.xyz/key.pem;
```

---

## 🌐 域名解析配置

### 在阿里云域名管理中添加 DNS 记录

#### 主域名
```
类型: A
主机记录: @
记录值: your-server-ip
TTL: 600
```

#### 子域名（推荐使用）
```
类型: A
主机记录: u
记录值: your-server-ip
TTL: 600
```

配置后：
- `mutao.xyz` → 服务器 IP
- `u.mutao.xyz` → 服务器 IP

---

## ✅ 部署后检查

### 1. 检查文件权限

```bash
# SSH 登录服务器
ssh root@your-server-ip

# 检查文件权限
ls -la /var/www/u/

# 如果权限不对，设置正确的权限
chown -R www-data:www-data /var/www/u/
chmod -R 755 /var/www/u/
```

### 2. 检查 Nginx 状态

```bash
# 查看 Nginx 状态
systemctl status nginx

# 查看错误日志
tail -f /var/log/nginx/u.mutao.xyz.error.log

# 查看访问日志
tail -f /var/log/nginx/u.mutao.xyz.access.log
```

### 3. 测试访问

在浏览器中访问：
- `https://u.mutao.xyz`
- `https://mutao.xyz`

### 4. 检查 SSL 证书

使用在线工具检查 SSL 配置：
- https://www.ssllabs.com/ssltest/

---

## 🛠️ 常见问题

### 问题 1: Nginx 未安装

```bash
# Ubuntu/Debian
apt update
apt install nginx

# CentOS/RHEL
yum install nginx
```

### 问题 2: 端口未开放

```bash
# 检查防火墙
ufw status

# 开放端口
ufw allow 80/tcp
ufw allow 443/tcp

# 阿里云还需要在控制台的安全组中开放端口
```

### 问题 3: SSL 证书路径错误

确保证书文件在正确位置：
```bash
ls -la /etc/nginx/ssl/mutao.xyz/
```

应该看到：
- `cert.pem`
- `key.pem`

### 问题 4: 域名未解析

```bash
# 检查域名解析
nslookup u.mutao.xyz
dig u.mutao.xyz

# DNS 解析可能需要 10 分钟 - 24 小时生效
```

---

## 📊 文件大小和上传时间

**dist 目录大小**: 458MB

**预计上传时间**（根据网络速度）:
- 10 Mbps: ~6 分钟
- 50 Mbps: ~1.2 分钟
- 100 Mbps: ~40 秒

---

## 🔄 后续更新部署

当你更新代码后，只需：

```bash
# 1. 重新构建
npm run build

# 2. 重新运行部署脚本
./deploy/deploy.sh
```

或者只上传变更的文件：

```bash
# 使用 rsync 只上传修改的文件
rsync -avz --delete dist/ root@your-server-ip:/var/www/u/
```

---

## 💡 优化建议

### 1. CDN 加速

考虑使用阿里云 CDN：
- 加速静态资源访问
- 减少服务器带宽消耗
- 提升全国访问速度

### 2. 开启 HTTP/2

Nginx 配置已经包含 `http2`，确保：
- SSL 证书正确配置
- Nginx 版本 >= 1.9.5

### 3. 配置自动续期

90天免费证书到期前需要续期，可以：
- 使用 Let's Encrypt（自动续期）
- 设置提醒，手动续期阿里云证书

---

## 📞 需要帮助？

如果遇到问题，检查：
1. Nginx 错误日志：`/var/log/nginx/u.mutao.xyz.error.log`
2. Nginx 访问日志：`/var/log/nginx/u.mutao.xyz.access.log`
3. Nginx 配置测试：`nginx -t`
4. 防火墙状态：`ufw status`
5. DNS 解析：`nslookup u.mutao.xyz`

---

**准备好后，执行 `./deploy/deploy.sh` 开始部署！** 🚀
