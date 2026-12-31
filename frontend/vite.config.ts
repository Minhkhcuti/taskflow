import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const { API_TARGET } = loadEnv(mode, '.', 'API_')
  const server = {
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: API_TARGET || 'http://127.0.0.1:8080', changeOrigin: false } },
  }
  return { plugins: [react()], server, preview: server }
})
