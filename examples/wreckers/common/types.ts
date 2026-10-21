// The shapes client and server both see: the data files the station is built from and the page draws from, what a
// player's page sends (what is held, the actions), the station's events and what each carries, and the state the
// server sends (the station's snapshot). Plain data only: nothing of Tenkai or the browser.

import type { Station } from './Station.ts'

// ---- The data files (data/<name>.json, made by the tools from the original) ----

/** A step of a movement script: `[dx, dy, dz, frame]`. */
export type ScriptStep = [number, number, number, number]

/** A movement script: its steps, the animation it leaves the character in, and the original's flags. */
export interface MoveScript {
  next: number
  flags: number
  steps: ScriptStep[]
}

/** A character's movement: the original's table (12 commands to an animation) and its scripts by number. */
export interface MoveScripts {
  table: number[][]
  scripts: Record<string, MoveScript>
}

/** A character's sprite sheet's frames and its movement. */
export interface CharacterData extends MoveScripts {
  frameWidth: number
  frameHeight: number
  frames: number
  mirrored: number
}

/** A box on the map, low edges inside (a type, so the world takes the zones and colliders made of it). */
export type MapBox = {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** A rectangle on a picture or the screen. */
export interface PictureRect {
  x: number
  y: number
  width: number
  height: number
}

/** A point on the screen. */
export interface ScreenPoint {
  x: number
  y: number
}

/** A line of a screen's frame. */
export interface ScreenLine {
  vertical: boolean
  x: number
  y: number
  length: number
  colour: number
  /** Where it is drawn, as the original's screen offset (the menu's and the scanner's). */
  at?: string
}

/** A text of the original's text table placed on a screen, with its back buffer offset (`$` and hex digits). */
export interface PlacedText {
  text: number
  colour: number
  x: number
  y: number
  offset: string
}

/** An icon of the icon sheet placed on a screen. */
export interface PlacedIcon {
  icon: number
  x: number
  y: number
  offset?: string
}

/** A hotspot of a screen: its number, its parameter and group, and its box. */
export interface ScreenHotspot extends MapBox {
  n: number
  parameter?: number
  group?: number
}

/** data/world.json: the decks, the zones and the colliders with the original's types. */
export interface WorldData {
  decks: { name: string, z0: number, z1: number, floor: number }[]
  zones: (MapBox & { name: string, id: number, deck: string, z0: number, z1: number })[]
  colliders: (MapBox & { region: string, type: number })[]
}

/** data/shots.json: the shots' frames, the muzzles by weapon and facing, and where shots stop. */
export interface ShotsData {
  frameWidth: number
  frameHeight: number
  muzzle: number[][][]
  stops: number[]
}

/** A stop of a lift or shuttle (data/lifts.json). */
export interface LiftStop {
  type: number
  car: number
  end: string
  board: [number, number]
  door: { offset: number, closed: number, open: number }
}

/** A lift car or shuttle (data/lifts.json). */
export interface LiftCar {
  shuttle: boolean
  zone: number
  start: [number, number, number]
  end: string
}

/** A car's path: its step and its two ends (data/lifts.json). */
export interface LiftPath {
  step: [number, number, number]
  A: [number, number, number]
  B: [number, number, number]
}

/** How a rider sits in a car and when he arrives (data/lifts.json). */
export interface LiftRider {
  offset: [number, number, number]
  zone: number
  ride: [number, number]
  arrive: [number, number]
}

/** data/lifts.json */
export interface LiftsData {
  stops: LiftStop[]
  cars: LiftCar[]
  paths: LiftPath[]
  riders: LiftRider[]
}

/** data/aliens.json: their frames and scripts, the plasmozomb's, the waves, the landing places, the patrols. */
export interface AliensData extends CharacterData {
  zombieFaces: number[]
  heights: number[]
  zombie: Record<string, MoveScript>
  waves: number[][]
  directions: number[][]
  landing: number[][][]
  patrol: number[][][]
  doors: number[][]
  graph: { upper: number[], lower: number[] }
  damage: number[][]
}

/** data/messages.json: the status lines, the word table, the numbers, the game over texts and the text table. */
export interface MessagesData {
  status: string[]
  words: string[]
  numbers: string[]
  gameOver: string[]
  text: string[]
}

/** A cryo pod (data/officers.json): its map offset, its tiles closed and open, and its box. */
export interface PodData extends MapBox {
  offset: number
  closed: [number, number]
  open: [number, number]
}

/** data/officers.json */
export interface OfficersData {
  stats: number[][]
  traits: number[][]
  colours: number[][]
  palette: string[]
  pods: PodData[]
}

/** A droid's starting record (data/droids.json). */
export interface DroidEntityData {
  state: number
  zone: number
  x: number
  y: number
  z: number
  e: number
  f: number
}

/** data/droids.json */
export interface DroidsData extends CharacterData {
  cleanerScripts: Record<string, MoveScript>
  models: number[]
  entities: DroidEntityData[]
  stats: number[][]
  build: number[]
  fight: number[][]
  queue: number[][]
  pad: [number, number]
  slots: { empty: number, offset: number }[]
}

/** A box where an officer coming in from outside is put back (data/outside.json). */
export interface ReentryBox {
  x1: number
  x2: number
  y1: number
  y2: number
  type: number
}

/** data/outside.json */
export interface OutsideData {
  stars: number[][]
  arrow: { frameWidth: number, frameHeight: number, places: [number, number][] }
  reentry: Record<string, ReentryBox[]>
  doors: { stop: number, offset: number, hatch: boolean }[]
  doorZones: number[]
  pictures: number[][][]
}

/** data/battlepod.json */
export interface BattlepodData {
  stick: number[][]
  nozzle: number[][]
  beamOrigin: number[][]
  arcs: number[][][]
  catchBox: number[][]
  quarterSine: number[]
  sine: number[]
  sineBefore: number[]
  wobble: number[]
  sporeFrames: number[]
  start: { x: number, y: number, facing: number, trail: number[][], phase: number, lockout: number, hold: number }
  stars: number[][]
  palette: string[]
}

/** A room of the map screen: its zone and its box. */
export interface ScreenRoom extends MapBox {
  zone: number
}

/** An icon's pictures by state (data/screens.json). */
export interface IconLook {
  normal: number
  on?: number
  picking?: number
}

/** data/screens.json: the map and information screens. */
export interface ScreensData {
  palette: string[]
  icons: { modes012: PlacedIcon[], looks: Record<string, IconLook> }
  markers: { sheet: string, selected: string, selectedCycle: number[], size: [number, number], offset: [number, number] }
  faces: { sheet: string, mode1: [number, number], mode2: [number, number] }
  rooms: ScreenRoom[]
  zones: (PictureRect & { zone: number })[]
  hotspots: ScreenHotspot[]
  texts: { labels: PlacedText[], values: PlacedText[] }
  bars: { colours: { top: number, lower: number }[], x: number, y: number[], height: number }
  speechReset: number[]
}

/** A placed text without an offset (the terminals' and the dossier's). */
export interface TextAt {
  text: number
  colour: number
  x: number
  y: number
}

/** data/terminals.json: the data terminals, the promotion letter and the consoles that open them. */
export interface TerminalsData {
  palette: string[]
  letterPalette: string[]
  sheet: {
    portraits: PictureRect[]
    seal: PictureRect
    wings: PictureRect[]
    emblems: PictureRect[]
    desk: PictureRect
    monitor: PictureRect[]
  }
  terminal: {
    view: PictureRect
    icon: { icon: number, x: number, y: number, hotspot: [number, number, number, number] }
    lines: ScreenLine[]
    desk: ScreenPoint
    monitor: ScreenPoint
    layout: TextAt[]
    normal: number
    countdown: number
    status: { x: number, y: number, colour: number }
    zones: number[][]
  }
  letter: {
    layout: TextAt[]
    small: TextAt
    portrait: ScreenPoint
    seal: ScreenPoint
    badge: { y: number, wings: [number, number], emblem: number }
  }
  consoles: (MapBox & { zone: number, type: number })[]
}

/** data/map.json: the map's tiles, a row of `width` after another. */
export interface MapData {
  width: number
  height: number
  tiles: number[]
}

/** An occluder (data/occluders.json): a piece of the map drawn over the characters behind it in its zone. */
export interface OccluderData extends PictureRect {
  zone: string
  sx: number
  sy: number
  tx: number
  ty: number
  /** The cryo pod whose door it is: it applies only while the pod is closed. */
  pod?: number
}

/** data/map-screen.json */
export interface MapScreenData {
  palette: string[]
  zones: PictureRect[]
}

/** data/bulb-screens.json */
export interface BulbScreensData {
  height: number
  critical: ScreenPoint
}

/** data/commander.json */
export interface CommanderData {
  height: number
  deceased: PictureRect[]
}

/** An effect of data/sounds.json: its file, the channels the original plays it on, what it is, and its loop. */
export interface EffectFile {
  file: string
  channel: string | null
  what: string
  loopStart?: number
  loopEnd?: number
}

/** A tune of data/sounds.json: its file, whether it ends, and its loop. */
export interface TuneFile {
  file: string
  ends: boolean
  loopStart?: number
  loopEnd?: number
}

/** data/sounds.json (tools/remake_assets.ts writes it). */
export interface SoundsData {
  effects: Record<string, EffectFile>
  tunes: Record<string, TuneFile>
}

/** data/factory.json */
export interface FactoryData {
  height: number
  pictures: PictureRect
}

/** data/menu.json: the game control menu. */
export interface MenuData {
  palette: string[]
  view: PictureRect
  lines: ScreenLine[]
  mark: { x: number, y: number, width: number, planes: number }
  texts: PlacedText[]
  icons: (PlacedIcon & { name: string })[]
  routines: string[]
  hotspots: ScreenHotspot[]
  labelColour: number
  highlight: number
  panelText: number
  errorBase: number
  pressed: number
  directoryPressed: number
  desk: ScreenPoint
  monitor: ScreenPoint
}

/** data/scanner.json: the long range scanner. */
export interface ScannerData {
  palette: string[]
  grid: PictureRect & { colour: number }
  lines: ScreenLine[]
  cross: { y: number, x: number, yAt: string, xAt: string }
  trail: number[]
  directions: number[][]
  beep: { id: number, channel: number }
  labels: { digit: number, offset: string, x: number, y: number, right: boolean }[]
  labelClear: { y: number, height: number, columns: number[][] }
  podWords: number[]
  name: { offset: string, x: number, y: number, colour: number }
  icon: PlacedIcon
  hotspots: ScreenHotspot[]
}

/** data/dossier.json: the officer dossier. */
export interface DossierData {
  layouts: TextAt[][]
  lines: ScreenLine[]
  colours: number[]
  palette: string[]
  paletteB: string[]
  portraits: (PictureRect & { pixels: number[] })[]
  /** The large font's rows of bits, a glyph a list (null for none: the page cleans them, Tenkai's FontCleaner). */
  glyphs: Array<number[] | null>
  icons: { icon: number, x: number, y: number, pixels: number[] }[]
}

/** data/frontend.json: the title, the end sequences, the high score table and the front end's font. */
export interface FrontendData {
  title: {
    palettes: { black: string[], title: string[], station: string[] }
    logoOrder: number[]
    scrollerRanges: number[][]
    scrollerLines: number
    scrollerWrap: number
    remakeRanges: number[][]
    creditPages: number[][]
    creditFont: number[][]
    creditPlanes: number[][]
  }
  end: {
    palette: string[]
    steps: number[][]
    frames: Record<string, { y: number, w: number, h: number }>
    texts: { bulb: string[], destruct: string[] }
    bulbWords: string[]
  }
  hiscore: {
    palette: string[]
    header: string
    enterName: string
    disk: string[]
    entries: string[]
    lineColours: number[]
    waypoints: number[][]
    waypoint: number
    keys: number[]
  }
  font: { glyphs: Array<number[] | null>, ascii: number[] }
}

/** data/palette.json: the station's 16 colours. */
export type PaletteData = string[]

/** The data the station is built from, by file name (`terminals` only on the server, for the STATUS line). */
export interface StationData {
  world: WorldData
  officer: CharacterData
  shots: ShotsData
  lifts: LiftsData
  aliens: AliensData
  messages: MessagesData
  officers: OfficersData
  droids: DroidsData
  outside: OutsideData
  battlepod: BattlepodData
  screens: ScreensData
  terminals?: TerminalsData
}

/** Every table the page loads (data/<name>.json), by name. */
export interface TablesData {
  map: MapData
  world: WorldData
  officer: CharacterData
  occluders: OccluderData[]
  shots: ShotsData
  lifts: LiftsData
  aliens: AliensData
  messages: MessagesData
  'map-screen': MapScreenData
  'bulb-screens': BulbScreensData
  officers: OfficersData
  commander: CommanderData
  sounds: SoundsData
  droids: DroidsData
  factory: FactoryData
  outside: OutsideData
  battlepod: BattlepodData
  screens: ScreensData
  terminals: TerminalsData
  menu: MenuData
  scanner: ScannerData
  dossier: DossierData
}

/** A table by its name, parsed (the checks are given one: from the files in Node, through the page in a browser). */
export type TableLoader = <N extends keyof TablesData>(name: N) => TablesData[N]

// ---- What a player's page sends ----

/** What a player holds: the four screen directions and fire. */
export interface StickInput {
  up: boolean
  down: boolean
  left: boolean
  right: boolean
  fire: boolean
}

/** The player's window in game pixels, and where the officer sits in it (src/Layout.ts). */
export interface ViewWindow {
  width: number
  height: number
  focusX: number
  focusY: number
}

/** The map and information screens' actions by name (`{ map: name }`). */
export type MapAction = 'select' | 'choose' | 'quit' | 'leave' | 'view' | 'info' | 'pickRoom' | 'toggleView' | 'order'

/**
 * A key or a HUD button a player presses, as the station decides what it does (common/SeatKeys.ts): a slot's map
 * (with its number), back to play, the menu, the scanner, the archive, View Droid, the map, move, the scanner and
 * lifeforce panels, and continue (fire or a click with the officer dead).
 */
export type SeatKey = 'slot' | 'quit' | 'gameMenu' | 'longRange' | 'archive' | 'view' | 'map' | 'move' | 'scannerPanel' | 'menuPanel' | 'continue'

/** The full screens a page opens or closes (ScreenMode's fields). */
export interface ScreenModeFields {
  console: number | null
  factory: boolean
  terminal: boolean
  archive: boolean
  menu: boolean
  scanner: boolean
  letter: boolean
}

/**
 * What a player does besides moving and firing, done by the station at once (`Station.act`): any of these
 * together, each by its field. (A type, so it is a Tenkai action's fields as it is sent.)
 */
export type StationAction = {
  /** Officer k woken for the player (the commander screen's choice). */
  wake?: number
  /** The player's window, for streaming. */
  window?: ViewWindow
  /** The player's officer leaves play (to the commander screen). */
  leave?: boolean
  /** A map or information screen's action, with `n` (select, choose) or `zone` (order); `click` for its sound. */
  map?: MapAction
  n?: number
  zone?: number
  click?: boolean
  /** The map closed. */
  mapQuit?: boolean
  /** The player's screens as a page sets them (the station's keys decide them: not read). */
  mode?: Partial<ScreenModeFields>
  /** The officer stands until the keys are let go. */
  waitRelease?: boolean
  /** The bulb console's slider set from a pointer height. */
  slider?: 'x' | 'y'
  y?: number
  /** A key of the original's key table (common/SeatKeys.ts), with `n` for a slot. */
  key?: SeatKey
  /** A droid commissioned at the factory desk. */
  commission?: { port: number, type: number }
  newGame?: boolean
  over?: boolean
  letterDone?: boolean
  /** A test set-up by name (?test=battlepod). */
  test?: string
  /** For the test scripts: the officer moved, or killed. */
  place?: [number, number, number]
  die?: boolean
}

/** An action of the sector (server/Sector.ts): the game held or let go, one tick at once, or the station's. */
export type SectorAction = StationAction & {
  freeze?: boolean
  tickOnce?: boolean
}

/** A player's command for a tick, as the station is given it: what they hold and their actions due. */
export interface StationCommand extends StickInput {
  player: number
  actions?: StationAction[]
  [field: string]: unknown
}

// ---- The station's events ----

/** A status line message: a message of the original's table by number (with its parameter), or a text. */
export type StatusMessage = { id: number, param?: number } | { text: string }

/** A sound effect: its number, its channel (the effect's own when not given) and its rate (the droid's voice). */
export interface SoundEffect {
  id: number
  channel?: number
  rate?: number
}

/** How the game was lost: a bulb exploded (its number), or the self-destruct ran out. */
export interface LostEvent {
  text: 'bulb' | 'destruct'
  bulb: number
}

/** The events a page is sent, by name, with what each carries. */
export interface SentEvents {
  message: StatusMessage
  sound: SoundEffect
  /** A tune by number. */
  tune: number
  'stop tune': undefined
  silence: undefined
  /** The vacant slot's noise. */
  noise: undefined
  /** A plasmozomb's tread shakes the view for so many frames. */
  shake: number
  terminal: undefined
  letter: { officer: number, rank: number }
  'factory desk': undefined
  left: { allDead: boolean }
  lost: LostEvent
  hatch: undefined
  'all dead': undefined
}

/** The events the station acts on itself, by name, with what each carries (the officer it is for, if any). */
export interface OwnEvents {
  console: { collider: unknown, officer?: number }
  bulb: { number: number, officer?: number }
  factory: { text?: string, officer?: number }
  'suit dead': undefined
  promote: undefined
  /** A bulb exploded: its number. */
  exploded: number
}

/** Every event of the station, by name. */
export type StationEvents = SentEvents & OwnEvents

/** An event's name. */
export type EventName = keyof StationEvents

/** What an event carries as it is raised: an event sent to a page may name the officer whose player it is for. */
export type EventData<N extends EventName> = N extends keyof OwnEvents ? OwnEvents[N] : N extends keyof SentEvents ? (SentEvents[N] extends object ? SentEvents[N] & { officer?: number } : SentEvents[N]) : never

/** How a part raises an event: `emit(name, data)`, the data left out for an event that carries none. */
export type Emit = <N extends EventName>(name: N, data?: EventData<N>) => unknown

/** An event a page is sent, as `[name, data]`. */
export type SentEventArgs = { [N in keyof SentEvents]: undefined extends SentEvents[N] ? [name: N, data?: SentEvents[N]] : [name: N, data: SentEvents[N]] }[keyof SentEvents]

/** The station's sounds for one player or everyone. */
export interface StationSound {
  effect (id: number, channel?: number): void
  playTune (n: number): void
  stopTune (): void
  silence (): void
}

// ---- Shared shapes ----

/** A sound a screen asks for: an effect on a channel, or (`stop`) every channel silenced. */
export type ScreenSound = { stop?: false, id: number, channel: number } | { stop: true, id?: undefined, channel?: undefined }

/**
 * What a screen's action asks of the game (the menu, the scanner, the map and information screens): its sounds in
 * order, and as they apply the tune to play, leaving for play, and a new game.
 */
export interface ScreenResult {
  sounds: ScreenSound[]
  tune?: number
  quit?: boolean
  newGame?: boolean
}

/** A view's origin on the map: the top left of the original's 256 by 128 view, with the player's window if known. */
export interface ViewOrigin {
  x: number
  y: number
  window?: ViewWindow | null
}

/** How the aliens and droids see an officer. */
export interface OfficerSight {
  k?: number
  x: number
  y: number
  z: number
  zone: number | undefined
  anim: number
  alive: boolean
  exposed: boolean
}

/** A point on the map. */
export interface MapPoint {
  x: number
  y: number
}

/** An entity as the map and information screens read it (or `{ state: 0xff }` for none). */
export interface ScreenEntity {
  state: number
  zone?: number
  destination?: number
  mapX?: number
  mapY?: number
  cls?: number
  stats?: number[]
}

/** The game as a player's screens read it. */
export interface ScreenState {
  tick: number
  entities: ScreenEntity[]
  hull: { mapX: number, mapY: number }[]
  counts: number[]
  suit: boolean
  officer: number
  /** The officer's state (0x0f lying dead), when the station gives it. */
  officerState?: number
}

// ---- The state the server sends ----

/** The station's whole state as plain data (`Station.snapshot`). */
export type StationSnapshot = ReturnType<Station['snapshot']>

/** The Battlepod's drawing, sent only to its pilot. */
export type BattlepodDrawing = 'drawn' | 'stars' | 'trail'

/** The station as a player is sent it: its snapshot, the Battlepod's drawing only for its pilot. */
export type StationView = Omit<StationSnapshot, 'battlepod'> & {
  battlepod: Omit<StationSnapshot['battlepod'], BattlepodDrawing> & Partial<Pick<StationSnapshot['battlepod'], BattlepodDrawing>>
}

/** What the server sends a player (server/Sector.ts): the game's tick count, its players, and the station. */
export interface SectorView {
  ticks: number
  players: { number: number, name: string, place: number }[]
  places: StationView[]
}
