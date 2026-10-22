import type { Ram } from './Ram.ts'

/** What a place's triggers reach outside the original's memory: the tune, the ending. */
export interface TriggerWorld {
  ram: Ram
  /** Ask for a tune by its number in the music (the request the original makes) */
  tune (n: number): void
  /** Zelek beaten: the game's end */
  ending (): void
}

/** One place's triggers, run each frame. */
export type Trigger = (world: TriggerWorld) => void

/** The original's variables the triggers use. */
const CAMERA_X = 0x2be
const CAMERA_Y = 0x2c0
const FACING = 0x2d9
/** The tune playing (its number) */
const TUNE = 0xbc0
/** The camera's walls: left x, its y range; right x, its y range */
const WALL_LEFT = 0x3b8
const WALL_RIGHT = 0x3be
/** The sprites' and playfields' priorities for the screen's rows 72 to 128 and 129 to 191 */
const PRIORITY_72 = 0xdb8
const PRIORITY_129 = 0xe6c
/** Jumping not allowed; the hero's jump and fall */
const NO_JUMP = 0x3b0
const JUMPING = 0x349
const FALLING = 0x34f
/** Set when Zelek is beaten */
const ZELEK_BEATEN = 0x458

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16

/** The tune changed, unless it is playing: the request, and the tune noted. */
function tune (world: TriggerWorld, n: number): void {
  if (world.ram.b(TUNE) === n) return
  world.ram.setB(TUNE, n)
  world.tune(n)
}

/** The tune noted without the request (the goblins' caves' code writes it where the player does not read it). */
function noted (world: TriggerWorld, n: number): void {
  world.ram.setB(TUNE, n)
}

/** An arch: the hero in front of the foreground going one way, behind it going the other. */
function arch (world: TriggerWorld, inFrontFacingRight: boolean): void {
  const right = world.ram.b(FACING) !== 0
  const front = right === inFrontFacingRight
  world.ram.setW(PRIORITY_72, front ? 0x24 : 0x20)
  world.ram.setW(PRIORITY_129, front ? 0x24 : 0x21)
}

function wall (world: TriggerWorld, at: number, x: number, lo: number, hi: number): void {
  world.ram.setW(at, x)
  world.ram.setW(at + 2, lo)
  world.ram.setW(at + 4, hi)
}

/**
 * Each place's triggers ($7E80, the branch each place's set-up points at), written again: the camera at points
 * changing the tune, the camera's walls, the sprites' priorities at arches and doors, the creatures killed coming
 * again. The ways out the triggers also hold are the places' exits (data/places.json).
 */
export class PlaceTriggers {
  static readonly BY_PLACE: Record<string, Trigger> = {
    // $7E84
    karamoon: (world) => {
      const { ram } = world
      const x = ram.w(CAMERA_X)
      // The first groups come again ($B5E to $B65: kill flags 2 to 9 cleared)
      if (x === 0x4824 || x === 0x42be) for (let a = 0xb5e; a < 0xb66; a++) ram.setB(a, 0)
      // After an encounter, the place's tune again
      if ((x === 0x4b6a || x === 0x4d52) && ram.b(TUNE) === 3) tune(world, 4)
    },
    // $7EC4
    goblins: (world) => {
      const { ram } = world
      const x = ram.w(CAMERA_X)
      const y = signed(ram.w(CAMERA_Y))
      if (x === 0x454a) {
        if (y <= 0x4150) tune(world, 1)
      } else if (x === 0x422c) {
        if (y <= 0x4142) noted(world, 4)
      } else if (x === 0x3e32) {
        if (y <= 0x40e8) noted(world, 4)
      } else if (x === 0x3df8) {
        if ((ram.w(0x742) !== 0 || ram.w(0x7bc) !== 0) && ram.w(0x744) !== 0x4138 && y <= 0x40e8) noted(world, 2)
      }
    },
    // $7F5E
    crags: (world) => {
      const { ram } = world
      const x = ram.w(CAMERA_X)
      const y = signed(ram.w(CAMERA_Y))
      if (y >= 0x4120 && x === 0x3072 && ram.b(0xbbf) === 0) arch(world, false)
      else if (y >= 0x4120 && x === 0x2f40) arch(world, true)
      else if (x === 0x3670) tune(world, 4)
    },
    // $81E8
    barloom: (world) => {
      const { ram } = world
      const x = ram.w(CAMERA_X)
      const y = signed(ram.w(CAMERA_Y))
      if (x === 0x30dc && y >= 0x3fe0 && y <= 0x4060) {
        if (ram.b(FACING) !== 0) wall(world, WALL_LEFT, 0x3200, 0, 0x4000)
        else wall(world, WALL_LEFT, 0x2f6a, 0, 0x4060)
      } else if (x === 0x34e2 && y <= 0x40e0) {
        tune(world, 4)
      } else if (x === 0x32ba && y >= 0x3fa0 && y <= 0x4050) {
        tune(world, 2)
      }
    },
    // $8560 (the plains' wrapping round and the picture in the scenery are elsewhere)
    plains: (world) => {
      const { ram } = world
      if (ram.b(ZELEK_BEATEN)) {
        world.ending()
        return
      }
      const x = ram.w(CAMERA_X)
      if (x === 0x2dc4) arch(world, true)
      else if (x === 0x2f04) arch(world, false)
      else if (x === 0x393a) {
        // Facing right here, no jumping: a jump becomes a fall
        if (ram.b(FACING) !== 0) {
          ram.setB(NO_JUMP, 1)
          if (ram.b(JUMPING)) {
            ram.setB(JUMPING, 0)
            ram.setB(FALLING, 1)
          }
        } else {
          ram.setB(NO_JUMP, 0)
        }
      } else if (x === 0x30ea) {
        wall(world, WALL_LEFT, 0x309c, 0x4000, 0x4080)
      } else if (x === 0x3990) {
        wall(world, WALL_RIGHT, 0x3994, 0, 0x7fff)
      }
    }
  }

  /** A place's triggers, or none. */
  static of (place: string): Trigger | null {
    return PlaceTriggers.BY_PLACE[place === 'plains-east' ? 'plains' : place] ?? null
  }
}
