// What the server, the client and the tools all see: the data files the exporters write and the game loads
// (data/*.json), where the game stands at its title (data/start.json), what each player is sent of the game (its
// scene), what the page sends (the stick, fire and keys) and the cues the server raises for its sound.

// The data files

/** A rectangle on a picture sheet. */
export interface SheetRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * names.json: the places of the original's variables and tables, its object record's fields, its other records';
 * and the places of the animation lists and the texts the game names.
 */
export interface NamesData {
  places?: Record<string, number | string>
  fields?: Record<string, number | string>
  records?: Record<string, Record<string, number | string>>
  animations?: Record<string, string>
  texts?: Record<string, string>
}

/** scripts.json: the object scripts' instructions and init lists, by place (hex). */
export interface ScriptsData {
  instructions: Record<string, number[]>
  lists: Record<string, number[][]>
}

/** A glyph of an exported font: its place across, its advance, its width, its rectangle on the sheet (none blank). */
export interface ExportedGlyph {
  x: number
  advance: number
  width?: number
  sheet?: SheetRect
}

/** A font as fonts.json keeps it. */
export interface ExportedFont {
  place: string
  name: string
  first: number
  last: number
  height: number
  fixed: number
  glyphs: Record<string, ExportedGlyph>
}

/** An ink as fonts.json keeps it: its name in hex, its colour tables a row (hex). */
export interface ExportedInk {
  place: string
  name: string
  perRow: boolean
  tables: string[]
}

/** fonts.json. */
export interface FontsData {
  fonts: ExportedFont[]
  inks: ExportedInk[]
}

/** A deck's record in ship.json. */
export interface DeckRecordValues {
  at: number
  waypoints: number
  listed: number
  lists: number[]
  name: number
  note: number
  hum: number
}

/** A ship's record in ship.json. */
export interface ShipRecordValues {
  at: number
  tables: number[]
  band: number
  vertical: number
  limits: number[]
  streams: number[]
  heights: number[]
  raiderClock: number
  decks: DeckRecordValues[]
}

/** A deck's cells as exported: a tile number a cell, and its height in rows. */
export interface DeckCells {
  cells: number[]
  height: number
}

/** A deck's stream decoded (none when it decoded to nothing). */
export interface DeckStream {
  stream: number
  cells?: number[] | null
  height: number
}

/** A waypoint: its row, its column (its top two bits flags), its links' count (signed) and its five links. */
export interface Waypoint {
  row: number
  column: number
  count: number
  links: number[]
}

/** A deck's waypoints in ship.json. */
export interface WaypointsValues {
  at: number
  count: number
  waypoints: Waypoint[]
}

/** A lift stop or start point: its lift (0 for a start point), its deck, row and column. */
export interface LiftStop {
  lift: number
  deck: number
  row: number
  column: number
}

/** A ship's lift stops in ship.json. */
export interface LiftStopsValues {
  at: number
  count: number
  stops: LiftStop[]
}

/** A thing a deck lists: its row, its column (with its robot and variants bits), its type, its bits. */
export interface ListedThing {
  at: number
  row: number
  column: number
  type: number
  bits: number
}

/** ship.json. */
export interface ShipJson {
  records: ShipRecordValues[]
  maps: DeckStream[]
  waypoints: WaypointsValues[]
  stops: LiftStopsValues[]
  listings: ListedThing[]
}

/** The kinds of a table's entries, by size in bits and whether signed. */
export type TableKind = 'u8' | 's8' | 'u16' | 's16' | 'u32'

/** A small table of the original's. */
export interface TableValues {
  kind: TableKind
  entries: number[]
}

/** A robot class's fields, as the class record in names.json names them. */
export interface RobotClassValues {
  turn: number
  slowDown: number
  speedUp: number
  topSpeed: number
  brake: number
  weapon: number
  frameAdd: number
  frameShift: number
  energy: number
  fireDelay: number
  aimOffset: number
  drain: number
  value: number
  body: number
  shotPlaces: number
  contactKind: number
  contactMask: number
  box: number
  fireSound: number
  frameBase: number
  frameOther: number
  number: number
}

/** The robot database's picture: its frame of boxes and where the class's two frames go. */
export interface DatabasePictureValues {
  boxes: { x: number, y: number, step: number }[]
  frames: { x: number, y: number, depth: number }[]
}

/** A contact box: where it starts across and down, and how many masks it covers past the first each way. */
export interface ContactBoxValues {
  across: number
  acrossCount: number
  down: number
  downCount: number
}

/** A clip box: the lines and columns a mob is drawn within. */
export interface ClipBoxValues {
  top: number
  barTop: number
  bottom: number
  left: number
  right: number
}

