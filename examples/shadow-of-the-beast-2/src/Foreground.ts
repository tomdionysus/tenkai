import type { IndexedSurface } from '../../../index.ts'
import type { Clip, MapData } from './types.ts'

/** The place's tiled foreground (the Amiga's playfield 1): 32 x 32 tiles laid out by the map, drawn over what is behind. */
export class Foreground {
  static readonly TILE = 32
  /** Tiles to a row of the tile sheet */
  static readonly SHEET_COLUMNS = 16

  declare tiles: IndexedSurface
  declare map: MapData

  constructor ({ tiles, map }: { tiles: IndexedSurface, map: MapData }) {
    this.tiles = tiles
    this.map = map
  }

  /** The width and height of the place in pixels. */
  get width (): number { return this.map.columns * Foreground.TILE }
  get height (): number { return this.map.rows * Foreground.TILE }

  /** The tile number at a map column and row (0, empty, outside the map). */
  tileAt (column: number, row: number): number {
    if (column < 0 || row < 0 || column >= this.map.columns || row >= this.map.rows) return 0
    return this.map.tiles[column * this.map.rows + row]
  }

  /** Draw what of the foreground the camera sees into the frame; tile 0 and colour 0 leave what is behind. */
  draw (frame: IndexedSurface, cameraX: number, cameraY: number, clip?: Clip): void {
    const T = Foreground.TILE
    const first = Math.floor(cameraX / T)
    const last = Math.floor((cameraX + frame.width - 1) / T)
    const top = Math.floor(cameraY / T)
    const bottom = Math.floor((cameraY + frame.height - 1) / T)
    for (let column = first; column <= last; column++) {
      for (let row = top; row <= bottom; row++) {
        const t = this.tileAt(column, row)
        if (!t) continue
        const sx = (t % Foreground.SHEET_COLUMNS) * T
        const sy = Math.floor(t / Foreground.SHEET_COLUMNS) * T
        frame.blit(this.tiles, { sx, sy, w: T, h: T, dx: column * T - cameraX, dy: row * T - cameraY, key: 0, clip })
      }
    }
  }
}
