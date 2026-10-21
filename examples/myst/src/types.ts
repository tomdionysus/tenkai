// The shapes of the extracted game the client reads from build/: each stack's cards.json and images.json
// (tools/extract_myst.py) and cursors.json (tools/extract_cursors.py). They follow ScummVM's Mohawk engine
// (myst_areas.h, myst_card.cpp, myst_scripts.cpp).

import type { Rectangle } from '../../../lib/types.ts'

/** A stack of the game: Myst Island, the intro and D'ni. */
export type StackName = 'myst' | 'intro' | 'dunny'

/** What an area is (extract_myst.py's names for ScummVM's area types); a type it has no name for stays a number. */
export type AreaType = 'forward' | 'left' | 'right' | 'down' | 'up' | 'action' | 'video' | 'actionSwitch' |
  'imageSwitch' | 'slider' | 'drag' | 'videoInfo' | 'hover' | number

/** An opcode with its variable and arguments, as a script runs it. */
export interface ScriptEntry {
  /** In init and exit scripts: the index of the card area it acts for */
  resource?: number
  opcode: number
  var: number
  args: number[]
  /** In exit scripts: a value the original reads and ignores */
  u1?: number
}

/** One of an image switch's pictures: an image id (0xFFFF the card's background) and where to take it from. */
export interface SubImage {
  image: number
  /** The source rectangle in bitmap coordinates, counted from the bottom (absent: the area's own rectangle) */
  rect?: Rectangle
}

/** How a drag area responds to the mouse, and the opcodes it runs on press, drag and release. */
export interface Drag {
  flagHV: number
  minH: number
  maxH: number
  minV: number
  maxV: number
  stepsH: number
  stepsV: number
  downOp: number
  dragOp: number
  upOp: number
}

/** A videoInfo area's lever: the frames are images numbered from `first`, drawn at its place. */
export interface VideoInfo {
  frames: number
  first: number
  width: number
  height: number
  left: number
  top: number
}

/**
 * A card's area (ScummVM MystArea and its subclasses): a place to click with its destination card, and what its
 * type adds. A switch's children share its flags, rectangle and destination.
 */
export interface Area {
  type: AreaType
  flags: number
  rect: Rectangle
  dest: number
  /** Actions and movies: the script a click runs */
  script?: ScriptEntry[]
  /** Movies: the movie's path in the original; videoInfo levers: their frames */
  video?: string | VideoInfo
  left?: number
  top?: number
  playOnCardChange?: boolean
  direction?: number
  blocking?: number
  loop?: number
  rate?: number
  /** Switches: the variable that picks the child (0xFFFF none) */
  switchVar?: number
  children?: Area[]
  /** Image switches and drags: the variable that picks the picture (0xFFFF none) */
  imageVar?: number
  images?: SubImage[]
  drag?: Drag
  /** Drags: three lists of values, the first holding the sounds */
  lists?: number[][]
  /** Sliders: the sound while dragging */
  dragSound?: number
  /** Hover areas: the opcodes on entering and leaving */
  enterOp?: number
  leaveOp?: number
}

/** A sound in a list of a sound block: a sound id (or -2 for a volume change) and its volume. */
export interface SoundBlockItem {
  action: number
  volume?: number
}

/**
 * A card's sound block (ScummVM MystSoundBlock): `sound` above 0 plays that background sound at `volume`, -2 sets
 * the background volume, -3 stops the background, and -4 picks an item of `list` by the variable `var`.
 */
export interface SoundBlock {
  sound: number
  volume?: number
  var?: number
  list?: SoundBlockItem[]
}

/** A cursor hint: the cursor over an area, or with `var` and `cursors`, the cursor that variable picks. */
export interface CursorHint {
  area: number
  cursor?: number
  var?: number
  cursors?: number[]
}

/** An image the background picks by a variable's value. */
export interface ConditionalImage {
  var: number
  values: number[]
}

/** A resource a card names: an image or sound it uses, or a switch of them by a variable. */
export type CardResource = { type: 'image' | 'sound' | number, id: number } |
  { type: 'switch', var: number, of: number, ids: number[] }

/** A card (ScummVM MystCard): its picture, sound, areas, cursor hints and the scripts run on entering and leaving. */
export interface Card {
  id: number
  flags: number
  /** The background image, when it is not picked by `conditionalImages` */
  image?: number
  conditionalImages?: ConditionalImage[]
  sound: SoundBlock
  resources: CardResource[]
  areas: Area[]
  hints?: CursorHint[]
  init?: ScriptEntry[]
  exit?: ScriptEntry[]
}

/** A stack's cards.json: its cards by id. */
export type Cards = Record<number, Card>

/** A stack's images.json: the ids of the images extracted as PNG (the rest are JPEG). */
export interface ImageList {
  png: number[]
}

/** A cursor in cursors.json: its hot spot and size. */
export interface CursorSpot {
  x: number
  y: number
  w: number
  h: number
}

/** A stack as the card engine reads it: its cards and which images are PNG. */
export interface StackData {
  cards: Cards
  png: Set<number>
}

/** Every stack's data. */
export type GameData = Record<StackName, StackData>

/** A movie to play: a movie area, or one the puzzle code names by its path in the original and its place. */
export interface Movie {
  video: string
  left: number
  top: number
  loop?: number
  blocking?: number
}
