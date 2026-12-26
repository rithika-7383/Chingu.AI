import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const BACKEND_TARGET = 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/health': BACKEND_TARGET,
      '/chat': BACKEND_TARGET,
      '/analyze-symptoms': BACKEND_TARGET,
      '/analyze-organ-symptoms': BACKEND_TARGET,
      '/analyze-report': BACKEND_TARGET,
      '/analyze-document': BACKEND_TARGET,
      '/organize-medicine': BACKEND_TARGET,
      '/emergency-screening': BACKEND_TARGET,
      '/emergency': BACKEND_TARGET,
      '/doctors': BACKEND_TARGET,
      '/appointments': BACKEND_TARGET,
      '/home-visits': BACKEND_TARGET,
      '/api': BACKEND_TARGET,
    },
  },
})
