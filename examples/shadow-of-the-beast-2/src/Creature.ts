import type { CreatureData } from './types.ts'

/**
 * A creature in one of the twelve slots: where it is (the original's camera values), its frame and size, how it
 * fights, and where its script is. The slot is free when its x is 0.
 */
export class Creature {
  declare x: number
  declare y: number
  /** Width in bytes (8 pixels each), height in lines */
  declare w: number
  declare h: number
  declare damage: number
  /** 0 hittable, 1 not hittable, -1 frames without a header */
  declare mode: number
  declare energy: number
  /** Frames left of its hit flash */
  declare flash: number
  /** Where its script goes on next frame */
  declare pc: number
  declare frame: number
  declare death: number
  /** Its touch script: 0 none, -1 harmful once without one */
  declare touch: number
  declare flag: number
  declare message: number
  declare kill: number
  declare countA: number
  declare countB: number
  declare returnA: number
  declare returnB: number
  declare ground: boolean
  declare remove: Array<{ x: number, y: [number, number] }>
  declare removeAt: number
  /** Whether it has shown its message */
  declare spoke: boolean

  constructor () {
    this.x = 0
    this.free()
  }

  get used (): boolean { return this.x !== 0 }

  /** Empty the slot. */
  free (): void {
    this.x = 0
    this.y = 0
    this.w = 0
    this.h = 0
    this.damage = 0
    this.mode = 0
    this.energy = 0
    this.flash = 0
    this.pc = 0
    this.frame = 0
    this.death = 0
    this.touch = 0
    this.flag = 0
    this.message = 0
    this.kill = 0
    this.countA = 0
    this.countB = 0
    this.returnA = 0
    this.returnB = 0
    this.ground = false
    this.remove = []
    this.removeAt = 0
    this.spoke = false
  }

  /** Fill the slot from a definition, at (x, y). */
  start (d: CreatureData, x: number, y: number): void {
    this.free()
    this.x = x
    this.y = y
    this.w = d.w
    this.h = d.h
    this.damage = d.damage
    this.mode = d.mode
    this.energy = d.energy
    this.flag = d.flag
    this.pc = d.script
    this.frame = d.frame
    this.death = d.death
    this.touch = d.touch
    this.message = d.message
    this.kill = d.kill
    this.remove = d.remove
    this.removeAt = d.removeAt
  }
}
