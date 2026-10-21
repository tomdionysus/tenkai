import type { Picture, PictureSource, Rect } from './types.ts'

/** The options of a {@link BitmapFont}. */
export interface BitmapFontOptions {
  image?: PictureSource | null
  cellWidth: number
  cellHeight: number
  columns?: number
  originX?: number
  originY?: number
  pitchX?: number
  pitchY?: number
  characters?: string | Record<string, number>
  widths?: number[] | Record<string, number> | null
  spacing?: number
  lineHeight?: number
  lineBreak?: string | null
  upperCase?: boolean
  ink?: string
}

/** The options of {@link BitmapFont.fromBits}: the constructor's, without `image`, and the glyphs' bits. */
export interface BitmapFontBitsOptions extends Omit<BitmapFontOptions, 'image'> {
  /** Each cell's rows (a missing glyph is an empty cell) */
  bits: (number[] | null | undefined)[]
  /** `createCanvas(width, height)` (optional, default a DOM canvas) */
  createCanvas?: (width: number, height: number) => HTMLCanvasElement
}

/** The options of {@link BitmapFont.readBits}. */
export interface ReadBitsOptions {
  /** Cells a row (default the image's width / cellWidth) */
  columns?: number
  /** `createCanvas(width, height)` (default a DOM canvas) */
  createCanvas?: (width: number, height: number) => HTMLCanvasElement
}

/** How {@link BitmapFont#draw} draws text. */
export interface BitmapFontDrawOptions {
  /** Recolour the glyphs' ink (optional) */
  colour?: string
  /** Wrap to this width (optional) */
  maxWidth?: number
  /** 'left', 'center' or 'right' of x (optional, default 'left') */
  align?: 'left' | 'center' | 'right'
  /** `{ x, y, width, height }`: draw only inside this window (optional) */
  clip?: Rect
}

/** The size of text in pixels, and its number of lines. */
export interface TextSize {
  width: number
  height: number
  lines: number
}

/**
 * A BitmapFont draws text from a sheet of glyphs: an image divided into equal cells, as old games stored their
 * fonts. It maps characters to cells, can recolour the glyphs (once per colour, cached), breaks lines at a
 * line-break character or by width, measures text, and can draw into a clipped window, as a status line or a
 * ticker does.
 *
 * Glyphs are fixed-width by default; give `widths` for a proportional font. Characters without a glyph take
 * an empty cell's width (space usually has no glyph). A font that is a region of a larger picture, or whose
 * cells sit on a wider pitch than their glyphs, says so with `originX`, `originY`, `pitchX` and `pitchY`.
 *
 * @example
const font = new BitmapFont({
  image: game.getAsset('font'),
  cellWidth: 8,
  cellHeight: 8,
  characters: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ .',
  upperCase: true,
  lineBreak: '#'
})
font.draw(context, 'WARNING#PLASMODIAN WAVE', 40, 32, { colour: '#cc0000' })
 */
class BitmapFont {
  declare image: PictureSource | null | undefined
  declare cellWidth: number
  declare cellHeight: number
  declare _columns: number | undefined
  declare originX: number
  declare originY: number
  declare pitchX: number
  declare pitchY: number
  declare spacing: number
  declare lineHeight: number
  declare lineBreak: string | null
  declare upperCase: boolean
  declare ink: string
  declare glyphs: Record<string, number>
  declare widths: number[] | Record<string, number> | null
  declare _tinted: Record<string, HTMLCanvasElement>

  /**
   * @param options
   * @param options.image The glyph sheet, or an Asset holding it
   * @param options.cellWidth Width of a glyph cell
   * @param options.cellHeight Height of a glyph cell
   * @param options.columns Cells to a row of the sheet (optional, default the image's width / pitchX)
   * @param options.originX Where the cells start on the sheet, for a font that is a region of a larger
   *   picture (optional, default 0)
   * @param options.originY
   * @param options.pitchX The distance from one cell to the next on the sheet, for cells with a gap
   *   between them (optional, default cellWidth)
   * @param options.pitchY Likewise down the sheet (optional, default cellHeight)
   * @param options.characters The character of each cell in order, as a string, or an object
   *   mapping characters to cell numbers
   * @param options.widths Advance of each cell (array) or character (object), for proportional
   *   fonts (optional, default cellWidth for all)
   * @param options.spacing Extra pixels between characters (optional, default 0)
   * @param options.lineHeight Pixels from one line to the next (optional, default cellHeight + 2)
   * @param options.lineBreak A character that also breaks lines, besides '\n' (optional)
   * @param options.upperCase Draw lower case as upper case (optional, default false)
   * @param options.ink The colour of the glyphs' pixels that `colour` replaces (optional, default
   *   '#ffffff'); other pixels, such as a black outline, keep theirs
   */
  constructor (options: BitmapFontOptions = {} as BitmapFontOptions) {
    this.image = options.image
    this.cellWidth = options.cellWidth
    this.cellHeight = options.cellHeight
    this._columns = options.columns
    this.originX = options.originX || 0
    this.originY = options.originY || 0
    this.pitchX = options.pitchX || this.cellWidth
    this.pitchY = options.pitchY || this.cellHeight
    this.spacing = options.spacing || 0
    this.lineHeight = options.lineHeight || this.cellHeight + 2
    this.lineBreak = options.lineBreak || null
    this.upperCase = !!options.upperCase
    this.ink = options.ink || '#ffffff'
    this.glyphs = {}
    if (typeof options.characters === 'string') {
      Array.from(options.characters).forEach((c, i) => { if (!(c in this.glyphs)) this.glyphs[c] = i })
    } else Object.assign(this.glyphs, options.characters || {})
    this.widths = options.widths || null
    this._tinted = {}
  }

