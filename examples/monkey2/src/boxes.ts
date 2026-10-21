/**
 * Walk boxes: the quadrilaterals actors may walk in, with a matrix saying, for each pair of boxes, which
 * box to walk into next on the way from one to the other. Each box also carries a z-plane mask number (how
 * much of the room stands in front of an actor in it), flags and a scale.
 *
 * As data, a box is { ul, ur, lr, ll, mask, flags, scale }, the corners as { x, y }, and the matrix is SCUMM's
 * list of runs: for each box, 0xFF, then (first box, last box, next box) triples. boxesModel reads both from
 * v5 BOXD and BOXM blocks, where a box is 20 bytes: four int16 corner pairs, then the mask, the flags and a
 * uint16 scale (with the top bit set, a scale slot instead).
 */
import type { Box, Point } from './types.ts'

const INVALID_BOX = 0

const FLAGS = { xFlip: 0x08, yFlip: 0x10, playerOnly: 0x20, locked: 0x40, invisible: 0x80 }

/** A box's four corners. */
export type Corners = Pick<Box, 'ul' | 'ur' | 'lr' | 'll'>

/** A scale slot: the scale at two points, interpolated between them. */
export interface ScaleSlot {
  x1: number
  y1: number
  scale1: number
  x2: number
  y2: number
  scale2: number
}

class Boxes {
  declare list: Box[]
  declare matrix: Uint8Array
  declare scaleSlots: ScaleSlot[]

  /**
   * @param list The boxes
   * @param matrix The routing matrix
   */
  constructor (list: Box[] | null, matrix: ArrayLike<number> | null) {
    // Copied, because scripts change box flags and scales
    this.list = (list || []).map((b) => Object.assign({}, b))
    this.matrix = matrix && matrix.length ? Uint8Array.from(matrix) : new Uint8Array([0xFF])
    this.scaleSlots = []
  }

  get count (): number { return this.list.length }

  box (n: number): Box | null { return n >= 0 && n < this.list.length ? this.list[n] : null }

  coords (n: number): Box { return this.list[n] }

  mask (n: number): number { var b = this.box(n); return b ? b.mask : 0 }
  flags (n: number): number { var b = this.box(n); return b ? b.flags : 0 }
  setFlags (n: number, value: number): void { var b = this.box(n); if (b) b.flags = value & 0xFF }
  boxScale (n: number): number { var b = this.box(n); return b ? b.scale : 255 }
  setScale (n: number, value: number): void { var b = this.box(n); if (b) b.scale = value & 0xFFFF }

  setScaleSlot (slot: number, x1: number, y1: number, scale1: number, x2: number, y2: number, scale2: number): void {
    this.scaleSlots[slot - 1] = { x1, y1, scale1, x2, y2, scale2 }
  }

  /** The scale (1 to 255) for an actor at (x, y) in a box. */
  scale (box: number, x: number, y: number): number {
    if (!this.box(box)) return 255
    var scale = this.boxScale(box)
    if (scale & 0x8000) return this.scaleFromSlot((scale & 0x7FFF) + 1, x, y)
    return scale
  }

  scaleFromSlot (slot: number, x: number, y: number): number {
    var s = this.scaleSlots[slot - 1]
    if (!s) return 255
    var scale: number
    var scaleY = 0
    if (s.y1 !== s.y2) {
      if (y < 0) y = 0
      scaleY = idiv((s.scale2 - s.scale1) * (y - s.y1), s.y2 - s.y1) + s.scale1
    }
    if (s.x1 === s.x2) {
      scale = scaleY
    } else {
      var scaleX = idiv((s.scale2 - s.scale1) * (x - s.x1), s.x2 - s.x1) + s.scale1
      scale = s.y1 === s.y2 ? scaleX : idiv(scaleX + scaleY, 2)
    }
    return Math.max(1, Math.min(255, scale))
  }

