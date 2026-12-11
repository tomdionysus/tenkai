import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'

const chrome = (deviceScaleFactor: number) => playwright({
  launchOptions: { channel: 'chrome', args: ['--mute-audio'] },
  contextOptions: { deviceScaleFactor, hasTouch: true }
})

// The specs of what the mocks cannot show, run in the Chrome that is installed: npm run test:browser.
// Each is run on an ordinary screen and on one of twice the density.
// Apart from vitest.config.ts, so that npm test needs no browser.
export default defineConfig({
  test: {
    name: 'browser',
    include: ['spec/browser/**/*_spec.ts'],
    restoreMocks: true,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: chrome(1),
      viewport: { width: 800, height: 600 },
      instances: [
        { browser: 'chromium', name: 'chrome' },
        { browser: 'chromium', name: 'chrome at 2x', provider: chrome(2) }
      ]
    }
  }
})
