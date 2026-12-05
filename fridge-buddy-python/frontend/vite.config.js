import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const apiProxyTarget = 'http://127.0.0.1:8765'

export default defineConfig({
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/config': apiProxyTarget,
      '/demo': apiProxyTarget,
      '/items': apiProxyTarget,
      '/vision': apiProxyTarget,
      '/menu': apiProxyTarget,
      '/shopping': apiProxyTarget,
      '/stats': apiProxyTarget,
      '/admin': apiProxyTarget,
      '/agent': apiProxyTarget
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
})
