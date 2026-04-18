# 🚀 手动部署指南

按照以下步骤在终端执行命令，每步会提示输入密码。

---

## 步骤 1: 上传 SSL 证书（2分钟）

```bash
cd /Users/sunjingbo/Library/CloudStorage/GoogleDrive-leonsuen@gmail.com/我的云端硬盘/U/04-Development

# 上传证书文件到临时目录
scp cert.pem root@47.102.201.142:/tmp/
# 输入密码

scp key.pem root@47.102.201.142:/tmp/
# 输入密码
```

---

## 步骤 2: 上传网站文件（5-10分钟，458MB）

```bash
# 先在服务器创建目标目录
ssh root@47.102.201.142 "mkdir -p /var/www/u"
# 输入密码

# 上传 dist 文件夹
rsync -avz --progress dist/ root@47.102.201.142:/var/www/u/
# 输入密码，然后等待上传完成（458MB）
```

---

## 步骤 3: 上传 Nginx 配置

```bash
scp deploy/nginx-config.conf root@47.102.201.142:/tmp/
# 输入密码
```

---

## 步骤 4: SSH 登录服务器配置

```bash
ssh root@47.102.201.142
# 输入密码，登录到服务器
```

**以下命令在服务器上执行**：

```bash
# 1. 移动 SSL 证书到正确位置
mkdir -p /etc/nginx/ssl/mutao.xyz
mv /tmp/cert.pem /etc/nginx/ssl/mutao.xyz/
mv /tmp/key.pem /etc/nginx/ssl/mutao.xyz/
chmod 600 /etc/nginx/ssl/mutao.xyz/key.pem

# 2. 设置网站文件权限
chown -R www-data:www-data /var/www/u
chmod -R 755 /var/www/u

# 3. 配置 Nginx
mv /tmp/nginx-config.conf /etc/nginx/sites-available/u.mutao.xyz
ln -sf /etc/nginx/sites-available/u.mutao.xyz /etc/nginx/sites-enabled/

# 4. 测试 Nginx 配置
nginx -t

# 5. 如果测试通过，重启 Nginx
systemctl reload nginx

# 6. 检查 Nginx 状态
systemctl status nginx

# 7. 退出服务器
exit
```

---

## ✅ 完成！

访问以下地址测试：
- https://u.mutao.xyz
- https://mutao.xyz

---

## 🐛 如果遇到问题

### Nginx 配置测试失败

```bash
# 查看详细错误
nginx -t

# 查看错误日志
tail -f /var/log/nginx/error.log
```

### 网站无法访问

1. **检查防火墙端口**
```bash
# 开放 80 和 443 端口
ufw allow 80/tcp
ufw allow 443/tcp
ufw status
```

2. **检查 Nginx 是否运行**
```bash
systemctl status nginx
```

3. **检查 DNS 解析**
```bash
nslookup u.mutao.xyz
```

### SSL 证书错误

```bash
# 检查证书文件
ls -la /etc/nginx/ssl/mutao.xyz/

# 确保文件存在且权限正确
chmod 600 /etc/nginx/ssl/mutao.xyz/key.pem
chmod 644 /etc/nginx/ssl/mutao.xyz/cert.pem
```

---

**现在开始执行步骤 1 吧！** 🚀
