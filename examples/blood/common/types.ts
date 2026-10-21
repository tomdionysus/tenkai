// What the server and the client both see: the state the server sends each tick, the input and actions the client
// sends, the game's events, and the tiles' sizes the engine's queries read. No Tenkai and no browser here.
import type { Sector, Wall } from '../formats/map.ts'
import type { Seq } from '../formats/seq.ts'
import type { Qav } from '../formats/qav.ts'

/** A map's shape, as the queries in common/build.ts read it: its sectors and walls */
export interface MapShape {
  sectors: Sector[]
  walls: Wall[]
}

/** A tile's size and offset, as the engine's queries read them (Build's tilesiz and picanm offsets) */
export interface TileSize {
  w: number
  h: number
  xo: number
  yo: number
}

/** A tile as the server keeps it: its size, its animation and view type, and its pixels (column by column) */
export interface TileInfo extends TileSize {
  view: number
  frames: number
  anim: number
  speed: number
  pixels: Uint8Array | null
}

/** A tile's animation, as `animate` reads it (common/build.ts) */
export interface TileAnimation {
  frames: number
  anim: number
  speed: number
}

/** A sprite as sent: x, y, z, ang, picnum, cstat, shade, pal, xrepeat, yrepeat, xoffset, yoffset, sectnum */
export type SpriteRow = number[]
/** A sector as sent: its fields in server/net/snapshot.ts's SECTOR_FIELDS */
export type SectorRow = number[]
/** A wall as sent: its fields in server/net/snapshot.ts's WALL_FIELDS */
export type WallRow = number[]

/** A level's tally, once it has ended */
export interface Tally {
  secret: boolean
  kills: number
  total: number
  secrets: number
  totalSecrets: number
}

/** A player's line in the scores */
export interface PlayerScore {
  number: number
  name: string
  frags: number
  deaths: number
  kills: number
}

/** The weapon in hand as the HUD draws it: its QAV, the clock ticks since it started, its state */
export interface WeaponStatus {
  qav: number
  at: number
  state: string
}

/** What a player sees of itself: its eye, its status bar, its weapon */
export interface PlayerStatus {
  number: number
  sprite: number
  x: number
  y: number
  z: number
  ang: number
  horiz: number
  sectnum: number
  health: number
  armor: number[]
  weapon: number
  ammo: number[]
  keys: number[]
  weapons: number[]
  pack: number[]
  packItem: number
  packActive: number[]
  packTime: number
  powerups: number[]
  qav: WeaponStatus | null
  zWeapon: number
  /** The eye's bob across and up, the weapon's sway across and up */
  bob: number[]
  hurt: number
  flash: number
  shake: number
  dead: number
  kills: number
  frags: number
  deaths: number
}

/** The world part of a tick's state, the same for every client */
export interface WorldState {
  map: string
  title: string
  song: string
  mode: number
  tick: number
  /** The sprites that can be seen, by index */
  sprites: Record<number, SpriteRow>
  sectors: SectorRow[]
  walls: WallRow[]
  ended: Tally | null
  players: PlayerScore[]
}

/** What one client is sent: the world, its own player's status, and the last input number the server took */
export interface PlayerView extends WorldState {
  you: PlayerStatus | null
  ack: number
}

/**
 * A player's input as the client sends it (and as the server keeps it, in its ranges): run, forward and strafe
 * (2048 a full step), turn, the view's angle and horizon, Blood's buttons (jump 1, crouch 2, fire 4, alt fire 8,
 * look up 16, look down 32), keys (open 1, previous item 4, next item 8, use item 16, look ahead 256), use (beast
 * vision 1, crystal ball 2, jumping boots 4, doctor's bag 8) and the weapon chosen
 */
export interface BloodInput {
  run: number
  forward: number
  strafe: number
  turn: number
  ang?: number
  horiz?: number
  buttons: number
  keys: number
  use: number
  newWeapon: number
  mlook: number
}

