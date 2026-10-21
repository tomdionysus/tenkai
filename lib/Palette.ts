/**
 * A Palette is a table of colours for indexed images: each pixel of an {@link IndexedSurface} is a number,
 * and the palette says what colour that number is when the surface is shown. Changing the palette changes
 * every pixel of that number at once, which is how palette games animate water and fire (colour cycling),
 * fade the screen, and darken a room without touching its pixels.
 *
 * Colours are stored as `colors`, a Uint8Array of red, green and blue for each entry in turn.
 *
 * @example
const palette = new Palette({ colors: roomColors })
// Entries 16 to 23 rotate one place every 8 steps, like flowing water
palette.addCycle({ start: 16, end: 23, delay: 8 })
// In update(dt), one call per step:
palette.advanceCycles(1)
 */
class Palette {
  declare colors: Uint8Array
  declare cycles: PaletteCycle[]

  /**
   * @param options
   * @param options.size Number of entries (optional, default 256)
   * @param options.colors Initial red, green, blue values (optional, default black)
   */
  constructor (options: PaletteOptions = {}) {
    var size = options.size || 256
    this.colors = new Uint8Array(size * 3)
    if (options.colors) this.colors.set(options.colors.length > this.colors.length ? options.colors.slice(0, this.colors.length) : options.colors)
    this.cycles = []
  }

