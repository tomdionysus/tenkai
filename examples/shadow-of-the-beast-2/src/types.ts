// The shapes of the remake's data files (written by tools/export.py from the original's files).

/** A place's foreground map (data/places/<place>/map.json): tile numbers column by column, `rows` to a column. */
export interface MapData {
  columns: number
  rows: number
  tiles: number[]
}

/**
 * A place's ground (data/places/<place>/ground.json): for each ground tile from `first` on, the height of the ground
 * in each of the tile's 16 two-pixel columns, in lines from the tile's top (32 where the column has none).
 */
export interface GroundData {
  first: number
  heights: number[][]
}

/**
 * A place's screen (data/places/<place>/screen.json), as its copper list sets it: the 32 colours at the screen's top;
 * the sky's colour (one colour number) from each listed screen row down; the foreground's colours 1 to 7 above and
 * below a line of the world; the screen rows (from, to) where the foreground is in front of the hero; and the
 * distant landscape's speed against the camera and its starting column.
 */
export interface ScreenData {
  colours: number[]
  sky: { colour: number, rows: Array<[number, number]> }
  foreground: { split: number, above: number[], below: number[] }
  heroBehind: [number, number]
  landscape: { width: number, speed: number, phase: number }
}
