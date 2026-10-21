import { Palette } from '../../../index.js'

// What every screen and window of the page shares: the engine, the session with the server, the pictures, frames
// and fonts, the screens' layouts and the texts, the sounds; the holding of the belt's time while anything is open
// over the asteroid view (the original's rule for one player: the server ignores it when several play); the message
// line; and the belt map's picking of an asteroid for a window that asks for one.

export class Gui {
  /**
   * @param {object} options
   * @param {GameEngine} options.engine
   * @param {Session} options.session
   * @param {object} options.assets The AssetLoader's
   * @param {WindowArt} options.art
   * @param {TextPainter} options.text
   * @param {SoundPlayer} options.sounds (optional)
   */
  constructor ({ engine, session, assets, art, text, sounds = null, page = null }) {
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
    /** The message line's text and how many frames it still shows. */
    this.line = { text: '', frames: 0 }
    /** Set by the page: the belt map, for picking an asteroid. */
    this.picker = null
    /** Set by the page: opens a window by name, or by a building's kind. */
    this.windows = null
  }

  static windowPalette (palettes) {
    const p = new Palette({ size: 48 })
    p.load(palettes.game.colors, 0, 31)
    p.load(palettes.window.colors, 0, 15, 32)
    return p
  }

  /** A random fraction, 0 up to 1: the page's (Math.random where the page is a check's stand-in). */
  fraction () {
    return this.page && this.page.fraction ? this.page.fraction() : Math.random()
  }

  /** A window or screen opened over the view: the belt's time held while any is (one player; never when several). */
  hold () {
    this.holding++
    if (this.holding === 1 && !this.session.several) this.session.act({ type: 'hold', on: true })
  }

  release () {
    this.holding = Math.max(0, this.holding - 1)
    if (this.holding === 0 && !this.session.several) this.session.act({ type: 'hold', on: false })
  }

  /** A text on the message line for 50 frames (a refusal, a building's name). */
  say (text, frames = 50) {
    this.line = { text: typeof text === 'number' ? this.text.text(text) : text, frames }
    if (this.sounds) this.sounds.effect(17)
  }

  /** The message line's text now, a frame on. */
  step () {
    if (this.line.frames > 0) this.line.frames--
    return this.line.frames > 0 ? this.line.text : ''
  }

  /** The belt map opened for the player to click an asteroid, then `then(slot)`. */
  pick (prompt, then) {
    if (this.picker) this.picker.pick(prompt, then)
  }

  effect (n) {
    if (this.sounds) this.sounds.effect(n)
  }

  speech (n) {
    if (this.sounds) this.sounds.speech(n)
  }

  /** An effect kept going while this is called (an alarm). */
  keep (n) {
    if (this.sounds) this.sounds.keep(n)
  }

  stopEffect (n) {
    if (this.sounds) this.sounds.stop(n)
  }
}
