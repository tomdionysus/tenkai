import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'duneii', include: ['spec/**/*[sS]pec.js'], restoreMocks: true }
})
