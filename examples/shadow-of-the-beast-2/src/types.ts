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

/** A creature of a group (data/creatures/<place>.json; notes/creatures.md): its kind (its class), its kill flag's
 * number in the place's, where it starts (the original's world values: on the screen at x - camera x - 256, y -
 * camera y), its size in pixels, the damage it does by touch, its mode (0 hittable, 1 not, -1 raw frames), its
 * energy, its drawing flag, its first frame's name (null for one the place's picture does not hold), its box for
 * talking (wide, high; 0, 0 none), where it is removed (camera points, and its own x), and, for a kind not yet
 * written again as a class, the addresses its scripts run at. */
export interface CreatureDefinition {
  kind: string
  kill: number
  x: number
  y: number
  width: number
  height: number
  damage: number
  mode: number
  energy: number
  drawn: number
  frame: string | null
  box: [number, number]
  remove: TriggerData[]
  removeAt: number
  legacy: CreatureLegacy
}

/** What a creature not yet written again runs on: its scripts (script, death, touch: 0 none, -1 harmful once with
 * none), its frame, and its message, talk and offer lists, all addresses in the original. */
export interface CreatureLegacy {
  script: number
  death: number
  touch: number
  frame: number
  message: number
  talk: number
  offers: number
}

/** A group of creatures spawned together when the camera's x is a trigger's and its y in the trigger's range: the
 * first slot they go into, playfield 2's colours 10 to 15 (9 to 15 in the pit and the keep) as [r, g, b] of 0 to
 * 15, and the creatures. */
export interface CreatureGroup {
  triggers: TriggerData[]
  slot: number
  colours: number[][]
  creatures: CreatureDefinition[]
}

/** A frame's place in the place's picture (data/creatures/<place>.png), its foot line, and its address in the
 * original (for the scripts not yet written again). */
export interface CreatureFrame {
  x: number
  y: number
  w: number
  h: number
  foot: number
  address: number
}

/** A place's creatures (data/creatures/<place>.json): its frames by name, its groups, the definitions its creatures
 * spawn by name (their x and y relative to the spawner), and the sprite object's definitions they start, by name
 * (addresses, for as long as the object runs the original's scripts). */
export interface PlaceCreatures {
  frames: Record<string, CreatureFrame>
  groups: CreatureGroup[]
  spawns: Record<string, CreatureDefinition>
  things: Record<string, number>
}

/** What a place's creatures not yet written again run on (in data/creatures.json): its kill flags' address, the
 * memory (data/creatures/<place>.bin, from region[0] to region[1]), the 68000 routines its scripts call, and the
 * sprite object's definitions they start. */
export interface PlaceCreaturesData {
  killed: number
  region: [number, number]
  routines: number[]
  objects: number[]
}

/** data/creatures.json: the script language's commands by code ("$xxx": [name, args]), and each place's. */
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
