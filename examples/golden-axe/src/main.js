// Golden Axe on Tenkai: the page's entry point. The game is src/GoldenAxe.js, given the page's globals as a
// Tenkai Page.
import { Page } from '../../../index.ts'
import { GoldenAxe } from './GoldenAxe.js'

const game = new GoldenAxe({ targetId: 'game', page: new Page({ window }) })
game.start()
window.game = game
