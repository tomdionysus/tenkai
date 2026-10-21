import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { GameData } from '../common/GameData.js'
import { K240Game } from '../server/game/K240Game.js'
import { Course } from '../server/game/Course.js'

const data = GameData.read((f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'))

// The original's space lists at the quarter days (notes/checks.md: the replays of the original's passes)
describe('Ships alone in space', () => {
  const start = () => {
    const game = new K240Game({ data, seed: 0xf809f6 })
    const player = game.join('one')
    game.act(player, { type: 'scenario', scenario: 1 })
    game.act(player, { type: 'start' })
    game.act(player, { type: 'play' })
    return game.world
  }

  /** A reinforcement's ship out in space at a point, bound for the player's first asteroid. */
  const bound = (w, x, y) => {
    const home = w.belt.slots.find((a) => a && a.home)
    w.space.reinforce(home, 'COMBAT EAGLE', x)
    const ship = w.space.ships[w.space.ships.length - 1]
    ship.x = x
    ship.y = y
    return { ship, home }
  }

  it('make way a unit only at the quarters of the half day and the new day, keeping the turn they had', () => {
    const w = start()
    const { ship, home } = bound(w, 200, 10)
    const facing = ship.facing
    w.space.quarter(false)
    expect([ship.x, ship.y]).toEqual([200, 10])
    w.space.quarter(true)
    const next = Course.step(200, 10, home.x, home.y)
    expect([ship.x, ship.y]).toEqual([next.x, next.y])
    expect(ship.facing).toBe(facing)
    expect(ship.orders.steps[ship.orders.step]).toBe('fly')
  })

  it('arrive within 8 of the asteroid: last over it, put over a cell drawn at random, their next step to come there', () => {
    const w = start()
    const { ship, home } = bound(w, 0, 0)
    ship.x = home.x + 6
    ship.y = home.y + 3
    const before = [...w.random.bytes]
    w.space.quarter(true)
    expect(ship.at).toBe(home.slot)
    expect(w.space.ships[w.space.ships.length - 1]).toBe(ship)
    expect(w.random.bytes).not.toEqual(before)
    expect(ship.orders.steps[ship.orders.step]).toBe('patrol')
  })

  it('are seen to in the order they went out, the player\'s before the aliens\'', () => {
    const w = start()
    const home = w.belt.slots.find((a) => a && a.home)
    const first = bound(w, 0, 0).ship
    const second = bound(w, 0, 0).ship
    for (const s of [first, second]) {
      s.x = home.x + 9
      s.y = home.y
    }
    // The first to go out again goes last
    w.space.toSpace(first, null)
    first.x = home.x + 9
    first.y = home.y
    const arrived = []
    const arrive = w.space.travel.arrive.bind(w.space.travel)
    w.space.travel.arrive = (ship, asteroid) => {
      arrived.push(ship)
      arrive(ship, asteroid)
    }
    w.space.quarter(true)
    expect(arrived).toEqual([second, first])
  })

  it('land as the original lands: out to a side, a place drawn, the flight there, down at once where nobody watches', () => {
    const w = start()
    const scout = w.space.ships.find((s) => s.owner === 'alien' && s.code === 0x3f)
    const colony = w.asteroid(scout.at)
    w.space.orders.give(scout, { then: 'land' })
    let passes = 0
    while (scout.orders && passes < 400) {
      w.space.orders.pass(scout, false)
      passes++
    }
    expect(scout.landed).toBe(true)
    expect(scout.altitude).toBe(0)
    expect(colony.surface.isBare(scout.cell[0], scout.cell[1])).toBe(true)
  })
})
