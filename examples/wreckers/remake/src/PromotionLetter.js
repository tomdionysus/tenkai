// The promotion letter (the original's mode 10, notes/terminals.md), as one of the overlays over the live game.
//
// When a promotion is waiting for an officer, his eighth push on a console shows the letter instead of a data
// terminal: the fanfare, and the letter (portrait, texts, seal, badge) in its own framed box over the station,
// which goes on (the original faded the screen to black and suspended the game; in the multiplayer remake it is
// an overlay like the consoles). Fire, the left button, Space or Q leave it.

const NAMES = 48
const RANKS = 51

export class PromotionLetter {
  /**
   * @param {object} images { sheet (data/terminals.png) }
   * @param {object} data data/terminals.json
   * @param {object} fonts { large, small } (BitmapFont)
   * @param {object} messages data/messages.json (text, words)
   * @param {object} callbacks what the game does at each point:
   *   tune(n)        start tune n unless it is the current one (1, the fanfare, at the start)
   *   back()         the letter left: the game's sounds back
   */
  constructor (images, data, fonts, messages, document, callbacks = {}) {
    this.document = document
    this.images = images
    this.data = data
    this.fonts = fonts
    this.words = messages.words
    this.texts = messages.text
    this.callbacks = callbacks
    this.canvas = this.document.createElement('canvas')
    this.canvas.width = 320
    this.canvas.height = 200
    this.context = this.canvas.getContext('2d', { willReadFrequently: true })
    this.done = true
    this.bounds = null
  }

  /** 'waiting' while it shows, 'done' after (for the test pages). */
  get name () { return this.done ? 'done' : 'waiting' }

  /** Whether it shows. */
  get showing () { return !this.done }

  // A callback, if the game gave it
  call (name, ...args) {
    if (this.callbacks[name]) this.callbacks[name](...args)
  }

  /** The letter for officer k, now at `rank` (1-7): drawn, the fanfare (tune 1) begun. */
  start (officer, rank) {
    this.officer = officer
    this.rank = rank
    this.done = false
    this.paint()
    this.call('tune', 1)
  }

  // The letter: the portrait, the texts with the name and rank patched in (the name token into text 102, the
  // rank token into text 103), the seal, the badge; and the box round them
  paint () {
    const g = this.context
    const l = this.data.letter
    const sheet = this.images.sheet
    const where = this.data.sheet
    const pal = this.data.letterPalette
    g.fillStyle = pal[0]
    g.fillRect(0, 0, 320, 200)
    const p = where.portraits[this.officer]
    g.drawImage(sheet, p.x, p.y, p.width, p.height, l.portrait.x, l.portrait.y, p.width, p.height)
    const text = (n) => (this.texts[n] || '').replace(/\{(\d+)\}/g, (m, w) => {
      if (n === 102 && Number(w) === RANKS) return this.words[NAMES + this.officer]
      if (n === 103 && Number(w) === RANKS) return this.words[RANKS + this.rank]
      return this.words[w] || ''
    })
    for (const e of l.layout) this.fonts.large.draw(g, text(e.text), e.x, e.y, { colour: pal[e.colour] })
    this.fonts.small.draw(g, text(l.small.text), l.small.x, l.small.y, { colour: pal[l.small.colour] })
    const s = where.seal
    g.drawImage(sheet, s.x, s.y, s.width, s.height, l.seal.x, l.seal.y, s.width, s.height)
    // The badge: the wings, and between them the emblem of the rank (its digit rank + 1)
    const parts = [[where.wings[0], l.badge.wings[0]], [where.emblems[this.rank], l.badge.emblem], [where.wings[1], l.badge.wings[1]]]
    for (const [b, x] of parts) g.drawImage(sheet, b.x, b.y, b.width, b.height, x, l.badge.y, b.width, b.height)
    this.bounds = PromotionLetter.bounds(g.getImageData(0, 0, 320, 200).data, 320, 200, 3)
  }

  /**
   * The rectangle round what is not black in RGBA pixels, `margin` wider on each side (within the picture): the
   * part of the letter shown over the game, and framed.
   */
  static bounds (d, width, height, margin = 0) {
    let x0 = width
    let y0 = height
    let x1 = -1
    let y1 = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4
        if (d[i] + d[i + 1] + d[i + 2] === 0) continue
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
    if (x1 < 0) return { x: 0, y: 0, width, height }
    x0 = Math.max(0, x0 - margin)
    y0 = Math.max(0, y0 - margin)
    x1 = Math.min(width - 1, x1 + margin)
    y1 = Math.min(height - 1, y1 + margin)
    return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
  }

  /** Fire, the left mouse button, Space or Q ('fire', 'click', 'space', 'q'): the letter is left. */
  input (what) {
    if (!this.done && (what === 'fire' || what === 'click' || what === 'space' || what === 'q')) this.end()
  }

  /** Taken away (left, or the officer killed while it shows): back to the game. */
  end () {
    if (this.done) return
    this.done = true
    this.call('back')
  }

  /** Nothing runs on its own (kept for the test pages). */
  update () {}

  /** The letter's box over the live game. `context` is the game's, transformed to the 320 x 200 screen. */
  draw (context) {
    if (this.done) return
    const b = this.bounds
    context.drawImage(this.canvas, b.x, b.y, b.width, b.height, b.x, b.y, b.width, b.height)
  }
}
