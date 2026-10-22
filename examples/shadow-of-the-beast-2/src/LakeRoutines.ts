import type { Creature } from './Creature.ts'
import type { CreatureWorld, Routine } from './Creatures.ts'
import type { Ram } from './Ram.ts'

/** The game's variables these routines use, in the original's memory. */
const CAMERA_X = 0x2be
const CAMERA_Y = 0x2c0
/** The hero is on a ladder or a rope */
const ON_LADDER = 0x3c4
/** A flyer's frames counted since it came in (a word of its slot) */
const AGE = 0x5a

/** A word as a signed number. */
const signed = (v: number): number => (v << 16) >> 16
/** The creature's x less the camera's, as the original's word arithmetic has it. */
const onScreen = (c: Creature, ram: Ram): number => signed(c.x - ram.w(CAMERA_X))
/** A random number from the original's random numbers, masked. */
const masked = (world: CreatureWorld, mask: number): number => world.random() & mask

/**
 * The lake's creature routines (notes/creatures.md), written again: each keyed by its address in the original. The
 * lake's flyers come in from either side of the screen, chase the hero, turning about as they pass him, and go after
 * a while or when the camera has gone far enough.
 */
export class LakeRoutines {
  /** Where a flyer's script goes on: flying right, flying left, gone, and struck (its death and touch script, which brings it in again) */
  static readonly RIGHTWARDS = 0xd3e2
  static readonly LEFTWARDS = 0xd4bc
  static readonly GONE = 0xd6ba
  static readonly STRUCK = 0xd626

  static readonly ROUTINES: Record<number, Routine> = {
    // Flying right, each frame of its chase: with the camera at $43F2 or on it goes; after $12C frames it is struck;
    // beyond $17A on from the camera it turns to fly left; with the camera at $43F2 it is struck, at $44C8 it goes
    0xd596: (c, { ram }) => LakeRoutines.chasing(c, ram, (d) => d > 0x17a, LakeRoutines.LEFTWARDS),
    // Flying left, the same: within $16A of the camera it turns to fly right
    0xd5de: (c, { ram }) => LakeRoutines.chasing(c, ram, (d) => d <= 0x16a, LakeRoutines.RIGHTWARDS),
    // A flyer comes in: with the camera up to $4438, at a height from the table at $D6BC (below the camera), by
    // chance off the screen's left ($D8 on from the camera, $50 more with the hero on a ladder) flying right, or off
    // its right ($226 on, $50 less on a ladder) flying left; with the camera past $4438, it goes
    0xd656: (c, world) => {
      const { ram } = world
      ram.setW(c.at + AGE, 0)
      if (signed(ram.w(CAMERA_X)) > 0x4438) {
        c.pc = LakeRoutines.GONE
        return
      }
      c.y = ram.w(0xd6bc + masked(world, 0xe)) + ram.w(CAMERA_Y)
      const cx = ram.w(CAMERA_X)
      const ladder = ram.b(ON_LADDER) !== 0
      if (masked(world, 0x80)) {
        c.x = cx + 0xd8 + (ladder ? 0x50 : 0)
        c.pc = LakeRoutines.RIGHTWARDS
      } else {
        c.x = cx + 0x226 - (ladder ? 0x50 : 0)
        c.pc = LakeRoutines.LEFTWARDS
      }
    }
  }

  /** A frame of the chase ($D596, $D5DE): its age up by one, and where its script goes on. */
  static chasing (c: Creature, ram: Ram, turns: (d: number) => boolean, turned: number): void {
    const cx = signed(ram.w(CAMERA_X))
    if (cx >= 0x43f2) {
      c.pc = LakeRoutines.GONE
      return
    }
    const age = signed(ram.w(c.at + AGE) + 1)
    ram.setW(c.at + AGE, age)
    if (age >= 0x12c) {
      c.pc = LakeRoutines.STRUCK
      return
    }
    if (turns(onScreen(c, ram))) {
      c.pc = turned
      return
    }
    if (cx === 0x43f2) c.pc = LakeRoutines.STRUCK
    else if (cx === 0x44c8) c.pc = LakeRoutines.GONE
  }
}
