import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const APP_HOST = process.env.VITE_APP_HOST || 'localhost'
const APP_PORT = Number(process.env.VITE_APP_PORT || 5173)

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const host = env.VITE_APP_HOST || APP_HOST
  const port = Number(env.VITE_APP_PORT || APP_PORT)

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port,
      strictPort: true,
      allowedHosts: [host, 'localhost', '127.0.0.1', true],
      hmr: {
        clientPort: port,
      },
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: '0.0.0.0',
      port,
      strictPort: true,
      allowedHosts: [host, 'localhost', '127.0.0.1', true],
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
      },
    },
  }
})
