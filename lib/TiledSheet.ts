import Sheet from './Sheet.ts'
import type { TileInfo, TileRef } from './Sheet.ts'
import { pictureOf } from './types.ts'
import type { PictureSource, Rectangle } from './types.ts'

/**
 * TiledSheet is a {@link Sheet} over all the tilesets of a map from the Tiled editor, for the {@link TiledScene} that
 * shows it. A {@link TiledMap} makes it.
 *
 * Its tile `[n, how]` is the map's tile number n (Tiled's "global tile id"; 0 is no tile), and how it is placed: the
 * sum of `TiledSheet.DIAGONAL`, `VERTICAL` and `HORIZONTAL`, its flips (Tiled turns a tile with them), and `HIDDEN`, for
 * a tile that is there but not drawn. A tile larger than the map's cells stands on the bottom left of its cell, as in
 * the editor.
 *
 * @extends Sheet
 */
class TiledSheet extends Sheet {
  /** Flipped about the diagonal from its top left, before the other flips. */
  static readonly DIAGONAL = 1
  static readonly VERTICAL = 2
  static readonly HORIZONTAL = 4
  /** Of a layer not shown: not drawn, but solid if it says so. */
  static readonly HIDDEN = 8

  declare tilesets: TilesetPictures[]

  /**
   * @param options
   * @param options.tileWidth The width of the map's cells
   * @param options.tileHeight The height of the map's cells
   * @param options.tilesets The tilesets, in order of `first`
   * @param options.tiles What the tiles are, keyed "n,0" (see {@link Sheet#info})
   */
  constructor (options: TiledSheetOptions) {
    super({ tileWidth: options.tileWidth, tileHeight: options.tileHeight, tiles: options.tiles })
    this.tilesets = options.tilesets
  }

  // The tileset a tile is of
  _tileset (tile: TileRef): TilesetPictures | undefined {
    return this.tilesets.findLast((t) => t.first <= tile[0])
  }

  /** The source rectangle of a tile in its picture: [x, y, width, height]. */
  source (tile: TileRef): [number, number, number, number] {
    const set = this._tileset(tile)
    if (!set) return [0, 0, 0, 0]
    const n = tile[0] - set.first
    const own = set.pictures?.[n]
    if (own) return [0, 0, own.width, own.height]
    const column = n % set.columns
    const row = Math.floor(n / set.columns)
    return [set.margin + column * (set.tileWidth + set.spacing), set.margin + row * (set.tileHeight + set.spacing), set.tileWidth, set.tileHeight]
  }

  bounds (tile: TileRef): Rectangle {
    const set = this._tileset(tile)
    if (!set) return [0, 0, 0, 0]
    const [, , w, h] = this.source(tile)
    const turned = tile[1] & TiledSheet.DIAGONAL
    const width = turned ? h : w
    const height = turned ? w : h
    const bottom = this.tileHeight + set.offsetY
    return [set.offsetX, bottom - height, set.offsetX + width, bottom]
  }

  get reach (): Rectangle {
    const out: Rectangle = [0, 0, this.tileWidth, this.tileHeight]
    for (const set of this.tilesets) {
      const numbers = set.pictures ? Object.keys(set.pictures).map(Number) : [0]
      for (const n of numbers) {
        for (const how of [0, TiledSheet.DIAGONAL]) {
          const [left, top, right, bottom] = this.bounds([set.first + n, how])
          out[0] = Math.min(out[0], left)
          out[1] = Math.min(out[1], top)
          out[2] = Math.max(out[2], right)
          out[3] = Math.max(out[3], bottom)
        }
      }
    }
    return out
  }

  draw (context: CanvasRenderingContext2D, tile: TileRef, x: number, y: number): void {
    const how = tile[1]
    const set = this._tileset(tile)
    if (!set || how & TiledSheet.HIDDEN) return
    const picture = pictureOf(set.pictures ? set.pictures[tile[0] - set.first]?.image : set.image)
    if (!picture) return
    const [sx, sy, w, h] = this.source(tile)
    const [left, top, right, bottom] = this.bounds(tile)
    if (!how) {
      context.drawImage(picture, sx, sy, w, h, x + left, y + top, w, h)
      return
    }
    // About the middle of where it goes: the diagonal flip swaps across and down, then the others mirror
    const across = how & TiledSheet.HORIZONTAL ? -1 : 1
    const down = how & TiledSheet.VERTICAL ? -1 : 1
    context.save()
    context.translate(x + (left + right) / 2, y + (top + bottom) / 2)
    if (how & TiledSheet.DIAGONAL) context.transform(0, down, across, 0, 0, 0)
    else context.transform(across, 0, 0, down, 0, 0)
    context.drawImage(picture, sx, sy, w, h, -w / 2, -h / 2, w, h)
    context.restore()
  }

  // A tile is what it is however it is placed
  info (tile: TileRef, overrides?: TileInfo | null): ReturnType<Sheet['info']> {
    return super.info([tile[0], 0], overrides)
  }
}

/** A tileset of a {@link TiledSheet}: one picture in a grid (`image`), or a picture for each tile (`pictures`). */
export interface TilesetPictures {
  name: string
  /** The map's number for its first tile */
  first: number
  tileWidth: number
  tileHeight: number
  columns: number
  margin: number
  spacing: number
  /** How far its tiles are drawn from their cells */
  offsetX: number
  offsetY: number
  image: PictureSource | null
  pictures: Record<number, { image: PictureSource, width: number, height: number }> | null
}

/** The options of a {@link TiledSheet}. */
export interface TiledSheetOptions {
  tileWidth: number
  tileHeight: number
  tilesets: TilesetPictures[]
  tiles?: Record<string, TileInfo>
}

export default TiledSheet
