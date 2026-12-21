import { defineConfig, exports } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

export default defineConfig({
  worker: {
    name: 'captchlm',
    compatibilityDate: '2026-10-06',
    entrypoint,
    exports: {
      ChallengeSession: exports.durableObject({ storage: 'sqlite' }),
    },
  }
})
