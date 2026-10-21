// What the server and the page both see: the data files the game loads (written by tools/export.py,
// tools/export_tables.py, tools/export-sound.ts, tools/export-explosions.ts and tools/bake-factory.ts), the records
// of the battle and their snapshots, the state the server sends (DuneGame's snapshot, each player's view of it),
// the orders the page sends, and the battle's events.

import type { Bullets } from './Bullets.ts'
import type { BattleRules } from './BattleRules.ts'
import type { Campaign } from './Campaign.ts'
import type { ComputerPlayer } from './ComputerPlayer.ts'
import type { GameClock } from './GameClock.ts'
import type { GameSpeed } from './GameSpeed.ts'
import type { GroundAnimations } from './GroundAnimations.ts'
import type { House } from './House.ts'
import type { HouseLoop } from './HouseLoop.ts'
import type { Random } from './Random.ts'
import type { Reinforcements } from './Reinforcements.ts'
import type { ScriptEngine } from './ScriptEngine.ts'
import type { Spice } from './Spice.ts'
import type { Starport } from './Starport.ts'
import type { Structure } from './Structure.ts'
import type { StructureLoop } from './StructureLoop.ts'
import type { Teams } from './Teams.ts'
import type { Unit } from './Unit.ts'
import type { Warnings } from './Warnings.ts'

// ---- The data files

/** One of the program's tables (tools/export_tables.py): what its fields are, and a record per type number. */
export interface TypeTable<T> {
  fields: string
  types: Record<string, T> | T[]
}

/** What units and structures share in the program's object table (units.json, structures.json). */
export interface ObjectInfo {
  name: string
  stringIdAbbrev: number
  stringIdFull: number
  wsa: string
  objectFlags: number
  spawnChance: number
  hitpoints: number
  fogUncoverRadius: number
  spriteId: number
  buildCredits: number
  buildTime: number
  availableCampaign: number
  structuresRequired: number
  sortPriority: number
  upgradeLevelRequired: number
  actionsPlayer: number[]
  available: number
  hintStringId: number
  priorityBuild: number
  priorityTarget: number
  availableHouse: number
}

/** A unit type (units.json). */
export interface UnitInfo extends ObjectInfo {
  indexStart: number
  indexEnd: number
  unitFlags: number
  dimension: number
  word30: number
  movementType: number
  movementName: string
  animationSpeed: number
  movingSpeedFactor: number
  turningSpeed: number
  groundSpriteId: number
  turretSpriteId: number
  actionAI: number
  displayMode: number
  destroyedSpriteId: number
  fireDelay: number
  fireDistance: number
  damage: number
  explosionType: number
  bulletType: number
  bulletSound: number
}

/** An animation step of a structure: [command, parameter]. */
export type AnimationStep = [number, number]

/** A structure type (structures.json). */
export interface StructureInfo extends ObjectInfo {
  enterFilter: number
  creditsStorage: number
  powerUsage: number
  layout: number
  size: [number, number]
  iconGroup: number
  animationPointers: number[]
  /** For each state (idle, busy, ready), its animation's steps */
  animations: AnimationStep[][]
  buildableUnits: number[]
  upgradeCampaign: number[]
}

/** A kind of ground (landscape.json). */
export interface LandscapeInfo {
  stringId: number
  word1: number
  /** How fast each movement type crosses it, 0 to 255 */
  movementSpeed: number[]
  letUnitWobble: number
  isValidForStructure: number
  isSand: number
  isValidForStructure2: number
  canBecomeSpice: number
  craterType: number
  radarColour: number
  spriteId: number
  word13: number
}

/** A house (houses.json). */
export interface HouseInfo {
  name: string
  toughness: number
  degradingChance: number
  degradingAmount: number
  minSpeechQuality: number
  specialCountDown: number
  starportDeliveryTime: number
  prefixChar: string
  specialWeapon: number
  musicWin: number
  musicLose: number
  musicBriefing: number
  voiceFilename: string
}

/** A unit action (actions.json). */
export interface ActionInfo {
  name: string
  stringId: number
  switchType: number
  selectionType: number
  soundId: number
}