/** A frame of colour bars. */
export interface BarFrameValues {
  last: number
  down: number
  colours: number[]
}

/** An animation list's entry: a frame, or a command (start again, go on in another list, stop). */
export interface AnimationEntry {
  frame?: boolean
  step?: number
  wait?: number
  restart?: boolean
  jump?: string
  stop?: boolean
}

/** tables.json. */
export interface TablesJson {
  tables: Record<string, TableValues>
  palettes: Record<string, number[]>
  classes: RobotClassValues[]
  shotPlaces: Record<string, number[][]>
  sines: number[]
  database: DatabasePictureValues
  words: number[][]
  globals: Record<string, number>
  boxes: Record<string, ContactBoxValues>
  clips: Record<string, ClipBoxValues>
  barFrames: Record<string, BarFrameValues>
  animations: Record<string, AnimationEntry[]>
  overlayPlaces: Record<string, number[]>
}

/** A frame of the frame table (frames.json): its offset from the object's point and its rectangle on the sheet. */
export interface FrameData {
  dx: number
  dy: number
  wc?: number
  address?: number
  x: number
  y: number
  w: number
  h: number
}

/** A step of a screen's typing (typing.json). */
export interface TypingStep {
  text?: string
  type?: boolean
  letter?: boolean
  wait?: number
  sound?: number
  channel?: number
  done?: string
}

/** typing.json: what each screen types, the letters' entrances by the hook's entry, and the screens' ways. */
export interface TypingData {
  about?: string
  entrances: Record<string, string>
  screens: Record<string, TypingStep[]>
  shadowed?: string[]
  clears?: string[]
  hooks?: Record<string, number>
}

/** One of the alert light's pulses: its animation, its sound, the points an alert level takes. */
export interface AlertPulse {
  list: string
  sound: number
  points: number
}

/** alert.json. */
export interface AlertData {
  about?: string
  pulses: AlertPulse[]
}

/** overlays.json: the overlay pictures' places, and the runs the furniture kinds take, by number. */
export interface OverlaysData {
  about?: string
  places: number[]
  runs: Record<string, number[]>
}

/** A deck's texts by name. */
export interface DeckTexts {
  name: string
  note: string
  title: string
}

/** texts.json. */
export interface TextsData {
  about?: string
  blocks: string[]
  texts: Record<string, [number, number]>
  strings: Record<string, string>
  messageLines: string[]
  descriptions: string[]
  ship: { texts: Record<string, string>, decks: DeckTexts[] }
  written: string[]
}

/** An effect in sounds.json: its length, priority and start in effects.flac. */
export interface EffectData {
  seconds: number
  priority: number
  start: number
}

/** A tune in sounds.json: its length, where it loops, the tune that follows, its priority. */
export interface TuneData {
  seconds: number
  loop: number
  next: number
  priority?: number
}

/** sounds.json. */
export interface SoundsData {
  effects: Record<string, EffectData>
  tunes: Record<string, TuneData>
}

/** One of the pictures the play screen's sprites hold besides the panel. */
export interface PanelPictureData {
  sprite: number
  x: number
  y: number
  sheet: SheetRect
}

/** panel.json. */
export interface PanelData {
  glyphs: SheetRect[]
  top: number
  columns: number[]
  entries: number[]
  pictures: PanelPictureData[]
  colours: Record<string, string[]>
}

/** screen-colours.json: the sprites' colours, and line 100's. */
export interface ScreenColours {
  sprites: string[]
  line100: string[]
}

/** A star some screens sprinkle: [x, y, colour]. */
export type Star = [number, number, number]

// Where the game stands at the start of its title (start.json)

/** Where the random generator stands. */
export interface RandomState {
  taps: number[]
  table: number[]
  sequence: number
  noise: number[]
  noiseAt: number
}

/** The 16-bit fields of the player's game record. */
export type PlayerSixteenBit = 'scoreToAdd' | 'energy' | 'maxEnergy' | 'shownEnergy' | 'shownMax' | 'bonusBits' | 'form' |
  'alert' | 'ship' | 'deck' | 'deckChange' | 'arriveX' | 'arriveY' | 'arriveHeading' | 'spare36' | 'shipsBefore' |
  'inputDevice' | 'shotsFired' | 'robotHits' | 'transfers' | 'robotsDestroyed' | 'raidersDestroyed'

/** The 8-bit fields of the player's game record. */
export type PlayerEightBit = 'shipBit' | 'shipBitDone'

/** Every field of the player's game record. */
export type PlayerField = PlayerSixteenBit | PlayerEightBit | 'score' | 'lift'

