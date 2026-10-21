// What a player is sent: the phase of the game as they see it; in a mission their corporation's money, funds,
// blueprints and messages, the date, the shared market's prices, what their corporation knows of the belt (the known
// asteroids, the other corporations' colonies with their owners, the comet, fleets and missiles in space), its
// colonies in brief, and in full the asteroid the player watches (its surface, buildings, ships and what harms it,
// its colony's numbers when it is their own). Another corporation's asteroids, ships and missiles are sent as a
// rival's ('rival', with the seat and its player's name), never their windows. Plain data, sent as differences each
// tick.

import type { AsteroidSummary, AsteroidView, BuildingView, ColonyView, K240View, NeedView, Owner, ShipOrdersView, Side } from '../../common/types.ts'
import type { Asteroid, ColonyAsteroid } from './Asteroid.ts'
import type { Corporation } from './Corporation.ts'
import type { K240Game, K240Player } from './K240Game.ts'
import type { Ship } from './Ship.ts'

/** The options of a {@link WorldView}. */
export interface WorldViewOptions {
  game: K240Game
}

/** A thing with an owner and, when it is a corporation's, its seat. */
export interface Owned<O extends string = Owner> {
  owner: O
  corporation?: number | null
}

export class WorldView {
  declare game: K240Game

  /**
   * @param options
   * @param options.game
   */
  constructor ({ game }: WorldViewOptions) {
    this.game = game
  }

  of (player: K240Player): K240View {
    const game = this.game
    const w = game.world
    // Several seats: the client holds nothing for a window (the belt's time runs on)
    const players = Math.max(game.players.length, w ? w.corporations.count : 0)
    const out: K240View = { phase: game.phaseOf(player), scenario: game.scenario, players }
    if (game.slots && (game.phase === 'setup' || player.saves)) out.saves = game.slots.list().map((s) => ({ slot: s.slot, name: s.name }))
    if (!w) return out
    const c = game.corporationOf(player)
    if (!c) return out
    const seat = c.seat
    if (out.phase === 'briefing') out.briefing = { equipment: [...c.blueprints] }
    out.race = w.raceNumber
    out.date = w.clock.date
    out.day = w.clock.day
    out.year = w.clock.year
    out.stopped = w.stopped
    if (c.out) out.out = c.out
    const rivals = w.corporations.list.filter((r) => r !== c)
    if (rivals.length) out.rivals = rivals.map((r) => ({ seat: r.seat, name: this.name(r.seat), out: r.out, colonies: w.coloniesOf(r.seat).length, playing: game.held(r.seat) }))
    out.corporation = {
      money: c.money,
      funds: Object.assign({}, c.funds),
      blueprints: [...c.blueprints],
      ordered: [...c.ordered],
      quickKeys: c.quickKeys.slice(),
      message: c.messages[0] || null,
      waiting: c.messages.length,
      notices: c.notices.slice(-4)
    }
    // Every corporation in the belt has the Imperial transporter's record
    const t = c.transporter!
    out.market = { prices: w.market.prices, held: w.market.ores.map((o) => o.heldYears), transporter: { countdown: t.countdown, loading: t.loading, at: t.asteroid, cargo: t.cargo.slice() } }
    // What the corporation knows, its own, and the other corporations' colonies with their owners
    out.asteroids = w.belt.asteroids.filter((a) => a.knownBy(seat) || a.owner === 'player').map((a) => Object.assign({
      slot: a.slot, name: a.name, number: a.number, x: a.x, y: a.y, owner: this.side(a, seat), direction: a.direction, speed: a.speed, stasis: a.stasis, nullifier: a.nullifier, held: a.held, spySatellites: a.spySatellites || 0
    }, this.rival(a, seat)))
    out.comet = w.events && w.events.cometAt ? Object.assign({}, w.events.cometAt) : null
    out.colonies = w.coloniesOf(seat).map((a) => ({ slot: a.slot, name: a.name, population: a.colony.population, founding: a.colony.founding > 0 && a.colony.population === 0, stores: a.colony.stores.slice(), storage: a.colony.storage, spySatellites: a.spySatellites || 0, teleporters: a.colony.countOf('ORE TELEPORTER'), commandCentres: a.colony.countOf('COMMAND CENTRE') }))
    out.cover = w.sensors.coverage(seat)
    if (w.space) {
      const fleets = w.space.fleets
      out.fleets = fleets.ofSeat(seat).map((f) => ({ number: f.number, state: f.state, at: f.at, x: f.x, y: f.y, destination: f.destination, retreat: f.retreat, ships: fleets.ships(f).map((s) => ({ id: s.id, kind: s.kind, armour: s.armour })) }))
      out.enemyFleets = fleets.of('alien').filter((f) => (f.size || f.ghost) && f.at === null && w.sensors.covers(f.x, f.y, seat)).map((f) => ({ id: f.id, x: f.x, y: f.y }))
      out.missiles = w.space.missiles.flying.filter((m) => (m.owner === 'player' && m.corporation === seat) || w.sensors.covers(m.x, m.y, seat)).map((m) => ({ id: m.id, x: m.x, y: m.y, owner: this.side(m, seat), facing: m.facing || 0 }))
      out.ships = w.space.ships.filter((s) => s.owner === 'player' && s.corporation === seat).map((s) => ({ id: s.id, kind: s.kind, at: s.at, x: s.x, y: s.y, fleet: s.fleet, busy: !!s.orders, armour: s.armour, weapons: s.weapons, cargo: s.cargo ? s.cargo.slice() : null, orders: WorldView.orders(s) }))
    }
    const slot = player.watching ?? c.home ?? w.current
    const a = slot !== null && slot !== undefined ? w.asteroid(slot) : null
    out.watching = a ? this.asteroid(a, c) : null
    out.flashes = w.flashes.slice()
    return out
  }

