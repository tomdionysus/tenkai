/**
 * A Sheet is an image divided into a grid of equal tiles, with a description of how to use them. The same
 * class serves sprite sheets, whose tiles are animation frames, and tilesets, whose tiles build maps.
 *
 * A sheet can describe:
 * - where its grid is in the image (`offsetX`, `offsetY`, `spacing`), so several sheets can share one
 *   image laid out as separate grids; or, with `frames`, no grid at all: each tile a rectangle of a packed
 *   picture, drawn at its own offset from the anchor (tile `[n, 0]` is frame n);
 * - an `anchor`, the point in each tile that an Entity's position refers to, such as a character's feet;
 * - named animation `clips`, shared by every entity that uses the sheet;
 * - for tilesets, what each tile is (`tiles`): flat or upright, its elevation, whether it is solid;
 * - for tilesets, named `objects` made of several tiles, such as a chair, for editors to place whole.
 *
 * @example
const cat = new Sheet({
  image: game.getAsset('cat'),
  tileWidth: 64,
  tileHeight: 64,
  anchor: [32, 60],
  clips: {
    walkDown: { row: 0, columns: [0, 1, 2, 1], delay: 100, loop: true },
    sleep: { frames: [[0, 4], [1, 4], [2, 4, 400]], delay: 200 }
  }
})
 */
import { pictureOf } from './types.ts'
import type { Picture, PictureSource, Rectangle } from './types.ts'

class Sheet {
  declare image: PictureSource | null | undefined
  declare _tileWidth: number | undefined
  declare _tileHeight: number | undefined
  declare offsetX: number
  declare offsetY: number
  declare spacing: number
  declare frames: PackedFrame[] | null
  declare anchor: [number, number]
  declare tiles: Record<string, TileInfo>
  declare objects: Record<string, unknown>
  declare clips: Record<string, Clip>

  /**
   * @param options
   * @param options.image The image, or an Asset holding it
   * @param options.tileWidth Width of a tile (optional, default the whole image)
   * @param options.tileHeight Height of a tile (optional, default the whole image)
   * @param options.offsetX Pixel position of the first tile (optional, default 0)
   * @param options.offsetY (optional, default 0)
   * @param options.spacing Pixels between neighbouring tiles (optional, default 0)
   * @param options.anchor [x, y] within a tile that positions refer to (optional, default [0, 0])
   * @param options.clips Named animation clips (optional, see {@link Sheet#clip})
   * @param options.tiles Tile descriptions keyed "column,row" (optional, see {@link Sheet#info})
   * @param options.objects Named groups of tiles (optional)
   * @param options.frames Packed frames instead of a grid: each `[x, y, width, height, offsetX, offsetY]`,
   *   the rectangle in the image and where its top left goes from the tile's origin (optional)
   */
  constructor (options: SheetOptions = {}) {
    this.image = options.image
    this._tileWidth = options.tileWidth
    this._tileHeight = options.tileHeight
    this.offsetX = options.offsetX || 0
    this.offsetY = options.offsetY || 0
    this.spacing = options.spacing || 0
    this.frames = options.frames || null
    this.anchor = options.anchor || [0, 0]
    this.tiles = options.tiles || {}
    this.objects = options.objects || {}
    this.clips = {}
    for (const [name, def] of Object.entries(options.clips || {})) this.addClip(name, def)
  }

  /** The picture drawn from (resolving an Asset). */
  get element (): Picture | null {
    return pictureOf(this.image)
  }

  get tileWidth (): number { return this._tileWidth || (this.frames ? Math.max(0, ...this.frames.map((f) => f[2])) : this.element ? this.element.width : 0) }
  get tileHeight (): number { return this._tileHeight || (this.frames ? Math.max(0, ...this.frames.map((f) => f[3])) : this.element ? this.element.height : 0) }

  /**
   * Define a named clip. A clip is a list of frames, each a tile `[column, row]`, optionally with its own
   * delay: `[column, row, delay]`. It can be given as:
   * - `{ frames: [[0, 1], [1, 1, 200]] }`
   * - `{ row: 1, columns: [0, 1, 2, 1] }`: those columns of one row
   * - `{ row: 1, count: 6 }`: the first `count` columns of one row
   *
   * with `delay` (milliseconds per frame, default 100) and `loop` (default false).
   * @returns The clip
   */
  addClip (name: string, def: ClipDef): Clip {
    var frames = def.frames
    if (!frames) {
      var columns = def.columns || Array.from({ length: def.count || 1 }, (_, i) => i)
      frames = columns.map((c): ClipFrame => [c, def.row || 0])
    }
    var clip: Clip = { name, frames, delay: def.delay == null ? 100 : def.delay, loop: !!def.loop }
    this.clips[name] = clip
    return clip
  }

  /** A clip by name, or the clip itself if one is given. */
  clip (nameOrClip: string | Clip): Clip | undefined {
    return typeof nameOrClip === 'string' ? this.clips[nameOrClip] : nameOrClip
  }

