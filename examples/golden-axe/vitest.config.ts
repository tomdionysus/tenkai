import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'golden-axe', include: ['spec/**/*_spec.js'], restoreMocks: true }
})
