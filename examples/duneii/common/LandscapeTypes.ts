// The kind of ground a map tile shows, as the original reads it from the tile's picture (OpenDUNE's
// Map_GetLandscapeType; the table is the Amiga's own, at $3d59a: 83 pictures where the PC's has 81, its two more
// entirely rock): a picture of the landscape icon group (ICON.MAP's group 9) is sand, partial or mostly or entirely rock, partial or entire dunes, partial or entire mountain, spice
// or thick spice by its place in the group. The map generator lays out only the plain kinds, and the battle keeps
// them for spice and sand; what a tile's ground allows (a unit's speed over it, a structure on it) and how the
// radar draws it go by this, the original's kind of its picture (the edge pieces partial rock, partial dunes, ...).

export class LandscapeTypes {
  declare first: number

  /**
   * @param options
   * @param options.iconMap ICON.MAP's words
   */
  constructor ({ iconMap }: { iconMap: number[] }) {
    this.first = iconMap[iconMap[LandscapeTypes.GROUP]] & 0x1ff
  }

  static get GROUP () { return 9 }
  // The kinds the map generator lays out (the rest, concrete, walls, structures and blooms, are the server's own)
  static get NATURAL (): number[] { return [0, 2, 4, 6, 8, 9] }
  // Each picture of the landscape group's kind (0 sand, 1 partial rock, 2 dunes, 3 partial dunes, 4 rock, 5 mostly
  // rock, 6 mountain, 7 partial mountain, 8 spice, 9 thick spice)
  static get MAP (): number[] {
    return [
      0, 1, 1, 1, 5, 1, 5, 5, 5, 5,
      5, 5, 5, 5, 5, 5, 4, 4, 4, 3,
      3, 3, 3, 3, 3, 3, 3, 3, 3, 3,
      3, 3, 3, 3, 2, 7, 7, 7, 7, 7,
      7, 7, 7, 7, 7, 7, 7, 7, 7, 7,
      6, 8, 8, 8, 8, 8, 8, 8, 8, 8,
      8, 8, 8, 8, 8, 8, 8, 9, 9, 9,
      9, 9, 9, 9, 9, 9, 9, 9, 9, 9,
      9, 9, 9
    ]
  }

  /** The original's kind of a tile showing a picture, whose plain kind (the server's) is `kind`. */
  of (picture: number, kind: number): number {

    if (!LandscapeTypes.NATURAL.includes(kind)) return kind
    const offset = picture - this.first
    return offset >= 0 && offset < LandscapeTypes.MAP.length ? LandscapeTypes.MAP[offset] : kind
  }
}
