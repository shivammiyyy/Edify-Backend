import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'


// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  server: {
    host: true,
    port: 8080,
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL ?? 'http://localhost:8081',
        changeOrigin: true,
      },
      '/oauth2': {
        target: process.env.VITE_BACKEND_URL ?? 'http://localhost:8081',
        changeOrigin: true,
      },
      '/login': {
        target: process.env.VITE_BACKEND_URL ?? 'http://localhost:8081',
        changeOrigin: true,
      },
      '/logout': {
        target: process.env.VITE_BACKEND_URL ?? 'http://localhost:8081',
        changeOrigin: true,
      },
    },
  },
})
