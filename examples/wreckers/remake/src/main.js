// Wreckers (Audiogenic, 1991), remade on Tenkai: the page's entry point. The game is src/Wreckers.js, given the
// page's globals as a Tenkai Page.
import { Page } from '../../../../index.js'
import { Wreckers } from './Wreckers.js'

const game = new Wreckers({ page: new Page({ window }) })
game.start()
window.game = game
