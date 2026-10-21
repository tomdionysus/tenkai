// A screen of the original that fills the display: a picture (Tetracorp's, the hologram, Sci-Tek's, an outro) with
// text over it and a line of choices clicked by their rectangles. A modal Tenkai IndexedScreen (its own surface and
// palette, painted afresh each frame); shown while `shown()` says (the game's phase) or while opened. Text may come
// a letter a frame on a Tenkai Typewriter, as the original's writes.

import { IndexedScreen, Typewriter, Hotspots } from '../../../index.ts'
import type { Hotspot, IndexedSurface } from '../../../index.ts'
import type { K240View } from '../common/types.ts'
import type { ScreenArt } from './AssetLoader.ts'
import type { Gui } from './Gui.ts'
import type { TextOptions } from './TextPainter.ts'

/** The options of a {@link FullScreen}. */
export interface FullScreenOptions {
  gui: Gui
  picture?: string | null
  shown?: (() => boolean) | null
  holds?: boolean
}

/** A text menu's choice as a hotspot. */
export interface ChoiceSpot extends Hotspot {
  choice: string
}

/** Text typed as the typewriter lets it out: `from` the letters of the lines typed before it. */
export interface TypeOptions extends TextOptions {
  from?: number
}

export class FullScreen extends IndexedScreen {
  declare when: (() => boolean) | null
  declare holds: boolean
  declare opened: boolean
  declare gui: Gui
  declare art: ScreenArt | null
  declare frames: number
  declare typewriter: Typewriter
  /** The text menus' choices as hotspots, a set a menu. */
  declare menus: Record<string, Hotspots>

  /**
   * @param options
   * @param options.gui
   * @param options.picture The full-screen picture's name (AssetLoader.ILBM), or null for black
   * @param options.shown Whether it shows now besides while opened (the game's phase) (optional)
   * @param options.holds Whether the belt's time is held while it is opened (default true; not the maps)
   */
  constructor ({ gui, picture = null, shown = null, holds = true }: FullScreenOptions) {
    const art = picture ? gui.assets.screens[picture] : null
    super({ modal: true, width: 320, height: 200, shown: () => this.opened || (!!this.when && this.when()), palette: art ? art.palette : gui.palettes.game })
    this.when = shown
    this.holds = holds
    this.opened = false
    this.gui = gui
    this.art = art
    this.frames = 0
    this.typewriter = new Typewriter()
    // The text menus' choices (screens.json textMenus) as hotspots, a set a menu, made as a menu is first asked
    this.menus = {}
  }

  get state (): K240View | null {
    return this.gui.session.state
  }

  text (n: number): string {
    return this.gui.text.text(n)
  }

  /** Opened over what shows (it stays on the engine's stack: shown by `shown`). */
  open (): void {
    if (this.holds && !this.opened) this.gui.hold()
    this.opened = true
    this.frames = 0
    this.typewriter.reset()
    this.gui.engine.showScreen(this)
  }

  close (): void {
    if (this.holds && this.opened) this.gui.release()
    this.opened = false
  }

  /** The screen drawn into its surface: the picture, then the content. */
  paint (): void {
    this.frames++
    const s = this.surface
    if (this.art) s.blit(this.art.surface)
    else s.clear()
    this.content(s)
  }

  content (s: IndexedSurface): void {}

  /**
   * Text written as the typewriter does: the part let out of a line, `from` the letters of the screen's lines typed
   * before it (call in order each frame); answers the line's length, for the next line's `from` and `tick`.
   */
  type (s: IndexedSurface, line: string, x: number, y: number, options: TypeOptions = {}): number {
    this.gui.text.draw(s, this.typewriter.shown(line, options.from || 0), x, y, Object.assign({ window: false }, options))
    return line.length
  }

  /** The typewriter a letter on toward all the lines' letters. */
  tick (total: number): void {
    this.typewriter.tick(total)
  }

  /** The choice of a text menu (screens.json textMenus) under a point, or null; the rectangles' edges are inside. */
  choice (menu: string, x: number, y: number): string | null {
    if (!this.menus[menu]) {
      const spots = this.menus[menu] = new Hotspots()
      for (const c of this.gui.layout.textMenus[menu].choices) spots.add({ box: { x: c.x0, y: c.y0, width: c.x1 - c.x0 + 1, height: c.y1 - c.y0 + 1 }, choice: c.choice })
    }
    // Every spot of a menu's set is a choice's
    const spot = this.menus[menu].at(x, y) as ChoiceSpot | null
    return spot ? spot.choice : null
  }

  /** A click on the screen (in its own coordinates): override; true when taken. */
  click (x: number, y: number): boolean {
    const p = this.local(x, y)
    this.press(p.x, p.y, this.gui.engine.mouseButton === 2)
    return true
  }

  press (x: number, y: number, right: boolean): void {}
}
