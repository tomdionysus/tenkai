// A building blown up where it stands, as the original does to every building of a colony that is lost: the blast's
// damage (half in a screen generator's field) off the building's armour and, with none left, the building gone (its
// cells bare ground of a look drawn at random); then the explosion, whether the building fell or not: its sound drawn
// among three, and its pictures, one on a small building's cell starting at a frame drawn among six, or one on each of
// a large building's four cells (the first from its first frame, the others from frames drawn).

const signedByte = (v) => ((v & 0xff) ^ 0x80) - 0x80

export class Explosions {
  /**
   * @param {object} options
   * @param {Random} options.random
   * @param {function} options.screened Whether a cell lies in a screen generator's field: (asteroid, row, column)
   * @param {function} options.destroy A building destroyed: (asteroid, building), its cells bare again
   * @param {function} options.happen Something the clients show and sound: (event)
   */
  constructor ({ random, screened, destroy, happen }) {
    this.random = random
    this.screened = screened
    this.destroy = destroy
    this.happen = happen
  }

  static get SOUNDS () { return [8, 9, 10] }
  static get FRAMES () { return 6 }

  /**
   * A blast on a building: answers whether it fell.
   * @param {Asteroid} asteroid
   * @param {Building} building
   * @param {number} damage
   */
  blast (asteroid, building, damage) {
    const [row, column] = building.cells[0]
    const d = this.screened(asteroid, row, column) ? Math.max(1, damage >> 1) : damage
    building.armour = signedByte(building.armour - d)
    const fell = building.armour <= 0
    if (fell) this.destroy(asteroid, building)
    const sound = Explosions.SOUNDS[this.random.next(Explosions.SOUNDS.length)]
    const large = building.cells.length === 4
    const cells = large ? building.cells : [building.cells[0]]
    cells.forEach((cell, i) => {
      const frame = large && i === 0 ? 0 : this.random.next(Explosions.FRAMES)
      this.happen({ kind: 'explosion', slot: asteroid.slot, cell, big: large, frame, sound: i === 0 ? sound : null })
    })
    return fell
  }
}
