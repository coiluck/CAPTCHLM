import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'
import { photos } from './photos.ts'

export default defineConfig({
  plugins: [cloudflare()],
  define: { PHOTO_RGB: JSON.stringify(photos) },
  server: { port: 8787, strictPort: true },
  build: {
    minify: true
  }
})
