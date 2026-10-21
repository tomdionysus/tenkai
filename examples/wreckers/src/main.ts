// Wreckers (Audiogenic, 1991), remade on Tenkai: the page's entry point. The game is src/Wreckers.ts, given the
// page's globals as a Tenkai Page.
import { Page } from '../../../index.ts'
import { Wreckers } from './Wreckers.ts'

declare global {
  interface Window {
    /** The game, for the frame scripts and the console */
    game?: Wreckers
  }
}

const game = new Wreckers({ page: new Page({ window }) })
game.start()
window.game = game