/** ICON.MAP (iconmap.json): the tile groups' starts, and the words themselves. */
export interface IconMapFile {
  note: string
  groups: number[]
  words: number[]
}

/** An explosion's command: its name and parameter (tools/export-explosions.ts). */
export type ExplosionCommand = [string, number]

/** explosions.json (tools/export-explosions.ts): each explosion type's command list. */
export interface ExplosionsFile {
  note: string
  types: ExplosionCommand[][]
}

/** An EMC script (scripts/*_EMC.json, tools/export.py): each type's entry, the code words, its texts. */
export interface ScriptFile {
  file: string
  order: number[]
  code: number[]
  text: string[]
}

/** The tables a battle is built from, as loaded. */
export interface BattleTables {
  units: TypeTable<UnitInfo>
  structures: TypeTable<StructureInfo>
  landscape: TypeTable<LandscapeInfo>
  houses: TypeTable<HouseInfo>
  actions: TypeTable<ActionInfo>
  iconmap: IconMapFile
  explosions?: ExplosionsFile
  build?: ScriptFile
  team?: ScriptFile
}

/** A scenario's [BASIC] section. */
export interface ScenarioBasic {
  LosePicture: string
  WinPicture: string
  BriefPicture: string
  TimeOut: number
  MapScale: number
  CursorPos: number
  TacticalPos: number
  LoseFlags: number
  WinFlags: number
}

/** A scenario's [MAP]: the spice fields and blooms, and the map generator's seed. */
export interface ScenarioMap {
  field?: number[]
  bloom?: number[]
  seed: number
}

/** A house's section of a scenario. */
export interface ScenarioHouse {
  house: number
  Quota: number
  Credits: number
  Brain: string
  MaxUnit: number
}

/** A unit type the starport sells, and how many. */
export interface ScenarioChoam {
  unitType: number
  unit: string
  count: number
}

/** A team of a scenario's [TEAMS]. */
export interface ScenarioTeam {
  team: number
  house: number
  houseName: string
  ai: string
  movement: string
  min: number
  max: number
}

/** What a scenario places for a house: its id, type and position. */
export interface ScenarioThing {
  id: number
  house: number
  houseName: string
  type: number
  typeName: string
  hitpoints: number
  position: number
  x: number
  y: number
}

/** A unit a scenario places. */
export interface ScenarioUnit extends ScenarioThing {
  facing: number
  action: number
  actionName: string
}

/** A slab or wall a scenario lays. */
export interface ScenarioConcrete {
  position: number
  x: number
  y: number
  house: number
  houseName: string
  type: number
  typeName: string
}

/** A reinforcement a scenario sends. */
export interface ScenarioReinforcement {
  number: number
  house: number
  houseName: string
  type: number
  typeName: string
  location: number
  locationName: string
  time: number
  flag: number
}

/** A scenario (scenarios/SCEN?nnn.json, tools/scenario.py). */
export interface Scenario {
  basic: ScenarioBasic
  map: ScenarioMap
  houses: Record<string, ScenarioHouse>
  choam?: Record<string, ScenarioChoam>
  teams?: ScenarioTeam[]
  units?: ScenarioUnit[]
  structures?: ScenarioThing[]
  concrete?: ScenarioConcrete[]
  reinforcements?: ScenarioReinforcement[]
}

/** An INI file of strings (REGION?.INI): sections of keys. */
export type IniFile = Record<string, Record<string, string>>

/** An instrument of effects.json: its WAV, the rate its note 60 plays at, its attack and loop in samples. */
export interface SoundInstrument {
  file: string
  rate: number
  attack: number
  loop: number
  tune: number
}

/** A sound effect by the Amiga's id: its instrument, note, rate relative to the WAV, duration and velocity. */
export interface SoundEffect {
  program: number
  note: number
  rate: number
  duration: number
  velocity: number
}

/** A note of the ambient track. */
export interface MusicNote {
  note: number
  channel: number
  duration: number
}

/** sound/effects.json (tools/export-sound.ts). */
export interface SoundFile {
  note: string
  instruments: Record<string, SoundInstrument>
  effects: Record<string, SoundEffect>
  /** Ids played as a row of parts */
  phrases: Record<string, number[]>
  music: MusicNote[]
}

