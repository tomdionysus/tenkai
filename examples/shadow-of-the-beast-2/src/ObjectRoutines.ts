import type { Ram } from './Ram.ts'
import type { SpriteObject } from './SpriteObject.ts'

/** One of the 68000 routines the sprite object's scripts call, written again: it may move the script on by setting
 * the object's pc. */
export type ObjectRoutine = (o: SpriteObject, ram: Ram) => void

/** The camera's x in the original's memory */
const CAMERA_X = 0x2be
/** Where an item lies still, to be picked up ($44CE8: yield, again) */
const LYING = 0x44ce8

/**
 * The sprite object's routines (notes/objects.md), written again: the game's own (file 62's, for the items: each lies
 * out of reach until a flag is set) and each place's, keyed by their addresses in the original.
 */
export class ObjectRoutines {
  static readonly GAME: Record<number, ObjectRoutine> = {
    // Lying to be picked up once kill flag 11 ($B67), or the flag at $43F, or the one at $442, is set
    0x44cf4: (o, ram) => { if (ram.b(0xb67)) o.pc = LYING },
    0x44d06: (o, ram) => { if (ram.b(0x43f)) o.pc = LYING },
    0x44d18: (o, ram) => { if (ram.b(0x442)) o.pc = LYING }
  }

  static readonly BY_PLACE: Record<string, Record<number, ObjectRoutine>> = {
    karamoon: {
      // With the camera at $4C6A, on at $E724
      0xe716: (o, ram) => { if (ram.w(CAMERA_X) === 0x4c6a) o.pc = 0xe724 }
    }
  }

  /** The routines a place's objects may call: the game's and the place's own. */
  static of (place: string): Map<number, ObjectRoutine> {
    return new Map(Object.entries({ ...ObjectRoutines.GAME, ...(ObjectRoutines.BY_PLACE[place] ?? {}) }).map(([a, r]) => [Number(a), r]))
  }
}