  /** The image element (resolving an Asset). */
  get element (): Picture | null | undefined {
    return this.image && 'element' in this.image && this.image.element ? this.image.element : (this.image as Picture | null | undefined)
  }

  get columns (): number {
    return this._columns || Math.max(1, Math.floor(((this.element ? this.element.width : this.pitchX) - this.originX) / this.pitchX))
  }

  /** The cell of a character, or undefined if the font has none. */
  glyph (c: string): number | undefined {
    if (this.upperCase) c = c.toUpperCase()
    return this.glyphs[c]
  }

  /** How far a character moves the pen. */
  advance (c: string): number {
    var w = this.cellWidth
    if (this.widths) {
      var g = this.glyph(c)
      if (Array.isArray(this.widths)) w = g !== undefined && this.widths[g] !== undefined ? this.widths[g] : w
      else if (this.widths[c] !== undefined) w = this.widths[c]
    }
    return w + this.spacing
  }

  /** The text split at line breaks. */
  lines (text: string): string[] {
    var s = String(text)
    if (this.lineBreak) s = s.split(this.lineBreak).join('\n')
    return s.split('\n')
  }

  /**
   * The text's size in pixels.
   * @param text
   * @returns `{ width, height, lines }`
   */
  measure (text: string): TextSize {
    var lines = this.lines(text)
    var width = 0
    for (var line of lines) width = Math.max(width, this.lineWidth(line))
    return { width, height: (lines.length - 1) * this.lineHeight + this.cellHeight, lines: lines.length }
  }

  lineWidth (line: string): number {
    var w = 0
    for (var c of Array.from(line)) w += this.advance(c)
    return w ? w - this.spacing : 0
  }

  /**
   * Break text into lines no wider than `width` pixels, at spaces where it can (a word too long for a line is
   * broken anywhere). Existing line breaks are kept.
   */
  wrap (text: string, width: number): string[] {
    var out: string[] = []
    for (var para of this.lines(text)) {
      var line = ''
      for (var word of para.split(' ')) {
        var next = line ? line + ' ' + word : word
        if (!line || this.lineWidth(next) <= width) {
          line = next
          continue
        }
        out.push(line)
        line = word
      }
      while (this.lineWidth(line) > width && line.length > 1) {
        var n = line.length
        while (n > 1 && this.lineWidth(line.slice(0, n)) > width) n--
        out.push(line.slice(0, n))
        line = line.slice(n)
      }
      out.push(line)
    }
    return out
  }

  /**
   * Draw text with its top left at (x, y).
   * @param context
   * @param text
   * @param x
   * @param y
   * @param options
   * @param options.colour Recolour the glyphs' ink (optional)
   * @param options.maxWidth Wrap to this width (optional)
   * @param options.align 'left', 'center' or 'right' of x (optional, default 'left')
   * @param options.clip `{ x, y, width, height }`: draw only inside this window (optional)
   * @returns The size drawn, as from {@link BitmapFont#measure}
   */
  draw (context: CanvasRenderingContext2D, text: string, x: number, y: number, options: BitmapFontDrawOptions = {}): TextSize {
    var lines = options.maxWidth ? this.wrap(text, options.maxWidth) : this.lines(text)
    var image = options.colour ? this.tinted(options.colour) : this.element
    if (options.clip) {
      context.save()
      context.beginPath()
      context.rect(options.clip.x, options.clip.y, options.clip.width, options.clip.height)
      context.clip()
    }
    var columns = this.columns
    var width = 0
    lines.forEach((line, i) => {
      var lw = this.lineWidth(line)
      width = Math.max(width, lw)
      var cx = options.align === 'center' ? x - Math.floor(lw / 2) : options.align === 'right' ? x - lw : x
      var cy = y + i * this.lineHeight
      for (var c of Array.from(line)) {
        var g = this.glyph(c)
        if (g !== undefined && image) {
          context.drawImage(image, this.originX + (g % columns) * this.pitchX, this.originY + Math.floor(g / columns) * this.pitchY,
            this.cellWidth, this.cellHeight, cx, cy, this.cellWidth, this.cellHeight)
        }
        cx += this.advance(c)
      }
    })
    if (options.clip) context.restore()
    return { width, height: (lines.length - 1) * this.lineHeight + this.cellHeight, lines: lines.length }
  }

