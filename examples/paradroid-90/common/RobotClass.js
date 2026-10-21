// A robot class, as the original's table describes it: how it turns, slows, speeds up, brakes and how fast it goes;
// its weapon (an offset among the shot kinds), how often and from where it fires and the sound of it; its frames
// (where its pictures start, how a heading picks one, its body's and its other part's); its energy, how fast the droid
// in its form is drained, the points it is worth; its contact kind, mask and box; its number.

const EIGHT_BIT = ['frameAdd', 'frameShift', 'aimOffset', 'drain']
// The body's script and the shot places are places in the original's data, 32 bits
const THIRTY_TWO_BIT = ['body', 'shotPlaces']

export class RobotClass {
  /**
   * @param {object} values the class's fields (see the class record in names.json)
   * @param {number} offset its place in the table (as mobs and the player name their class)
   */
  constructor (values, offset) {
    Object.assign(this, values)
    this.offset = offset
  }

  static get EIGHT_BIT () { return EIGHT_BIT }
  static get THIRTY_TWO_BIT () { return THIRTY_TWO_BIT }

  /** The frame a heading shows: the heading turned by the class's offset, shifted down to the class's frames. */
  frameFor (heading) {
    const w = (heading & 0xff00) | ((heading + this.frameAdd) & 0xff)
    return w >>> (this.frameShift & 63)
  }
}
