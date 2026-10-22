// The shapes of the remake's data files (written by tools/export.py from the original's files).

/** A place's foreground map (data/places/<place>/map.json): tile numbers column by column, `rows` to a column. */
export interface MapData {
  columns: number
  rows: number
  tiles: number[]
}
