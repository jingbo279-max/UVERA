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
  plugins: [react(), tailwindcss(), cloudflare()],
  server: {
    host: '0.0.0.0',   // 监听所有网卡，局域网设备可通过 Mac IP 访问
    port: 5176,        // 固定，不读 process.env.PORT
    strictPort: true,  // 端口被占用时直接报错，不自动漂移
    proxy: {
      '/neodomain-api': {
        target: 'https://dev.neodomain.cn',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/neodomain-api/, '')
      },
      '/api': {
        target: 'https://upload.neodomain.cn',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\//, '')
      }
    }
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,        // 固定
    strictPort: true,
  },
})