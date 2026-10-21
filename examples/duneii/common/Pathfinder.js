// A route between two tiles for a unit, as a list of tiles to step through. For now an A* search over the eight
// directions (diagonals cost 3 to the straight steps' 2). A diagonal step between two closed tiles (a gap at the
// corner of two walls, say) is not taken: the unit would pass through them (the remake's; the original scores only
// the tile entered: OpenDUNE's Unit_GetTileEnterScore). The original's own route finder replaces it at the fidelity
// stage, behind this same route(from, to, cost) interface.

import { MapGrid } from './MapGrid.js'

export class Pathfinder {
  /**
   * @param {object} options
   * @param {number} options.limit Tiles searched at most before giving up and heading for the closest reached
   */
  constructor ({ limit = 1500 } = {}) {
    this.limit = limit
  }

  /**
   * The tiles from `from` (not included) to `to`, or to the reachable tile closest to it.
   * @param {number} from
   * @param {number} to
   * @param {function} cost cost(tile): a step's cost onto the tile, or 0 where the unit cannot go
   */
  route (from, to, cost) {
    if (from === to) return []
    const open = [from]
    const came = new Map()
    const g = new Map([[from, 0]])
    const f = new Map([[from, this.estimate(from, to)]])
    const closed = new Set()
    let best = from
    let bestH = this.estimate(from, to)
    let searched = 0
    while (open.length && searched < this.limit) {
      let k = 0
      for (let i = 1; i < open.length; i++) if (f.get(open[i]) < f.get(open[k])) k = i
      const current = open.splice(k, 1)[0]
      if (current === to) return this.path(came, current)
      closed.add(current)
      searched++
      const cx = MapGrid.x(current)
      const cy = MapGrid.y(current)
      for (const [dx, dy] of MapGrid.DIRECTIONS) {
        const x = cx + dx
        const y = cy + dy
        if (!MapGrid.inside(x, y)) continue
        const next = MapGrid.pack(x, y)
        if (closed.has(next)) continue
        const c = next === to ? Math.max(1, cost(next)) : cost(next)
        if (!c) continue
        // Not squeezed through between two closed tiles at their corners
        if (dx && dy && !cost(MapGrid.pack(cx + dx, cy)) && !cost(MapGrid.pack(cx, cy + dy))) continue
        const step = (dx && dy ? 3 : 2) * c
        const score = g.get(current) + step
        if (g.has(next) && score >= g.get(next)) continue
        came.set(next, current)
        g.set(next, score)
        const h = this.estimate(next, to)
        f.set(next, score + h)
        if (!open.includes(next)) open.push(next)
        if (h < bestH) {
          bestH = h
          best = next
        }
      }
    }
    return best === from ? [] : this.path(came, best)
  }

  estimate (a, b) {
    const dx = Math.abs(MapGrid.x(a) - MapGrid.x(b))
    const dy = Math.abs(MapGrid.y(a) - MapGrid.y(b))
    return 2 * Math.max(dx, dy) + Math.min(dx, dy)
  }

  path (came, end) {
    const out = [end]
    let t = end
    while (came.has(t)) {
      t = came.get(t)
      out.unshift(t)
    }
    out.shift()
    return out
  }
}
