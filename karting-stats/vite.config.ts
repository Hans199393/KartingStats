import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  // GitHub Pages serwuje stronę pod /KartingStats/
  base: command === 'build' ? '/KartingStats/' : '/',
  plugins: [react()],
}))
