import { describe, it, expect } from 'vitest'
import fs from 'fs'
import { GameData } from '../common/GameData.ts'
import { K240Game } from '../server/game/K240Game.ts'
import { GraphDifference } from './support/GraphDifference.ts'
import { must } from './support/must.ts'
import type { SlotEntry } from '../../../server.ts'
import type { GameSlots, K240Player } from '../server/game/K240Game.ts'
import type { World } from '../server/game/World.ts'
import type { Order } from '../common/types.ts'
import type { GameEvent } from '../../../index.ts'

const data = GameData.read((f) => fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'))

/** A player joined, as the game must let them. */
const join = (game: K240Game, name: string): K240Player => must(game.join(name), name)

/** The game's belt, under way. */
const worldOf = (game: K240Game): World => must(game.world, 'the belt')

const PLAN = ['LIVING QUARTERS', 'SOLAR PANEL', 'SOLAR PANEL', 'LIFE SUPPORT', 'HYDROPONICS', 'HYDRATION PLANT', 'STORAGE FACILITY', 'MINE', 'MINE',
  'SOLAR GENERATOR', 'RESIBLOCK', 'POWER STORE', 'WEAPONS FACTORY', 'MISSILE SILO', 'COMMAND CENTRE', 'CONSTRUCTION YARD', 'LASER TURRET',
  'SECURITY CENTRE', 'MEDICAL CENTRE', 'SOLAR GENERATOR', 'RESIBLOCK', 'ENVIRONMENT CONTROL']

// The saved games' slots kept in memory, as the server's SaveSlots answers.
class MemorySlots implements GameSlots {
  declare files: Record<number, { name: string, saved: unknown }>

  constructor () {
    this.files = {}
  }

  list (): SlotEntry[] {
    return Object.entries(this.files).map(([slot, f]) => ({ slot: Number(slot), name: f.name }))
  }

  write (slot: number, name: unknown, saved: unknown): boolean {
    this.files[slot] = JSON.parse(JSON.stringify({ name, saved }))
    return true
  }

  read (slot: number): unknown {
    return this.files[slot] ? JSON.parse(JSON.stringify(this.files[slot].saved)) : null
  }
}

// A player that reads every message, builds a colony's worth, sets the funds, orders ships and missiles and sends a
// fleet; what it does depends only on the game's state, so two equal games stay equal under it.
class ScriptedPlayer {
  declare game: K240Game
  declare player: K240Player

  constructor ({ game, player }: { game: K240Game, player: K240Player }) {
    this.game = game
    this.player = player
  }

  get world (): World {
    return worldOf(this.game)
  }

  act (action: Order): GameEvent[] {
    return this.game.act(this.player, action)
  }

  start (race: number): void {
    this.act({ type: 'scenario', scenario: race })
    this.act({ type: 'start' })
    this.act({ type: 'play' })
    this.act({ type: 'watch', slot: this.world.current })
    this.act({ type: 'fund', fund: 'CONSTRUCTION', amount: 120000 })
    this.act({ type: 'fund', fund: 'VEHICLES', amount: 40000 })
    this.act({ type: 'fund', fund: 'MISSILES', amount: 30000 })
  }

  /** A day: 50 ticks reading the messages, then the day's orders. */
  day (): void {
    const w = this.world
    for (let t = 0; t < 50 && this.game.phase === 'playing'; t++) {
      while (w.corporation!.messages.length) this.act({ type: 'read', id: w.corporation!.messages[0].id })
      this.game.tick([])
    }
    const home = w.asteroid(w.current)
    if (!home || !home.colony || home.owner !== 'player') return
    const planned = home.colony.buildings.length - 1
    if (planned < PLAN.length && home.colony.population > 0) {
      for (let tries = 0; tries < 40; tries++) {
        const events = this.act({ type: 'build', slot: home.slot, name: PLAN[planned], row: 6 + w.random.next(24), column: 2 + w.random.next(13) })
        if (!events[0] || events[0].name === 'built' || (events[0].data as { text?: number }).text === 154) break
      }
    }
    if (w.clock.days % 40 === 39) {
      const yard = home.colony.buildings.find((b) => b.type === w.catalogue.type('CONSTRUCTION YARD') && b.built)
      if (yard && !yard.job) this.act({ type: 'yard', slot: home.slot, building: yard.id, ship: 'ASSAULT FIGHTER', weapons: ['LASER'], count: 2 })
      this.act({ type: 'missile', slot: home.slot, do: 'order', missile: 0 })
    }
    if (w.clock.days % 50 === 49 && home.colony.missiles[0] > 0) {
      const target = w.belt.asteroids.find((x) => x.owner !== 'player')
      this.act({ type: 'missile', slot: home.slot, do: 'load', missile: 0 })
      if (target) this.act({ type: 'missile', slot: home.slot, do: 'target', target: target.slot })
      this.act({ type: 'missile', slot: home.slot, do: 'fire' })
    }
  }
}

describe('A saved game', () => {
  for (const race of [1, 2, 3, 4, 5, 6]) {
    it('loaded into a new game runs on as the first does (race ' + race + ')', () => {
      const slots = new MemorySlots()
      const first = new K240Game({ data, slots, seed: 4242 + race })
      const a = new ScriptedPlayer({ game: first, player: join(first, 'one') })
      a.start(race)
      for (let d = 0; d < 300 && first.phase === 'playing'; d++) a.day()
      // (A game may end before its 300 days: the aliens can win)
      expect(worldOf(first).clock.days).toBeGreaterThan(200)

      first.act(a.player, { type: 'save', slot: 2, name: 'THREE HUNDRED' })
      expect(slots.list()).toEqual([{ slot: 2, name: 'THREE HUNDRED' }])
      expect(first.viewOf(a.player).saves).toBeUndefined()
      first.act(a.player, { type: 'saves', on: true })
      expect(first.viewOf(a.player).saves).toEqual([{ slot: 2, name: 'THREE HUNDRED' }])
      first.act(a.player, { type: 'saves', on: false })

      const second = new K240Game({ data, slots, seed: 1 })
      const b = new ScriptedPlayer({ game: second, player: join(second, 'two') })
      second.act(b.player, { type: 'load', slot: 2 })
      b.act({ type: 'watch', slot: worldOf(first).current })
      expect(second.phase).toBe(first.phase)
      expect(new GraphDifference().between(worldOf(first), worldOf(second))).toEqual([])

      for (let d = 0; d < 200; d++) {
        a.day()
        b.day()
        if (d % 5 !== 4) continue
        const one = worldOf(first).save()
        const two = worldOf(second).save()
        if (JSON.stringify(one) !== JSON.stringify(two)) {
          expect(two).toEqual(one)
          expect.unreachable('the games parted by day ' + worldOf(first).clock.days)
          break
        }
      }
      expect(new GraphDifference().between(worldOf(first), worldOf(second))).toEqual([])
      expect(second.viewOf(b.player)).toEqual(first.viewOf(a.player))
      expect(second.phase).toBe(first.phase)
      expect(worldOf(second).clock.days).toBe(worldOf(first).clock.days)
    })
  }
})
