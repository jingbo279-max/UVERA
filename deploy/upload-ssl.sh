#!/bin/bash

# ==========================================
# SSL 证书上传脚本
# ==========================================

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

SERVER_IP="47.102.201.142"
SERVER_USER="root"
SSL_CERT_PATH="/etc/nginx/ssl/mutao.xyz"

echo -e "${GREEN}===========================================${NC}"
echo -e "${GREEN}  SSL 证书上传脚本${NC}"
echo -e "${GREEN}===========================================${NC}"
echo ""

# 检查证书文件
echo -e "${YELLOW}[1/3] 检查证书文件...${NC}"

if [ ! -f "cert.pem" ]; then
    echo -e "${RED}错误: 找不到 cert.pem 文件${NC}"
    echo "请将下载的证书文件放在当前目录，或指定正确路径"
    exit 1
fi

if [ ! -f "key.pem" ]; then
    echo -e "${RED}错误: 找不到 key.pem 文件${NC}"
    echo "请将下载的私钥文件放在当前目录，或指定正确路径"
    exit 1
fi

echo -e "${GREEN}✓ 证书文件检查通过${NC}"
echo ""

# 创建远程目录
echo -e "${YELLOW}[2/3] 创建远程 SSL 目录...${NC}"
ssh $SERVER_USER@$SERVER_IP "mkdir -p $SSL_CERT_PATH"
echo -e "${GREEN}✓ 目录创建成功${NC}"
echo ""

# 上传证书文件
echo -e "${YELLOW}[3/3] 上传证书文件...${NC}"
scp cert.pem $SERVER_USER@$SERVER_IP:$SSL_CERT_PATH/
scp key.pem $SERVER_USER@$SERVER_IP:$SSL_CERT_PATH/

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✓ 证书上传成功${NC}"
else
    echo -e "${RED}✗ 证书上传失败${NC}"
    exit 1
fi
echo ""

# 验证上传
echo -e "${YELLOW}验证上传的文件...${NC}"
ssh $SERVER_USER@$SERVER_IP "ls -lh $SSL_CERT_PATH/"
echo ""

echo -e "${GREEN}===========================================${NC}"
echo -e "${GREEN}  🎉 SSL 证书上传完成！${NC}"
echo -e "${GREEN}===========================================${NC}"
echo ""
echo -e "证书位置："
echo -e "  ${GREEN}$SSL_CERT_PATH/cert.pem${NC}"
echo -e "  ${GREEN}$SSL_CERT_PATH/key.pem${NC}"
echo ""
echo -e "下一步："
echo -e "  运行 ${YELLOW}./deploy/deploy.sh${NC} 完成部署"
echo ""
