# 🚀 快速部署指南

**服务器 IP**: 47.102.201.142
**域名**: u.mutao.xyz / mutao.xyz

---

## 📋 三步完成部署

### 步骤 1: 下载并放置 SSL 证书 (2分钟)

1. 从阿里云下载 Nginx 格式的证书（已完成）
2. 解压压缩包，得到：
   - `cert.pem`
   - `key.pem`
3. 将这两个文件放到项目根目录：

```bash
cd /Users/sunjingbo/Library/CloudStorage/GoogleDrive-leonsuen@gmail.com/我的云端硬盘/U/04-Development

# 确保证书文件在这里
ls cert.pem key.pem
```

---

### 步骤 2: 上传 SSL 证书 (1分钟)

```bash
./deploy/upload-ssl.sh
```

这个脚本会：
- ✅ 检查证书文件
- ✅ 在服务器创建 SSL 目录
- ✅ 上传证书到服务器

---

### 步骤 3: 部署网站 (5-10分钟)

```bash
./deploy/deploy.sh
```

这个脚本会：
- ✅ 上传 dist 文件夹（458MB）
- ✅ 配置 Nginx
- ✅ 测试配置
- ✅ 重启 Nginx

---

## ✅ 完成！

部署成功后访问：
- **https://u.mutao.xyz**
- **https://mutao.xyz**

---

## 🔍 如果遇到问题

### 问题 1: SSH 连接失败

```bash
# 测试 SSH 连接
ssh root@47.102.201.142

# 如果需要密码，确保知道 root 密码
# 或者配置 SSH 密钥
```

### 问题 2: 证书文件路径错误

确保证书文件在项目根目录：
```bash
cd /Users/sunjingbo/Library/CloudStorage/GoogleDrive-leonsuen@gmail.com/我的云端硬盘/U/04-Development
ls -la cert.pem key.pem
```

### 问题 3: 上传速度慢

458MB 的文件，根据网络速度：
- 10 Mbps: ~6 分钟
- 50 Mbps: ~1.2 分钟
- 100 Mbps: ~40 秒

可以喝杯咖啡等待 ☕

---

## 📝 部署前确认

- [ ] SSL 证书已下载并解压
- [ ] `cert.pem` 和 `key.pem` 在项目根目录
- [ ] SSH 可以连接到服务器
- [ ] dist 目录已构建（458MB）
- [ ] DNS 已配置（u.mutao.xyz → 47.102.201.142）

---

## 🎯 完整命令（复制粘贴执行）

```bash
# 进入项目目录
cd /Users/sunjingbo/Library/CloudStorage/GoogleDrive-leonsuen@gmail.com/我的云端硬盘/U/04-Development

# 第一步：上传 SSL 证书
./deploy/upload-ssl.sh

# 第二步：部署网站
./deploy/deploy.sh
```

---

**准备好了吗？下载证书后放到项目根目录，然后执行上面的命令！** 🚀
