import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import { cloudflare } from "@cloudflare/vite-plugin";
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));

// ⚠️  端口永久固定，禁止修改：
//   Dev     → 5176  (npm run dev)
//   Preview → 4173  (npm run preview)
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  // Cloudflare Worker 模拟器默认关闭 —— 当前部署在阿里云 nginx，CF 迁移前用不到。
  // Dev 下开启会让每个请求同时走 Worker 模拟器（environment: "uvera"），
  // 真机 LAN 访问时 env.ASSETS 为 undefined 抛错，导致 CSS 注入链路静默失败。
  // 需要验证 Worker 行为时用：CF=1 npm run dev
  plugins: [
    react(),
    tailwindcss(),
    ...(process.env.CF === '1' ? [cloudflare()] : []),
  ],
  server: {
    host: '0.0.0.0',   // 监听所有网卡，局域网设备可通过 Mac IP 访问
    port: 5176,        // 固定，不读 process.env.PORT
    strictPort: true,  // 端口被占用时直接报错，不自动漂移
    // 让 HMR WebSocket 跟随 client 看到的 host（而不是写死 localhost）
    // 真机通过 http://192.168.x.x:5176 访问时，WS 自动连 ws://192.168.x.x:5176
    // 不配时 Vite 对 host=0.0.0.0 偶发把 HMR host 默认成 localhost，
    // 真机 WS 握手失败 → __vite__updateStyle 抛错 → Tailwind CSS 不注入 → 无样式 HTML
    hmr: {
      clientPort: 5176,
    },
    proxy: {
      '/neodomain-api': {
        target: 'https://dev.neodomain.cn',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/neodomain-api/, '')
      },
      '/api': {
        target: 'https://uvera.ai',
        changeOrigin: true
        // Path is intentionally not rewritten so uvera.ai/_worker.js catches /api/stream/... and /api/upload/...
      }
    }
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,        // 固定
    strictPort: true,
  },
})