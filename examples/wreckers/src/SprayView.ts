// The suits' spray and jet drawn over the station view: the spray's dots (colours 12-15, a black pixel under
// each) and the jet's dashes (colour 2 or 6), for every officer outside, seen from outside or from inside alike.

const COLOURS = ['#cc4422', '#cc8800', '#eeee00', '#eeeeee']

import type { IsometricProjection, IsometricScene } from '../../../index.ts'
import type { Officer } from '../common/Officer.ts'

/** A rectangle in a context's coordinates. */
export interface Area {
  x: number
  y: number
  width: number
  height: number
}

export class SprayView {
  declare projection: IsometricProjection
  declare view: IsometricScene

  /**
   * @param projection The station's projection (world to map pixels)
   * @param view The station view (its camera and where it is drawn)
   */
  constructor (projection: IsometricProjection, view: IsometricScene) {
    this.projection = projection
    this.view = view
  }

  /**
   * Draw the crew's sprays and jets; `area` is the view's rectangle ({ x, y, width, height } in the context's
   * coordinates), the drawing clipped to it.
   */
  draw (context: CanvasRenderingContext2D, crew: Officer[], area: Area): void {
    const outsides = crew.filter((o) => o.awake && o.outside.active).map((o) => o.outside)
    if (!outsides.length) return
    const cam = this.view.camera
    const y0 = this.view.y
    context.save()
    context.beginPath()
    context.rect(area.x, area.y, area.width, area.height)
    context.clip()
    const at = (p: { x: number, y: number, z: number }) => {
      const s = this.projection.toScreen(p.x, p.y, p.z)
      return [Math.round(s.x - cam.x + area.x), Math.round(s.y - cam.y + y0)]
    }
    for (const outside of outsides) {
      for (const p of outside.particles) {
        if (!p) continue
        const [x, y] = at(p)
        // (every drop has its colour)
        context.fillStyle = COLOURS[p.colour as number]
        context.fillRect(x, y, 1, 1)
        context.fillStyle = '#000000'
        context.fillRect(x, y + 1, 1, 1)
      }
      for (const j of outside.jet) {
        if (!j) continue
        const [x, y] = at(j)
        context.fillStyle = j.slot & 1 ? '#888888' : '#cccccc'
        context.fillRect(x, y, 2, 1)
      }
    }
    context.restore()
  }
}