  /** A player's name by their seat. */
  name (seat: number): string {
    return this.game.seats[seat - 1] || ''
  }

  /** The side of a thing (an asteroid, a ship, a missile) as a seat sees it: its own 'player', another's 'rival'. */
  side<O extends string> (thing: Owned<O>, seat: number): O | 'rival' {
    return thing.owner === 'player' && thing.corporation !== seat ? 'rival' : thing.owner
  }

  /** Another corporation's asteroid: whose (its seat and its player's name). */
  rival (a: Asteroid, seat: number): { corporation?: number, by?: string } {
    return a.rivalOf(seat) ? { corporation: a.corporation, by: this.name(a.corporation) } : {}
  }

  /** A ship's orders as the ship orders window shows them: its steps, where it goes, where it returns, its sector. */
  static orders (ship: Ship): ShipOrdersView | null {
    const o = ship.orders
    return o ? { steps: o.steps.slice(), step: o.step, target: o.target, home: o.home, sector: o.sector } : null
  }

  /** An asteroid in full, as a corporation sees it. */
  asteroid (a: Asteroid, c: Corporation): AsteroidView {
    // An asteroid is shown only while a mission is under way
    const w = this.game.world!
    const seat = c.seat
    const s = a.surface
    const types = s.buildings.map((row) => row.map(() => 0))
    const stages = s.buildings.map((row) => row.map(() => -1))
    const buildings: BuildingView[] = []
    if (a.colony) {
      for (const b of a.colony.buildings) {
        // Every building's type is a kind of the catalogue
        const kind = w.catalogue.building(b.type)!
        const stage = b.built ? -1 : b.stage(kind.buildStages ?? 3)
        for (const [r, c] of b.cells) {
          if (!s.inside(r, c)) continue
          types[r][c] = b.type
          stages[r][c] = stage
        }
        buildings.push({ id: b.id, type: b.type, cells: b.cells, days: b.days, armour: b.armour, job: b.job })
      }
    }
    const view: AsteroidView = {
      slot: a.slot,
      name: a.name,
      owner: this.side(a, seat),
      number: a.number,
      x: a.x,
      y: a.y,
      speed: a.speed,
      direction: a.direction,
      nullifier: a.nullifier,
      stasis: a.stasis,
      radiation: a.radiation,
      surveyed: a.surveyedFor(seat),
      deposits: a.surveyedFor(seat) ? a.deposits.slice() : null,
      spaceDock: !!a.spaceDock,
      spySatellites: a.spySatellites || 0,
      surface: { tiles: s.tiles, edges: s.edges, buildings: types, stages, damage: s.damage },
      buildings
    }
    Object.assign(view, this.rival(a, seat))
    if (a.colony && a.owner === 'player' && a.corporation === seat) view.colony = this.colony(a as ColonyAsteroid)
    if (w.space) {
      view.ships = w.space.at(a).map((sh) => ({ id: sh.id, owner: this.side(sh, seat), busy: !!sh.orders, kind: sh.kind, code: sh.code, cell: sh.cell, height: sh.height, landed: sh.landed, facing: sh.facing, fleet: sh.fleet, armour: sh.armour, weapons: sh.weapons }))
      view.effects = w.space.surface.effects.filter((e) => e.slot === a.slot).map((e) => ({ id: e.id, kind: e.kind, cell: e.cell, age: e.age }))
      view.falling = w.space.missiles.falling.filter((f) => f.slot === a.slot).map((f) => ({ id: f.id, cell: f.cell, height: f.height }))
    }
    view.transporter = w.market.loadingAt(c.transporter, a)
    return view
  }

  colony (a: ColonyAsteroid): ColonyView {
    const c = a.colony
    const pick = (x: NeedView): NeedView => ({ made: x.made, used: x.used, stored: x.stored })
    return {
      population: c.population,
      housing: c.housing,
      spare: c.spareWorkers,
      founding: c.founding > 0 && c.population === 0,
      radiation: c.radiation,
      crime: c.crime,
      shortfall: c.shortfall,
      power: pick(c.power),
      air: pick(c.air),
      food: pick(c.food),
      water: pick(c.water),
      stores: c.stores.slice(),
      storage: c.storage,
      missiles: c.missiles.slice(),
      missileOrders: c.missileOrders.slice(),
      launchQueue: c.launchQueue.slice(),
      missileTarget: c.missileTarget,
      satellites: c.satellites,
      satellitesOrdered: c.satellitesOrdered,
      satelliteTarget: c.satelliteTarget,
      hangar: Object.fromEntries(Object.entries(c.hangar).map(([k, v]) => [k, v.map((s) => ({ armour: s.armour, weapons: s.weapons }))])),
      dockJob: c.dockJob,
      strike: c.strikeDays
    }
  }
}
