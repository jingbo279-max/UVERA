# 🚀 部署检查清单

按顺序完成以下步骤：

---

## ☑️ 部署前准备

- [ ] **SSL 证书已下载**
  - 文件：`cert.pem` 和 `key.pem`
  - 来源：阿里云 SSL 证书管理

- [ ] **服务器信息确认**
  - 服务器 IP: ________________
  - SSH 用户: root（默认）
  - SSH 可以登录

- [ ] **域名 DNS 已配置**
  - A 记录：`u.mutao.xyz` → 服务器 IP
  - 或 A 记录：`mutao.xyz` → 服务器 IP

- [ ] **本地项目已构建**
  - 运行 `npm run build`
  - dist/ 目录存在（458MB）

---

## 📝 修改配置文件

### 1. 编辑 `deploy/deploy.sh`

```bash
SERVER_IP="你的服务器IP"
SERVER_USER="root"
```

### 2. 确认 `deploy/nginx-config.conf`

SSL 证书路径（如果需要修改）：
```nginx
ssl_certificate /etc/nginx/ssl/mutao.xyz/cert.pem;
ssl_certificate_key /etc/nginx/ssl/mutao.xyz/key.pem;
```

---

## 🔐 上传 SSL 证书

### 方式 A：使用 scp（推荐）

```bash
# 确保证书文件在当前目录
scp cert.pem root@your-server-ip:/etc/nginx/ssl/mutao.xyz/
scp key.pem root@your-server-ip:/etc/nginx/ssl/mutao.xyz/
```

### 方式 B：SSH 后手动创建

```bash
# 1. SSH 登录
ssh root@your-server-ip

# 2. 创建目录
mkdir -p /etc/nginx/ssl/mutao.xyz

# 3. 创建证书文件
vim /etc/nginx/ssl/mutao.xyz/cert.pem
# 粘贴证书内容

vim /etc/nginx/ssl/mutao.xyz/key.pem
# 粘贴私钥内容
```

---

## 🚀 执行部署

### 运行自动部署脚本

```bash
./deploy/deploy.sh
```

脚本会自动完成：
- [x] 检查 dist 目录
- [x] 上传文件到服务器
- [x] 配置 Nginx
- [x] 测试配置
- [x] 重启 Nginx

---

## ✅ 部署后验证

- [ ] **访问网站**
  - https://u.mutao.xyz
  - 或 https://mutao.xyz
  - 页面能正常显示

- [ ] **检查功能**
  - [ ] 卡片能正常显示
  - [ ] Hover 视频能播放
  - [ ] 图片正常加载
  - [ ] 全局静音按钮工作正常
  - [ ] Like 按钮动画正常

- [ ] **检查 SSL**
  - 浏览器显示🔒安全锁
  - 证书信息正确
  - 无证书警告

---

## 🐛 问题排查

### 如果网站无法访问

1. **检查 DNS 解析**
   ```bash
   nslookup u.mutao.xyz
   ```

2. **检查端口开放**
   ```bash
   # 在服务器上
   netstat -tuln | grep :80
   netstat -tuln | grep :443
   ```

3. **检查 Nginx 状态**
   ```bash
   systemctl status nginx
   ```

4. **查看错误日志**
   ```bash
   tail -f /var/log/nginx/u.mutao.xyz.error.log
   ```

### 如果 SSL 证书错误

1. **检查证书文件**
   ```bash
   ls -la /etc/nginx/ssl/mutao.xyz/
   ```

2. **测试 Nginx 配置**
   ```bash
   nginx -t
   ```

3. **重新加载 Nginx**
   ```bash
   systemctl reload nginx
   ```

---

## 📊 预计时间

| 步骤 | 预计时间 |
|------|---------|
| SSL 证书上传 | 1 分钟 |
| 修改配置文件 | 2 分钟 |
| 执行部署脚本 | 5-10 分钟 |
| DNS 生效（如需要） | 10 分钟 - 24 小时 |
| **总计** | **~15 分钟** |

---

## 🎉 完成！

部署成功后，你的网站将在以下地址可访问：
- ✅ https://u.mutao.xyz
- ✅ https://mutao.xyz

---

**现在可以开始了！** 🚀
