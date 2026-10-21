// Golden Axe on Tenkai: the page's entry point. The game is src/GoldenAxe.ts, given the page's globals as a
// Tenkai Page.
import { Page } from '../../../index.ts'
import { GoldenAxe } from './GoldenAxe.ts'

declare global {
  interface Window {
    /** The game, for the checks and the console */
    game: GoldenAxe
  }
}

const game = new GoldenAxe({ targetId: 'game', page: new Page({ window }) })
game.start()
window.game = game
