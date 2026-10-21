import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'paradroid-90', include: ['spec/**/*[sS]pec.ts'], restoreMocks: true }
})
