import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './', // relative paths: dist/ can be dropped into any Apache subfolder
  server: {
    host: true, // reachable from the kiosk tablet / TV on the LAN
    // Same-origin in dev, so backend CORS gaps don't matter here.
    proxy: {
      '/API': {
        target: 'http://192.168.1.88',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/API/, '/ministack/TVS_Apache_2026/API'),
      },
    },
  },
})
