// What the station's typed rectangles do, from the original's table of handlers (TODO/COMPLETED/03d-wreckers.md).
// Each handler answers whether a move into the rectangle may happen, and may raise an event for the game:
// a console opened, an airlock used, a lift called.

// Consoles count pushes in one shared counter, as the original does: a push that does not count
// resets it, eight in a row open the console.

import type IsometricWorld from '../../../lib/IsometricWorld.ts'
import type { Body, Collider } from '../../../lib/IsometricWorld.ts'
import type { Emit, WorldData } from './types.ts'

/** A body as the rules see it: an officer's has `player: true`, his number and his Mover; a droid's its owner. */
export interface RulesBody extends Body {
  player?: boolean
  officer?: number
  mover?: { command: number, anim: number }
  owner?: unknown
}

/** What the rules ask of the station, each looked up when a rule runs (all optional: a check gives none). */
export interface RulesStation {
  lifts?: {
    inDoorway (type: number, standing: boolean | undefined, k: number | undefined): void
    busy (k: number | undefined): boolean
  }
  power?: number
  useHatch? (collider: Collider, to: { x: number, y: number, z: number }, body: RulesBody): unknown
  inPod? (collider: Collider, body: RulesBody): void
  droids?: { lift: { shaftFloor (droid: unknown, upper: boolean): boolean } }
}

export class StationRules {
  declare station: RulesStation
  declare emit: Emit
  /** The consoles' shared push counter: the eighth push opens the terminal. */
  declare consolePushes: number

  /**
   * @param station What the rules ask of the station, each looked up when a rule runs: `lifts` (the
   *   Lifts), `power` (the generator level), `useHatch(collider, to, body)`, `inPod(collider, body)`, `droids` (the
   *   Droids). An officer's body has `player: true` and his number as `officer`; the events an officer raises carry it
   * @param emit `emit(name, data)`: the events the rules raise (messages, the factory desk, ...)
   */
  constructor (station: RulesStation = {}, emit: Emit = () => {}) {
    this.station = station
    this.emit = emit
    this.consolePushes = 0
  }

  /**
   * Set up the world's colliders and handlers from the exported world, raising events through `emit(name, data)`.
   * The body that moves the officer has `player: true` and its Mover as `mover`.
   */
  build (world: IsometricWorld, data: WorldData): IsometricWorld {
    const emit = this.emit
    const game = this.station
    for (const z of data.zones) world.addRegion(z)
    for (const c of data.colliders) world.addCollider(Object.assign({}, c, { kind: c.type, type: 'type' + c.type }))

    const wall = () => false
    world.on('type0', wall)

    // 1 and 3 to 11: lift stops, never in the way. Standing still in one boards the lift when its car is there
    // (common/Lifts.ts); the door shows open while he waits.
    for (const t of [1, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      world.on('type' + t, (b) => {
        const body: RulesBody = b
        if (body.player && game.lifts) game.lifts.inDoorway(t, body.mover && body.mover.command === 0, body.officer)
        return true
      })
    }

    // 2: the Battlepod bay doors: with power above 128 the officer goes in as through a hatch
    // (Officer.useHatch); without, message 6 and a wall
    world.on('type2', (body: RulesBody, c, w, to) => {
      if (!body.player) return false
      if ((game.power || 0) > 0x80) return !!(game.useHatch && game.useHatch(c, to, body))
      emit('message', { id: 6, officer: body.officer })
      return false
    })
    // 12: the Droid Factory, which also needs power
    world.on('type12', (body: RulesBody) => {
      if (body.player) emit((game.power || 0) > 0x80 ? 'factory' : 'message', { text: 'CONSTRUCTION MODULE SHUT DOWN UNTIL POWER LEVELS INCREASE', officer: body.officer })
      return false
    })
    // 13 to 16: the bulb consoles of bulb rooms 0 to 3, used facing +X
    for (let t = 13; t <= 16; t++) {
      world.on('type' + t, (body: RulesBody) => {
        if (body.player && body.mover && (body.mover.anim & 3) === 0) emit('bulb', { number: t - 13, officer: body.officer })
        return false
      })
    }

    // 17 and 18: consoles, which open when pushed eight times facing them
    for (const [t, facing] of [[17, 1], [18, 0]]) {
      world.on('type' + t, (body: RulesBody, c) => {
        const pushes = this.consolePushes
        this.consolePushes = 0
        if (body.player && body.mover && body.mover.anim === facing) {
          if (pushes + 1 >= 8) emit('console', { collider: c, officer: body.officer })
          else this.consolePushes = pushes + 1
        }
        return false
      })
    }

    // 19: the airlock hatches (the same hatch handling as the bay doors): pushing opens the hatch, and once it is open the next push takes
    // the officer in (Officer.useHatch); anyone else is stopped as by a wall
    world.on('type19', (body: RulesBody, c, w, to) => !!(body.player && game.useHatch && game.useHatch(c, to, body)))
    // 20 to 27: re-entry points from the outside only
    for (let t = 20; t <= 27; t++) world.on('type' + t, wall)
    // 28: an open cryogenic pod (the game sets the pods' types as officers sleep and wake): the officer
    // standing still in it falls asleep (Officer.inPod); anyone may pass
    world.on('type28', (body: RulesBody, c) => {
      if (body.player && game.inPod) game.inPod(c, body)
      return true
    })
    // 29: unused
    world.on('type29', () => true)
    // 30 and 31: the floor of the elevator shaft (30 upper, 31 lower), where the player may be only while boarding
    // or riding; a droid boards car 0 there from the head of the queue (DroidLift.shaftFloor); anyone else, an
    // alien say, is turned away as by a wall
    for (const t of [30, 31]) {
      world.on('type' + t, (body: RulesBody) => {
        if (body.player) return !!(game.lifts && game.lifts.busy(body.officer))
        if (body.owner && game.droids) return game.droids.lift.shaftFloor(body.owner, t === 30)
        return false
      })
    }
    return world
  }
}