  /**
   * The source rectangle of a tile in the image.
   * @returns [x, y, width, height]
   */
  source (tile: TileRef): [number, number, number, number] {
    if (this.frames) {
      const f = this.frames[tile[0]]
      return [f[0], f[1], f[2], f[3]]
    }
    var w = this.tileWidth
    var h = this.tileHeight
    return [this.offsetX + tile[0] * (w + this.spacing), this.offsetY + tile[1] * (h + this.spacing), w, h]
  }

  /** The number of columns and rows in the image (the frames and 1, for packed frames). */
  get columns (): number { return this.frames ? this.frames.length : Math.floor(((this.element?.width ?? 0) - this.offsetX + this.spacing) / (this.tileWidth + this.spacing)) }
  get rows (): number { return this.frames ? 1 : Math.floor(((this.element?.height ?? 0) - this.offsetY + this.spacing) / (this.tileHeight + this.spacing)) }

  /**
   * How far the sheet's tiles are drawn from their top-left, as [left, top, right, bottom]: a tile's own size, or
   * more where packed frames go outside it (a tall tree on a small cell). What is farther than this out of view need
   * not be drawn.
   */
  get reach (): Rectangle {
    const out: Rectangle = [0, 0, this.tileWidth, this.tileHeight]
    for (const [, , w, h, x = 0, y = 0] of this.frames || []) {
      out[0] = Math.min(out[0], x)
      out[1] = Math.min(out[1], y)
      out[2] = Math.max(out[2], x + w)
      out[3] = Math.max(out[3], y + h)
    }
    return out
  }

  /**
   * Where a tile is drawn from its top-left, as [left, top, right, bottom]: its own size, or where a packed frame goes.
   * @param tile [column, row]
   */
  bounds (tile: TileRef): Rectangle {
    const [, , w, h, x = 0, y = 0] = this.frames ? this.frames[tile[0]] : [0, 0, this.tileWidth, this.tileHeight]
    return [x, y, x + w, y + h]
  }

  /**
   * Draw a tile with its top-left at (x, y) (a packed frame at its offset from there).
   */
  draw (context: CanvasRenderingContext2D, tile: TileRef, x: number, y: number): void {
    const element = this.element
    if (!element) return
    if (this.frames) {
      var f = this.frames[tile[0]]
      context.drawImage(element, f[0], f[1], f[2], f[3], x + (f[4] || 0), y + (f[5] || 0), f[2], f[3])
      return
    }
    var [sx, sy, w, h] = this.source(tile)
    context.drawImage(element, sx, sy, w, h, x, y, w, h)
  }

  /**
   * What a tile is, with defaults filled in:
   * - `flat` (default true): lies on the ground, like floor or a rug, and is drawn under everything upright
   * - `elevation` (default 0): height in pixels; things at the same depth are drawn lowest first
   * - `stand` (default 0): rows below this tile that its object stands on; a chair back drawn one row above
   *   its seat has `stand: 1`. Negative is above: the lower half of a bookcase against the back wall stands
   *   at the wall with `stand: -1`.
   * - `solid` (default false): blocks movement
   *
   * A description that gives `stand` or `elevation` but not `flat` is upright. Any other properties in a
   * description, such as `surface: 24` for something to stand on, are passed through for the game to use.
   * @param tile [column, row]
   * @param overrides Values that replace the sheet's for one placement (optional)
   */
  info (tile: TileRef, overrides?: TileInfo | null): TileInfo & { flat: boolean, elevation: number, stand: number, solid: boolean } {
    var d: TileInfo = Object.assign({}, this.tiles[tile[0] + ',' + tile[1]], overrides)
    var flat = d.flat != null ? !!d.flat : (d.stand == null && d.elevation == null)
    return Object.assign(d, { flat, elevation: d.elevation || 0, stand: d.stand || 0, solid: !!d.solid })
  }
}

/** A tile as `[column, row]`, with anything after (a clip frame's delay, a placement's overrides) ignored. */
export type TileRef = readonly [number, number, ...unknown[]]

/** A frame of a clip: the tile `[column, row]`, with its own delay in milliseconds as a third number. */
export type ClipFrame = [number, number] | [number, number, number | null | undefined]

/** A packed frame: `[x, y, width, height, offsetX, offsetY]` in the image, the offsets optional. */
export type PackedFrame = [number, number, number, number, number?, number?]

/** A named animation of a sheet's tiles. */
export interface Clip {
  name: string
  frames: ClipFrame[]
  /** Milliseconds a frame, unless the frame gives its own */
  delay: number
  loop: boolean
}

/** How a clip is given to {@link Sheet#addClip}. */
export interface ClipDef {
  frames?: ClipFrame[]
  row?: number
  columns?: number[]
  count?: number
  delay?: number | null
  loop?: boolean
}

/** What a tile is (see {@link Sheet#info}); any other property is the game's own. */
export interface TileInfo {
  flat?: boolean
  elevation?: number
  stand?: number
  solid?: boolean
  [property: string]: unknown
}

/** The options of a {@link Sheet}. */
export interface SheetOptions {
  image?: PictureSource | null
  tileWidth?: number
  tileHeight?: number
  offsetX?: number
  offsetY?: number
  spacing?: number
  anchor?: [number, number]
  clips?: Record<string, ClipDef>
  tiles?: Record<string, TileInfo>
  objects?: Record<string, unknown>
  frames?: PackedFrame[]
}

export default Sheet
