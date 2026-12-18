import { defineConfig } from 'vitest/config'

// vite.config.ts の Cloudflare プラグインを読み込まず、純粋なロジックだけを Node で動かす。
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
  },
})
