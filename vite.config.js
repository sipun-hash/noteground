import { defineConfig } from 'vite' // Added dependencies: pdf-lib, pdfjs-dist
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vite-preload', test: /preload-helper/, priority: 40 },
            { name: 'vendor-react', test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'vendor-pdfjs', test: /[\\/]node_modules[\\/]pdfjs-dist[\\/]/, priority: 20 },
            { name: 'vendor-pdf-lib', test: /[\\/]node_modules[\\/]pdf-lib[\\/]/, priority: 20 },
            { name: 'vendor-jszip', test: /[\\/]node_modules[\\/]jszip[\\/]/, priority: 20 },
            { name: 'vendor-pdf-crypto', test: /[\\/]node_modules[\\/]@pdfsmaller[\\/]/, priority: 20 },
            { name: 'vendor-firebase', test: /[\\/]node_modules[\\/]firebase[\\/]/, priority: 20 },
            { name: 'vendor-motion', test: /[\\/]node_modules[\\/]framer-motion[\\/]/, priority: 20 },
            { name: 'vendor-router', test: /[\\/]node_modules[\\/]react-router/, priority: 20 }
          ]
        }
      }
    }
  }
})
