// How things find their way through space: a step of one unit toward a point, the first step of a straight line to
// it drawn afresh each time (so the course bends as a moving target moves), and arrival within a distance measured
// across and down.

export class Course {
  /** The point one step on from (x, y) toward (tx, ty): { x, y }. */
  static step (x: number, y: number, tx: number, ty: number): { x: number, y: number } {
    const dx = tx - x
    const dy = ty - y
    const ax = Math.abs(dx)
    const ay = Math.abs(dy)
    const sx = Math.sign(dx)
    const sy = Math.sign(dy)
    if (ay > ax) return { x: x + (2 * ax - ay >= 0 ? sx : 0), y: y + sy }
    return { x: x + sx, y: y + (2 * ay - ax >= 0 ? sy : 0) }
  }

  /** Whether (x, y) is within `within` of (tx, ty), across plus down. */
  static near (x: number, y: number, tx: number, ty: number, within: number): boolean {
    return Math.abs(tx - x) + Math.abs(ty - y) <= within
  }

  /** One of 8 facings (0 up, clockwise) for a step. */
  static facing (dx: number, dy: number): number {
    const angle = Math.atan2(dx, -dy)
    return (Math.round(angle / (Math.PI / 4)) + 8) % 8
  }
}
