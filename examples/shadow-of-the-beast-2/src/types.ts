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
