// Shadow of the Beast II on Tenkai: the page's entry point. The game is src/Beast.ts, given the page's globals as a
// Tenkai Page.
import { Page } from '../../../index.ts'
import { Beast } from './Beast.ts'

declare global {
  interface Window {
    /** The game, for the checks and the console */
    game: Beast
  }
}

const game = new Beast({ targetId: 'game', page: new Page({ window }) })
game.start()
window.game = game
