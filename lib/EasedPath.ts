/**
 * An EasedPath is a number's way to another over a time: it begins at the speed it is given, and ends at rest, the
 * speed itself changing without a jump. So a thing already moving can be sent elsewhere part way, the new path
 * beginning where the old one is, as fast, and it does not show.
 *
 * @example
let path = new EasedPath({ from: 0, to: 10, time: 2 })
// part way, at t, it is to go to 4 instead:
path = new EasedPath({ from: path.at(t), speed: path.speedAt(t), push: path.pushAt(t), to: 4, time: 2 })
 */
class EasedPath {
  declare to: number
  declare time: number
  /** What each power of the part of the time gone is multiplied by, from none to the fifth. */
  declare _powers: [number, number, number, number, number, number]

  /**
   * @param options
   * @param options.from Where it begins
   * @param options.to Where it ends
   * @param options.time How long it takes, above 0, in any unit (the speeds are in the same)
   * @param options.speed How fast it goes at the beginning (default 0)
   * @param options.push How fast that changes there (default 0)
   */
  constructor (options: EasedPathOptions) {
    const { from, to, time } = options
    const speed = (options.speed ?? 0) * time
    const push = (options.push ?? 0) * time * time
    const way = to - from
    this.to = to
    this.time = time
    this._powers = [
      from,
      speed,
      push / 2,
      10 * way - 6 * speed - 1.5 * push,
      -15 * way + 8 * speed + 1.5 * push,
      6 * way - 3 * speed - 0.5 * push
    ]
  }

  /** Where it is at a time (before the beginning, as at it; after the end, at the end). */
  at (time: number): number {
    if (time >= this.time) return this.to
    const t = Math.max(0, time) / this.time
    const [a, b, c, d, e, f] = this._powers
    return a + t * (b + t * (c + t * (d + t * (e + t * f))))
  }

  /** How fast it goes then. */
  speedAt (time: number): number {
    if (time >= this.time) return 0
    const t = Math.max(0, time) / this.time
    const [, b, c, d, e, f] = this._powers
    return (b + t * (2 * c + t * (3 * d + t * (4 * e + t * 5 * f)))) / this.time
  }

  /** How fast the speed changes then. */
  pushAt (time: number): number {
    if (time >= this.time) return 0
    const t = Math.max(0, time) / this.time
    const [, , c, d, e, f] = this._powers
    return (2 * c + t * (6 * d + t * (12 * e + t * 20 * f))) / this.time ** 2
  }
}

/** The options of an {@link EasedPath}. */
export interface EasedPathOptions {
  from: number
  to: number
  time: number
  speed?: number
  push?: number
}

export default EasedPath
