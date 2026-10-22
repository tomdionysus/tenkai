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

/** A rectangle of the screen drawing is kept to. */
export interface Clip {
  x: number
  y: number
  width: number
  height: number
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

/** A camera range or value: one number, or [first, last]. */
export type CameraRange = number | [number, number]

/** An invisible wall: the camera's x where the hero stops, while the camera's y is in the range. */
export interface LimitData {
  x: number
  y: [number, number]
}

/**
 * A way out of a place: where (the camera's x and y, a value or a range), how (walking there, up held there, the
 * water, a jump within the place, an event), and where the camera is after: the same ("continuous"), a camera
 * [x, y], or moved by { dx, dy }.
 */
export interface ExitData {
  to: string
  kind: 'walk' | 'up' | 'water' | 'teleport' | 'event'
  at: { x?: CameraRange, y?: CameraRange, talk?: string, flag?: string }
  arrive: 'continuous' | [number, number] | { dx: number, dy: number } | null
}

/**
 * A place (data/places.json): its name and number in the game, the folder of its pictures and maps, how its camera
 * gives world pixels (the screen's left is camera x - screenLeft, its top camera y - screenTop), the camera it starts
 * at and the way the hero faces then (or null: kept), its landscape's file and mode (null and -1 for none), its
 * invisible walls and its exits.
 */
/** A full picture (data/pictures.json beside data/pictures/<name>.png): its file, its size, its 32 colours. */
export interface PictureData {
  file: number
  width: number
  height: number
  palette: number[]
}

/** Every full picture by its name. */
export type PicturesData = Record<string, PictureData>

export interface PlaceData {
  name: string
  number: number
  folder: string
  screenLeft: number
  screenTop: number
  columns: [number, number] | null
  start: [number, number] | null
  facing: 'left' | 'right' | null
  landscape: number | null
  mode: number
  /** The picture shown while it loads, going in and coming out (its file, and its palette's address) */
  picture: { file: number, palette: string } | null
  limits: { left: LimitData | null, right: LimitData | null } | null
  exits: ExitData[]
}

/** The world (data/places.json): the camera frame, the places, and the place a new game starts in. */
export interface PlacesData {
  frame: { screenLeft: number, screenTop: number, hero: [number, number] }
  places: PlaceData[]
  start: string
}

/** A stretch of a sound to loop, in sample frames: [start, end). */
export interface LoopData {
  start: number
  end: number
}

/**
 * The game's sound (data/sound/sounds.json), rendered from the original's players: the sample rate; each tune's file
 * (under data/sound/), length and loop (null: played once); each effect's file, length, the Paula channels it is
 * played on and its loop.
 */
export interface SoundsData {
  rate: number
  music: Record<string, { file: string, samples: number, loop: LoopData | null }>
  effects: Record<string, { file: string, samples: number, number: number, channels: number[], loop: LoopData | null }>
}

/** A camera trigger: the camera's x, and its y from lo up to (not including) hi. */
export interface TriggerData {
  x: number
  y: [number, number]
}

/** A creature's definition (see notes/creatures.md): positions in the original's camera values. */
export interface CreatureData {
  kill: number
  x: number
  y: number
  w: number
  h: number
  damage: number
  mode: number
  energy: number
  flag: number
  script: number
  frame: number
  death: number
  touch: number
  field1a: number
  message: number
  field22: number
  special: number
  remove: TriggerData[]
  removeAt: number
}

/** A group of creatures spawned together when the camera meets one of its triggers: its colours 10 to 15 (9 to 15 in
 * a place whose mode is negative). */
export interface GroupData {
  triggers: TriggerData[]
  slot: number
  colours: number[]
  creatures: CreatureData[]
}

/** A place's creatures (in data/creatures.json): its group table's address and count, its kill flags' address, the
 * length of a group's header the spawner steps by, the memory they run in (data/creatures/<place>.bin, from region[0]
 * to region[1]), the 68000 routines its scripts call, the sprite object's definitions they start, its groups as the
 * table has them (for reading), and its frames by address with their place in data/creatures/<place>.png. */
export interface PlaceCreaturesData {
  table: number
  count: number
  killed: number
  header: number
  region: [number, number]
  routines: number[]
  objects: number[]
  groups: GroupData[]
  frames: Record<string, { x: number, y: number, w: number, h: number, foot: number }>
}

/** data/creatures.json: the script language's commands by code ("$xxx": [name, args]), and each place's creatures. */
export interface CreaturesData {
  commands: Record<string, [string, string]>
  places: Record<string, PlaceCreaturesData>
}

/** A place's sprite objects (in data/objects.json): its table's address and count, its entries' kill flags' address,
 * its part of the game's own table (its first entry's address and count), the frames its objects and the game's
 * show, by "<address>/<height>/<item or pair>", with their place in data/objects/<place>.png, and the height each
 * frame the scripts step to gives (by address: the frames' memory is not kept). */
export interface PlaceObjectsData {
  table: number
  count: number
  flags: number
  game: [number, number]
  routines: number[]
  priorities: [number, number]
  frames: Record<string, { x: number, y: number, w: number, h: number }>
  heights: Record<string, number>
}

/** data/objects.json: the object's script language, the memory of the game's own tables (data/objects/common.bin,
 * from common[0] to common[1]), and each place's objects. */
export interface ObjectsData {
  commands: Record<string, [string, string]>
  common: [number, number]
  places: Record<string, PlaceObjectsData>
}

/** The thrown weapons' pictures (data/missiles.json beside data/missiles.png): each frame by its address. */
export interface MissilesData {
  frames: Record<string, { x: number, y: number, w: number, h: number }>
}
