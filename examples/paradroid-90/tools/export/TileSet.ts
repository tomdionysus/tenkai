// The deck tiles: 8 x 8 pixels, 32 bytes each, a row as the four planes' bytes (the listing's F_b0c8 writes them a
// byte to each plane of each line), from the address the image keeps at $1212.
export class TileSet {
  declare image: Buffer
  declare base: number
  declare at: number

  constructor (image: Buffer, base = 0x1000) {
    this.image = image
    this.base = base
    this.at = image.readUInt32BE(0x1212 - base)
  }

  /** Tile n as 8 rows of 8 palette numbers. */
  tile (n: number): number[][] {
    const rows: number[][] = []
    for (let y = 0; y < 8; y++) {
      const o = this.at - this.base + n * 32 + y * 4
      const planes = [0, 1, 2, 3].map((k) => this.image[o + k])
      const row: number[] = []
      for (let x = 0; x < 8; x++) row.push(planes.reduce((c, p, k) => c | (((p >> (7 - x)) & 1) << k), 0))
      rows.push(row)
    }
    return rows
  }
}
