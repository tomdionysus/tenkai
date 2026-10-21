/**
 * The shapes the game's data takes on the way to the engine: the plain models OriginalData and ExportedData
 * both give it, the files of the export (build/game/data, written by tools/export.ts), the Special Edition's
 * audio manifest, and the generated scripts (build/game/scripts.js, written by tools/gen/build.ts).
 */
import type IndexedSurface from '../../../lib/IndexedSurface.ts'
import type { Pixels } from '../../../lib/IndexedSurface.ts'
import type { Runtime } from './runtime.ts'

/** A point in room pixels. */
export interface Point {
  x: number
  y: number
}

/** A walk box: its corners, the z-plane mask of the room in front of an actor in it, flags and scale. */
export interface Box {
  ul: Point
  ur: Point
  lr: Point
  ll: Point
  mask: number
  flags: number
  /** A scale, or with the top bit set, a scale slot */
  scale: number
}

/** The z-plane masks of an image's strips, one byte a row, or null for a strip with no mask data. */
export type MaskStrips = Array<Uint8Array | null>

/**
 * A decoded image: palette indices row by row, which pixels were drawn, which strips used a transparent codec,
 * and the z-plane masks by plane (from 1; null for a plane the image has no block for).
 */
export interface Image {
  width: number
  height: number
  pixels: Uint8Array
  opaque: Uint8Array
  transparentStrips: Uint8Array
  masks: Array<MaskStrips | null>
  /** The pixels as a surface, made when the image is first drawn */
  surface?: IndexedSurface
}

/** A colour cycle of a room. */
export interface Cycle {
  slot: number
  delay: number
  flags: number
  start: number
  end: number
}

/** A room's scale slot: the scale at two heights. */
export interface Scale {
  s1: number
  y1: number
  s2: number
  y2: number
}

/** The limits the game's index sets. */
export interface Maxs {
  variables: number
  bitVariables: number
  localObjects: number
  charsets: number
  inventory: number
}

/** The initial object tables, by object number. */
export interface ObjectTables {
  count: number
  owner: Uint8Array
  state: Uint8Array
  classes: Uint32Array
}

/**
 * An object as data: where it is, how it relates to its parent, where actors walk to use it, its name, which
 * verbs it answers (verb number to the script's key offset), and its images by state. `icon` is its first image
 * at its own declared size, for verbs and the inventory.
 */
export interface ObjectModel {
  id: number
  room: number
  x: number
  y: number
  width: number
  height: number
  parent: number
  parentState: number
  walkX: number
  walkY: number
  actorDir: number
  name: number[] | null
  verbs: Record<number, number>
  images: Record<string, Image>
  hasImage: boolean
  icon: Image | null
  /** The object's code block, for the bytecode interpreter */
  code?: Uint8Array
  /** Where the code block starts in the room's bytes */
  codeOffset?: number
}

/** A room as data, and for the bytecode interpreter, its bytes and the offsets of its scripts. */
export interface RoomModel {
  number: number
  width: number
  height: number
  /** 768 values, or null for a room without its own palette */
  palette: number[] | null
  transparent: number
  numZBuffer: number
  cycles: Cycle[]
  boxes: Box[]
  boxMatrix: number[]
  scales: Scale[]
  background: Image
  objects: ObjectModel[]
  localScripts: number[]
  hasEntry: boolean
  hasExit: boolean
  bytes?: Uint8Array
  localScriptOffsets?: Record<number, number>
  entryScript?: number
  exitScript?: number
}

/** What an animation does to one limb. */
export type AnimEntry =
  | { limb: number, k: 'hide' }
  | { limb: number, k: 'start' }
  | { limb: number, k: 'stop' }
  | { limb: number, k: 'pos', start: number, end: number, once: boolean }

/** A costume's picture: costume colour numbers column by column. */
export interface Cel {
  width: number
  height: number
  relX: number
  relY: number
  moveX: number
  moveY: number
  pixels: Uint8Array
}

/**
 * A costume as data: its animations (null for an animation it lacks), its command table, and for each limb
 * the cel each command code shows (null or missing for a limb no animation uses).
 */
export interface CostumeModel {
  numAnim: number
  mirror: boolean
  palette: number[]
  cmds: number[]
  anims: Array<AnimEntry[] | null>
  limbCels: Array<Record<number, number> | null | undefined>
  cels: Cel[]
}

/** A glyph of a charset: its size, offsets, and colour numbers row by row. */
export interface Glyph {
  width: number
  height: number
  offsX: number
  offsY: number
  pixels: Pixels
  /** The glyph as a surface, made when it is first drawn */
  surface?: IndexedSurface
}

/** A charset as data: its height, colour map, and glyphs by character code. */
export interface CharsetModel {
  height: number
  colorMap: number[]
  glyphs: Record<number, Glyph>
}

/** An event in an iMUSE song's track, at a tick (480 a beat). */
export type SongEvent =
  | { tick: number, type: 'tempo', value: number }
  | { tick: number, type: 'end' }
  | { tick: number, type: 'jump', hook: number, track: number, beat: number, beatTick: number }
  | { tick: number, type: 'marker', ids: number[] }
  | { tick: number, type: 'loop', count: number, toBeat: number, toTick: number, fromBeat: number, fromTick: number }
  | { tick: number, type: 'endloop' }

