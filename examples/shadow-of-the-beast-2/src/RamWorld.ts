import { Copper } from './Copper.ts'
import type { CreatureWorld, HeroState, ThingState, Wall } from './creatures/World.ts'
import type { Camera } from './Place.ts'
import type { Ram } from './Ram.ts'
import { FLAGS } from './Variables.ts'
import type { FlagName } from './Variables.ts'

/** What the world reaches outside the original's memory: the map and the ground of the place, the music, the
 * sprite object's definitions by name, the camera raised. */
export interface RamWorldParts {
  random (): number
  setMap (address: number, tile: number): void
  tile (address: number): number
  setHeight (address: number, height: number): void
  tune (n: number): void
  object (definition: number, x: number, y: number): void
  raise (lines: number): void
  things: Record<string, number>
}

/**
 * The creatures' world as the original's memory holds it (notes/program.md): the hero's bytes, the camera's walls,
 * the sprite object's record, the game's flags, the map, the ground's heights and the copper's colours, read and
 * written by name. A kind written again as a class sees only this; the memory goes with the last of the scripts.
 */
export class RamWorld implements CreatureWorld {
  static readonly CAMERA_X = 0x2be
  static readonly CAMERA_Y = 0x2c0
  static readonly MAP = 0x4d800
  static readonly MAP_ROWS = 32
  static readonly HEIGHTS = 0x5125c
  static readonly HEIGHTS_FIRST = 0x90
  static readonly WALL_LEFT = 0x3b8
  static readonly WALL_RIGHT = 0x3be
  static readonly TUNE = 0xbc0
  static readonly OBJECT = 0xb1a
  static readonly PRIORITY_UPPER = 0xdb8
  static readonly PRIORITY_LOWER = 0xe6c
  /** The hero's bytes */
  static readonly HERO = {
    facing: 0x2d9, action: 0x344, turning: 0x346, jumping: 0x349, carried: 0x34c, jumpLeft: 0x34e, falling: 0x34f,
    fallSteps: 0x350, fallCount: 0x352, ducking: 0x355, inHand: 0x356, weaponInUse: 0x357, fullReach: 0x38f,
    noJump: 0x3b0, liftCarry: 0x3b5, offGround: 0x3b6, onLadder: 0x3c4, asking: 0x3c7, askTime: 0x3cc,
    stickX: 0xbb2, stickY: 0xbb3, key: 0xbb7
  }
  /** Every byte Barloom's lift sets to hold the hero */
  static readonly LIFT_HOLD = [0x3b0, 0x3b1, 0x3b2, 0x3b3, 0x3b4, 0x3b6]
  /** The keyboard's codes for the keys that ask and offer */
  static readonly KEY_A = 0xbf
  static readonly KEY_O = 0xcf

  declare ram: Ram
  declare parts: RamWorldParts
  declare hero: HeroState
  declare thing: ThingState
  declare flags: Record<FlagName, number>

