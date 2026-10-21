// The suits' spray and jet drawn over the station view: the spray's dots (colours 12-15, a black pixel under
// each) and the jet's dashes (colour 2 or 6), for every officer outside, seen from outside or from inside alike.

const COLOURS = ['#cc4422', '#cc8800', '#eeee00', '#eeeeee']

export class SprayView {
  /**
   * @param {IsometricProjection} projection The station's projection (world to map pixels)
   * @param {IsometricScene} view The station view (its camera and where it is drawn)
   */
  constructor (projection, view) {
    this.projection = projection
    this.view = view
  }

  /**
   * Draw the crew's sprays and jets; `area` is the view's rectangle ({ x, y, width, height } in the context's
   * coordinates), the drawing clipped to it.
   */
  draw (context, crew, area) {
    const outsides = crew.filter((o) => o.awake && o.outside.active).map((o) => o.outside)
    if (!outsides.length) return
    const cam = this.view.camera
    const y0 = this.view.y
    context.save()
    context.beginPath()
    context.rect(area.x, area.y, area.width, area.height)
    context.clip()
    const at = (p) => {
      const s = this.projection.toScreen(p.x, p.y, p.z)
      return [Math.round(s.x - cam.x + area.x), Math.round(s.y - cam.y + y0)]
    }
    for (const outside of outsides) {
      for (const p of outside.particles) {
        if (!p) continue
        const [x, y] = at(p)
        context.fillStyle = COLOURS[p.colour]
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
