import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const { API_TARGET } = loadEnv(mode, '.', 'API_')
  const server = {
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: API_TARGET || 'http://127.0.0.1:8080', changeOrigin: false } },
  }
  return {
    plugins: [react()],
    server,
    preview: server,
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (id.includes('react-router') || id.includes('react-dom') || /node_modules[\\/]react[\\/]/.test(id)) return 'vendor-react'
            if (id.includes('@tanstack/react-query')) return 'vendor-query'
            if (id.includes('lucide-react')) return 'vendor-icons'
            if (id.includes('@dnd-kit')) return 'vendor-dnd'
          },
        },
      },
    },
  }
})