  constructor (ram: Ram, parts: RamWorldParts) {
    this.ram = ram
    this.parts = parts
    const r = ram
    const H = RamWorld.HERO
    const bool = (at: number): PropertyDescriptor => ({ get: () => r.b(at) !== 0, set: (v: boolean) => r.setB(at, v ? 1 : 0), enumerable: true })
    const byte = (at: number): PropertyDescriptor => ({ get: () => r.sb(at), set: (v: number) => r.setB(at, v), enumerable: true })
    const word = (at: number): PropertyDescriptor => ({ get: () => r.w(at), set: (v: number) => r.setW(at, v), enumerable: true })
    const long = (at: number): PropertyDescriptor => ({ get: () => r.l(at), set: (v: number) => r.setL(at, v), enumerable: true })
    this.hero = Object.defineProperties({} as HeroState, {
      facingRight: bool(H.facing),
      inHand: byte(H.inHand),
      weaponInUse: byte(H.weaponInUse),
      jumping: bool(H.jumping),
      jumpLeft: byte(H.jumpLeft),
      carried: byte(H.carried),
      falling: bool(H.falling),
      fallSteps: word(H.fallSteps),
      fallCount: word(H.fallCount),
      ducking: bool(H.ducking),
      action: byte(H.action),
      turning: byte(H.turning),
      onLadder: bool(H.onLadder),
      noJump: bool(H.noJump),
      offGround: bool(H.offGround),
      heldByLift: {
        get: () => RamWorld.LIFT_HOLD.every((a) => r.b(a) !== 0),
        set: (v: boolean) => { for (const a of RamWorld.LIFT_HOLD) r.setB(a, v ? 1 : 0) },
        enumerable: true
      },
      liftCarry: bool(H.liftCarry),
      fullReach: bool(H.fullReach),
      asking: bool(H.asking),
      askTime: word(H.askTime),
      stickX: byte(H.stickX),
      stickY: byte(H.stickY),
      askedWith: { get: () => (r.b(H.key) === RamWorld.KEY_A ? 'A' : r.b(H.key) === RamWorld.KEY_O ? 'O' : null), enumerable: true }
    })
    const o = RamWorld.OBJECT
    this.thing = Object.defineProperties({} as ThingState, {
      out: { get: () => r.w(o) !== 0, enumerable: true },
      x: word(o),
      y: word(o + 2),
      height: word(o + 4),
      damage: { get: () => r.b(o + 6), set: (v: number) => r.setB(o + 6, v), enumerable: true },
      hittable: { get: () => r.sb(o + 7) >= 0, set: (v: boolean) => r.setB(o + 7, v ? 0 : 0xff), enumerable: true },
      item: { get: () => r.b(o + 0x20), set: (v: number) => r.setB(o + 0x20, v), enumerable: true },
      frame: long(o + 0xc),
      script: long(o + 8),
      goOn: { value: (script: string) => { throw new Error('the sprite object has no script named ' + script) } }
    })
    const flags = {} as Record<FlagName, number>
    for (const [name, [at, size]] of Object.entries(FLAGS)) {
      Object.defineProperty(flags, name, size === 2 ? word(at) : { get: () => r.b(at), set: (v: number) => r.setB(at, v), enumerable: true })
    }
    this.flags = flags
  }

  get camera (): Camera {
    return { x: this.ram.w(RamWorld.CAMERA_X), y: this.ram.w(RamWorld.CAMERA_Y) }
  }

  get walls (): { left: Wall | null, right: Wall | null } {
    const wall = (at: number): Wall | null => {
      const x = this.ram.w(at)
      return x ? { x, y: [this.ram.w(at + 2), this.ram.w(at + 4)] } : null
    }
    return { left: wall(RamWorld.WALL_LEFT), right: wall(RamWorld.WALL_RIGHT) }
  }

  setWall (side: 'left' | 'right', x: number, from: number, to: number): void {
    const at = side === 'left' ? RamWorld.WALL_LEFT : RamWorld.WALL_RIGHT
    this.ram.setW(at, x)
    this.ram.setW(at + 2, from)
    this.ram.setW(at + 4, to)
  }

  clearWall (side: 'left' | 'right'): void {
    this.ram.setW(side === 'left' ? RamWorld.WALL_LEFT : RamWorld.WALL_RIGHT, 0)
  }

  random (): number { return this.parts.random() }

  tile (column: number, row: number): number {
    return this.parts.tile(RamWorld.MAP + column * RamWorld.MAP_ROWS + row)
  }

  setTile (column: number, row: number, tile: number): void {
    this.parts.setMap(RamWorld.MAP + column * RamWorld.MAP_ROWS + row, tile)
  }

  setHeight (tile: number, column: number, height: number): void {
    this.parts.setHeight(RamWorld.HEIGHTS + (tile - RamWorld.HEIGHTS_FIRST) * 16 + column, height)
  }

  tune (n: number): void { this.parts.tune(n) }

  get music (): number { return this.ram.b(RamWorld.TUNE) }
  set music (n: number) { this.ram.setB(RamWorld.TUNE, n) }

  startThing (definition: string, x: number, y: number): void {
    const at = this.parts.things[definition]
    if (at === undefined) throw new Error('no sprite object definition named ' + definition)
    this.parts.object(at, x, y)
  }

  raise (lines: number): void { this.parts.raise(lines) }

  colours (rgb: number[][]): void {
    rgb.forEach(([red, green, blue], i) => Copper.set(this.ram, Copper.CREATURE_WORDS + i * 4, (red << 8) | (green << 4) | blue))
  }

  heroColour ([red, green, blue]: number[]): void {
    Copper.set(this.ram, Copper.HERO_WORDS + 4, (red << 8) | (green << 4) | blue)
  }

  priorities (upper: number, lower: number): void {
    Copper.set(this.ram, RamWorld.PRIORITY_UPPER, upper)
    Copper.set(this.ram, RamWorld.PRIORITY_LOWER, lower)
  }

  /** As the scripts' commands sound and score: not yet done. */
  sound (_effect: number): void {}
  score (_points: number): void {}
}
