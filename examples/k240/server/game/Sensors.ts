// What a corporation's sensors cover: around each of its colonies a shape of the sector, the larger one with a
// sensor array (or the improved sensors) and power for it. Every eight days an asteroid not yet known to it inside
// its cover is found and named, with a bonus; one a time for each corporation.

import type { SensorRange } from '../../common/types.ts'
import type { Asteroid, ColonyAsteroid } from './Asteroid.ts'
import type { World } from './World.ts'

/** A sensor cover's shape with its rows as bits. */
export interface SensorShape extends SensorRange {
  bits: boolean[][]
}

/** A colony's cover as the map draws it. */
export interface Cover {
  x: number
  y: number
  size: 'small' | 'large'
}

export class Sensors {
  declare world: World
  declare shapes: Record<string, SensorShape>

  /**
   * @param options
   * @param options.world
   */
  constructor ({ world }: { world: World }) {
    this.world = world
    const r = world.data.belt.sensorRanges
    this.shapes = {}
    for (const [name, s] of Object.entries(r)) this.shapes[name] = Object.assign({}, s, { bits: s.rows.map((row) => row.split('').map((c) => c === '1')) })
  }

  /** The shape a colony's sensors cover. */
  shape (asteroid: ColonyAsteroid): SensorShape {
    const colony = asteroid.colony
    const owner = this.world.corporations.of(asteroid)
    const large = colony.shortfall < 12 && (colony.countOf('SENSOR ARRAY') > 0 || (!!owner && owner.owns('IMPROVED SENSORS')))
    return this.shapes[large ? 'large' : 'small']
  }

  /** Whether a point of the sector is covered by a corporation's sensors (its seat). */
  covers (x: number, y: number, seat: number): boolean {
    for (const a of this.world.coloniesOf(seat)) {
      const s = this.shape(a)
      const bx = x - (a.x + s.offset[0])
      const by = y - (a.y + s.offset[1])
      if (by >= 0 && by < s.height && bx >= 0 && bx < s.width && s.bits[by][bx]) return true
    }
    return false
  }

  /** A corporation's covers drawn for the map: [{ x, y, size }] per colony. */
  coverage (seat: number): Cover[] {
    return this.world.coloniesOf(seat).map((a) => {
      const s = this.shape(a)
      return { x: a.x + s.offset[0], y: a.y + s.offset[1], size: s === this.shapes.large ? 'large' : 'small' }
    })
  }

  /** The discovery: for each corporation in the belt, the first asteroid unknown to it under its cover found, named, and paid for. */
  discover (): void {
    for (const c of this.world.corporations.in) this.find(c.seat)
  }

  /** A corporation's discovery (its seat): the asteroid found, or null. */
  find (seat: number): Asteroid | null {
    const world = this.world
    const clock = world.data.belt.clock
    for (const a of world.belt.asteroids) {
      if (a.knownBy(seat) || a.owner === 'player') continue
      if (a.main && world.aliens && world.aliens.cloaked) continue
      if (!this.covers(a.x, a.y, seat)) continue
      a.learn(seat)
      if (a.owner === 'alien') world.tell(seat, { text: 308, asteroid: a.name, amount: clock.alienDiscoveryBonus, pays: true, speech: 9 })
      else world.tell(seat, { text: 289, asteroid: a.name, amount: clock.discoveryBonus, pays: true, speech: 9 })
      return a
    }
    return null
  }
}
