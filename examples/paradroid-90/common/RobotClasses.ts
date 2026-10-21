import { RobotClass } from './RobotClass.ts'
import type { RobotClassValues } from './types.ts'

// The original's robot classes, exported (data/tables.json). A class is named by its place in the table (a
// place of 46 a class, as the original's mobs and the player's form name it).

const RECORD = 0x2e

export class RobotClasses {
  declare classes: RobotClass[]

  /** @param classes each class's fields, in the table's order */
  constructor (classes: RobotClassValues[]) {
    this.classes = classes.map((values, i) => new RobotClass(values, i * RECORD))
  }

  /** The class at an offset (16 bits, taken as signed). */
  of (offset: number): RobotClass {
    const at = (offset << 16) >> 16
    const c = at % RECORD === 0 ? this.classes[at / RECORD] : undefined
    if (!c) throw new Error('no robot class at ' + at)
    return c
  }

  /** The 001's class (the first). */
  get droid (): RobotClass { return this.of(0) }
}
