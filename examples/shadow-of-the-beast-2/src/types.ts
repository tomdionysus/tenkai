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
 * A place's screen (data/places/<place>/screen.json), as its copper list sets it: the 32 colours from each listed
 * screen row down (the sky's gradient, the sprites' colours, the text strip's); the foreground's colours 1 to 7 above
 * and below a line of the world; the screen rows (from, to) where the foreground is in front of the hero, and those
 * his colours (17 to 19) are his own in; and the
 * distant landscape's speed against the camera and its starting column.
 */
export interface ScreenData {
  rows: Array<[number, number[]]>
  foreground: { split: number, above: number[], below: number[] }
  heroBehind: [number, number]
  heroRows: [number, number]
  landscape: { width: number, speed: number, phase: number }
}

/** A place on the screen. */
export interface ScreenPoint {
  x: number
  y: number
}

/**
 * The panel (data/panel/panel.json): where the flask, the four item slots and the arrow are on the screen, and the
 * text strip: the screen rows its two lines start at, its columns, the first column's x, and its colours, of which
 * each line of a glyph takes one, seven in a row from a place that slides along them to fade.
 */
export interface PanelData {
  flask: ScreenPoint
  slots: ScreenPoint[]
  arrow: ScreenPoint
  text: { rows: number[], columns: number, left: number, colours: number[] }
}

/** The text strip's font (data/font.json): characters from `first` on, each glyph `height` rows of bits. */
export interface FontData {
  first: number
  height: number
  glyphs: number[][]
}

/** Pictures cut from one sheet (data/<name>.json beside data/<name>.png): each frame's rectangle, and the frames
 * facing each way. */
export interface AtlasData {
  frames: Array<{ x: number, y: number, w: number, h: number }>
  right: number[]
  left: number[]
}
