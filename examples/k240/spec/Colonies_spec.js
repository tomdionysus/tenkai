import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { GameData } from '../common/GameData.js'
import { K240Game } from '../server/game/K240Game.js'

const data = GameData.read((f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'))

const start = () => {
  const game = new K240Game({ data, seed: 0xf809f6 })
  const player = game.join('one')
  game.act(player, { type: 'scenario', scenario: 1 })
  game.act(player, { type: 'start' })
  game.act(player, { type: 'play' })
  const w = game.world
  const home = w.belt.slots.find((a) => a && a.home)
  return { game, player, w, home }
}

/** The draws made while `f` runs, by n. */
const drawsOf = (w, f) => {
  const ns = []
  const next = w.random.next
  w.random.next = function (n) {
    ns.push(n)
    return next.call(this, n)
  }
  try {
    f()
  } finally {
    w.random.next = next
  }
  return ns
}

// notes/checks.md: a colony lost (F_c1bb4e) and the end shown later; the colonies the transporter starts (F_c1624e)
describe('A colony lost', () => {
  it('blows up each building: the ground drawn, the sound, and a large one\'s four pictures from frames drawn but the first', () => {
    const { w, home } = start()
    home.colony.population = 0
    w.happenings = []
    const ns = drawsOf(w, () => w.emptied(home))
    // The first colony holds its C.P.U. alone (a large building)
    expect(ns).toEqual([3, 3, 6, 6, 6])
    const explosions = w.happenings.filter((h) => h.kind === 'explosion')
    expect(explosions.length).toBe(4)
    expect(explosions[0].frame).toBe(0)
    expect(explosions.every((h) => h.slot === home.slot && h.big)).toBe(true)
    expect([8, 9, 10]).toContain(explosions[0].sound)
    expect(home.colony).toBe(null)
    expect(home.owner).toBe('none')
  })

  it('a small building: the ground, the sound and one picture from a frame drawn', () => {
    const { w, home } = start()
    const kind = w.catalogue.byName['SOLAR PANEL']
    const site = home.colony.buildings[0].cells[0]
    w.putUp(home, kind, [[site[0] + 4, site[1]]], 0)
    home.colony.population = 0
    const ns = drawsOf(w, () => w.emptied(home))
    expect(ns).toEqual([3, 3, 6, 6, 6, 3, 3, 6])
  })

  it('ends the game at the fourth half day after, the world going on until then', () => {
    const { game, w, home } = start()
    home.colony.population = 0
    w.emptied(home)
    expect(w.over).toBe(null)
    expect(w.ending).toEqual({ result: 'lost', halfDays: 4 })
    for (let k = 0; k < 3; k++) w.half()
    expect(w.over).toBe(null)
    w.half()
    expect(w.over).toBe('lost')
    game.advance()
    expect(game.phase).toBe('lost')
  })
})

describe('A colony started', () => {
  const transporter = (w) => w.space.ships.find((s) => s.owner === 'player' && s.kind === 'TRANSPORTER')
  const empty = (w) => w.belt.asteroids.find((a) => a.owner === 'none' && !a.colony)

  it('by the transporter over a bare asteroid: 30000 paid, a C.P.U. going up, the transporter staying', () => {
    const { game, player, w } = start()
    const ship = transporter(w)
    const target = empty(w)
    ship.at = target.slot
    const money = w.corporation.money
    game.act(player, { type: 'ship', ship: ship.id, then: 'colony' })
    w.space.orders.pass(ship)
    expect(w.corporation.money).toBe(money - 30000)
    expect(target.owner).toBe('player')
    expect(target.colony.buildings.map((b) => w.catalogue.building(b.type).name)).toEqual(['C.P.U.'])
    expect(w.space.ships).toContain(ship)
    expect(ship.orders).toBe(null)
    expect(w.corporation.messages.map((m) => m.text)).toContain(285)
  })

  it('not over buildings, and nothing said', () => {
    const { game, player, w, home } = start()
    const ship = transporter(w)
    ship.at = home.slot
    const money = w.corporation.money
    const told = w.corporation.messages.length
    game.act(player, { type: 'ship', ship: ship.id, then: 'colony' })
    w.space.orders.pass(ship)
    expect(w.corporation.money).toBe(money)
    expect(w.corporation.messages.length).toBe(told)
  })

  it('not by any other ship, and no yard builds an orbital shuttle', () => {
    const { game, player, w, home } = start()
    w.space.give(home, 'ASSAULT FIGHTER', [])
    const fighter = w.space.ships.find((s) => s.kind === 'ASSAULT FIGHTER')
    const answer = game.act(player, { type: 'ship', ship: fighter.id, then: 'colony' })
    expect(answer.map((e) => e.data && e.data.text)).toContain(185)
    const site = home.colony.buildings[0].cells[0]
    const yard = w.putUp(home, w.catalogue.byName['CONSTRUCTION YARD'], home.surface.footprint(site[0] + 4, site[1], 4), 0)
    game.act(player, { type: 'yard', slot: home.slot, building: yard.id, ship: 'ORBITAL SHUTTLE', count: 1, weapons: [] })
    expect(yard.job).toBe(null)
    game.act(player, { type: 'yard', slot: home.slot, building: yard.id, ship: 'SCOUTSHIP', count: 1, weapons: [] })
    expect(yard.job.ship).toBe('SCOUTSHIP')
  })
})
