// Paradroid 90 (Graftgold / Hewson, Amiga 1990), remade on Tenkai: the page's entry point. The page is a client; the
// game runs in the Node server (server/index.ts), which serves this page too.
import { Page } from '../../../index.ts'
import { ClientAssembly } from './ClientAssembly.ts'
import { ParadroidClient } from './ParadroidClient.ts'

declare global {
  interface Window {
    /** The game, for the console */
    game?: ParadroidClient
  }
}

const browser = new Page({ window })
const port = browser.window.location.port || '8070'
const assembly = new ClientAssembly({ browser, server: 'ws://' + browser.hostname + ':' + port + '/game' })
// ?original: the original's screen exactly, 320 x 200 at scale 1 from the corner, to set beside the original running in the emulator
const original = /[?&]original\b/.test(browser.search)
const game = new ParadroidClient(original ? { assembly, block: null, scale: 1, startScreen: null } : { assembly })
game.start()
window.game = game
