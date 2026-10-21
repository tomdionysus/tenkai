// Myst on Tenkai. LOCAL ONLY: built from the user's own copy of Myst: Masterpiece Edition, see LOCAL-ONLY.md.

import { BufferedScene, Cursor, GameEngine } from '../../../index.js'
import Engine from './engine.js'
import Audio from './audio.js'

const W = Engine.W
const H = Engine.H

class Myst extends GameEngine {
  constructor (options = {}) {
    super(Object.assign({
      enableScroll: false,
      enableZoom: false,
      pixelated: true,
      startScreen: { title: 'MYST', year: 1993, publisher: 'Br\u00f8derbund', fontFamily: 'Georgia, "Times New Roman", serif', color: '#c9b48a' },
      keys: { skip: ['Escape', 'Space'] }
    }, options))
  }

  init (callback) {
    this.element.style.cursor = 'none'
    // The card engine's screen, movies and transitions, with any message and Myst's own cursor over them
    this.view = this.addScene('view', new BufferedScene({ z: 0, width: W, height: H, foreground: (ctx) => this.drawOverlay(ctx) }))

    this.on('mousedown', () => this.engine && this.started && this.engine.mouseDown(this.mouseX, this.mouseY))
    this.on('mouseup', () => this.click())
    this.on('mousemove', () => this.engine && this.started && this.engine.mouseMove(this.mouseX, this.mouseY))

    this.load().then(callback, (err) => {
      console.error(err)
      callback(err)
    })
  }

  async load () {
    var json = (path) => fetch(path).then((r) => r.json())
    var stacks = ['myst', 'intro', 'dunny']
    var loaded = await Promise.all(stacks.map((s) => Promise.all([json('build/' + s + '/cards.json'), json('build/' + s + '/images.json')])))
    var cursors = await json('build/cursors.json')
    var data = {}
    stacks.forEach((s, i) => { data[s] = { cards: loaded[i][0], png: new Set(loaded[i][1].png) } })
    this.cursor = new Cursor()
    await Promise.all(Object.entries(cursors).map(([id, c]) => {
      var img = new window.Image()
      var loaded = new Promise((resolve) => { img.onload = img.onerror = resolve })
      img.src = 'build/cursors/' + id + '.png'
      this.cursor.define(id, img, c.x, c.y)
      return loaded
    }))
    // Sound through the context the start screen's click unlocked
    this.audio = new Audio(this.audioContext)
    // ?test=1 mutes movies so they can autoplay without a real click, for automated testing
    this.engine = new Engine(data, this.audio, this.view, { muted: /[?&]test=1/.test(window.location.search), clock: () => this.time * 1000 })
    // The player clicked the start screen already: the game begins once loaded
    this.begin()
  }

  // The intro, or with ?card=<id> that card of Myst Island
  async begin () {
    this.started = true
    this.audio.resume()
    var params = new URLSearchParams(window.location.search)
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

  drawCursor (ctx, id) {
    var x = this.mouseX
    var y = this.mouseY
    if (x == null || x < 0 || y < 0 || x >= W || y >= H) return
    this.cursor.draw(ctx, x, y, id != null ? id : this.engine.cursorAt(x, y))
  }
}

var game = new Myst({ targetId: 'game' })
game.start()
window.game = game
