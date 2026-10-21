// A ship alone following its orders: the ship inventory's orders (patrol, land on the surface or in the hangar, join
// a fleet, go to an asteroid, survey it, spy on it, explore a sector, start a colony, return) made into a list of
// steps the ship takes in turn: over an asteroid each time the ships there are seen to, in space at the quarter days
// (SpaceFlight).

import { OrbitFlight } from './OrbitFlight.ts'
import type { ShipStep, ShipThen } from '../../common/types.ts'
import type { Ship } from './Ship.ts'
import type { Space } from './Space.ts'
import type { World } from './World.ts'

/** A choice of orders: where to go (an asteroid's slot, or null: here), what to do there, whether to come back. */
export interface OrdersChoice {
  goTo?: number | null
  then?: ShipThen
  returns?: boolean
  sector?: number
  fleet?: number | null
}

/** The options of {@link ShipOrders}. */
export interface ShipOrdersOptions {
  world: World
  space: Space
}

export class ShipOrders {
  declare world: World
  declare space: Space

  /**
   * @param options
   * @param options.world
   * @param options.space
   */
  constructor ({ world, space }: ShipOrdersOptions) {
    this.world = world
    this.space = space
  }

  /**
   * The steps for a choice of orders: { goTo, then } where goTo is an asteroid's slot or null (here), and then one
   * of 'patrol', 'land', 'hangar', 'survey', 'spy', 'explore' (with a sector), 'scout' (the aliens' exploring),
   * 'colony', 'join' (with a fleet).
   */
  static steps ({ goTo = null, then = 'patrol', returns = false }: OrdersChoice): ShipStep[] {
    const steps: ShipStep[] = []
    if (then === 'join') return ['join']
    if (then === 'explore') return ['leave', 'explore', 'report', 'return', 'hangar']
    // The aliens' scout: no report, and home to land
    if (then === 'scout') return ['leave', 'explore', 'return', 'land']
    if (goTo !== null) steps.push('leave', 'fly')
    switch (then) {
      case 'land': steps.push('land'); break
      case 'hangar': steps.push('hangar'); break
      case 'survey': steps.push('survey'); break
      case 'spy': steps.push('spy'); break
      case 'colony': steps.push('colony'); break
      case 'settle': steps.push('settle'); break
      default: steps.push('patrol')
    }
    if (returns || then === 'survey' || then === 'spy') steps.push('leave', 'return', 'hangar')
    return steps
  }

  /** Orders given to a ship: from the hangar or the surface, it takes off first. */
  give (ship: Ship, { goTo = null, then = 'patrol', returns = false, sector = 0, fleet = null }: OrdersChoice): void {
    const steps = ShipOrders.steps({ goTo, then, returns })
    // A ship already out in space goes straight on its way
    const step = ship.at === null && steps[0] === 'leave' ? 1 : 0
    ship.orders = { steps, step, target: goTo, home: ship.at, sector, fleet, found: 0 }
    if (ship.landed) {
      ship.landed = false
      ship.height = 20
    }
  }

  /**
   * The ship seen to: a step of its orders (`watched`: over an asteroid in view, where it climbs and lands slowly
   * enough to be seen).
   */
  pass (ship: Ship, watched = false): void {
    const o = ship.orders
    if (!o || ship.fleet) return
    const step = o.steps[o.step]
    switch (step) {
      case undefined:
        ship.orders = null
        break
      case 'leave':
        // Up from the ground (the climb done takes a time of its own) and out past the rim, then away into space
        if (ship.at !== null) {
          const a = this.world.asteroid(ship.at)
          if (!o.climbed) {
            o.climbed = this.space.flight.climb(ship, watched)
            break
          }
          if (a && !this.space.flight.leave(ship, a)) break
          this.space.toSpace(ship, a)
        }
        o.climbed = false
        o.step++
        break
      case 'patrol':
        ship.orders = null
        break
      case 'land': {
        const a = this.world.asteroid(ship.at)
        if (!a || this.space.flight.land(ship, a, o, watched)) ship.orders = null
        break
      }
      case 'hangar':
        this.space.toHangar(ship)
        if (ship.orders) ship.orders = null
        break
      case 'join':
        this.space.fleets.join(ship, o.fleet)
        ship.orders = null
        break
      case 'survey': {
        const a = this.world.asteroid(ship.at)
        if (a) {
          if (!a.surveyedBy.includes(ship.corporation)) a.surveyedBy.push(ship.corporation)
          this.world.tell(ship.corporation, { text: 179, asteroid: a.name, survey: a.slot, deposits: a.deposits.slice() })
        }
        o.step++
        break
      }
      case 'spy': {
        const a = this.world.asteroid(ship.at)
        if (a) this.world.tell(ship.corporation, Object.assign({ text: 472, asteroid: a.name }, this.space.spyCount(a)))
        o.step++
        break
      }
      case 'report': {
        // The scout reports what it found, none or more (the aliens' scouts to nobody)
        if (ship.owner === 'player') this.world.tell(ship.corporation, { text: o.found === 1 ? 73 : 74, count: o.found, amount: o.found * this.world.data.belt.clock.scoutBonusEach, pays: true, speech: 2 })
        o.step++
        break
      }
      case 'colony': {
        const a = this.world.asteroid(ship.at)
        this.space.colonise(ship, a)
        break
      }
      case 'settle': {
        // The aliens' colony ship comes in from the left on a row near the middle to a point there, and founds
        // the colony once it has reached it
        const a = this.world.asteroid(ship.at)
        if (!o.landing) {
          const random = this.world.random
          const column = random.next(6) + 10
          const row = random.next(4) + 8
          ship.cell = [row, 0]
          ship.waypoint = [row, column]
          ship.within = [...OrbitFlight.CENTRE]
          o.landing = 'flying'
          break
        }
        if (o.landing === 'flying') {
          if (a && this.space.flight.fly(ship, a)) o.landing = 'there'
          break
        }
        ship.orders = null
        if (this.world.aliens) this.world.aliens.arrived(ship)
        break
      }
    }
  }
}
