// The page: a Tenkai engine that finds the game's server, joins it, and shows what it is sent: the setup and alien
// choice, the briefing, then the asteroid view with its windows, menus and full screens over it. The original's
// 320 x 200 screen is kept whole and centred at the largest whole scale. The engine steps 50 times a second (the
// original's frames). Its parts come from the assembly; it owns the frame's drawing and the mouse and keys passed on.

import { GameEngine, IndexedScene, IndexedSurface } from '../../../index.ts'
import type { GameEngineOptions, Page } from '../../../index.ts'
import type { ClientAssembly, K240Parts } from './ClientAssembly.ts'

/** The options of a {@link K240Client}: a GameEngine's, with the assembly and the page. */
export interface K240ClientOptions extends Omit<GameEngineOptions, 'assembly'> {
  assembly: ClientAssembly
  browser: Page
}

export class K240Client extends GameEngine {
  declare assembly: ClientAssembly
  declare browser: Page
  declare parts: K240Parts | null
  declare frame: IndexedSurface
  declare scene: IndexedScene

  /**
   * @param options As a GameEngine's, and:
   * @param options.assembly
   * @param options.browser
   */
  constructor (options: K240ClientOptions) {
    const { assembly, browser, ...rest } = options
    super(Object.assign({
      targetId: 'game',
      fullscreen: true,
      block: { width: 320, height: 200 },
      stepRate: 50,
      pixelated: true,
      enableScroll: false,
      enableZoom: false,
      startScreen: { title: 'K240', year: 1994, publisher: 'Gremlin Graphics', cover: 'assets/cover.jpg' }
    }, rest))
    this.assembly = assembly
    this.browser = browser
    this.parts = null
  }

  async init (): Promise<void> {
    const parts = this.parts = await this.assembly.build(this)
    this.frame = new IndexedSurface({ width: 320, height: 200 })
    parts.gui.frame = this.frame
    this.scene = this.addScene('view', new IndexedScene({ surface: this.frame, palette: parts.gui.palettes.game }))
    // The start page's click has unlocked the audio already: the sounds load now, not at the next click
    if (this.audioUnlocked && parts.sounds) parts.sounds.unlock()
    this.element.style.cursor = 'none'
    this.element.addEventListener('contextmenu', (e) => e.preventDefault())
    this.addEventListener('mousedown', ({ detail: e }) => {
      if (parts.sounds) parts.sounds.unlock()
      parts.input.mouseDown(Math.floor(this.mouseX), Math.floor(this.mouseY), e.button)
    })
    this.addEventListener('mouseup', () => parts.input.mouseUp(Math.floor(this.mouseX), Math.floor(this.mouseY)))
    this.browser.window.addEventListener('keydown', (e) => {
      if (parts.sounds) parts.sounds.unlock()
      if (/^F\d+$/.test(e.code) || e.code === 'Space') e.preventDefault()
      parts.keys(e.code)
    })
    for (const screen of parts.screens) this.showScreen(screen)
    await this.assembly.connect()
  }

  update (dt: number): void {
    super.update(dt)
    if (!this.parts) return
    this.parts.step()
  }

  draw (context: CanvasRenderingContext2D): void {
    if (this.parts) {
      this.parts.paint(this.frame)
      this.scene.palette = this.parts.palette()
    }
    super.draw(context)
  }

  /** The original's pointer over everything, its shape by what a click would do. */
  drawTop (context: CanvasRenderingContext2D): void {
    if (!this.parts) return
    this.parts.cursor.draw(context, Math.floor(this.mouseX), Math.floor(this.mouseY), this.parts.pointerShape())
  }
}
