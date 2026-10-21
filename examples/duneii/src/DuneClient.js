// The page: a Tenkai engine that finds the game's server, joins it, and shows the screen for the state it is sent:
// between battles the campaign's (CampaignView: the house choice, the Mentats), in a battle the play screen. The game itself runs only on the server (server/index.mjs); the page sends what the player orders and
// draws what it is told. Between battles the screen is the original's 320 x 200 at the zoom, centred in the window;
// in a battle the play screen fills the window at the zoom (Display), its map showing more of Arrakis. Over the map
// the mouse wheel turns the map's own zoom up and down (the panels stay as they are), and the right button held down
// drags the map. The engine steps 50 times a second, the original's GUI ticks (its vertical blank). The panels are an
// IndexedScene over the map's scenes; the pointer is the system's own, a crosshair while an order waits for its
// target. Its parts are built by the ClientAssembly it is given; it owns only the window's fitting, the
// map's wheel and drag, and the steps and drawing passed on.

import { GameEngine, IndexedScene, IndexedSurface } from '../../../index.js'
import { Display } from './Display.js'

export class DuneClient extends GameEngine {
  /**
   * @param {object} options As a GameEngine's, and:
   * @param {ClientAssembly} options.assembly Builds the page's parts and connects to the server
   * @param {Page} options.browser The page's globals
   */
  constructor (options = {}) {
    const { assembly, browser, ...rest } = options
    // The arrow keys scroll the map; the letters (the panel's shortcuts) are asked for by their codes
    const keys = { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'] }
    super(Object.assign({
      targetId: 'game',
      fullscreen: true,
      block: { width: 320, height: 200 },
      maxScale: 3,
      stepRate: DuneClient.GUI_TICKS,
      pixelated: true,
      enableScroll: false,
      enableZoom: false,
      startScreen: { title: 'DUNE II', year: 1993, publisher: 'Westwood Studios', cover: 'assets/cover.webp' },
      keys
    }, rest))
    this.assembly = assembly
    this.browser = browser
    this.layout = null
    this.display = null
    this.battle = null
    this.play = null
    this.campaign = null
    this.frame = null
    this.fitted = null
    this.grabbed = null
  }

  static get GUI_TICKS () { return 50 }
  // The mouse's right button (MouseEvent.button), which drags the map
  static get DRAG_BUTTON () { return 2 }

  async init () {
    const parts = await this.assembly.build(this)
    this.layout = parts.layout
    this.display = parts.display
    this.battle = parts.battle
    this.play = parts.play
    this.campaign = parts.campaign
    this.frame = new IndexedSurface({ width: 320, height: 200, transparent: true })
    this.panels = this.addScene('panels', new IndexedScene({ surface: this.frame, palette: parts.palettes.palette, regions: parts.palettes.regions, z: 1 }))
    this.addEventListener('resize', () => this.fit())
    this.addEventListener('wheel', ({ detail: e }) => this.wheel(e))
    this.element.addEventListener('mousedown', (e) => this.grab(e))
    // The right button drags the map: no browser menu over the game
    this.element.addEventListener('contextmenu', (e) => e.preventDefault())
    // Heard on the way down (the engine's canvas stops the moves going further), and off the canvas too
    this.browser.window.addEventListener('mousemove', (e) => this.drag(e), true)
    this.browser.window.addEventListener('mouseup', (e) => this.letGo(e), true)
    this.fit()
    await this.assembly.connect()
  }

  /**
   * The screen laid out for the window: at the zoom (or the most that fits), in a battle the play screen filling the
   * window, between battles the original's 320 x 200 centred in it.
   */
  fit () {
    if (!this.frame) return
    // ?original: the original's screen exactly, 320 x 200 at scale 1 from the corner, to compare with the emulator's pictures
    if (/[?&]original\b/.test(this.browser.search)) {
      this.scale = 1
      this.width = this.element.width
      this.height = this.element.height
      this.x = 0
      this.y = 0
      this.layout.resize(320, 200)
      this.play.resized()
      return
    }
    const el = this.element
    this.scale = this.display.zoom(el.width, el.height)
    this.width = el.width / this.scale
    this.height = el.height / this.scale
    this.fitted = this.fighting
    if (this.fitted) {
      this.x = 0
      this.y = 0
      this.layout.resize(this.width, this.height)
    } else {
      this.x = Math.floor((this.width - 320) / 2)
      this.y = Math.floor((this.height - 200) / 2)
      this.layout.resize(320, 200)
    }
    if (this.frame.width !== this.layout.width || this.frame.height !== this.layout.height) {
      this.frame = new IndexedSurface({ width: this.layout.width, height: this.layout.height, transparent: true })
      this.panels.surface = this.frame
    }
    this.play.resized()
  }

  /** Whether a point is on the map in a battle with no window open (not on the sidebar's parts over it). */
  overMap (p) {
    return !!this.fitted && !this.topScreen && this.play.map.cellAt(p.x, p.y) !== null && !this.layout.overInset(p.x, p.y)
  }

  /**
   * The mouse wheel (the engine's event: it neither pans nor zooms) over the map in a battle (no window open): the
   * map's zoom a step up (turned away) or down, the tile under the pointer kept under it.
   */
  wheel (e) {
    const map = this.play.map
    const p = this.pointAt(e)
    if (!this.overMap(p)) return
    this.turned = (this.turned || 0) + e.deltaY
    if (Math.abs(this.turned) < Display.WHEEL_STEP) return
    const step = this.turned < 0 ? 1 : -1
    this.turned = 0
    const before = map.cellAt(p.x, p.y)
    if (!this.display.stepMapZoom(step, this.scale, this.play.leastMapZoom())) return
    const after = map.cellAt(p.x, p.y)
    if (after) map.scrollBy(before.x - after.x, before.y - after.y)
  }

  /** The right button held down over the map: the map follows the pointer until it is let go (a tile at a time). */
  grab (e) {
    if (e.button !== DuneClient.DRAG_BUTTON) return
    e.preventDefault()
    const p = this.pointAt(e)
    if (!this.overMap(p)) return
    this.grabbed = { x: p.x, y: p.y }
  }

  drag (e) {
    if (!this.grabbed) return
    const p = this.pointAt(e)
    const tile = this.play.map.tileWidth
    const dx = Math.trunc((p.x - this.grabbed.x) / tile)
    const dy = Math.trunc((p.y - this.grabbed.y) / tile)
    if (!dx && !dy) return
    this.play.map.scrollBy(-dx, -dy)
    this.grabbed.x += dx * tile
    this.grabbed.y += dy * tile
  }

  letGo (e) {
    if (e.button === DuneClient.DRAG_BUTTON) this.grabbed = null
  }

  /** Whether the campaign is in a battle (the play screen's turn). */
  get fighting () {
    return !!(this.battle && this.campaign.fighting(this.battle.state))
  }

  update (dt) {
    super.update(dt)
    if (!this.battle || !this.battle.state) return
    const fighting = this.fighting
    if (fighting !== this.fitted) this.fit()
    // A battle begun (a new one, or the first): the play screen starts on it
    const c = this.battle.campaign
    const battles = c ? c.battles : 0
    if (fighting && this.play.fighting && battles !== this.battles) {
      this.battles = battles
      this.play.begin()
    }
    this.campaign.update(this.battle.state)
    if (fighting) this.play.update(dt, this.input)
  }

  /** The play screen brought up to date and the scenes and screens drawn; the system's pointer for what it may do. */
  draw (context) {
    if (this.play && this.fighting) this.play.draw(this.frame)
    else if (this.frame) {
      this.frame.clear()
      if (this.play) this.play.hide()
    }
    super.draw(context)
    if (!this.play) return
    const cursor = this.fighting && this.play.aiming ? 'crosshair' : 'default'
    if (this.element.style.cursor !== cursor) this.element.style.cursor = cursor
  }
}
