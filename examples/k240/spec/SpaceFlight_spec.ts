import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { GameData } from '../common/GameData.ts'
import { K240Game } from '../server/game/K240Game.ts'
import { Course } from '../server/game/Course.ts'
import type { World } from '../server/game/World.ts'
import type { Ship } from '../server/game/Ship.ts'
import type { Asteroid } from '../server/game/Asteroid.ts'
import { must } from './support/must.ts'

const data = GameData.read((f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'))

// The original's space lists at the quarter days (notes/checks.md: the replays of the original's passes)
describe('Ships alone in space', () => {
  const start = () => {
    const game = new K240Game({ data, seed: 0xf809f6 })
    const player = must(game.join('one'), 'seat')
    game.act(player, { type: 'scenario', scenario: 1 })
    game.act(player, { type: 'start' })
    game.act(player, { type: 'play' })
    const w = must(game.world, 'world')
    return { w, space: must(w.space, 'space') }
  }
  const homeOf = (w: World): Asteroid => must(w.belt.slots.find((a) => a && a.home), 'first asteroid')

  /** A reinforcement's ship out in space at a point, bound for the player's first asteroid. */
  const bound = (w: World, x: number, y: number) => {
    const home = homeOf(w)
    const space = must(w.space, 'space')
    space.reinforce(home, 'COMBAT EAGLE', x)
    const ship = space.ships[space.ships.length - 1]
    ship.x = x
    ship.y = y
    return { ship, home }
  }

  it('make way a unit only at the quarters of the half day and the new day, keeping the turn they had', () => {
    const { w, space } = start()
    const { ship, home } = bound(w, 200, 10)
    const facing = ship.facing
    space.quarter(false)
    expect([ship.x, ship.y]).toEqual([200, 10])
    space.quarter(true)
    const next = Course.step(200, 10, home.x, home.y)
    expect([ship.x, ship.y]).toEqual([next.x, next.y])
    expect(ship.facing).toBe(facing)
    const orders = must(ship.orders, 'orders')
    expect(orders.steps[orders.step]).toBe('fly')
  })

  it('arrive within 8 of the asteroid: last over it, put over a cell drawn at random, their next step to come there', () => {
    const { w, space } = start()
    const { ship, home } = bound(w, 0, 0)
    ship.x = home.x + 6
    ship.y = home.y + 3
    const before = [...w.random.bytes]
    space.quarter(true)
    expect(ship.at).toBe(home.slot)
    expect(space.ships[space.ships.length - 1]).toBe(ship)
    expect(w.random.bytes).not.toEqual(before)
    const orders = must(ship.orders, 'orders')
    expect(orders.steps[orders.step]).toBe('patrol')
  })

  it('are seen to in the order they went out, the player\'s before the aliens\'', () => {
    const { w, space } = start()
    const home = homeOf(w)
    const first = bound(w, 0, 0).ship
    const second = bound(w, 0, 0).ship
    for (const s of [first, second]) {
      s.x = home.x + 9
      s.y = home.y
    }
    // The first to go out again goes last
    space.toSpace(first, null)
    first.x = home.x + 9
    first.y = home.y
    const arrived: Ship[] = []
    const arrive = space.travel.arrive.bind(space.travel)
    space.travel.arrive = (ship, asteroid) => {
      arrived.push(ship)
      arrive(ship, asteroid)
    }
    space.quarter(true)
    expect(arrived).toEqual([second, first])
  })

  it('land as the original lands: out to a side, a place drawn, the flight there, down at once where nobody watches', () => {
    const { w, space } = start()
    const scout = must(space.ships.find((s) => s.owner === 'alien' && s.code === 0x3f), 'scout')
    const colony = must(w.asteroid(scout.at), 'its colony')
    space.orders.give(scout, { then: 'land' })
    let passes = 0
    while (scout.orders && passes < 400) {
      space.orders.pass(scout, false)
      passes++
    }
    expect(scout.landed).toBe(true)
    expect(scout.altitude).toBe(0)
    expect(colony.surface.isBare(scout.cell[0], scout.cell[1])).toBe(true)
  })
})