/** The player's game record: every field a number. */
export type PlayerValues = Record<PlayerField, number>

/** The stick and fire as the original keeps them. */
export interface ControlsState {
  x: number
  y: number
  angle: number
  fireHeld: number
  fireBefore: number
  firePressed: number
  fireHeldStill: number
}

/** A furniture group's record. */
export interface FurnitureGroupValues {
  kind: number
  mark: number
  kept: number
  first: number
  count: number
  places: number
}

/** The furniture groups: each record, the free list's order and the claimed ring's. */
export interface FurnitureState {
  groups: FurnitureGroupValues[]
  free: number[]
  claimed: number[]
}

/** An entry of the overlay table: its links, its picture (a number on the overlay sheet, or none), cell and flags. */
export interface OverlayEntry {
  next: number
  prev: number
  picture: number | null
  cell: number
  flags: number
  rest: number[]
}

/** The deck as the original holds it: a tile word and an overlay word a cell, and the overlay table by place. */
export interface DeckState {
  tiles: number[]
  heads: number[]
  overlays: Record<string, OverlayEntry>
}

/** The fade: its step, level and target (16 bits), and the palette it fades (a place). */
export interface FadeState {
  step: number
  level: number
  target: number
  palette: number
}

/** The palettes' places: the one shown, the deck's, the flash's, the cleared deck's. */
export interface PalettesState {
  shown: number
  deck: number
  other: number
  cleared: number
}

/** The 16-bit fields of one side of the transfer game. */
export type TransferSideField = 'frames' | 'framesOther' | 'id' | 'sound' | 'colour' | 'colourWord' | 'x' | 'step' |
  'pulsers' | 'row' | 'aim'

/** One side of the transfer game: its numbers, and its circuit on the board (a cell number, or none). */
export type TransferSideValues = Record<TransferSideField, number> & { board: number | null }

/** The 16-bit fields of the transfer game. */
export type TransferField = 'drawX' | 'drawY' | 'result' | 'playerSide' | 'droidPulsers' | 'robotPulsers' | 'active' |
  'move' | 'fire' | 'evaluatedSide' | 'inputSkip' | 'blink'

/** The transfer game: its board, its two sides, the circuit valued for (a cell number, or none), its numbers. */
export type TransferValues = Record<TransferField, number> & {
  board: number[]
  now: TransferSideValues
  other: TransferSideValues
  evaluatedBoard: number | null
}

/** The consoles' state. */
export interface ConsolesState {
  choice: number
  lights: number[]
  robotText: number
  letterShown: number
  databaseState: number
  robotShown: number
  robotLast: number
  letterAt: number
}

/** A high score: the score, the ship it was reached on, three letter codes and the number after them. */
export interface HighScoreEntry {
  score: number
  ship: number
  letters: number[]
  rest: number
}

/** The script state's 16-bit numbers. */
export type ScriptStateField = 'result' | 'lastPick' | 'shared' | 'alarm'

/** The scripts' state: where the last objects were made from, and its numbers. */
export type ScriptsState = Record<ScriptStateField, number> & { madeFrom: number, childMadeFrom: number }

/** The flow's state: a game wanted, the frames a wait, the ships entered, the input device, the ship's record. */
export interface FlowStateValues {
  startWanted: number
  framesPerWait: number
  shipCount: number
  inputDevice: number
  shipRecord: number
}

/** The contact strips' masks. */
export interface StripsState {
  across: number[]
  down: number[]
}

/** The music: the tune asked for, the volume's target and step, the tune playing. */
export interface MusicState {
  number: number
  volumeTarget: number
  volumeStep: number
  playing: number
}

/** The text cursor's 16-bit fields. */
export type TextCursorField = 'x' | 'y' | 'spacing' | 'leading' | 'margin' | 'code' | 'proportional'

/** The text cursor's tables. */
export type TextCursorTable = 'colours' | 'waveDown' | 'waveAcross' | 'waves'

/** Where the text cursor stands: its numbers, its saved place, its font (by name) and its tables. */
export type TextCursorValues = Record<TextCursorField, number> & Record<TextCursorTable, number[]> & {
  saved: number
  font: string | null
}

/** The ship's 16-bit fields as the original keeps them. */
export type ShipSixteenBit = 'palette' | 'band' | 'vertical' | 'robotsLeft' | 'raiderClock' | 'shownDeck' | 'otherDeck' |
  'hum' | 'raiders' | 'waypointCount'

/** The ship's 32-bit fields. */
export type ShipThirtyTwoBit = 'record' | 'deckRecord' | 'waypoints' | 'furniture'

/** The ship's lists. */
export type ShipList = 'tables' | 'limits' | 'streams' | 'heights' | 'names' | 'notes' | 'robots' | 'lists'

