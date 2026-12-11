// K240 (Gremlin Graphics, Amiga 1994), remade on Tenkai: the page's entry point. The page is a client; the game runs in
// the Node server (server/index.ts), which serves this page too.
import { Page } from '../../../index.ts'
import { ClientAssembly } from './ClientAssembly.ts'
import { K240Client } from './K240Client.ts'

declare global {
  /** The page's engine, for the console and the checks. */
  interface Window {
    game?: K240Client
  }
}

const browser = new Page({ window })
const port = browser.window.location.port || '8080'
const assembly = new ClientAssembly({ browser, server: 'ws://' + browser.hostname + ':' + port + '/game' })
// ?original: the original's screen exactly, 320 x 256 at scale 1 from the corner, to set beside the emulator's
const original = /[?&]original\b/.test(browser.search)
const game = new K240Client(original ? { assembly, browser, block: null, scale: 1, startScreen: null } : { assembly, browser })
game.start()
window.game = game