  /**
   * The sheet with its ink pixels recoloured, made once per colour. Where no canvas is available the sheet is
   * used as it is.
   */
  tinted (colour: string): Picture | null | undefined {
    if (this._tinted[colour]) return this._tinted[colour]
    var image = this.element
    var canvas = typeof document !== 'undefined' && document.createElement ? document.createElement('canvas') : null
    var context = canvas && canvas.getContext ? canvas.getContext('2d') : null
    if (!image || !canvas || !context) return image
    canvas.width = image.width
    canvas.height = image.height
    context.drawImage(image, 0, 0)
    var data = context.getImageData(0, 0, canvas.width, canvas.height)
    var from = BitmapFont.rgb(this.ink)
    var to = BitmapFont.rgb(colour)
    var d = data.data
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] && d[i] === from[0] && d[i + 1] === from[1] && d[i + 2] === from[2]) {
        d[i] = to[0]
        d[i + 1] = to[1]
        d[i + 2] = to[2]
      }
    }
    context.putImageData(data, 0, 0)
    this._tinted[colour] = canvas
    return canvas
  }

  /**
   * A font from glyphs given as rows of bits rather than a picture (as fonts are stored in many old games' code):
   * each glyph is a list of numbers, one a row, whose set bits, highest first, are its ink. The glyphs are drawn
   * white on a sheet of `columns` cells to a row, so `colour` recolours them as any font's.
   * @param options As the constructor's, without `image`, and:
   * @param options.bits Each cell's rows (a missing glyph is an empty cell)
   * @param options.createCanvas `createCanvas(width, height)` (optional, default a DOM canvas)
   */
  static fromBits (options: BitmapFontBitsOptions): BitmapFont {
    var columns = options.columns || 16
    var w = options.cellWidth
    var h = options.cellHeight
    var bits = options.bits
    var create = options.createCanvas || function (width: number, height: number): HTMLCanvasElement {
      var c = document.createElement('canvas')
      c.width = width
      c.height = height
      return c
    }
    var canvas = create(columns * w, Math.max(1, Math.ceil(bits.length / columns)) * h)
    var context = canvas.getContext('2d')!
    context.fillStyle = '#ffffff'
    bits.forEach(function (rows, g) {
      if (!rows) return
      var x0 = (g % columns) * w
      var y0 = Math.floor(g / columns) * h
      for (var r = 0; r < Math.min(h, rows.length); r++) {
        for (var b = 0; b < w; b++) if (rows[r] & (1 << (w - 1 - b))) context.fillRect(x0 + b, y0 + r, 1, 1)
      }
    })
    return new BitmapFont(Object.assign({}, options, { image: canvas, columns, ink: '#ffffff' }))
  }

  /**
   * A font sheet's glyphs as rows of bits (the inverse of `fromBits`): for each of `count` cells, `cellHeight`
   * numbers whose set bits, highest first, are its ink (alpha 128 or more), for drawing glyphs into an
   * {@link IndexedSurface} (`bits`).
   * @param image The sheet
   * @param cellWidth
   * @param cellHeight
   * @param count How many cells
   * @param options
   * @param options.columns Cells a row (default the image's width / cellWidth)
   * @param options.createCanvas `createCanvas(width, height)` (default a DOM canvas)
   */
  static readBits (image: HTMLImageElement | HTMLCanvasElement, cellWidth: number, cellHeight: number, count: number, options: ReadBitsOptions = {}): number[][] {
    var columns = options.columns || Math.floor(image.width / cellWidth)
    var canvas = options.createCanvas ? options.createCanvas(image.width, image.height) : document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    var context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    var d = context.getImageData(0, 0, image.width, image.height).data
    var glyphs: number[][] = []
    for (var g = 0; g < count; g++) {
      var rows: number[] = []
      for (var r = 0; r < cellHeight; r++) {
        var row = 0
        for (var k = 0; k < cellWidth; k++) {
          var x = (g % columns) * cellWidth + k
          var y = Math.floor(g / columns) * cellHeight + r
          if (d[(y * image.width + x) * 4 + 3] >= 128) row |= 1 << (cellWidth - 1 - k)
        }
        rows.push(row)
      }
      glyphs.push(rows)
    }
    return glyphs
  }

  /** '#rgb' or '#rrggbb' as [r, g, b]. */
  static rgb (colour: string): number[] {
    var h = colour.replace('#', '')
    if (h.length === 3) h = h.split('').map((c) => c + c).join('')
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
  }
}

export default BitmapFont
