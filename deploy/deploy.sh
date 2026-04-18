#!/bin/bash

# ==========================================
# longvv 项目 - 阿里云部署脚本
# ==========================================

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 配置变量（请根据实际情况修改）
SERVER_IP="47.102.201.142"              # 服务器 IP
SERVER_USER="root"                       # SSH 用户
REMOTE_PATH="/var/www/u"                # 服务器部署路径
NGINX_CONFIG_PATH="/etc/nginx/conf.d/u.mutao.xyz.conf"
SSL_CERT_PATH="/etc/nginx/ssl/mutao.xyz"  # SSL 证书路径

echo -e "${GREEN}===========================================${NC}"
echo -e "${GREEN}  longvv 项目部署脚本${NC}"
echo -e "${GREEN}===========================================${NC}"
echo ""

# ==========================================
# 步骤 1: 检查本地构建
# ==========================================
echo -e "${YELLOW}[1/6] 检查本地构建...${NC}"
if [ ! -d "dist" ]; then
    echo -e "${RED}错误: dist 目录不存在，请先运行 npm run build${NC}"
    exit 1
fi
echo -e "${GREEN}✓ dist 目录存在${NC}"
echo ""

# ==========================================
# 步骤 2: 显示文件大小
# ==========================================
echo -e "${YELLOW}[2/6] 计算文件大小...${NC}"
DIST_SIZE=$(du -sh dist | cut -f1)
echo -e "${GREEN}✓ dist 目录大小: $DIST_SIZE${NC}"
echo ""

# ==========================================
# 步骤 3: 上传文件到服务器
# ==========================================
echo -e "${YELLOW}[3/6] 上传文件到服务器...${NC}"
echo "目标服务器: $SERVER_USER@$SERVER_IP:$REMOTE_PATH"
echo "开始上传..."

# 创建远程目录
ssh $SERVER_USER@$SERVER_IP "mkdir -p $REMOTE_PATH"

# 上传 dist 目录内容
rsync -avz --progress dist/ $SERVER_USER@$SERVER_IP:$REMOTE_PATH/
ssh $SERVER_USER@$SERVER_IP "find $REMOTE_PATH -type d -exec chmod 755 {} \; && find $REMOTE_PATH -type f -exec chmod 644 {} \;"

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ 文件上传成功${NC}"
else
    echo -e "${RED}✗ 文件上传失败${NC}"
    exit 1
fi
echo ""

# ==========================================
# 步骤 4: 上传 Nginx 配置
# ==========================================
echo -e "${YELLOW}[4/6] 配置 Nginx...${NC}"

# 上传配置文件
scp deploy/nginx-config.conf $SERVER_USER@$SERVER_IP:$NGINX_CONFIG_PATH

echo -e "${GREEN}✓ Nginx 配置已上传${NC}"
echo ""

# ==========================================
# 步骤 5: 测试 Nginx 配置
# ==========================================
echo -e "${YELLOW}[5/6] 测试 Nginx 配置...${NC}"
ssh $SERVER_USER@$SERVER_IP "nginx -t"

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Nginx 配置测试通过${NC}"
else
    echo -e "${RED}✗ Nginx 配置有错误，请检查${NC}"
    exit 1
fi
echo ""

# ==========================================
# 步骤 6: 重启 Nginx
# ==========================================
echo -e "${YELLOW}[6/6] 重启 Nginx...${NC}"
ssh $SERVER_USER@$SERVER_IP "systemctl reload nginx"

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ Nginx 重启成功${NC}"
else
    echo -e "${RED}✗ Nginx 重启失败${NC}"
    exit 1
fi
echo ""

# ==========================================
# 部署完成
# ==========================================
echo -e "${GREEN}===========================================${NC}"
echo -e "${GREEN}  🎉 部署完成！${NC}"
echo -e "${GREEN}===========================================${NC}"
echo ""
echo -e "访问地址："
echo -e "  ${GREEN}https://u.mutao.xyz${NC}"
echo -e "  ${GREEN}https://mutao.xyz${NC}"
echo ""
echo -e "检查事项："
echo -e "  1. 确认 SSL 证书已正确配置"
echo -e "  2. 确认域名 DNS 已解析到服务器 IP"
echo -e "  3. 在浏览器中访问测试"
echo ""
