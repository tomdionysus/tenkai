// A player's orders, as the client's windows send them, carried out at once on the world for the player's
// corporation: building and pulling down, the funds, Sci-Tek's blueprints, the function keys, the nullifier and the
// engines, renaming, moving ore, missiles and satellites, intelligence reports, the yards and the space dock, ships'
// orders and fleets, and the holding of time while a window is open (one seat only). A refused order answers an
// event with the text number the original shows on its message line. No order touches another corporation's
// colonies, ships or fleets, nor takes its asteroids for a target ("YOU CAN'T DO THAT!").

import type { GameEvent } from '../../../../server.ts'
import type { Catalogue } from '../../common/Catalogue.ts'
import type { MissileOrder, SatelliteOrder, ShipOrder, ShipThen, WorldOrder } from '../../common/types.ts'
import type { Asteroid, ColonyAsteroid } from './Asteroid.ts'
import type { Corporation } from './Corporation.ts'
import type { K240Game, K240Player } from './K240Game.ts'
import type { Ship } from './Ship.ts'
import type { World } from './World.ts'

/** The options of {@link Orders}. */
export interface OrdersOptions {
  world: World
  game?: K240Game | null
}

/** An order with the asteroid it is about. */
type SlotOrder<T extends WorldOrder['type']> = Extract<WorldOrder, { type: T }>

export class Orders {
  declare world: World
  declare game: K240Game | null

  /**
   * @param options
   * @param options.world
   * @param options.game The game: which corporation a player plays
   */
  constructor ({ world, game = null }: OrdersOptions) {
    this.world = world
    this.game = game
  }

  get catalogue (): Catalogue {
    return this.world.catalogue
  }

  /** The corporation a player plays (its seat), or null. */
  corporationOf (player: K240Player): Corporation | null {
    return this.world.corporations.seat(player.seat || 0)
  }

  /** An asteroid of a corporation's colonies by slot, or null. */
  colony (slot: number | null | undefined, c: Corporation): ColonyAsteroid | null {
    const a = this.world.asteroid(slot)
    return a && a.owner === 'player' && a.corporation === c.seat && a.colony ? a as ColonyAsteroid : null
  }

  /** Whether an asteroid (by slot) is another corporation's: never a target. */
  rival (slot: number | 'comet' | null | undefined, c: Corporation): boolean {
    const a = this.world.asteroid(slot)
    return !!a && a.rivalOf(c.seat)
  }

  refused (text: number, player: K240Player): GameEvent[] {
    return [{ name: 'refused', data: { text }, to: { player: player.number } }]
  }

