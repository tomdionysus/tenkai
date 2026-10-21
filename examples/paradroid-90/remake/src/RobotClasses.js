import { RobotClass } from './RobotClass.js'

// The original's robot classes, exported (remake/data/tables.json). A class is named by its place in the table (a
// place of 46 a class, as the original's mobs and the player's form name it).

const RECORD = 0x2e

export class RobotClasses {
  /** @param {object[]} classes each class's fields, in the table's order */
  constructor (classes) {
    this.classes = classes.map((values, i) => new RobotClass(values, i * RECORD))
  }

  /** The class at an offset (16 bits, taken as signed). */
  of (offset) {
    const at = (offset << 16) >> 16
    const c = at % RECORD === 0 ? this.classes[at / RECORD] : undefined
    if (!c) throw new Error('no robot class at ' + at)
    return c
  }

  /** The 001's class (the first). */
  get droid () { return this.of(0) }
}
