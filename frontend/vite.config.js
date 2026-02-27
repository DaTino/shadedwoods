import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backendOrigin = env.VITE_BACKEND_ORIGIN || 'http://localhost:8000'
  const backendWsOrigin =
    env.VITE_BACKEND_WS_ORIGIN ||
    backendOrigin.replace(/^http/, 'ws')

  return {
    plugins: [vue()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target: backendOrigin, changeOrigin: true },
        '/ws': { target: backendWsOrigin, ws: true },
      },
    },
  }
})
