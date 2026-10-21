// The stars behind the station: 128 points moving at a quarter of the scroll, seen only where the map is black
// (colour 0); odd ones colour 14, even ones colour 2.

import { Scene } from '../../../index.ts'
import type { IsometricScene, TilePlacement } from '../../../index.ts'
import type { PictureElement } from './Pictures.ts'

/** The parts of a {@link StarField}. */
export interface StarFieldParts {
  view: IsometricScene
  tiles: PictureElement
  layer: TilePlacement[][]
  stars: number[][]
  document: Document
}

export class StarField {
  declare view: IsometricScene
  declare layer: TilePlacement[][]
  declare stars: number[][]
  declare pixels: Uint8ClampedArray
  declare sheetWidth: number

  /**
   * @param parts
   * @param parts.view
   * @param parts.tiles The tiles picture (read for its black)
   * @param parts.layer The map as [column, row] tiles, by row (StationGround.layer)
   * @param parts.stars The stars' [x, y] in the view
   * @param parts.document For the scratch canvas the tiles are read through
   */
  constructor ({ view, tiles, layer, stars, document }: StarFieldParts) {
    this.view = view
    this.layer = layer
    this.stars = stars
    const canvas = document.createElement('canvas')
    canvas.width = tiles.width
    canvas.height = tiles.height
    const tc = canvas.getContext('2d')!
    tc.drawImage(tiles, 0, 0)
    this.pixels = tc.getImageData(0, 0, canvas.width, canvas.height).data
    this.sheetWidth = canvas.width
    view.addScene('stars', new Scene({ background: (context) => this.draw(context) }))
  }

  /** Whether the map is black at a map pixel. */
  black (x: number, y: number): boolean {
    const row = this.layer[Math.floor(y / 16)]
    const t = row && row[Math.floor(x / 32)]
    if (!t) return true
    const px = t[0] * 32 + (x & 31)
    const py = t[1] * 16 + (y & 15)
    const o = (py * this.sheetWidth + px) * 4
    return !this.pixels[o] && !this.pixels[o + 1] && !this.pixels[o + 2]
  }

  draw (context: CanvasRenderingContext2D): void {
    const cam = this.view.camera
    this.stars.forEach(([x, y], i) => {
      const vx = Math.round(x - cam.x / 4)
      const vy = Math.round(y - cam.y / 4)
      if (vx < 0 || vx >= 256 || vy < 0 || vy >= 127) return
      const mx = Math.round(cam.x) + vx
      const my = Math.round(cam.y) + vy
      if (!this.black(mx, my)) return
      context.fillStyle = i & 1 ? '#eeee00' : '#cccccc'
      context.fillRect(mx, my, 1, 1)
    })
  }
}
