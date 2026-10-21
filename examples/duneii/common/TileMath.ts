// The original's arithmetic on positions in 256ths of a tile (OpenDUNE's tile.c, the same Westwood code): the
// direction from one position to another (0-255, 0 north, clockwise) by its table of gradients.

export class TileMath {
  static get DIRECTIONS (): number[] {
    return [0x3fff, 0x28bc, 0x145a, 0xd8e, 0xa27, 0x81b, 0x6bd, 0x5c3, 0x506, 0x474, 0x3fe, 0x39d, 0x34b, 0x306, 0x2cb, 0x297,
      0x26a, 0x241, 0x21d, 0x1fc, 0x1de, 0x1c3, 0x1ab, 0x194, 0x17f, 0x16b, 0x159, 0x148, 0x137, 0x128, 0x11a, 0x10c]
  }

  /** The direction from (fx, fy) to (tx, ty), in 256ths of a tile (OpenDUNE's Tile_GetDirection). */
  static direction (fx: number, fy: number, tx: number, ty: number): number {
    const offsets = [0x40, 0x80, 0x00, 0xc0]
    let dx = tx - fx
    let dy = ty - fy
    if (Math.abs(dx) + Math.abs(dy) > 8000) {
      dx = Math.trunc(dx / 2)
      dy = Math.trunc(dy / 2)
    }
    let quadrant = 0
    if (dy <= 0) { quadrant |= 2; dy = -dy }
    if (dx < 0) { quadrant |= 1; dx = -dx }
    const base = offsets[quadrant]
    let invert = false
    let gradient = 0x7fff
    if (dx >= dy) {
      if (dy !== 0) gradient = Math.trunc((dx << 8) / dy)
    } else {
      invert = true
      if (dx !== 0) gradient = Math.trunc((dy << 8) / dx)
    }
    const table = TileMath.DIRECTIONS
    let i = 0
    while (i < table.length && table[i] > gradient) i++
    if (!invert) i = 64 - i
    if (quadrant === 0 || quadrant === 3) return (base + 64 - i) & 0xff
    return (base + i) & 0xff
  }

  /** A packed tile's top-left corner and centre, in 256ths. */
  static corner (packed: number): [number, number] {
    return [(packed & 63) << 8, (packed >> 6) << 8]
  }

  static centre (packed: number): [number, number] {
    return [((packed & 63) << 8) | 0x80, ((packed >> 6) << 8) | 0x80]
  }

  /** The original's distance between two positions in 256ths (Tile_GetDistance): the longer side and half the other. */
  static distance (ax: number, ay: number, bx: number, by: number): number {
    const dx = Math.abs(ax - bx)
    const dy = Math.abs(ay - by)
    return dx > dy ? dx + (dy >> 1) : dy + (dx >> 1)
  }

  /**
   * A position moved a distance (256ths of a tile) in a direction (0-255, 0 north, clockwise), as the original's
   * Tile_MoveByDirection: a step of 128ths along the direction's sine and cosine.
   */
  static moveBy (x: number, y: number, direction: number, distance: number): [number, number] {

    const a = direction * Math.PI / 128
    return [x + Math.trunc(Math.round(Math.sin(a) * 128) * distance / 128), y - Math.trunc(Math.round(Math.cos(a) * 128) * distance / 128)]
  }
}