  /** An order; answers its events. */
  act (action: WorldOrder, player: K240Player): GameEvent[] {
    const w = this.world
    const c = this.corporationOf(player)
    if (action.type === 'watch') {
      player.watching = Number.isInteger(action.slot) ? action.slot : null
      if (w.space) {
        w.space.watched = new Set(this.game ? this.game.players.map((p) => p.watching).filter((s): s is number => s !== null && s !== undefined) : [action.slot as number])
      }
      return []
    }
    if (!c) return []
    if (action.type === 'read') {
      c.read(action.id)
      return []
    }
    // A corporation out of the belt orders nothing
    if (c.out) return []
    switch (action.type) {
      case 'hold':
        if (!w.corporations.several) w.held = !!action.on
        return []
      case 'build': {
        const why = w.build(c, w.asteroid(action.slot), action.name, action.row, action.column)
        return why ? this.refused(why, player) : [{ name: 'built', data: { slot: action.slot }, to: { player: player.number } }]
      }
      case 'demolish':
        w.demolish(c, w.asteroid(action.slot), action.id)
        return []
      case 'fund':
        c.setFund(action.fund, Math.trunc(Number(action.amount)))
        return []
      case 'blueprint': return this.blueprint(action, player, c)
      case 'quickKey':
        if (Number.isInteger(action.key) && action.key >= 0 && action.key < 10 && this.catalogue.byName[action.name]) c.quickKeys[action.key] = action.name
        return []
      case 'nullifier': {
        const a = this.colony(action.slot, c)
        if (!a || !a.colony.countOf('GRAVITY NULLIFIER')) return []
        if (a.colony.shortfall >= 3) return this.refused(210, player)
        a.nullifier = !!action.on
        return []
      }
      case 'engines': {
        const a = this.colony(action.slot, c)
        if (!a) return []
        if (!a.colony.countOf('ASTEROID ENGINES')) return this.refused(52, player)
        if (a.colony.shortfall >= 1) return this.refused(210, player)
        const d = Math.trunc(Number(action.direction))
        if (d >= 0 && d < 24) a.steer(d, w.data.belt.directions[d], Math.max(-1, Math.min(4, Math.trunc(Number(action.speed)))))
        a.fx = 0
        a.fy = 0
        return []
      }
      case 'rename': {
        const a = this.colony(action.slot, c)
        if (a && typeof action.name === 'string') a.name = action.name.toUpperCase().replace(/[^A-Z0-9:\- .=\\,/#[\]]/g, '').slice(0, 15) || a.name
        return []
      }
      case 'ore': return this.ore(action, player, c)
      case 'teleport': return this.teleport(action, player, c)
      case 'missile': return this.missile(action, player, c)
      case 'satellite': return this.satellite(action, player, c)
      case 'report': return this.report(action, player, c)
      case 'yard': return this.yard(action, player, c)
      case 'dock': return this.dock(action, player, c)
      case 'ship': return this.ship(action, player, c)
      case 'launch': return this.launch(action, player, c)
      case 'fleet': {
        if (!w.coloniesOf(c.seat).some((a) => a.colony.countOf('COMMAND CENTRE'))) return this.refused(426, player)
        // A mission's world always has its space
        const fleets = w.space!.fleets
        const fleet = fleets.numbered(c.seat, action.number)
        if (action.order === 'retreat') {
          if (fleet && typeof action.retreat === 'number' && Number.isInteger(action.retreat)) fleet.retreat = Math.max(10, Math.min(100, action.retreat))
          return []
        }
        const why = fleets.order(fleet, action.order, action.target, action.retreat)
        return why ? this.refused(why, player) : []
      }
      case 'leaveFleet': {
        const space = w.space!
        const s = space.ship(action.ship)
        if (s && s.owner === 'player' && s.corporation === c.seat) space.fleets.leave(s)
        return []
      }
      default: {
        // Every order is handled above (an order of another kind does nothing)
        const unhandled: never = action
        void unhandled
      }
    }
    return []
  }

  /** Sci-Tek: a blueprint ordered (its price paid at once) or the order taken back (refunded). */
  blueprint (action: SlotOrder<'blueprint'>, player: K240Player, c: Corporation): GameEvent[] {
    const b = this.catalogue.blueprint(action.name)
    if (!b) return []
    if (action.order) {
      if (c.owns(b.name) || c.ordered.has(b.name)) return []
      if (!c.pay('MONEY', b.price)) return [{ name: 'sound', data: { effect: 17 }, to: { player: player.number } }]
      c.ordered.add(b.name)
    } else if (c.ordered.delete(b.name)) c.money += b.price
    return []
  }

  /** Ore moved one container between an asteroid's stores and a transporter (a ship, or the Imperial one). */
  ore (action: SlotOrder<'ore'>, player: K240Player, c: Corporation): GameEvent[] {
    const w = this.world
    const a = this.colony(action.slot, c)
    const i = action.ore
    if (!a || !Number.isInteger(i) || i < 0 || i > 9) return []
    const step = this.catalogue.ores[i].transferStep
    const limit = this.catalogue.military.transporter.cargo
    let cargo: number[]
    if (action.ship === 'imperial') {
      if (!w.market.loadingAt(c.transporter, a) || !c.transporter) return []
      cargo = c.transporter.cargo
    } else {
      const s = w.space!.ship(action.ship)
      if (!s || s.kind !== 'TRANSPORTER' || s.at !== a.slot || s.corporation !== c.seat || !s.cargo) return []
      cargo = s.cargo
    }
    const stores = a.colony.stores
    if (action.load) {
      const room = limit - cargo.reduce((x, y) => x + y, 0)
      if (room <= 0) return this.refused(282, player)
      const n = Math.min(step, stores[i], room)
      stores[i] -= n
      cargo[i] += n
    } else {
      const room = a.colony.storage - a.colony.stored
      if (room <= 0) return this.refused(283, player)
      const n = Math.min(step, cargo[i], room)
      cargo[i] -= n
      stores[i] += n
    }
    return []
  }

  /** Ore teleported one container between two colonies with ore teleporters. */
  teleport (action: SlotOrder<'teleport'>, player: K240Player, c: Corporation): GameEvent[] {
    const from = this.colony(action.slot, c)
    const to = this.colony(action.to, c)
    const i = action.ore
    if (!from || !Number.isInteger(i) || i < 0 || i > 9) return []
    if (!to) return this.refused(421, player)
    if (!to.colony.countOf('ORE TELEPORTER')) return this.refused(422, player)
    const [src, dst, text]: [ColonyAsteroid, ColonyAsteroid, number] = action.send ? [from, to, 424] : [to, from, 423]
    const room = dst.colony.storage - dst.colony.stored
    if (room <= 0) return this.refused(text, player)
    const n = Math.min(this.catalogue.ores[i].transferStep, src.colony.stores[i], room)
    src.colony.stores[i] -= n
    dst.colony.stores[i] += n
    return []
  }

  /** Missiles: ordered from the weapons factory, loaded for launch, a target chosen, launched. */
  missile (action: MissileOrder, player: K240Player, corporation: Corporation): GameEvent[] {
    const a = this.colony(action.slot, corporation)
    if (!a) return []
    const c = a.colony
    const i = 'missile' in action ? action.missile : -1
    switch (action.do) {
      case 'order': {
        const m = this.catalogue.missiles[i]
        if (!m) return []
        const need = this.catalogue.military.missiles[m.name.replace('.', '')]
        if (need && need.blueprint && !corporation.owns(this.catalogue.blueprints[Number(need.blueprint) - 1].name)) return this.refused(70, player)
        const limit = corporation.owns('MISSILE BAY EXTENSION') ? 20 : 10
        if (c.missileOrders[i] >= limit) return this.refused(limit === 20 ? 413 : 100, player)
        c.missileOrders[i]++
        return []
      }
      case 'clear':
        if (c.missileOrders[i] !== undefined) c.missileOrders[i] = 0
        return []
      case 'load':
        if (c.missiles[i] > 0) {
          c.missiles[i]--
          c.launchQueue[i]++
        }
        return []
      case 'unload':
        if (c.launchQueue[i] > 0) {
          c.launchQueue[i]--
          c.missiles[i]++
        }
        return []
      case 'unloadAll':
        for (let k = 0; k < 11; k++) {
          c.missiles[k] += c.launchQueue[k]
          c.launchQueue[k] = 0
        }
        return []
      case 'target':
        if (this.rival(action.target, corporation)) return this.refused(70, player)
        c.missileTarget = action.target === 'comet' ? 'comet' : (this.world.asteroid(action.target) ? action.target : null)
        return []
      case 'fire':
        if (c.missileTarget === null) return this.refused(103, player)
        c.firing = true
        return []
    }
    return []
  }

  /** Spy satellites: ordered, a target chosen, launched to it. */
  satellite (action: SatelliteOrder, player: K240Player, corporation: Corporation): GameEvent[] {
    const a = this.colony(action.slot, corporation)
    if (!a) return []
    const c = a.colony
    switch (action.do) {
      case 'order':
        if (c.satellitesOrdered < 30) c.satellitesOrdered++
        return []
      case 'clear':
        c.satellitesOrdered = 0
        return []
      case 'target':
        if (this.rival(action.target, corporation)) return this.refused(70, player)
        c.satelliteTarget = this.world.asteroid(action.target) ? action.target : null
        return []
      case 'launch': {
        const t = this.world.asteroid(c.satelliteTarget)
        if (!t || c.satellites <= 0 || t.rivalOf(corporation.seat)) return []
        c.satellites--
        t.spySatellites = (t.spySatellites || 0) + 1
        if (!t.spiedBy.includes(corporation.seat)) t.spiedBy.push(corporation.seat)
        if (t.colony) t.colony.spySatellites = t.spySatellites
        return []
      }
    }
    return []
  }

  /** An intelligence report on an asteroid with a spy satellite of the corporation's over it, paid from its fund. */
  report (action: SlotOrder<'report'>, player: K240Player, c: Corporation): GameEvent[] {
    const w = this.world
    const t = w.asteroid(action.target)
    if (!t || !t.spySatellites || !t.spiedBy.includes(c.seat)) return this.refused(502, player)
    const prices = this.catalogue.military.intelligence.prices
    const names = Object.keys(prices)
    const name = names[action.report]
    if (!name) return []
    if (!c.pay('INTELLIGENCE', prices[name])) return this.refused(594, player)
    t.attention = (t.attention || 0) + 1
    const R = w.random
    const accurate = R.next(100) < this.catalogue.military.intelligence.accurateChancePercent
    const answer = w.intelligence(t, action.report, accurate, c.seat)
    return [{ name: 'report', data: Object.assign({ report: action.report, target: t.name }, answer), to: { player: player.number } }]
  }

  /**
   * A construction yard's job: a kind of small ship, its weapons, how many. The yard builds the fighters, eagles and
   * scouts only (its window offers no other; nothing in the original makes an orbital shuttle).
   */
  yard (action: SlotOrder<'yard'>, player: K240Player, c: Corporation): GameEvent[] {
    const a = this.colony(action.slot, c)
    if (!a) return []
    const b = a.colony.building(action.building)
    if (!b || b.type !== this.catalogue.type('CONSTRUCTION YARD')) return []
    const ship = this.catalogue.ship(action.ship)
    if (!ship || !Orders.YARD_SHIPS.includes(ship.name)) return []
    const most = c.owns('CONSTRUCTION DROIDS') ? this.catalogue.military.construction.batchWithDroids : this.catalogue.military.construction.batch
    const count = Math.max(0, Math.min(most, Math.trunc(Number(action.count))))
    const weapons = this.weapons(action.weapons, ship.hardpoints, c)
    b.job = count ? { ship: ship.name, weapons, count, days: ship.buildDays } : null
    return []
  }

  static readonly YARD_SHIPS = ['ASSAULT FIGHTER', 'COMBAT EAGLE', 'SCOUTSHIP']

  /** What a ship may be told to do once there; any other is a patrol. */
  static readonly THENS: readonly ShipThen[] = ['patrol', 'land', 'hangar', 'survey', 'spy', 'explore', 'colony']

  /** The space dock's job: a deep-space ship, its weapons, how many. */
  dock (action: SlotOrder<'dock'>, player: K240Player, c: Corporation): GameEvent[] {
    const a = this.colony(action.slot, c)
    if (!a) return []
    if (!a.spaceDock && action.ship !== 'ORBITAL SPACE DOCK') return this.refused(173, player)
    const ship = this.catalogue.ship(action.ship)
    if (!ship || ship.index < 4) return []
    if (ship.name === 'FLEET BATTLESHIP' && !c.owns('FLEET BATTLESHIP')) return this.refused(70, player)
    if (ship.name === 'TERMINATOR' && !c.owns('TERMINATOR')) return this.refused(70, player)
    const count = Math.max(0, Math.min(9, Math.trunc(Number(action.count))))
    a.colony.dockJob = count ? { ship: ship.name, weapons: this.weapons(action.weapons, ship.hardpoints, c), count, days: ship.buildDays, oreA: ship.oreAAmount, oreB: ship.oreBAmount } : null
    return []
  }

  /** Weapons chosen for hardpoints: names the corporation owns the blueprint for (where one is needed). */
  weapons (list: unknown, hardpoints: number, c: Corporation): string[] {
    const out: string[] = []
    for (const name of (Array.isArray(list) ? list as unknown[] : []).slice(0, hardpoints)) {
      const w = this.catalogue.weapons.find((x) => x.name === name)
      if (!w) continue
      const blueprint = this.catalogue.blueprint(w.name)
      if (blueprint && !c.owns(w.name)) continue
      out.push(w.name)
    }
    return out
  }

  /** A ship's orders (a ship over an asteroid or in space, or one from a hangar). */
  ship (action: ShipOrder, player: K240Player, c: Corporation): GameEvent[] {
    const w = this.world
    const space = w.space!
    let s: Ship | null = null
    if (action.hangar) {
      const a = this.colony(action.slot, c)
      if (a) s = space.launchFromHangar(a, action.hangar, action.index || 0)
    } else s = space.ship(action.ship)
    if (!s || s.owner !== 'player' || s.corporation !== c.seat) return []
    if (Number.isInteger(action.goTo) && this.rival(action.goTo, c)) return this.refused(70, player)
    if (s.fleet && action.then !== 'join') space.fleets.leave(s)
    if (action.then === 'join') {
      if (!space.fleets.join(s, space.fleets.numbered(c.seat, action.fleet)?.id)) return this.refused(70, player)
      return []
    }
    const then: ShipThen = action.then !== undefined && Orders.THENS.includes(action.then) ? action.then : 'patrol'
    const goTo = typeof action.goTo === 'number' && Number.isInteger(action.goTo) && w.asteroid(action.goTo) ? action.goTo : null
    // START NEW COLONY is on the transporter's bar alone
    if (then === 'colony' && s.kind !== 'TRANSPORTER') return this.refused(185, player)
    if (['survey', 'spy', 'explore'].includes(then) && s.kind !== 'SCOUTSHIP') return this.refused(185, player)
    space.orders.give(s, { goTo, then, returns: !!action.returns, sector: Math.max(1, Math.min(40, Math.trunc(Number(action.sector)) || 1)) })
    return []
  }

  /** The missile control's launch: the silos fire what is loaded over the next days. */
  launch (action: SlotOrder<'launch'>, player: K240Player, c: Corporation): GameEvent[] {
    const a = this.colony(action.slot, c)
    if (!a) return []
    if (!a.colony.countOf('MISSILE SILO')) return this.refused(160, player)
    if (a.colony.missileTarget === null) return this.refused(103, player)
    a.colony.firing = true
    return []
  }
}
