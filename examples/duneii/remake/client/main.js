// Dune II (Westwood, Amiga 1993), remade on Tenkai: the page's entry point. The page is a client; the game runs in
// the Node server (remake/server.mjs), which serves this page too. The client is built by ClientAssembly from the
// page's globals (a Tenkai Page); the engine is kept on the window for the tools (screenshot.mjs).
import { Page } from '../../../../index.js'
import { ClientAssembly } from './ClientAssembly.js'
import { DuneClient } from './DuneClient.js'

const browser = new Page({ window })
const assembly = new ClientAssembly({ browser, server: 'ws://' + browser.hostname + ':8060/game' })
const game = new DuneClient({ assembly, browser })
game.start()
window.game = game