/** The ship as the original keeps it. */
export type ShipState = Record<ShipSixteenBit | ShipThirtyTwoBit, number> & Record<ShipList, number[]>

/** The view's 16-bit fields. */
export type ViewField = 'x' | 'y' | 'step' | 'topLimit' | 'ringTop' | 'rowsToDraw' | 'rowTop' | 'rowBottom' | 'ringRowTop'

/** The view: its numbers, and the map row its ring starts at (none). */
export type ViewState = Record<ViewField, number> & { ringRow: number | null }

/** start.json: where the game stands at the start of its title, every concept's values. */
export interface StartState {
  random: RandomState
  player: PlayerValues
  template: Partial<PlayerValues>
  flags: number[]
  controls: ControlsState
  clock: number
  furniture: FurnitureState
  /** The mobs as the original's census saves them (the title has none). */
  mobs: unknown
  deck: DeckState
  ship: ShipState
  view: ViewState
  fade: FadeState
  palettes: PalettesState
  transfer: TransferValues
  consoles: ConsolesState
  highScores: HighScoreEntry[]
  scripts: ScriptsState
  flowState: FlowStateValues
  strips: StripsState
  music: MusicState
  listings: Record<string, number>
  text: TextCursorValues
}

// What a player is sent of the game

/** The screens a player can be at. */
export type ScreenMode = 'title' | 'clear' | 'getReady' | 'play' | 'static' | 'lift' | 'console' | 'deckPlans' |
  'deckReport' | 'database' | 'shipReport' | 'transfer' | 'highScores'

/** What a screen shows besides. */
export interface ScreenData {
  stars?: boolean
}

/**
 * A picture as the clients draw an object: [way of drawing, frame, x, y, depth, colour, clip top, bottom, left, right,
 * offset, base, step] (see src/ObjectPainter).
 */
export type Picture = [number, number, number, number, number, number, number, number, number, number, number, number, number]

/** A letter as the clients take it: [code, x, y, font, ink, waves], the ink and waves numbers into the tables sent. */
export type LetterEntry = [number, number, number, string | null, number, number]

/** A block of pixels drawn onto the screen, a colour a hex digit. */
export interface PixelBlock {
  x: number
  y: number
  width: number
  height: number
  hex: string
}

/** What stays on the screen, in drawing order: a letter, a picture, a block of pixels. */
export type RecordEntry = ['l', LetterEntry] | ['b', Picture] | ['p', PixelBlock]

/** A colour bars' line: [line, colour 2, colour 3], each 12-bit RGB as hex, or none. */
export type BarLine = [number, string | null, string | null]

/** A cell with furniture laid on it: [tile number, [[overlay picture, flags], ...]], the top one first. */
export type FurnishedCell = [number, [number | null, number][]]

/** The panel's values. */
export interface PanelValues {
  score: string
  energy: number
  most: number
  form: number
  alert: number
}

/** What a player's screen shows: what stays on it, and the letters' ink and wave tables it names. */
export interface DisplaySnapshot {
  record: RecordEntry[]
  inks: string[]
  waves: number[][]
  bars: BarLine[]
}

/** The deck a player plays on, on its view. */
export interface DeckScene {
  deck: number
  palette: number
  deckColours: string[]
  cleared: boolean
  scrollY: number
  cells: Record<string, FurnishedCell>
  panel: PanelValues
}

/** What a player sees: its screen and, on a deck, the deck (see server/game/Scene). */
export type SceneSnapshot = DisplaySnapshot & Partial<DeckScene> & {
  mode: ScreenMode
  screenData: ScreenData | null
  tune: number
  objects: Picture[]
  colours: string[] | null
}

/** The game as a player is sent it: the ticks run and its own scene. */
export type VoyageView = SceneSnapshot & { ticks: number }

/** Every player's scene. */
export interface VoyageSnapshot {
  ticks: number
  scenes: SceneSnapshot[]
}

// What the page sends

/**
 * What the player holds: the stick (x and y -1, 0 or 1, y down), fire, pause (Help) and quit (Esc). A type of plain
 * fields, as the messages carry it.
 */
export type PlayerInput = {
  x: number
  y: number
  fire: boolean
  pause: boolean
  quit: boolean
}

// What the server raises for a player's sound

/** A cue for a player's sound: an effect on a channel, the deck's hum, the volume faded, every sound stopped. */
export type SoundCue =
  | { name: 'sound', data: { number: number, channel: number } }
  | { name: 'hum', data: { number: number } }
  | { name: 'volume', data: { target: number, step: number } }
  | { name: 'silence', data: Record<string, never> }