  /**
   * A palette of CSS colours, `#rrggbb` or `#rgb`, one entry each.
   * @param list
   * @returns
   */
  static fromCSS (list: string[]): Palette {
    var palette = new Palette({ size: list.length })
    list.forEach(function (c, i) {
      var hex = c.length === 4 ? c.slice(1).split('').map(function (x) { return x + x }).join('') : c.slice(1, 7)
      palette.set(i, parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16))
    })
    return palette
  }

  /**
   * Set entries from levels, red, green and blue for each in turn, from 0 to `max` (15 for the Amiga's 4 bits a
   * component, so a level is 17 steps of 0-255).
   * @param levels
   * @param max The highest level (optional, default 15)
   * @param start The first entry set (optional, default 0)
   * @returns this palette
   */
  setLevels (levels: ArrayLike<number>, max = 15, start = 0): this {
    var k = 255 / max
    for (var i = 0; i < levels.length && start * 3 + i < this.colors.length; i++) this.colors[start * 3 + i] = Math.round(levels[i] * k)
    return this
  }

  /**
   * The colours as levels, `setLevels` the other way: red, green and blue of each entry in turn, each 0 to `max`
   * (default 15, an Amiga's or a VGA's four bits: a colour's 0 to 255 rounded to the nearest of 16).
   * @param max
   * @returns
   */
  levels (max = 15): number[] {
    var k = max / 255
    var out: number[] = []
    for (var i = 0; i < this.colors.length; i++) out.push(Math.round(this.colors[i] * k))
    return out
  }

  /** A copy (its colours; not its cycles), to change for a variant: a character's colours, a darker room. */
  clone (): Palette {
    return new Palette({ size: this.size, colors: this.colors })
  }

  /**
   * A copy with every entry passed through a function: a tint (frozen grey, a night blue), a lighter or darker
   * version, for a sheet shown through it.
   * @param fn `fn([r, g, b], index)` returning the entry's new `[r, g, b]`
   * @returns The new palette (this one is unchanged)
   */
  map (fn: (colour: RGB, index: number) => RGB): Palette {
    var out = new Palette({ size: this.size })
    for (var i = 0; i < this.size; i++) out.set(i, ...fn(this.get(i), i))
    return out
  }

  /** The number of entries. */
  get size (): number { return this.colors.length / 3 }

  /**
   * Set one entry.
   * @param index
   * @param r
   * @param g
   * @param b
   */
  set (index: number, r: number, g: number, b: number): void {
    this.colors[index * 3] = r
    this.colors[index * 3 + 1] = g
    this.colors[index * 3 + 2] = b
  }

  /**
   * One entry's colour.
   * @param index
   * @returns [r, g, b]
   */
  get (index: number): RGB {
    return [this.colors[index * 3], this.colors[index * 3 + 1], this.colors[index * 3 + 2]]
  }

  /**
   * Copy a range of entries from red, green, blue values.
   * @param source Colours, three values per entry, indexed like this palette
   * @param start First entry (optional, default 0)
   * @param end Last entry, inclusive (optional, default the last)
   * @param to The entry the range lands at (optional, default `start`: the source's own entries), for a
   *   palette made of ranges of others (a window's colours after the game's)
   */
  load (source: ArrayLike<number>, start = 0, end: number = this.size - 1, to: number = start): void {
    var shift = (to - start) * 3
    for (var i = start * 3; i < (end + 1) * 3 && i < source.length && i + shift < this.colors.length; i++) this.colors[i + shift] = source[i]
  }

  /**
   * Set a range of entries to a source's colours scaled per channel, for fades and lighting. A scale of
   * 255 keeps the source's colour, 0 makes it black; results are rounded down and capped at `max`.
   * @param source Colours, three values per entry, indexed like this palette
   * @param start First entry
   * @param end Last entry, inclusive
   * @param r Red scale, 0 to 255
   * @param g Green scale
   * @param b Blue scale
   * @param max Largest value a channel may take (optional, default 255)
   */
  scale (source: ArrayLike<number>, start: number, end: number, r: number, g: number, b: number, max = 255): void {
    var scales = [r, g, b]
    for (var i = start * 3; i < (end + 1) * 3; i++) this.colors[i] = Math.min(max, Math.floor(source[i] * scales[i % 3] / 255))
  }

  /**
   * The entry in a range closest to a colour, by the sum of the differences of its channels. With `bits`
   * below 8, both are compared at that precision (the palette's values shifted down), as a VGA's 6-bit
   * colour registers did; `r`, `g` and `b` are then given at that precision too.
   * @param r
   * @param g
   * @param b
   * @param start First entry to consider (optional, default 0)
   * @param end Last entry to consider, inclusive (optional, default the last)
   * @param bits Precision of the comparison (optional, default 8)
   * @returns The entry; the first of equally close ones
   */
  nearest (r: number, g: number, b: number, start = 0, end: number = this.size - 1, bits = 8): number {
    var shift = 8 - bits
    var c = this.colors
    var best = start
    var bestSum = Infinity
    for (var j = start; j <= end; j++) {
      var sum = Math.abs((c[j * 3] >> shift) - r) + Math.abs((c[j * 3 + 1] >> shift) - g) + Math.abs((c[j * 3 + 2] >> shift) - b)
      if (sum < bestSum) {
        bestSum = sum
        best = j
      }
    }
    return best
  }

  /**
   * Rotate a range of entries one place: forward moves each colour to the next entry and the last to the
   * first.
   * @param start First entry
   * @param end Last entry, inclusive
   * @param forward (optional, default true)
   */
  rotate (start: number, end: number, forward = true): void {
    Palette.rotateRange(this.colors, start, end, forward, 3)
  }

  /**
   * Add a colour cycle: a range that rotates one place every `delay` units of whatever
   * [advanceCycles()]{@link Palette#advanceCycles} is given, such as steps or milliseconds.
   * @param cycle
   * @param cycle.start First entry
   * @param cycle.end Last entry, inclusive
   * @param cycle.delay Time between rotations; 0 holds the cycle still
   * @param cycle.reverse Rotate backwards (optional, default false)
   * @returns The cycle, whose properties may be changed later
   */
  addCycle (cycle: PaletteCycleOptions): PaletteCycle {
    var c = Object.assign({ reverse: false, counter: 0 }, cycle)
    this.cycles.push(c)
    return c
  }

  /** Remove every colour cycle. */
  clearCycles (): void {
    this.cycles = []
  }

  /**
   * Advance the colour cycles. Each counts the time given; once it reaches its delay it rotates one place
   * and keeps the remainder. A cycle rotates at most once per call.
   * @param amount Time passed, in the units of the cycles' delays
   * @param onRotate Called as `onRotate(cycle, forward)` after each rotation, to rotate anything
   * that must follow the palette, such as a remapping table (optional)
   */
  advanceCycles (amount: number, onRotate?: (cycle: PaletteCycle, forward: boolean) => void): void {
    for (var c of this.cycles) {
      if (!c.delay || c.start > c.end) continue
      c.counter += amount
      if (c.counter < c.delay) continue
      c.counter %= c.delay
      this.rotate(c.start, c.end, !c.reverse)
      if (onRotate) onRotate(c, !c.reverse)
    }
  }

  /**
   * Rotate a range of entries of any table one place, where each entry is `size` values long.
   * @param table
   * @param start First entry
   * @param end Last entry, inclusive
   * @param forward Move each entry to the next, and the last to the first
   * @param size Values per entry (optional, default 1)
   */
  static rotateRange (table: Uint8Array | number[], start: number, end: number, forward: boolean, size = 1): void {
    var tmp: number[]
    if (forward) {
      tmp = Array.prototype.slice.call(table, end * size, end * size + size)
      table.copyWithin((start + 1) * size, start * size, end * size)
      for (var i = 0; i < size; i++) table[start * size + i] = tmp[i]
    } else {
      tmp = Array.prototype.slice.call(table, start * size, start * size + size)
      table.copyWithin(start * size, (start + 1) * size, (end + 1) * size)
      for (i = 0; i < size; i++) table[end * size + i] = tmp[i]
    }
  }

  /**
   * Keep a remapping table (from colour to colour, such as a shadow table) pointing at the same colours
   * after the palette range it refers to has rotated: entries that point into the range move with it, and
   * the table's own entries for the range rotate too.
   * @param table One colour index per entry
   * @param start First entry of the rotated range
   * @param end Last entry, inclusive
   * @param forward The direction the palette rotated
   */
  static rotateRemap (table: Uint8Array | number[], start: number, end: number, forward: boolean): void {
    var num = end - start + 1
    var offset = forward ? 1 : num - 1
    for (var i = 0; i < table.length; i++) {
      if (start <= table[i] && table[i] <= end) table[i] = ((table[i] - start + offset) % num) + start
    }
    Palette.rotateRange(table, start, end, forward, 1)
  }
}

/** A colour as `[r, g, b]`, each 0 to 255. */
export type RGB = [number, number, number]

/** The options of a {@link Palette}. */
export interface PaletteOptions {
  size?: number
  colors?: number[] | Uint8Array
}

/** A colour cycle as it is given to {@link Palette#addCycle}. */
export interface PaletteCycleOptions {
  start: number
  end: number
  delay: number
  reverse?: boolean
}

/** A colour cycle of a {@link Palette}, counting the time towards its next rotation. */
export interface PaletteCycle extends PaletteCycleOptions {
  reverse: boolean
  counter: number
}

export default Palette