/** A box on the screen. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** A run of colours from a palette entry on. */
export interface PaletteBand {
  from: number
  colours: string[]
  /** The factory's picture band: the item colours */
  itemColours?: number[]
}

/** A factory window's button: where it is pressed, and its held-down picture. */
export interface FactoryButton extends Box {
  hit: Box
  picture: string
}

/** factory/factory.json (tools/bake-factory.ts). */
export interface FactoryLayout {
  note: string
  /** The window's bands: the top's, the caption's, the picture's (with the item's colours), the strip's */
  palettes: [PaletteBand, PaletteBand, PaletteBand & { itemColours: number[] }, PaletteBand]
  picture: Box
  caption: Box & { fill: number }
  strip: { x: number, y: number, step: number, slots: number, frame: number }
  buttons: Record<'buildthis' | 'resume' | 'left' | 'right', FactoryButton>
}

/** A font (fonts/*.json, tools/export.py). */
export interface FontFile {
  file: string
  cellWidth: number
  cellHeight: number
  height: number
  characters: Record<string, number>
  widths: number[]
  tops: number[]
  layers: Record<string, number[][]>
  note: string
}

/** A frame of a shape file's atlas. */
export interface ShapeFrame {
  x: number
  y: number
  w: number
  h: number
  masked: boolean
  flags: number
  planes: number
}

/** A shape file (shapes/*.json, tools/export.py): its frames in the atlas. */
export interface ShapeFile {
  file: string
  palette: string
  frames: ShapeFrame[]
  transparency: string
}

/** palette.json: the game's palette and each picture's, as CSS colours. */
export type PaletteFile = Record<string, string[]>

/** screen-palettes.json: the play screen's bands of lines. */
export interface ScreenPalettesFile {
  _note: string
  regions: PaletteBand[]
}

/** A widget of the play screen (widgets.json, tools/export_widgets.py). */
export interface Widget {
  index: number
  click: string
  string: number
  flags: number
  key: number
  x: number
  y: number
  width: number
  height: number
  extra: number[]
}

/** widgets.json. */
export interface WidgetsFile {
  note: string
  widgets: Widget[]
}

/** regions/rgnclk.json: which region each place on the map of Dune is. */
export interface RegionClicks {
  note: string
  x: number
  y: number
  width: number
  height: number
  scale: number
  regions: number[]
}

/** A Mentat's help topic. */
export interface MentatTopic {
  title: string
  digits: string
  offset: number
  campaign: number
  text: string
}

/** strings/MENTAT?_ENG.json. */
export interface MentatTopics {
  info: number[]
  topics: MentatTopic[]
}

// ---- The battle's records

/** The data fields of a class: its properties that are not methods. */
export type FieldsOf<T> = { [K in keyof T as T[K] extends (...args: never[]) => unknown ? never : K]: T[K] }

/** What a unit attacks: a unit, a structure or a tile. */
export interface Target {
  unit?: number
  structure?: number
  tile?: number
}

/** A carryall's job: the unit it fetches or carries, where to, whether it has it, the structure it goes into. */
export interface CarryJob {
  unit: number
  to: number
  lifted: boolean
  into?: number
}

/** An ornithopter's flight. */
export interface ThopterFlight {
  away: boolean
  next: number
  turns: number
  facing: number
}

/** A frigate's job: its starport, the unit types it brings, where it leaves from. */
export interface FrigateJob {
  starport: number
  cargo: number[]
  exit: number
}

/** What a structure has in production: a structure (a yard's, with its id once made) or a unit. */
export interface InProduction {
  kind: 'structure' | 'unit'
  type: number
  id?: number
}

/** A structure's animation running: its steps, the step it is at, the game tick of the next. */
export interface StructureAnimation {
  commands: AnimationStep[]
  current: number
  next: number
}

/** What a factory offers: a bit per item it may build now, and per item waiting for a structure; a starport's prices and stock. */
export interface BuildOptions {
  mask: number
  waiting: number
  /** A starport's prices by unit type */
  prices?: Record<number, number>
  stock?: number[]
  pending?: number
  timeLeft?: number
}

