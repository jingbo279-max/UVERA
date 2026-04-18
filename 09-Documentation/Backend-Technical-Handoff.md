# U.ai 后端开发技术对接文档

**文档版本**：v1.0
**创建日期**：2026-02-12
**维护人**：Sun Jingbo
**邮箱**：leonsuen@gmail.com

---

## 目录

1. [前端技术栈概览](#1-前端技术栈概览)
2. [当前前端架构](#2-当前前端架构)
3. [未来需要的 API 接口](#3-未来需要的-api-接口)
4. [前端路由规划](#4-前端路由规划未来)
5. [状态管理](#5-状态管理未来考虑)
6. [部署配置需求](#6-部署配置需求)
7. [性能指标目标](#7-性能指标目标)
8. [联系方式](#8-联系方式)

---

## 1. 前端技术栈概览

| 技术 | 版本 | 用途 |
|------|------|------|
| **React** | 19.2.4 | UI 框架 |
| **Vite** | 7.3.1 | 构建工具 |
| **Tailwind CSS** | 4.1.18 | 样式系统 |
| **Lucide React** | latest | 图标库 |

### 构建命令
```bash
npm run dev      # 开发服务器 (localhost:5173)
npm run build    # 生产构建
npm run preview  # 预览生产版本
```

---

## 2. 当前前端架构

### 2.1 页面结构
```
/                    # 首页（Landing Page）
├── Header           # 全局顶栏（搜索、用户菜单）
├── Sidebar          # 左侧导航（6个频道）
└── Main Content     # Hero + Media Grid
```

### 2.2 频道分类

| 频道 ID | 名称 | 颜色标识 | 说明 |
|---------|------|---------|------|
| `clip-flow` | Clip Flow | Amber (#F59E0B) | 短视频 |
| `sound` | Sound | Violet (#8B5CF6) | 音频内容 |
| `live` | Live | Red (#EF4444) | 直播 |
| `story` | Story | Slate (#475569) | 短剧 |
| `film` | Film | Rose (#F43F5E) | 影片 |
| `parallel-world` | Parallel World | Indigo (#4F46E5) | 平行世界 |

---

## 3. 未来需要的 API 接口

### 3.1 用户认证

**POST** `/api/auth/login`
```json
// Request
{
  "email": "user@example.com",
  "password": "string"
}

// Response
{
  "token": "jwt_token",
  "user": {
    "id": "uuid",
    "name": "string",
    "avatar": "url",
    "plan": "free|premium|pro"
  }
}
```

**POST** `/api/auth/register`
```json
// Request
{
  "email": "user@example.com",
  "password": "string",
  "name": "string"
}

// Response (同 login)
```

**POST** `/api/auth/logout`
```json
// Request
{
  "token": "jwt_token"
}

// Response
{
  "success": true
}
```

---

### 3.2 媒体内容列表

**GET** `/api/media`

**Query Parameters**:
- `channel`: string (clip-flow|sound|live|story|film|parallel-world)
- `page`: number (default: 1)
- `limit`: number (default: 20)
- `sort`: string (latest|popular|trending)

**Response**:
```json
{
  "data": [
    {
      "id": "uuid",
      "title": "string",
      "description": "string",
      "thumbnail": "url",
      "type": "video|audio|live",
      "channel": "sound",
      "artist": "string",
      "duration": 180,
      "created_at": "ISO8601",
      "stats": {
        "views": 1000,
        "likes": 50
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "total_pages": 10,
    "total_items": 200
  }
}
```

---

### 3.3 搜索接口

**GET** `/api/search`

**Query Parameters**:
- `q`: string (搜索关键词)
- `channel`: string (可选，筛选频道)
- `type`: string (可选，content|user|playlist)

**Response**:
```json
{
  "results": [
    {
      "type": "content",
      "id": "uuid",
      "title": "string",
      "thumbnail": "url",
      "channel": "sound"
    }
  ],
  "total": 42
}
```

---

### 3.4 用户偏好设置

**GET/PUT** `/api/user/preferences`
```json
{
  "theme": "system|light|dark",
  "language": "en|zh",
  "sidebar_default": "full|mini",
  "notifications": {
    "email": boolean,
    "push": boolean
  }
}
```

---

### 3.5 媒体播放统计

**POST** `/api/media/:id/play`
```json
// Request
{
  "timestamp": "ISO8601",
  "duration": 120
}

// Response
{
  "success": true
}
```

---

### 3.6 点赞/收藏

**POST** `/api/media/:id/like`
```json
// Response
{
  "liked": true,
  "total_likes": 51
}
```

**POST** `/api/media/:id/favorite`
```json
// Response
{
  "favorited": true
}
```

---

## 4. 前端路由规划（未来）

当前为单页应用，未来路由规划：

| 路由 | 页面 | 说明 |
|------|------|------|
| `/` | Landing Page | ✅ 当前已实现 |
| `/sound` | Sound Channel | 待开发 |
| `/clip-flow` | Clip Flow Channel | 待开发 |
| `/live` | Live Channel | 待开发 |
| `/story` | Story Channel | 待开发 |
| `/film` | Film Channel | 待开发 |
| `/parallel-world` | Parallel World | 待开发 |
| `/search?q=...` | Search Results | 待开发 |
| `/profile` | User Profile | 待开发 |
| `/settings` | User Settings | 待开发 |

---

## 5. 状态管理（未来考虑）

### 当前方案
React useState（单页面足够）

### 未来需求
- 用户认证状态（全局）
- 播放器状态（跨页面）
- 购物车/收藏（持久化）

### 推荐方案
- **Zustand**（轻量）或 **Redux Toolkit**
- **React Query**（API 缓存和状态管理）

---

## 6. 部署配置需求

### 6.1 环境变量
```bash
# .env.production
VITE_API_BASE_URL=https://api.u.ai
VITE_CDN_URL=https://cdn.u.ai
VITE_ANALYTICS_ID=GA-XXXXX
```

### 6.2 CORS 配置

后端需要允许的前端域名：
```
https://u.ai
https://www.u.ai
http://localhost:5173  # 开发环境
```

### 6.3 静态资源托管

- **构建产物**：`dist/` 目录
- **推荐 CDN**：Cloudflare / AWS CloudFront
- **Gzip 压缩**：Nginx 配置

**Nginx 配置示例**：
```nginx
location / {
  root /var/www/u.ai/dist;
  try_files $uri $uri/ /index.html;

  # Gzip 压缩
  gzip on;
  gzip_types text/css application/javascript application/json;
}
```

---

## 7. 性能指标目标

| 指标 | 目标值 | 说明 |
|------|--------|------|
| **FCP** | < 1.5s | 首次内容绘制 |
| **LCP** | < 2.5s | 最大内容绘制 |
| **TTI** | < 3.5s | 可交互时间 |
| **Bundle Size** | < 500KB | Gzip 后 |
| **API Response** | < 200ms | 平均响应时间 |

---

## 8. 联系方式

**前端负责人**：Sun Jingbo
**邮箱**：leonsuen@gmail.com
**协作工具**：[待定]

**技术对接会议**：
- 每周一、三下午 3:00
- 线上会议链接：[待定]

---

**文档结束**