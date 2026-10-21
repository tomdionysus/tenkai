// The bar gauges as the original draws them from its three patterns: each step 4 pixels wide and 7 high, three
// pixels of one colour and a fourth of the next (the step's edge), at most 20 steps from an x on an 8-pixel boundary.
// The patterns are the base (dark red and red), the selection (dark green and green) and the middle ores' (orange and
// yellow); the ores' bars take the pattern of their unit (50, 5 or 1 to a step).

export class BarPatterns {
  /** The palette entries (step colour, edge colour) of each pattern. */
  static get PATTERNS () {
    return { base: [24, 25], selection: [26, 27], middle: [22, 23] }
  }

  /** An ore's pattern by how many units a step of it is. */
  static forUnit (unit) {
    switch (unit) {
      case 50: return 'base'
      case 5: return 'middle'
      default: return 'selection'
    }
  }

  /** A bar of `steps` steps (at most 20) at (x, y) in a pattern. */
  static draw (surface, x, y, steps, pattern = 'base') {
    const [step, edge] = BarPatterns.PATTERNS[pattern]
    const left = x & ~7
    const n = Math.max(0, Math.min(20, Math.trunc(steps)))
    for (let i = 0; i < n; i++) {
      surface.fill(left + i * 4, y, 3, 7, step)
      surface.fill(left + i * 4 + 3, y, 1, 7, edge)
    }
  }
}