/** A unit as saved and sent: every field it has, its tile, and whether it holds its tile on the map. */
export type UnitSnapshot = FieldsOf<Unit> & { holds?: boolean }

/** A structure as saved and sent: every field it has, its script engine's state and the tiles it covers. */
export type StructureSnapshot = Omit<FieldsOf<Structure>, 'script'> & { script: ScriptEngineSnapshot }

export type ScriptEngineSnapshot = ReturnType<ScriptEngine['snapshot']>

/** A script function: given the engine (its arguments on its stack: peek(0) the last pushed) and the script's owner, a word. */
export type ScriptFunction<Owner> = (engine: ScriptEngine, owner: Owner) => number
export type HouseSnapshot = ReturnType<House['snapshot']>
export type CampaignSnapshot = ReturnType<Campaign['snapshot']>
export type ComputerSnapshot = ReturnType<ComputerPlayer['snapshot']>

/** Where the view starts and the playable area. */
export interface BattleView {
  x: number
  y: number
  limits: Box
}

/** The landscape as saved and sent. */
export interface LandscapeSnapshot {
  ground: number[]
  kinds: number[]
  owners: number[]
  /** Per house number: 64 rows of 64 characters, '1' where the house has seen the tile */
  seen: Record<string, string[]>
  /** Pictures over the ground, by tile */
  overlays: Record<string, number>
}

/** The battle's state: its parts' snapshots, its agents' under their keys. */
export interface BattleSnapshot {
  ticks: number
  view: BattleView
  landscape: LandscapeSnapshot
  houses: Record<string, HouseSnapshot>
  spice: ReturnType<Spice['snapshot']>
  speed: ReturnType<GameSpeed['snapshot']>
  random: ReturnType<Random['snapshot']>
  /** The next ids to give */
  nextIds: { units: number, structures: number }
  clock: ReturnType<GameClock['snapshot']>
  units: Record<string, UnitSnapshot>
  structures: Record<string, StructureSnapshot>
  groundAnimations: ReturnType<GroundAnimations['snapshot']>
  houseLoop: ReturnType<HouseLoop['snapshot']>
  structureLoop: ReturnType<StructureLoop['snapshot']>
  rules: ReturnType<BattleRules['snapshot']>
  bullets: ReturnType<Bullets['snapshot']>
  starport: ReturnType<Starport['snapshot']>
  reinforcements: ReturnType<Reinforcements['snapshot']>
  teams: ReturnType<Teams['snapshot']>
  warnings: ReturnType<Warnings['snapshot']>
}

/** The agents' keys in a battle's snapshot. */
export type AgentKey = 'clock' | 'units' | 'structures' | 'groundAnimations' | 'houseLoop' | 'structureLoop' | 'rules' | 'bullets' | 'starport' | 'reinforcements' | 'teams' | 'warnings'

// ---- The game's state, as the server sends it

/** A player of the game: Tenkai's player, with the campaign they are in and the house they play. */
export interface DunePlayer {
  number: number
  name: string
  place: number
  campaign?: number
  house?: number | null
}

/** A saved game in a slot, as the Options window lists it. */
export interface SaveEntry {
  slot: number
  name: string
}

/** The game between battles: its tick count, players, campaign and saved games. */
export interface CampaignState {
  ticks: number
  players: DunePlayer[]
  campaign: CampaignSnapshot
  saves: SaveEntry[]
}

/**
 * The whole game's state (DuneGame's snapshot), and what each player is sent of it (its view: other houses' units
 * and structures only where the player's house has seen): the campaign's, and the battle's while one is fought.
 */
export type DuneState = CampaignState & Partial<BattleSnapshot>

/** A game kept across a server's restart, or in a slot: its snapshot and the computer players' own state. */
export interface SavedGame {
  game: DuneState
  computers: ComputerSnapshot[]
}

// ---- Orders

