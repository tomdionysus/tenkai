// How the page shows the game: its zoom (game pixels to the screen's, a whole number from 1 to the most at which the
// original's 320 x 200 still fits the window; remembered in the browser) and whether it fills the screen (the
// browser's full screen). In a battle the play screen takes the whole window at the zoom, showing more of Arrakis
// the smaller it is; the screens between battles keep the original's size, centred. The zoom goes round from Game
// controls. The map has its own zoom, for the map alone (the panels keep theirs): a whole number of the screen's
// pixels to a map pixel, so it stays sharp, from the least at which the map still fills its space on the screen
// (the play screen's to say) up to the screen's zoom (the map's pixels no larger than the panels'), at first the
// screen's zoom; the mouse wheel over the map turns it up and down (DuneClient). Both are
// remembered in the browser.

import type { Page, PageWindow } from '../../../index.ts'

/** The options of a {@link Display}. */
export interface DisplayOptions {
  page: Page
  changed?: () => void
}

export class Display {
  declare page: Page
  declare window: PageWindow
  declare document: Document
  declare changed: () => void
  declare chosen: number
  /** The map's screen pixels to a map pixel, or null to follow the screen's zoom */
  declare mapChosen: number | null

  /**
   * @param options
   * @param options.page The page's globals (the window, and the zooms kept in the browser)
   * @param options.changed Called when the zoom changes (to lay the screen out again)
   */
  constructor ({ page, changed = () => {} }: DisplayOptions) {
    this.page = page
    this.window = page.window
    this.document = page.window.document
    this.changed = changed
    this.chosen = Display.DEFAULT
    /** The map's screen pixels to a map pixel, or null to follow the screen's zoom */
    this.mapChosen = null
    const kept = parseInt(String(page.stored(Display.KEY, 0)), 10)
    if (kept >= 1) this.chosen = kept
    const map = parseInt(String(page.stored(Display.MAP_KEY, 0)), 10)
    if (map >= 1) this.mapChosen = map
  }

  static get KEY () { return 'dune2-zoom' }
  static get DEFAULT () { return 3 }
  static get MAP_KEY () { return 'dune2-map-zoom' }
  // How far the wheel turns for a step of zoom (a mouse's notch is about 100; a trackpad sends many small turns)
  static get WHEEL_STEP () { return 100 }
  static get WIDTH () { return 320 }
  static get HEIGHT () { return 200 }

  /** The most zoom at which the original's screen fits a canvas of this size (at least 1). */
  most (width: number, height: number): number {
    return Math.max(1, Math.floor(Math.min(width / Display.WIDTH, height / Display.HEIGHT)))
  }

  /** The zoom used in a canvas of this size: the one chosen, or less where it would not fit. */
  zoom (width: number, height: number): number {
    return Math.min(this.chosen, this.most(width, height))
  }

  /** The next zoom up, back to 1 after the most that fits. */
  nextZoom (width: number, height: number): void {
    const now = this.zoom(width, height)
    this.choose(now >= this.most(width, height) ? 1 : now + 1)
  }

  /** The zoom used in the window now (the canvas fills it). */
  current (): number {
    return this.zoom(this.window.innerWidth, this.window.innerHeight)
  }

  /** The next zoom up for the window now. */
  next (): void {
    this.nextZoom(this.window.innerWidth, this.window.innerHeight)
  }

  /**
   * The map's size against the panels': its screen pixels to a map pixel over the screen's zoom (`least` the
   * fewest screen pixels to a map pixel that still fill the map's space).
   */
  mapZoom (zoom: number, least = 1): number {
    return this.mapScale(zoom, least) / zoom
  }

  /** The map's screen pixels to a map pixel: the one chosen, kept from the least to the screen's zoom. */
  mapScale (zoom: number, least = 1): number {
    return Math.max(Math.min(least, zoom), Math.min(this.mapChosen || zoom, zoom))
  }

  /** The map's zoom a step up (1) or down (-1), from the least to the screen's zoom; whether it changed. */
  stepMapZoom (step: number, zoom: number, least = 1): boolean {
    const now = this.mapScale(zoom, least)
    const next = Math.max(Math.min(least, zoom), Math.min(zoom, now + step))
    if (next === now) return false
    this.mapChosen = next
    this.page.store(Display.MAP_KEY, next)
    this.changed()
    return true
  }

  /** A zoom chosen, kept in the browser, and the screen laid out for it. */
  choose (zoom: number): void {
    this.chosen = zoom
    this.page.store(Display.KEY, zoom)
    this.changed()
  }

  get fullscreen (): boolean {
    return !!this.document.fullscreenElement
  }

  /** Full screen on or off (the browser's; it must follow a click or a key). */
  toggleFullscreen (): void {
    if (this.fullscreen) {
      if (this.document.exitFullscreen) this.document.exitFullscreen().catch((e) => console.warn('full screen', e))
    } else {
      const page = this.document.documentElement
      if (page.requestFullscreen) page.requestFullscreen().catch((e) => console.warn('full screen', e))
    }
  }
}
