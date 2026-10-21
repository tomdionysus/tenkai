// The original's decks, decoded from the program image as the game decodes them on entering a deck.
//
// The ship record (one, at $29800) has a header: a band number, an orientation mask, eight band limits, eighteen
// stream offsets (one per deck, the pair dictionary's at 16) and sixteen deck heights in rows. A deck's stream is
// bits, most significant first: 1,1 then a 12-bit code; 1,0 then a 10-bit code; 0 then an 8-bit count of empty
// cells (0 ends the deck). Codes from $400 are pairs from the dictionary (12 bits and 12 bits each): the first
// replaces the code, the second goes into the next empty cell to the right, or below when the code's band has its
// bit set in the orientation mask; both are expanded again. The map is 40 cells wide and 192 rows high, the deck at
// its bottom under rows of tile 1, its first row dropped. Cells are tile numbers of 8 x 8 pixels.
const SHIP = 0x29800
const WIDTH = 40
const ROWS = 192

/** The ship record's header of deck streams. */
export interface StreamHeader {
  ship: number
  base: number
  band: number
  mask: number
  limits: number[]
  streams: number[]
  heights: number[]
}

export class DeckReader {
  declare image: Buffer
  declare base: number

  /** @param image the program from $1000 */
  constructor (image: Buffer, base = 0x1000) {
    this.image = image
    this.base = base
  }

  word (a: number): number { return this.image.readUInt16BE(a - this.base) }
  sword (a: number): number { return this.image.readInt16BE(a - this.base) }
  long (a: number): number { return this.image.readUInt32BE(a - this.base) }

  header (): StreamHeader {
    const ship = this.long(0x12d0 - 0x1000 + this.base) || SHIP
    const base = ship + 0x1c
    let h = base + this.long(base + 8)
    const at = h
    const band = this.word(h); const mask = this.word(h + 2)
    h += 4
    const limits: number[] = []
    for (let i = 0; i < 8; i++, h += 2) limits.push(this.word(h))
    const streams: number[] = []
    for (let i = 0; i < 18; i++, h += 2) streams.push(at + this.sword(h))
    const heights: number[] = []
    for (let i = 0; i < 16; i++, h += 2) heights.push(this.word(h))
    return { ship, base, band, mask, limits, streams, heights }
  }

  bits (at: number): (n: number) => number {
    let word = this.word(at)
    let p = at + 2
    let bit = 15
    return (n: number): number => {
      let v = 0
      for (let k = n - 1; k >= 0; k--) {
        if ((word >> bit) & 1) v |= 1 << k
        if (--bit < 0) { word = this.word(p); p += 2; bit = 15 }
      }
      return v
    }
  }

  dictionary (h: StreamHeader): [number, number][] {
    const read = this.bits(h.streams[16])
    const pairs: [number, number][] = []
    for (let n = h.limits[h.band] - 0x400; n >= 0; n--) pairs.push([read(12), read(12)])
    return pairs
  }

  /** The deck's cells, height rows of 40 tile numbers, or null for an unused deck (two rows or none). */
  cells (deck: number): number[][] | null {
    const h = this.header()
    const pairs = this.dictionary(h)
    const height = h.heights[deck]
    if (height <= 2) return null
    const read = this.bits(h.streams[deck])
    const total = height * WIDTH
    const cells: number[] = []
    while (cells.length < total) {
      if (read(1)) cells.push(read(1) ? read(12) : read(10))
      else {
        const n = read(8)
        if (n === 0) return null
        for (let i = 0; i < n; i++) cells.push(1)
      }
    }
    const vertical = (code: number): number => {
      let k = 0
      while (code > h.limits[k]) k++
      return (h.mask >> k) & 1
    }
    const expand = (i: number): void => {
      const code = cells[i]
      if (code < 0x400) return
      const [first, second] = pairs[code - 0x400]
      cells[i] = first
      expand(i)
      const step = vertical(code) ? WIDTH : 1
      let j = i + step
      while (cells[j] !== 1) j += step
      cells[j] = second
      expand(j)
    }
    for (let i = 0; i < total; i++) expand(i)
    const rows: number[][] = []
    for (let r = 0; r < height; r++) rows.push(cells.slice(r * WIDTH, (r + 1) * WIDTH))
    return rows
  }

  /** The deck as the game's map: 192 rows of 40 tile numbers. */
  map (deck: number): number[][] | null {
    const cells = this.cells(deck)
    if (!cells) return null
    const pad = ROWS - cells.length + 1
    const rows: number[][] = []
    for (let r = 0; r < pad; r++) rows.push(new Array<number>(WIDTH).fill(1))
    return rows.concat(cells.slice(1))
  }
}
