# longvv

智能音乐流媒体与内容生产系统。

## 团队约定（必读）

- 💬 **[Team Chat](#) (Admin Dashboard → Team Chat)** —— 费 / Leon /
  Claude 三方实时协作频道。`@claude` 触发 AI 立即回复，能查 DB / 提方案。
- 🎯 **[决策授权制度](docs/DECISION-OWNERSHIP.md)** —— 哪些事 Claude /
  Leon 可以直接拍板，哪些必须先 propose，哪些只能费决定。2026-05-13 起生效。
- 📝 **[开发日志制度](docs/DEV-LOG-POLICY.md)** —— 当天 ship 过代码或做过
  运维的人都需在 Admin → Dev Log 写一条当日 entry。2026-05-13 起生效。
- ⚖️ **[合规约束唯一来源](docs/COMPLIANCE.md)** —— 任何法律 / 隐私相关
  内容上线前先来这里对一遍。
- 📁 **[决策档案](docs/decisions/)** —— 非琐碎的产品 / 技术决策都在这里
  按日期归档，方便审计与新人上手。

---

## 频道分类

| ID | 频道名 | 图标 (Phosphor) | 包含内容类型 | 说明 |
|----|--------|----------------|-------------|------|
| `clip-flow` | **Clips** | Lightning | `clip` | 短视频 · Meme 文化 · AI 生成 |
| `story` | **Story** | FilmSlate | `story` | AI 故事 · 短剧 · 漫画连载 |
| `sound` | **Sound** | MusicNotes | `single`, `album`, `mv` | AI 辅助音乐创作（单曲 / 专辑 / MV） |
| `create` | **Create** | Sparkle | — | AI 创作工具入口（非内容频道） |
| `live` | **Live** | Broadcast | `live` | 直播演出 · 数字偶像 · 音乐对战 |

### 导航顺序（Sidebar）

```
Home（首页，House 图标）
─────────────
1. Clips
2. Story
3. Sound
4. Create
5. Live
```

### 首页 Filter Chips

```
All | Clips | Story | Single | Album | MV | Live
```

### 搜索 Filter 分类（Header）

```
All | Clips | Sound | Live | Story
```

---

## 设计系统

### 品牌色

- Primary: Indigo-600 (#4F46E5) — 品牌主色
- Interactive: Indigo-500 (#6366F1) — CTA / 交互色
- Gradient: Indigo-600 to Indigo-500

### 频道识别色

| 频道 | Tailwind 色系 | Active BG | Hover BG | Active Text | Hero 渐变 | 备注 |
|------|-------------|-----------|----------|-------------|-----------|------|
| Home | stone | `bg-stone-100` | `hover:bg-stone-100` | `text-stone-900` | — | |
| Clips | amber | `bg-amber-100` | `hover:bg-amber-50` | `text-amber-600` | `#F59E0B → #D97706 → #92400E` | |
| Story | slate | `bg-slate-100` | `hover:bg-slate-50` | `text-slate-600` | `#64748B → #475569 → #1E293B` | |
| Sound | violet | `bg-violet-100` | `hover:bg-violet-50` | `text-violet-600` | `#7C3AED → #9333EA → #4338CA` | ※ 频道识别色，非品牌主色 |
| Create | cyan | `bg-cyan-100` | `hover:bg-cyan-50` | `text-cyan-600` | — | |
| Live | pink | `bg-pink-100` | `hover:bg-pink-50` | `text-pink-600` | `#EF4444 → #DC2626 → #7F1D1D` | |

### Hero 区域色彩详情

| 频道 | gradient (135deg) | shadowColor | overlayColor |
|------|-------------------|-------------|--------------|
| Clips | `#F59E0B 0%, #D97706 50%, #92400E 100%` | `rgba(245,158,11,0.22)` | `rgba(251,191,36,0.45)` |
| Story | `#64748B 0%, #475569 50%, #1E293B 100%` | `rgba(71,85,105,0.28)` | `rgba(148,163,184,0.4)` |
| Sound | `#7C3AED 0%, #9333EA 50%, #4338CA 100%` | `rgba(139,92,246,0.22)` | `rgba(167,139,250,0.45)` |
| Live | `#EF4444 0%, #DC2626 50%, #7F1D1D 100%` | `rgba(239,68,68,0.22)` | `rgba(252,165,165,0.4)` |

### 媒体卡片 Badge 色值

| Tailwind BG | Badge Hex | 渐变范围 |
|-------------|-----------|---------|
| `bg-orange-100` | `#FB923C` | `from-orange-100 to-orange-300` |
| `bg-emerald-100` | `#34D399` | `from-emerald-100 to-emerald-300` |
| `bg-neutral-100` | `#A3A3A3` | `from-neutral-100 to-neutral-300` |
| `bg-slate-100` | `#94A3B8` | `from-slate-100 to-slate-300` |
| `bg-cyan-100` | `#22D3EE` | `from-cyan-100 to-cyan-300` |
| `bg-red-100` | `#F87171` | `from-red-100 to-red-300` |
| `bg-pink-100` | `#F472B6` | `from-pink-100 to-pink-300` |
| `bg-stone-100` | `#A8A29E` | `from-stone-100 to-stone-300` |

### Tailwind 100 色阶 → Hex 对照

```
Slate:   #F1F5F9   Gray:    #F3F4F6   Zinc:    #F4F4F5
Neutral: #F5F5F5   Stone:   #F5F5F4   Red:     #FEE2E2
Orange:  #FFEDD5   Amber:   #FEF3C7   Yellow:  #FEF9C3
Lime:    #ECFCCB   Green:   #DCFCE7   Emerald: #D1FAE5
Teal:    #CCFBF1   Cyan:    #CFFAFE   Sky:     #E0F2FE
Blue:    #DBEAFE   Indigo:  #E0E7FF   Violet:  #EDE9FE
Purple:  #F3E8FF   Fuchsia: #FAE8FF   Pink:    #FCE7F3
Rose:    #FFE4E6
```

### 颜色规则

- 背景色：Tailwind 100 色阶（柔和）
- Badge 色：Tailwind 400 色阶（确保白色图标可见）
- 渐变：100 → 300 色阶

### Liquid Glass UI 系统

6 个 CSS 类，遵循 Apple 液态玻璃规格：

| 类名 | 用途 |
|------|------|
| `liquid-glass` | 基础玻璃效果（按钮 / Tab / 图标） |
| `liquid-glass-clear` | 透明度更高的变体 |
| `liquid-glass-dark` | 暗色变体 |
| `liquid-glass-tinted` | 带色调的变体 |
| `liquid-glass-prominent` | 更强调的玻璃（搜索框展开态 / 弹窗） |
| `liquid-glass-morphing` | 带动态变形效果 |

组件：`<GlassSurface>` — 4 层 Apple 规格多层叠加（backdrop-blur + mix-blend-hard-light + mix-blend-screen）

### 字体

- **标题**: Crimson Pro (serif)
- **正文**: Work Sans (sans-serif)

---

## 内容类型

| 类型 | 说明 | 宽高比 | 所属频道 |
|------|------|--------|---------|
| **Single** | 单曲 | 1:1, 4:3 | Sound |
| **Album** | 专辑 | 1:1, 16:9 | Sound |
| **MV** | 音乐视频 | 9:16, 16:9 | Sound |
| **Clip** | 短视频 | 9:16 | Clips |
| **Story** | 故事 | 混合 | Story |
| **Live** | 直播 | 混合 | Live |

---

## 技术栈

- **React 19** — UI 框架
- **Vite 7** — 构建工具
- **Tailwind CSS 4** — 样式
- **Phosphor Icons** — 图标库（`@phosphor-icons/react`）
- **FFmpeg** — 视频处理
- **计划迁移**：Next.js（SSR/SSG）

---

## 项目结构

```
uvera/
├── public/                  # Cloudflare Workers static assets
│   ├── _worker.js           # CF Worker 主文件（所有后端逻辑）
│   ├── sw.js                # Service Worker（PWA + cache，每次部署 bump 版本）
│   ├── _headers             # CF assets cache 头
│   ├── brand/ · fonts/      # 品牌资源、字体
│   └── ffmpeg/              # ffmpeg.wasm（构建时拷入，gitignored）
├── src/
│   ├── pages/               # 路由级页面（SeriesDetailPage / LibraryPage / admin/… 共 18）
│   ├── components/          # 共用组件（Header / MasonryGrid / Hero / PaywallModal… 共 27）
│   ├── design-system/       # 设计系统：primitives / composites / tokens
│   ├── api/                 # Supabase / Worker 客户端封装（共 8）
│   ├── hooks/               # useMediaQuery / useSidebarState / usePWAInstall / useAutoColorExtraction
│   ├── data/                # mediaItems / plans / styles / videoTags
│   ├── utils/               # mediaParser / downloadVideo / colorExtractor / streamUrl…
│   └── main.jsx             # Router 注册（BrowserRouter + Routes）
├── scripts/                 # 构建/运维脚本（copy-ffmpeg / generate-version / sync-legal-docs / release…）
├── supabase/migrations/     # Supabase CLI migrations（db push --linked）
├── migrations/              # 历史 migrations（归档）
├── docs/                    # 项目文档（决策记录 / 设计系统 / 合规…，共 99 篇）
├── tokens/                  # Figma 设计 token 导出
├── upload-worker/           # 独立上传 Worker
├── index.jsx                # App 根（Auth gate + IndexPage）
├── wrangler.jsonc           # Cloudflare Workers 部署配置（2026-04-21 起主 prod）
├── vite.config.js
└── package.json
```

---

## 快速开始

### 环境要求

- Node.js 16+
- FFmpeg 8.0+

### 安装与运行

```bash
npm install
npm run dev      # 开发服务器 → http://127.0.0.1:5176
npm run preview  # 预览服务器 → http://127.0.0.1:4173
npm run build    # 生产构建
```

### 端口配置（永久固定）

| 用途 | 端口 | 说明 |
|------|------|------|
| Dev | 5176 | `npm run dev`，strictPort，禁止修改 |
| Preview | 4173 | `npm run preview`，strictPort，禁止修改 |

---

## 添加新媒体

### 方法 1：手动添加

1. **准备文件** — 按格式命名：`Title-Artist.ext`
2. **提取封面**
   ```bash
   ffmpeg -i "video.mp4" -ss 00:00:03 -vframes 1 \
     -vf "scale=800:-1" "public/assets/covers/{type}/{title}.jpg"
   ```
3. **压缩视频**（可选）
   ```bash
   ffmpeg -i "input.mp4" -vf "scale=720:-2" \
     -c:v libx264 -crf 28 -preset fast \
     -c:a aac -b:a 128k "output.mp4"
   ```
4. **添加配置** — 编辑 `src/data/mediaItems.js`

### 方法 2：自动批量处理

```bash
node scripts/generateMediaConfig.js
```

---

## 文件大小建议

| 用途 | 分辨率 | 预期大小 |
|------|--------|----------|
| **Demo** | 720p | 10-20 MB |
| **预览** | 480p | 5-10 MB |
| **生产** | 1080p | 30-50 MB |
| **封面** | 800px | < 100 KB |

---

## 相关链接

### 开发环境
- **本地开发**: http://127.0.0.1:5176
- **本地预览**: http://127.0.0.1:4173

### 生产环境
- **Cloudflare Pages**: 自动绑定至 GitHub 主干部署
- **生产预览**: https://uvera.ai (自动分发域)

### 设计与协作
- **Notion Wiki**: https://www.notion.so/U-Wiki-30dbdcea5b3680deb681c7c81a1b72b4

---

## 文档

| 主题 | 文档 |
|------|------|
| 环境配置 | [MEDIA_SETUP.md](./docs/MEDIA_SETUP.md) |
| 文件命名 | [MEDIA_FILE_NAMING.md](./docs/MEDIA_FILE_NAMING.md) |
| 工具 API | [mediaParser.js](./src/utils/mediaParser.js) |
| 批量处理 | [generateMediaConfig.js](./scripts/generateMediaConfig.js) |

---

MIT License
