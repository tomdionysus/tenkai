// A robot class, as the original's table describes it: how it turns, slows, speeds up, brakes and how fast it goes;
// its weapon (an offset among the shot kinds), how often and from where it fires and the sound of it; its frames
// (where its pictures start, how a heading picks one, its body's and its other part's); its energy, how fast the droid
// in its form is drained, the points it is worth; its contact kind, mask and box; its number.

import type { RobotClassValues } from './types.ts'

const EIGHT_BIT = ['frameAdd', 'frameShift', 'aimOffset', 'drain'] as const satisfies readonly (keyof RobotClassValues)[]
// The body's script and the shot places are places in the original's data, 32 bits
const THIRTY_TWO_BIT = ['body', 'shotPlaces'] as const satisfies readonly (keyof RobotClassValues)[]

/** A class's fields, as its values give them. */
export interface RobotClass extends RobotClassValues {}

export class RobotClass {
  declare offset: number

  /**
   * @param values the class's fields (see the class record in names.json)
   * @param offset its place in the table (as mobs and the player name their class)
   */
  constructor (values: RobotClassValues, offset: number) {
    Object.assign(this, values)
    this.offset = offset
  }

  static get EIGHT_BIT (): readonly (keyof RobotClassValues)[] { return EIGHT_BIT }
  static get THIRTY_TWO_BIT (): readonly (keyof RobotClassValues)[] { return THIRTY_TWO_BIT }

  /** The frame a heading shows: the heading turned by the class's offset, shifted down to the class's frames. */
  frameFor (heading: number): number {
    const w = (heading & 0xff00) | ((heading + this.frameAdd) & 0xff)
    return w >>> (this.frameShift & 63)
  }
}
