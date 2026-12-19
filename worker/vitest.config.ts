import { defineConfig } from 'vitest/config'
import { photos } from './photos.ts'

// vite.config.ts の Cloudflare プラグインを読み込まず、純粋なロジックだけを Node で動かす。
export default defineConfig({
  define: { PHOTO_RGB: JSON.stringify(photos) },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
