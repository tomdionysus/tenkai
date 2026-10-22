import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'shadow-of-the-beast-2', include: ['spec/**/*_spec.ts'], restoreMocks: true }
})
