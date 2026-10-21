// The intelligence reports a spy satellite brings a corporation from an alien asteroid: the population, the missiles
// held, how many asteroids the enemy has, which of the corporation's it knows, its buildings by kind, the fleet it has out and where,
// where its missiles are aimed. Each is right four times in five; otherwise it is a guess with noise in it.

import type { ReportAnswer, YieldClass } from '../../common/types.ts'
import type { Asteroid } from './Asteroid.ts'
import type { World } from './World.ts'

/** A report's count of the alien buildings by their intelligence class. */
type BuildingClasses = NonNullable<ReportAnswer['buildings']>

export class Intelligence {
  declare world: World

  /**
   * @param options
   * @param options.world
   */
  constructor ({ world }: { world: World }) {
    this.world = world
  }

  /** A report (0-7) on an asteroid for a corporation (its seat), right or a guess: answers what the report's window shows. */
  report (t: Asteroid, number: number, accurate: boolean, seat: number): ReportAnswer {
    const w = this.world
    const R = w.random
    const race = w.aliens ? w.aliens.data : null
    switch (number) {
      case 0:
        return { population: (accurate && t.colony ? t.colony.population : R.next(1000)) & ~15 }
      case 1: {
        const classes: Record<YieldClass, number> = { low: 0, medium: 0, high: 0, other: 0 }
        const colony = t.colony
        if (colony && race) {
          w.catalogue.missiles.forEach((m, i) => {
            const k = race.missileYieldClasses[m.name] ?? race.missileYieldClasses[m.name.replace('.', '')]
            if (k) classes[k] += colony.missiles[i]
          })
        }
        if (!accurate) for (const k of Object.keys(classes) as YieldClass[]) classes[k] = Math.max(0, classes[k] + R.next(8) - 4)
        return { missiles: classes }
      }
      case 2:
        return { asteroids: accurate ? w.alienColonies.length : R.next(4) + 1 }
      case 3: {
        if (accurate) return { known: w.belt.asteroids.filter((a) => a.owner === 'player' && a.corporation === seat && a.knownToAliens).slice(0, 6).map((a) => a.name) }
        return { known: w.coloniesOf(seat).slice(0, 4).filter(() => R.next(2) === 0).map((a) => a.name) }
      }
      case 4: {
        const classes: BuildingClasses = { general: 0, defence: 0, offence: 0, power: 0 }
        if (t.colony && race) {
          for (const b of t.colony.buildings) {
            const k = Object.values(race.buildings).find((x) => x.type === b.type)
            if (k && k.intelClass in classes) classes[k.intelClass as keyof BuildingClasses]++
          }
        }
        if (!accurate) for (const k of Object.keys(classes) as (keyof BuildingClasses)[]) classes[k] = Math.max(0, classes[k] + R.next(12) - 6)
        return { buildings: classes }
      }
      case 5: {
        const fleet = w.space!.fleets.of('alien').find((f) => f.home === t.slot && f.size && f.at !== t.slot)
        const ships = fleet ? w.space!.fleets.ships(fleet) : []
        let battleships = ships.filter((s) => s.code === 0x43).length
        let others = ships.length - battleships
        if (!accurate) {
          battleships = Math.max(0, battleships + R.next(4) - 2)
          others = Math.max(5, others + R.next(20) - 10)
        }
        return fleet || !accurate ? { fleet: { battleships, others } } : { fleet: null }
      }
      case 6: {
        const fleet = w.space!.fleets.of('alien').find((f) => f.home === t.slot && f.size && f.destination !== null)
        if (!fleet) return { destination: null }
        const d = accurate ? w.asteroid(fleet.destination) : w.belt.asteroids[R.next(w.belt.asteroids.length)]
        return { destination: d ? d.name : null }
      }
      case 7: {
        const c = t.colony
        if (!c || c.missileTarget === null || c.missileTarget === undefined || !c.launchQueue.some((n) => n > 0)) return { strike: null }
        const d = accurate ? (typeof c.missileTarget === 'number' ? w.asteroid(c.missileTarget) : null) : w.belt.asteroids[R.next(w.belt.asteroids.length)]
        return { strike: d ? d.name : null }
      }
    }
    return {}
  }
}
