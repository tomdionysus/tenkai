import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'wreckers', include: ['spec/**/*_spec.ts'], restoreMocks: true }
})
