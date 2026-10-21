// A building blown up where it stands, as the original does to every building of a colony that is lost: the blast's
// damage (half in a screen generator's field) off the building's armour and, with none left, the building gone (its
// cells bare ground of a look drawn at random); then the explosion, whether the building fell or not: its sound drawn
// among three, and its pictures, one on a small building's cell starting at a frame drawn among six, or one on each of
// a large building's four cells (the first from its first frame, the others from frames drawn).

import type { Happening } from '../../common/types.ts'
import type { Random } from '../../common/Random.ts'
import type { Asteroid } from './Asteroid.ts'
import type { Building } from './Building.ts'

const signedByte = (v: number): number => ((v & 0xff) ^ 0x80) - 0x80

/** The options of {@link Explosions}. */
export interface ExplosionsOptions {
  random: Random
  screened: (asteroid: Asteroid, row: number, column: number) => boolean
  destroy: (asteroid: Asteroid, building: Building) => void
  happen: (event: Happening) => void
}

export class Explosions {
  declare random: Random
  declare screened: ExplosionsOptions['screened']
  declare destroy: ExplosionsOptions['destroy']
  declare happen: ExplosionsOptions['happen']

  /**
   * @param options
   * @param options.random
   * @param options.screened Whether a cell lies in a screen generator's field: (asteroid, row, column)
   * @param options.destroy A building destroyed: (asteroid, building), its cells bare again
   * @param options.happen Something the clients show and sound: (event)
   */
  constructor ({ random, screened, destroy, happen }: ExplosionsOptions) {
    this.random = random
    this.screened = screened
    this.destroy = destroy
    this.happen = happen
  }

  static get SOUNDS (): number[] { return [8, 9, 10] }
  static get FRAMES (): number { return 6 }

  /**
   * A blast on a building: answers whether it fell.
   * @param asteroid
   * @param building
   * @param damage
   */
  blast (asteroid: Asteroid, building: Building, damage: number): boolean {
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