  /** Whether a point is inside a box (with a little tolerance for boxes that are lines). */
  contains (box: number, x: number, y: number): boolean {
    if (box < 0 || box === INVALID_BOX || !this.box(box)) return false
    var b = this.coords(box)
    var pts = [b.ul, b.ur, b.lr, b.ll]
    if (pts.every((q) => x < q.x) || pts.every((q) => x > q.x)) return false
    if (pts.every((q) => y < q.y) || pts.every((q) => y > q.y)) return false
    if ((eq(b.ul, b.ur) && eq(b.lr, b.ll)) || (eq(b.ul, b.ll) && eq(b.ur, b.lr))) {
      var t = closestPtOnLine(b.ul, b.lr, { x, y })
      if ((x - t.x) * (x - t.x) + (y - t.y) * (y - t.y) <= 4) return true
    }
    var p = { x, y }
    return compareSlope(b.ul, b.ur, p) && compareSlope(b.ur, b.lr, p) && compareSlope(b.lr, b.ll, p) && compareSlope(b.ll, b.ul, p)
  }

  /** The closest point on a box's edges to (x, y), and its squared distance. */
  closestPoint (box: number, x: number, y: number): { x: number, y: number, dist: number } {
    var b = this.coords(box)
    var p = { x, y }
    var best = { x: 0, y: 0, dist: 0xFFFFFF }
    for (var [a, c] of [[b.ul, b.ur], [b.ur, b.lr], [b.lr, b.ll], [b.ll, b.ul]]) {
      var t = closestPtOnLine(a, c, p)
      var d = (x - t.x) * (x - t.x) + (y - t.y) * (y - t.y)
      if (d < best.dist) best = { x: t.x, y: t.y, dist: d }
    }
    return best
  }

  /** The next box to walk into from one box on the way to another, or -1 if there is no way. */
  nextBox (from: number, to: number): number {
    if (from === to) return to
    if (to === INVALID_BOX) return -1
    if (from === INVALID_BOX) return to
    var m = this.matrix
    var at = m[0] === 0xFF ? 1 : 0
    var end = m.length
    for (var i = 0; i < from && at < end; i++) {
      while (at < end && m[at] !== 0xFF) at += 3
      at++
    }
    var dest = -1
    while (at < end && m[at] !== 0xFF) {
      if (m[at] <= to && to <= m[at + 1]) dest = (m[at + 2] << 24) >> 24
      at += 3
    }
    return dest
  }

  /** Rebuild the matrix after scripts change box flags: shortest routes between all boxes. */
  createMatrix (): void {
    var num = this.count
    var dist: number[][] = []
    var next: number[][] = []
    for (var i = 0; i < num; i++) {
      dist.push([])
      next.push([])
      for (var j = 0; j < num; j++) {
        if (i === j) { dist[i][j] = 0; next[i][j] = j } else if (this.neighbours(i, j)) { dist[i][j] = 1; next[i][j] = j } else { dist[i][j] = 255; next[i][j] = INVALID_BOX }
      }
    }
    for (var k = 0; k < num; k++) {
      for (i = 0; i < num; i++) {
        for (j = 0; j < num; j++) {
          if (i === j) continue
          var d = dist[i][k] + dist[k][j]
          if (dist[i][j] > d) {
            dist[i][j] = Math.min(d, 255)
            next[i][j] = next[i][k]
          }
        }
      }
    }
    var out: number[] = []
    for (i = 0; i < num; i++) {
      out.push(0xFF)
      for (j = 0; j < num; j++) {
        var it = next[i][j]
        if (it !== INVALID_BOX) {
          out.push(j)
          while (j < num - 1 && it === next[i][j + 1]) j++
          out.push(j, it)
        }
      }
    }
    out.push(0xFF)
    this.matrix = new Uint8Array(out)
  }

  neighbours (n1: number, n2: number): boolean {
    if ((this.flags(n1) & FLAGS.invisible) || (this.flags(n2) & FLAGS.invisible)) return false
    var box2: Corners = this.coords(n1)
    var box: Corners = this.coords(n2)
    for (var j = 0; j < 4; j++) {
      for (var k = 0; k < 4; k++) {
        if (sharesEdge(box2, box, 'x', 'y')) return true
        if (sharesEdge(box2, box, 'y', 'x')) return true
        box2 = rotate(box2)
      }
      box = rotate(box)
    }
    return false
  }
}

