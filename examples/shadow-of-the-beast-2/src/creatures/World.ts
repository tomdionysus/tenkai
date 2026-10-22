import type { Camera } from '../Place.ts'
import type { FlagName } from '../Variables.ts'

/** What the creatures know of the hero, and what they change of him. */
export interface HeroState {
  /** The way he faces */
  facingRight: boolean
  /** The item in his hand (1 the mace, 0 nothing), and the weapon in use */
  inHand: number
  weaponInUse: number
  /** Jumping, and the rising steps left of the jump */
  jumping: boolean
  jumpLeft: number
  /** Carried along (1 left, -1 right, 0 not) */
  carried: number
  /** Falling, and the fall's steps (as its drops are counted, and all of them) */
  falling: boolean
  fallSteps: number
  fallCount: number
  ducking: boolean
  /** His action and his turning (bytes of his state the routines read and clear) */
  action: number
  turning: number
  /** On a ladder or a rope */
  onLadder: boolean
  /** Jumping not allowed: a jump becomes a fall */
  noJump: boolean
  /** His feet off the ground's rule (held by a lift, a wall) */
  offGround: boolean
  /** Held by Barloom's lift (every flag of it), and carried by it */
  heldByLift: boolean
  liftCarry: boolean
  /** The mace at its full reach */
  fullReach: boolean
  /** Typing a question, and the frames the question waits */
  asking: boolean
  askTime: number
  /** The joystick: across (1 left, -1 right) and up or down (1 up, -1 down) */
  stickX: number
  stickY: number
  /** The key pressed this frame that asks (A) or offers (O), or null */
  askedWith: 'A' | 'O' | null
}

/** One of the camera's walls: the camera x it holds at, for the camera's y in the range. */
export interface Wall {
  x: number
  y: [number, number]
}

/** The sprite object as the creatures see it (notes/objects.md). */
export interface ThingState {
  /** Out (in the world) */
  out: boolean
  x: number
  y: number
  height: number
  damage: number
  /** Hittable by a weapon (its guard byte clear) */
  hittable: boolean
  /** Its item number, or its energy */
  item: number
  /** Its frame and its script's place, as the original keeps them (addresses; `goOn` sends the script on by name) */
  frame: number
  script: number
  goOn (script: string): void
}

/** What a place's creatures work with outside their slots: the camera, the hero, the walls, the sprite object, the
 * game's flags, the map and the ground, the tune, the random numbers. A kind written again as a class reaches nothing
 * else. */
export interface CreatureWorld {
  camera: Camera
  hero: HeroState
  walls: { left: Wall | null, right: Wall | null }
  setWall (side: 'left' | 'right', x: number, from: number, to: number): void
  clearWall (side: 'left' | 'right'): void
  thing: ThingState
  /** The game's flags and variables by name (src/Variables.ts) */
  flags: Record<FlagName, number>
  random (): number
  /** The map's tile at a column and row, and changed */
  tile (column: number, row: number): number
  setTile (column: number, row: number, tile: number): void
  /** A height of the ground changed: of a ground tile, at a column of its 16 (2 pixels each) */
  setHeight (tile: number, column: number, height: number): void
  /** Ask for a tune by its number in the music, and the tune noted as playing */
  tune (n: number): void
  music: number
  /** Start the sprite object from a definition of the place's, by name, at a place relative to x and y */
  startThing (definition: string, x: number, y: number): void
  /** Raise the camera by some lines, the hero with it */
  raise (lines: number): void
  /** Playfield 2's colours 10 to 15 as [r, g, b] of 0 to 15, as a group gives them */
  colours (rgb: number[][]): void
  /** The hero's second colour */
  heroColour (rgb: number[]): void
  /** The playfields' and sprites' order in the screen's two bands (rows 72 to 128, 129 to 191), as the place sets
   * it (BPLCON2) */
  priorities (upper: number, lower: number): void
  /** A sound effect asked for, and the score added to */
  sound (effect: number): void
  score (points: number): void
}
