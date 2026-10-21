// The original's structure layouts (1x1 to 3x3; structures.json's `layout`): the tiles each covers, as offsets from
// its top-left packed tile, and the ring of tiles around it, as OpenDUNE's tables give them.

export class StructureLayout {
  static get TILES (): number[][] {
    return [
      [0],
      [0, 1],
      [0, 64],
      [0, 1, 64, 65],
      [0, 1, 64, 65, 128, 129],
      [0, 1, 2, 64, 65, 66],
      [0, 1, 2, 64, 65, 66, 128, 129, 130]
    ]
  }

  static get AROUND (): number[][] {
    return [
      [-64, -63, 1, 65, 64, 63, -1, -65],
      [-64, -63, -62, 2, 66, 65, 64, 63, -1, -65],
      [-64, -63, 1, 65, 129, 128, 127, 63, -1, -65],
      [-64, -63, -62, 2, 66, 130, 129, 128, 127, 63, -1, -65],
      [-64, -63, -62, 2, 66, 130, 194, 193, 192, 191, 127, 63, -1, -65],
      [-64, -63, -62, -61, 3, 67, 131, 130, 129, 128, 127, 63, -1, -65],
      [-64, -63, -62, -61, 3, 67, 131, 195, 194, 193, 192, 191, 127, 63, -1, -65]
    ]
  }

  static get SIZES (): [number, number][] {
    return [[1, 1], [2, 1], [1, 2], [2, 2], [2, 3], [3, 2], [3, 3]]
  }

  /** The packed tiles a layout covers from a top-left tile. */
  static tiles (layout: number, position: number): number[] {
    return StructureLayout.TILES[layout].map((d) => position + d)
  }

  /** The packed tiles around a layout from a top-left tile. */
  static around (layout: number, position: number): number[] {

    return StructureLayout.AROUND[layout].map((d) => position + d)
  }
}