// Whether two boxes' top edges lie on the same line of constant `a` and overlap along `b`
function sharesEdge (box2: Corners, box: Corners, a: 'x' | 'y', b: 'x' | 'y'): boolean {
  if (!(box2.ur[a] === box2.ul[a] && box.ul[a] === box2.ul[a] && box.ur[a] === box2.ul[a])) return false
  var b2lo = Math.min(box2.ur[b], box2.ul[b])
  var b2hi = Math.max(box2.ur[b], box2.ul[b])
  var blo = Math.min(box.ur[b], box.ul[b])
  var bhi = Math.max(box.ur[b], box.ul[b])
  return !(bhi < b2lo || blo > b2hi || ((blo === b2hi || bhi === b2lo) && b2hi !== b2lo && blo !== bhi))
}

function rotate (b: Corners): Corners {
  return { ul: b.ur, ur: b.lr, lr: b.ll, ll: b.ul }
}

function eq (a: Point, b: Point): boolean { return a.x === b.x && a.y === b.y }

function compareSlope (p1: Point, p2: Point, p3: Point): boolean {
  return (p2.y - p1.y) * (p3.x - p1.x) <= (p3.y - p1.y) * (p2.x - p1.x)
}

/** Integer division truncating towards zero, as C does. */
function idiv (a: number, b: number): number { return (a / b) | 0 }

function closestPtOnLine (s: Point, e: Point, p: Point): Point {
  var lxdiff = e.x - s.x
  var lydiff = e.y - s.y
  var r: Point
  if (e.x === s.x) {
    r = { x: s.x, y: p.y }
  } else if (e.y === s.y) {
    r = { x: p.x, y: s.y }
  } else {
    var dist = lxdiff * lxdiff + lydiff * lydiff
    var a: number, b: number, c: number
    if (Math.abs(lxdiff) > Math.abs(lydiff)) {
      a = idiv(s.x * lydiff, lxdiff)
      b = idiv(p.x * lxdiff, lydiff)
      c = idiv((a + b - s.y + p.y) * lydiff * lxdiff, dist)
      r = { x: c, y: idiv(c * lydiff, lxdiff) - a + s.y }
    } else {
      a = idiv(s.y * lxdiff, lydiff)
      b = idiv(p.y * lydiff, lxdiff)
      c = idiv((a + b - s.x + p.x) * lydiff * lxdiff, dist)
      r = { x: idiv(c * lxdiff, lydiff) - a + s.x, y: c }
    }
  }
  if (Math.abs(lydiff) < Math.abs(lxdiff)) {
    if (lxdiff > 0) {
      if (r.x < s.x) r = { x: s.x, y: s.y }; else if (r.x > e.x) r = { x: e.x, y: e.y }
    } else {
      if (r.x > s.x) r = { x: s.x, y: s.y }; else if (r.x < e.x) r = { x: e.x, y: e.y }
    }
  } else {
    if (lydiff > 0) {
      if (r.y < s.y) r = { x: s.x, y: s.y }; else if (r.y > e.y) r = { x: e.x, y: e.y }
    } else {
      if (r.y > s.y) r = { x: s.x, y: s.y }; else if (r.y < e.y) r = { x: e.x, y: e.y }
    }
  }
  return r
}

/** Read v5 BOXD and BOXM block contents into a list of boxes and a matrix. */
function boxesModel (boxd: Uint8Array | null, boxm: Uint8Array | null): { list: Box[], matrix: number[] } {
  var list: Box[] = []
  if (boxd && boxd.length >= 2) {
    var v = new DataView(boxd.buffer, boxd.byteOffset, boxd.byteLength)
    var count = v.getUint16(0, true)
    for (var n = 0; n < count; n++) {
      var b = 2 + n * 20
      var p = (o: number) => ({ x: v.getInt16(b + o, true), y: v.getInt16(b + o + 2, true) })
      list.push({ ul: p(0), ur: p(4), lr: p(8), ll: p(12), mask: boxd[b + 16], flags: boxd[b + 17], scale: v.getUint16(b + 18, true) })
    }
  }
  return { list, matrix: boxm ? Array.from(boxm) : [0xFF] }
}

export { Boxes, boxesModel, FLAGS, INVALID_BOX, idiv }
