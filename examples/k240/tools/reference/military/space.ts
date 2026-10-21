// Literal reference functions for movement and distances in space, translated from the original (notes/military.md).
// For comparing the remake's own classes against; never imported by the game.

const w = (v: number): number => ((v & 0xffff) << 16) >> 16 // a signed 16-bit word

// F_c18b88: one step of a position (x, y) toward a target (tx, ty): the first step of a Bresenham line from the
// position to the target, recomputed every call. Returns the new [x, y].
export function fleetStep (x: number, y: number, tx: number, ty: number): [number, number] {
  const dx = Math.abs(w(x - tx))
  const dy = Math.abs(w(y - ty))
  if (w(dy - dx) > 0) {
    // mostly vertical: always y; x when 2dx - dy >= 0
    const e = w(2 * dx - dy)
    const ny = ty > y ? y + 1 : y - 1
    if (e < 0) return [x, ny]
    return [tx >= x ? x + 1 : x - 1, ny]
  }
  // mostly horizontal (or diagonal): always x; y when 2dy - dx >= 0
  const e = w(2 * dy - dx)
  const nx = tx >= x ? x + 1 : x - 1
  if (e < 0) return [nx, y]
  return [nx, ty > y ? y + 1 : y - 1]
}

// F_c1a4be: integer square root by Newton's method from 16, at most 11 rounds, stopping when it repeats.
export function isqrt (n: number): number {
  n &= 0xffff
  let r = 16
  let last = 0
  for (let i = 0; i < 11; i++) {
    r = (Math.floor(n / r) + r) >> 1
    if (r === last) break
    last = r
  }
  return r
}

// F_c1a4de: the distance between two points; a square of 65536 or more reads as 65535's root.
export function distance (x0: number, y0: number, x1: number, y1: number): number {
  const dx = Math.abs(w(x0 - x1))
  const dy = Math.abs(w(y0 - y1))
  let d2 = dx * dx + dy * dy
  if (d2 >= 0x10000) d2 = 0xffff
  if ((d2 & 0xffff) === 0) return 0
  return isqrt(d2)
}

// The missile's accuracy in percent (F_c172a4, the same in the window F_c10cfe).
export function accuracy (distanceToTarget: number): number {
  let d = distanceToTarget
  if (d < 25) d = 25
  if (d >= 226) d = 225
  return (225 - d) >> 1
}

// F_c17a8c: the chance in percent that the target's anti-missile pods shoot a missile down.
// pods: the target's ANTI-MISSILE POD count; alienMissile: the aliens' missile at a player asteroid.
export function antiMissileChance (pods: number, alienMissile: boolean): number {
  if (pods === 0) return 0
  let chance = 20 + (pods - 1) * (alienMissile ? 2 : 4)
  if (chance >= 70) chance = 70
  return chance
}

// Arrival test used by fleets and missiles: within 8 in |dx| + |dy|.
export function arrived (x: number, y: number, tx: number, ty: number, within = 8): boolean {
  return Math.abs(w(x - tx)) + Math.abs(w(y - ty)) <= within
}
