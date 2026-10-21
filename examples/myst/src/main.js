// Myst on Tenkai: the GameEngine that loads the extracted data (build/), shows the view and the cursor, and passes
// the mouse to the card engine (engine.js).

import { AssetCache, BufferedScene, Cursor, GameEngine, Page } from '../../../index.js'
import Engine from './engine.js'
import Audio from './audio.js'

const W = Engine.W
const H = Engine.H

class Myst extends GameEngine {
  /** @param {Page} options.page The page's globals (default the window's) */
  constructor (options = {}) {
    super(Object.assign({
      enableScroll: false,
      enableZoom: false,
      pixelated: true,
      startScreen: { title: 'MYST', year: 1993, publisher: 'Br\u00f8derbund', cover: 'assets/cover.jpg' },
      keys: { skip: ['Escape', 'Space'] }
    }, options))
    this.page = options.page || new Page({ window })
  }

  init (callback) {
    this.element.style.cursor = 'none'
    // The card engine's screen, movies and transitions, with any message and Myst's own cursor over them
    this.view = this.addScene('view', new BufferedScene({ z: 0, width: W, height: H, foreground: (ctx) => this.drawOverlay(ctx) }))

    this.addEventListener('mousedown', () => this.engine && this.started && this.engine.mouseDown(this.mouseX, this.mouseY))
    this.addEventListener('mouseup', () => this.click())
    this.addEventListener('mousemove', () => this.engine && this.started && this.engine.mouseMove(this.mouseX, this.mouseY))

    this.load().then(callback, (err) => {
      console.error(err)
      callback(err)
    })
  }

  async load () {
    var json = (path) => this.page.json(path)
    var stacks = ['myst', 'intro', 'dunny']
    var loaded = await Promise.all(stacks.map((s) => Promise.all([json('build/' + s + '/cards.json'), json('build/' + s + '/images.json')])))
    var cursors = await json('build/cursors.json')
    var data = {}
    stacks.forEach((s, i) => { data[s] = { cards: loaded[i][0], png: new Set(loaded[i][1].png) } })
    // Myst's own cursors, loaded on demand (a missing one draws nothing)
    this.cursor = new Cursor()
    var pictures = new AssetCache({ base: 'build/cursors/' })
    for (var [id, c] of Object.entries(cursors)) this.cursor.define(id, pictures.image(id + '.png').element, c.x, c.y)
    await pictures.preload(Object.keys(cursors).map((id) => id + '.png'))
    // Sound through the context the start screen's click unlocked
    this.audio = new Audio(this.audioContext)
    // ?test=1 mutes movies so they can autoplay without a real click, for automated testing
    this.engine = new Engine(data, this.audio, this.view, { cursor: this.cursor, muted: /[?&]test=1/.test(this.page.search), clock: () => this.time * 1000 })
    // The player clicked the start screen already: the game begins once loaded
    this.begin()
  }

  // The intro, or with ?card=<id> that card of Myst Island
  async begin () {
    this.started = true
    this.audio.resume()
    var params = new URLSearchParams(this.page.search)
    var card = parseInt(params.get('card'), 10)
    if (card) await this.engine.changeStack('myst', card, Engine.T.dissolve)
    else await this.engine.changeStack('intro', 1, Engine.T.copy)
  }

  // Clicks go to the card engine (or skip a movie)
  async click () {
    if (!this.engine || !this.started) return
    if (this.engine.skipVideo) return this.engine.skipVideo()
    this.engine.mouseUp(this.mouseX, this.mouseY)
  }

  // Each game step: Escape or Space skips a movie, and the card engine runs its timed puzzle code
  update () {
    if (!this.engine || !this.started) return
    if (this.input.pressed('skip') && this.engine.skipVideo) this.engine.skipVideo()
    this.engine.tick(this.time * 1000)
  }

  drawOverlay (ctx) {
    if (!this.started) return
    if (this.engine.message) this.drawMessage(ctx, this.engine.message)
    this.drawCursor(ctx)
  }

  drawMessage (ctx, text) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
    ctx.fillRect(0, H / 2 - 22, W, 44)
    ctx.fillStyle = '#e8dcc0'
    ctx.textAlign = 'center'
    ctx.font = 'italic 15px Georgia, "Times New Roman", serif'
    ctx.fillText(text, W / 2, H / 2 + 5)
    ctx.textAlign = 'left'
  }

  drawCursor (ctx) {
    var x = this.mouseX
    var y = this.mouseY
    if (x == null || x < 0 || y < 0 || x >= W || y >= H) return
    this.cursor.draw(ctx, x, y, this.engine.cursorAt(x, y))
  }
}

var game = new Myst({ targetId: 'game' })
game.start()
window.game = game
