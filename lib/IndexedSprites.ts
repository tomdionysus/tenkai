import IndexedSurface from './IndexedSurface.ts'
import Sheet from './Sheet.ts'
import type IndexedSheet from './IndexedSheet.ts'
import type Palette from './Palette.ts'
import type { ColourMap, CreateCanvas } from './IndexedSurface.ts'

/**
 * The pictures of an {@link IndexedSheet} as {@link Sheet}s for {@link Entity}s: each picture through a palette and
 * a colour table (a house's colours, a blink's white), mirrored or not, made into a canvas the first time it is asked
 * for and kept. Palette games draw one picture in many colourings; this is how a canvas-drawn scene shows them
 * without recolouring every frame. Pictures made some other way (several tiles of a building put together) are made
 * once and kept the same way (`make`).
 *
 * A colour table is kept by identity: build each once (`IndexedSurface.table`) and pass the same array again.
 *
 * @example
const sprites = new IndexedSprites({ sheet: unitPictures, palette, anchor: 'centre' })
const blue = IndexedSurface.table([1, 2, 3], [5, 6, 7], 32)
tank.sheet = sprites.get(111, { map: blue, flip: true })
 */
class IndexedSprites {
  declare sheet: IndexedSheet
  declare palette: Palette
  declare anchor: SpriteAnchor
  declare createCanvas: CreateCanvas | undefined
  declare cache: Map<string, Sheet | null>
  declare _tables: WeakMap<ColourMap, number>
  declare _nextTable: number

  /**
   * @param options
   * @property sheet The pictures
   * @property palette The palette they are shown through
   * @property anchor `'centre'`, `'topleft'` (the default), or `(width, height) => [x, y]`
   * @property createCanvas `createCanvas(width, height)` (default a DOM canvas)
   */
  constructor (options: IndexedSpritesOptions) {
    this.sheet = options.sheet
    this.palette = options.palette
    this.anchor = options.anchor || 'topleft'
    this.createCanvas = options.createCanvas
    this.cache = new Map()
    this._tables = new WeakMap()
    this._nextTable = 1
  }

  /** How many canvases are kept. */
  get size (): number {
    return this.cache.size
  }

  /**
   * Picture `n` as a one-picture Sheet, through a colour table, mirrored either way or not; null if there is no such
   * picture.
   * @param n
   * @param options
   * @param options.map A colour table (optional)
   * @param options.flip Mirrored left to right (optional)
   * @param options.upsideDown Mirrored top to bottom (optional)
   */
  get (n: number, options: SpriteOptions = {}): Sheet | null {
    var key = (options.flip ? 'f' : 'p') + (options.upsideDown ? 'u' : '') + n + ':' + this._tableKey(options.map)
    return this._kept(key, () => {
      var pic = this.sheet.get(n)
      if (!pic) return null
      var s = new IndexedSurface({ width: pic.width, height: pic.height, transparent: true })
      s.blit(pic, { map: options.map, flip: !!options.flip })
      if (options.upsideDown) s.flipVertical()
      return s
    })
  }

  /**
   * A picture made once by `paint` into a transparent surface of its size, kept under `key`.
   * @param key
   * @param width
   * @param height
   * @param paint `(surface, sheet) => {}`
   */
  make (key: string, width: number, height: number, paint: (surface: IndexedSurface, sheet: IndexedSheet) => void): Sheet | null {
    return this._kept('m' + key, () => {
      var s = new IndexedSurface({ width, height, transparent: true })
      paint(s, this.sheet)
      return s
    })
  }

  /** Forget every canvas (after the palette changes). */
  clear (): void {
    this.cache.clear()
  }

  _kept (key: string, surface: () => IndexedSurface | null | undefined): Sheet | null {
    if (!this.cache.has(key)) {
      var s = surface()
      this.cache.set(key, s ? this._toSheet(s) : null)
    }
    return this.cache.get(key) as Sheet | null
  }

  _toSheet (s: IndexedSurface): Sheet {
    var anchor: [number, number] = typeof this.anchor === 'function' ? this.anchor(s.width, s.height)
      : this.anchor === 'centre' ? [s.width >> 1, s.height >> 1] : [0, 0]
    return new Sheet({ image: s.toCanvas(this.palette, { createCanvas: this.createCanvas }), anchor })
  }

  _tableKey (table: ColourMap | null | undefined): number {
    if (!table) return 0
    if (!this._tables.has(table)) this._tables.set(table, this._nextTable++)
    return this._tables.get(table) as number
  }
}

/** Where a sprite's anchor is: its centre, its top left, or a point worked out from its size. */
export type SpriteAnchor = 'centre' | 'topleft' | ((width: number, height: number) => [number, number])

/** The options of {@link IndexedSprites}. */
export interface IndexedSpritesOptions {
  sheet: IndexedSheet
  palette: Palette
  anchor?: SpriteAnchor
  createCanvas?: CreateCanvas
}

/** How {@link IndexedSprites#get} shows a picture. */
export interface SpriteOptions {
  map?: ColourMap | null
  flip?: boolean
  upsideDown?: boolean
}

export default IndexedSprites
