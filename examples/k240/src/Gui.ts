import { Palette, MessageLog } from '../../../index.ts'
import type { GameEngine, IndexedSurface, Page } from '../../../index.ts'
import type { Assets } from './AssetLoader.ts'
import type { Session } from './Session.ts'
import type { WindowArt } from './WindowArt.ts'
import type { TextPainter } from './TextPainter.ts'
import type { SoundPlayer } from './SoundPlayer.ts'
import type { TextBlock } from './TextBlock.ts'
import type { Pictures } from './Pictures.ts'
import type { Windows } from './Windows.ts'
import type { BeltMap } from './BeltMap.ts'
import type { FULL_SCREENS } from './screens/index.ts'
import type { ScreensData, TextsData } from '../common/types.ts'
import type { ViewState } from './types.ts'

// What every screen and window of the page shares: the engine, the session with the server, the pictures, frames
// and fonts, the screens' layouts and the texts, the sounds; the holding of the belt's time while anything is open
// over the asteroid view (the original's rule for one player: the server ignores it when several play); the message
// line; and the belt map's picking of an asteroid for a window that asks for one.

/** The full screens by name, as the page makes them. */
export type FullScreens = { [K in keyof typeof FULL_SCREENS]?: InstanceType<(typeof FULL_SCREENS)[K]> }

/** The options of a {@link Gui}. */
export interface GuiOptions {
  engine: GameEngine
  session: Session
  assets: Assets
  art: WindowArt
  text: TextPainter
  sounds?: SoundPlayer | null
  page?: Page | null
}

export class Gui {
  declare page: Page | null
  declare engine: GameEngine
  declare session: Session
  declare assets: Assets
  declare pictures: Pictures
  declare palettes: Record<string, Palette>
  declare layout: ScreensData
  declare texts: TextsData
  declare art: WindowArt
  declare text: TextPainter
  declare sounds: SoundPlayer | null
  declare holding: number
  /** The view's frame (the asteroid view), which windows show darkened inside them; set by the page. */
  declare frame: IndexedSurface | null
  /** A window's colours: the game's 32, then the window's darkened 16. */
  declare windowPalette: Palette
  /** The message line: a text shown for so many frames (Tenkai's MessageLog) */
  declare line: MessageLog
  /** Set by the page: the belt map, for picking an asteroid. */
  declare picker: BeltMap | null
  /** Set by the page: opens a window by name, or by a building's kind. */
  declare windows: Windows | null
  /** Set by the page: the text blocks. */
  declare blocks: TextBlock
  /** Set by the page: the view's own state. */
  declare view: ViewState
  /** Set by the page: the full screens by name. */
  declare full: FullScreens
  /** Set by the page: a building kind's name by its type. */
  declare buildingName: (type: number) => string
  /** Set by the page each frame: the frames played. */
  declare frames?: number

  /**
   * @param options
   * @param options.engine
   * @param options.session
   * @param options.assets The AssetLoader's
   * @param options.art
   * @param options.text
   * @param options.sounds (optional)
   * @param options.page The page's globals (optional)
   */
  constructor ({ engine, session, assets, art, text, sounds = null, page = null }: GuiOptions) {
    /** The page's globals (a Tenkai Page), for its random; null in the Node checks. */
    this.page = page
    this.engine = engine
    this.session = session
    this.assets = assets
    this.pictures = assets.pictures
    this.palettes = assets.palettes
    this.layout = assets.layout
    this.texts = assets.texts
    this.art = art
    this.text = text
    this.sounds = sounds
    this.holding = 0
    /** The view's frame (the asteroid view), which windows show darkened inside them; set by the page. */
    this.frame = null
    /** A window's colours: the game's 32, then the window's darkened 16. */
    this.windowPalette = Gui.windowPalette(assets.palettes)
    /** The message line: a text shown for so many frames (Tenkai's MessageLog) */
    this.line = new MessageLog({ hold: 50 })
    /** Set by the page: the belt map, for picking an asteroid. */
    this.picker = null
    /** Set by the page: opens a window by name, or by a building's kind. */
    this.windows = null
  }

  static windowPalette (palettes: Record<string, Palette>): Palette {
    const p = new Palette({ size: 48 })
    p.load(palettes.game.colors, 0, 31)
    p.load(palettes.window.colors, 0, 15, 32)
    return p
  }

  /** A random fraction, 0 up to 1: the page's (Math.random where the page is a check's stand-in). */
  fraction (): number {
    return this.page && this.page.fraction ? this.page.fraction() : Math.random()
  }

  /** A window or screen opened over the view: the belt's time held while any is (one player; never when several). */
  hold (): void {
    this.holding++
    if (this.holding === 1 && !this.session.several) this.session.act({ type: 'hold', on: true })
  }

  release (): void {
    this.holding = Math.max(0, this.holding - 1)
    if (this.holding === 0 && !this.session.several) this.session.act({ type: 'hold', on: false })
  }

  /** A text on the message line for 50 frames (a refusal, a building's name). */
  say (text: string | number, frames = 50): void {
    this.line.clear()
    this.line.say(typeof text === 'number' ? this.text.text(text) : text, frames)
    if (this.sounds) this.sounds.effect(17)
  }

  /** The message line's text now, a frame on. */
  step (): string {
    this.line.step()
    return this.line.text
  }

  /** The belt map opened for the player to click an asteroid, then `then(slot)`. */
  pick (prompt: number | string | null, then: (slot: number) => void): void {
    if (this.picker) this.picker.pick(prompt, then)
  }

  effect (n: number): void {
    if (this.sounds) this.sounds.effect(n)
  }

  speech (n: number): void {
    if (this.sounds) this.sounds.speech(n)
  }

  /** An effect kept going while this is called (an alarm). */
  keep (n: number): void {
    if (this.sounds) this.sounds.keep(n)
  }

  stopEffect (n: number): void {
    if (this.sounds) this.sounds.stop(n)
  }
}
