import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'amiga', include: ['spec/**/*_spec.js'], restoreMocks: true }
})