/** The default order on a tile: attack what is there, harvest spice, or move. */
export type GoOrder = { order: 'go', units: number[], tile: number }
/** An explicit action (Attack, Move, Retreat, Guard) on a tile. */
export type ActionOrder = { order: 'action', units: number[], action: number, tile: number }
/** The factory window's Build This: what the structure builds next. */
export type ChooseOrder = { order: 'choose', structure: number, item: number }
/** The structure orders: build, hold, resume, cancel, repair, upgrade, the palace's special weapon. */
export type StructureOrder = { order: 'build' | 'hold' | 'resume' | 'cancel' | 'repair' | 'upgrade' | 'special', structure: number }
/** The yard's finished structure put down, or the Death Hand's target. */
export type PlaceOrder = { order: 'place' | 'missile', structure: number, tile: number }
/** The player's window or hint open (why) or closed (null). */
export type PauseOrder = { order: 'pause', why: string | null }
/** The page showed a hint itself. */
export type HintedOrder = { order: 'hinted', message: number }
/** An MCV becomes a construction yard. */
export type DeployOrder = { order: 'deploy', unit: number }
/** A unit type bought from the starport, and how many. */
export type PurchaseItem = { item: number, amount: number }
/** The starport window's Send Order. */
export type PurchaseOrder = { order: 'purchase', structure: number, items: PurchaseItem[] }

/** An order to the battle. */
export type BattleOrder = GoOrder | ActionOrder | ChooseOrder | StructureOrder | PlaceOrder | PauseOrder | HintedOrder | DeployOrder | PurchaseOrder

/** The house chosen on the herald's screen. */
export type HouseOrder = { order: 'house', house: number }
/** The answer to the Bene Gesserit's question. */
export type AnswerOrder = { order: 'answer', yes: boolean }
/** A region chosen on the map. */
export type RegionOrder = { order: 'region', region: number }
/** Proceed on a Mentat's screen, Restart scenario, Pick another house. */
export type CampaignStepOrder = { order: 'proceed' | 'restart' | 'pickhouse' }

/** An order to the campaign. */
export type CampaignOrder = HouseOrder | AnswerOrder | RegionOrder | CampaignStepOrder

/** A game saved in a slot under a name, or loaded from one. */
export type SaveOrder = { order: 'save', slot: number, name: string }
export type LoadOrder = { order: 'load', slot: number }

/** An order to the game itself: its slots. */
export type SlotOrder = SaveOrder | LoadOrder

/** Any order a page sends. */
export type Order = BattleOrder | CampaignOrder | SlotOrder

/** A tick's command from a player: the orders it carries. */
export type DuneCommand<O extends Order = Order> = {
  player: number
  actions?: O[]
}

// ---- Events

/** Who an event is for: one player (none: everyone in the battle). */
export interface EventTo {
  player?: number
  place?: number
}

/** A position in 256ths of a tile. */
export interface Position {
  x: number
  y: number
}

/** A unit destroyed. */
export interface UnitDestroyed {
  unit: number
  type: number
  house: number
  x: number
  y: number
  crushed: boolean
}

/** A structure destroyed, or exploding (its script's Explode). */
export interface StructureDestroyed {
  unit?: undefined
  house?: undefined
  structure: number
  type: number
  tile: number
}

/** Each event's data, by its name. */
export interface EventData {
  message: { text: string, importance: number }
  hint: { message: number, sprite: number }
  placed: { structure: number | null, yard: number, type: number, tile: number }
  ready: { structure: number, type: number }
  built: { structure: number, type: number }
  delivered: { structure: number, unit: number, type: number }
  voice: { voice: number, tile: number }
  radar: { on: boolean }
  shot: { from: Position, to: Position, bullet: number, sound: number }
  won: { house: number }
  lost: { house: number }
  blink: { unit: number }
  explosion: { type: number, x: number, y: number }
  exploding: StructureDestroyed
  destroyed: UnitDestroyed | StructureDestroyed
  captured: { structure: number, type: number, house: number }
}

/** An event's name. */
export type EventName = keyof EventData

/** A battle's event: its name, its data, who it is for, and (once the game has it) its place. */
export type DuneEvent = { [N in EventName]: { name: N, data: EventData[N], to?: EventTo, place?: number } }[EventName]