/** An iMUSE song's timing (also the export's `songs/NNN.json`). */
export interface Song {
  ppqn: number
  tracks: SongEvent[][]
}

/** Where the engine gets the game's data: OriginalData from the SCUMM files, ExportedData from the export. */
export interface GameData {
  maxs: Maxs
  roomNames: Record<number, string>
  objects: ObjectTables
  hasRoom (n: number): boolean
  room (n: number): RoomModel | null
  costume (n: number): CostumeModel | null
  charset (n: number): CharsetModel | null
  song (n: number): Song | null
  /** A global script's bytecode, or null where there is none */
  script (n: number): Uint8Array | null
}

// ---- The export ----

/** `game.json`: the initial object tables, room names, limits, and which rooms, costumes, charsets and songs there are. */
export interface GameExport {
  maxs: Maxs
  roomNames: Record<number, string>
  objects: { count: number, owner: number[], state: number[], classes: number[] }
  rooms: number[]
  costumes: number[]
  charsets: number[]
  songs: number[]
}

/** An image's place in a room's atlases, and for each z-plane, which strips have mask data (null: no block). */
export interface ImageEntry {
  x: number
  y: number
  width: number
  height: number
  transparentStrips: number[]
  planes: Record<string, number[] | null>
}

/** An object in `rooms/NNN.json`: the model without its code, its name as a string, its images as atlas entries. */
export interface ObjectExport {
  id: number
  x: number
  y: number
  width: number
  height: number
  parent: number
  parentState: number
  walkX: number
  walkY: number
  actorDir: number
  name: string | null
  verbs: Record<string, number>
  hasImage: boolean
  images: Record<string, ImageEntry>
  icon: ImageEntry | null
}

/** `rooms/NNN.json`, with its images in `rooms/NNN.png` and `rooms/NNN-masks.png`. */
export interface RoomExport {
  number: number
  width: number
  height: number
  palette: number[] | null
  transparent: number
  numZBuffer: number
  cycles: Cycle[]
  boxes: Box[]
  boxMatrix: number[]
  scales: Scale[]
  localScripts: number[]
  hasEntry: boolean
  hasExit: boolean
  background: ImageEntry
  objects: ObjectExport[]
}

/** A cel in `costumes/NNN.json`: its place in the sheet, or for an oversized cel, its first pixels flat in rows. */
export type CelExport = Omit<Cel, 'pixels'> & ({ x: number, y: number, flat?: undefined } | { flat: number, y: number })

/** `costumes/NNN.json`, with its cels in `costumes/NNN.png`. */
export interface CostumeExport {
  numAnim: number
  mirror: boolean
  palette: number[]
  cmds: number[]
  anims: Array<AnimEntry[] | null>
  /** null in the file where the model has no cels for a limb */
  limbCels: Array<Record<string, number> | null | undefined>
  cels: CelExport[]
}

/** A glyph in `charsets/N.json`: its place in the sheet and its metrics. */
export interface GlyphExport {
  x: number
  y: number
  width: number
  height: number
  offsX: number
  offsY: number
}

/** `charsets/N.json`, with its glyphs in `charsets/N.png`. */
export interface CharsetExport {
  height: number
  colorMap: number[]
  glyphs: Record<string, GlyphExport>
}

/** An exported PNG's pixels as the loader reads them. */
export interface ExportImage {
  width: number
  height: number
  channels: number
  data: Uint8Array
}

/** A file of the export, read: a JSON value, or a PNG's pixels. */
export type ExportFile = GameExport | RoomExport | CostumeExport | CharsetExport | Song | ExportImage

// ---- The Special Edition's audio (build/audio/manifest.json, written by tools/audio.py) ----

/** A recording of a music cue: an instrument layer, looped or not. */
export interface MusicClip {
  wave: number
  loop: number
}

/** A line of speech: hash, room, script, offset, message index, whether ego says it, wait, text, file name. */
export type SpeechRow = [number, number, number, number, number, number, number, string, string]

export interface SoundManifest {
  music?: { waves?: Record<string, unknown>, cues: Record<string, MusicClip[]> }
  /** Each effect's length in seconds, by sound number */
  sfx?: Record<number, number>
  speech?: SpeechRow[]
}

// ---- The generated scripts ----

/**
 * A generated script: a generator over the runtime (`game`) and its slot's locals (`L`). Each yield is SCUMM's
 * breakHere; returning is stopObjectCode.
 */
export type Script = (game: Runtime, L: Int32Array) => Generator<undefined, void, undefined>

/** The generated scripts by key: `global<n>`, `room<n>.entry`, `room<n>.exit`, `room<n>.local<n>`, `object<n>.at<offset>`. */
export type Scripts = Record<string, Script>

/** What build/game/scripts.js exports: the scripts, bound to a runtime. */
export type ScriptsModule = (game: Runtime) => Scripts
