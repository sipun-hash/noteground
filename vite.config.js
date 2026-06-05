import { defineConfig } from 'vite' // Added dependencies: pdf-lib, pdfjs-dist
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: true,
  }
})
