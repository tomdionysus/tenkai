import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'k240', include: ['spec/**/*[sS]pec.ts'], restoreMocks: true }
})