/** The input the client holds and sends (without the fields only the server and the demos set) */
export type HeldInput = Omit<BloodInput, 'turn' | 'mlook'>

/** A testing action (with the server's --cheats): warp somewhere, be given everything, god mode */
export type BloodAction = {
  warp?: { x: number, y: number, ang?: number }
  give?: boolean
  god?: boolean
}

/** A sound at a sprite (its index; -1 none) or at a place */
export interface SoundEvent {
  type: 'sound'
  id: number
  /** The sprite's index (-1 none; undefined from a place that is not a sprite) */
  sprite: number | undefined
  x: number | undefined
  y: number | undefined
  z: number | undefined
  /** A sound is for everyone */
  player?: undefined
}

/** A message for one player, or for everyone (-1) */
export interface MessageEvent {
  type: 'message'
  text: string
  player: number | undefined
}

/** What happened in a tick, for the clients */
export type BloodEvent = SoundEvent | MessageEvent

/** A sprite as the view draws it: Build's fields that show (and its index, from the server's state) */
export interface ViewSprite {
  x: number
  y: number
  z: number
  ang: number
  picnum: number
  cstat: number
  shade: number
  pal: number
  xrepeat: number
  yrepeat: number
  xoffset: number
  yoffset: number
  sectnum: number
  index?: number
}

/** A camera, in Build's units: where it is, which way it faces, its horizon (100 level) and its sector (when known) */
export interface Eye {
  x: number
  y: number
  z: number
  ang: number
  horiz: number
  sectnum?: number
}

/** A state of the server's game for the fly-through (fidelity/views.ts writes it): moved sectors and walls, sprites, eye */
export interface ViewState {
  sectors?: Record<number, Partial<Sector>>
  walls?: Record<number, Partial<Wall>>
  sprites?: ViewSprite[]
  eye?: Partial<Eye>
  clock?: number
}

/** A tile in data/tiles.json: its size, offsets, animation and view type, surface and voxel model, its place in the atlas */
export interface TileEntry {
  w: number
  h: number
  xo: number
  yo: number
  anim: number
  frames: number
  speed: number
  view: number
  surface: number
  voxel: number
  page?: number
  x?: number
  y?: number
}

/** One of Blood's fonts in data/tiles.json: its first tile, and each glyph's [advance, top] by character code */
export interface FontEntry {
  name: string
  tile: number
  spacing: number
  height: number
  glyphs: Record<number, [number, number]>
}

/** data/tiles.json: the atlas pages' size, the tiles by number, the fonts */
export interface TilesIndex {
  page: number
  pages: Array<{ width: number, height: number }>
  tiles: Record<number, TileEntry>
  fonts: FontEntry[]
}

/** data/palettes.json: the palettes', shade tables' and colour tables' names in their images' rows, and each pal's shade row */
export interface PalettesIndex {
  palettes: string[]
  shades: string[]
  shadeRows: Record<number, number>
  colours: string[]
}

/** A sound in data/sounds.json */
export interface SoundEntry {
  id: number
  file: string
  relVol: number
  pitch: number
  pitchRange: number
  rate: number
  loopStart: number
}

/** data/sounds.json: the sounds by name */
export type SoundsIndex = Record<string, SoundEntry>

/** data/music.json: the songs by name, their MP3s and lengths */
export type MusicIndex = Record<string, { file: string, seconds: number }>

/** data/seqs.json: the sequences by name, with their ids */
export type SeqsIndex = Record<string, Seq & { id: number }>

/** data/qavs.json: the QAVs by id, with their names */
export type QavsIndex = Record<number, Qav & { name: string }>

/** A voxel model in data/voxels.json: its size, pivot, and its faces that show (x, y, z, side, colour, flattened) */
export interface VoxelModel {
  name: string
  xsiz: number
  ysiz: number
  zsiz: number
  xpivot: number
  ypivot: number
  zpivot: number
  faces: number[]
}

/** data/voxels.json: the models by id */
export type VoxelsIndex = Record<number, VoxelModel>
