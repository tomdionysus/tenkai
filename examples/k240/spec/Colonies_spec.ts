import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { GameData } from '../common/GameData.ts'
import { K240Game } from '../server/game/K240Game.ts'
import type { World } from '../server/game/World.ts'
import type { Place } from '../../../index.ts'
import type { Happening } from '../common/types.ts'
import { must } from './support/must.ts'

const data = GameData.read((f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'))

const start = () => {
  const game = new K240Game({ data, seed: 0xf809f6 })
  const player = must(game.join('one'), 'seat')
  game.act(player, { type: 'scenario', scenario: 1 })
  game.act(player, { type: 'start' })
  game.act(player, { type: 'play' })
  const w = must(game.world, 'world')
  const home = must(w.belt.slots.find((a) => a && a.home), 'first asteroid')
  return { game, player, w, home, space: must(w.space, 'space'), colony: must(home.colony, 'first colony') }
}

/** A happening that is an explosion. */
type Explosion = Extract<Happening, { kind: 'explosion' }>

/** The draws made while `f` runs, by n. */
const drawsOf = (w: World, f: () => void): number[] => {
  const ns: number[] = []
  const next = w.random.next
  w.random.next = function (n: number) {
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
    const { w, home, colony } = start()
    colony.population = 0
    w.happenings = []
    const ns = drawsOf(w, () => w.emptied(home))
    // The first colony holds its C.P.U. alone (a large building)
    expect(ns).toEqual([3, 3, 6, 6, 6])
    const explosions = w.happenings.filter((h): h is Explosion => h.kind === 'explosion')
    expect(explosions.length).toBe(4)
    expect(explosions[0].frame).toBe(0)
    expect(explosions.every((h) => h.slot === home.slot && h.big)).toBe(true)
    expect([8, 9, 10]).toContain(explosions[0].sound)
    expect(home.colony).toBe(null)
    expect(home.owner).toBe('none')
  })

  it('a small building: the ground, the sound and one picture from a frame drawn', () => {
    const { w, home, colony } = start()
    const kind = w.catalogue.byName['SOLAR PANEL']
    const site = colony.buildings[0].cells[0]
    w.putUp(home, kind, [[site[0] + 4, site[1]]], 0)
    colony.population = 0
    const ns = drawsOf(w, () => w.emptied(home))
    expect(ns).toEqual([3, 3, 6, 6, 6, 3, 3, 6])
  })

  it('ends the game at the fourth half day after, the world going on until then', () => {
    const { game, w, home, colony } = start()
    colony.population = 0
    w.emptied(home)
    expect(w.over).toBe(null)
    expect(w.ending).toEqual({ result: 'lost', halfDays: 4 })
    for (let k = 0; k < 3; k++) w.half()
    expect(w.over).toBe(null)
    w.half()
    expect(w.over).toBe('lost')
    // A tick of the place with nothing happening: the place is not reached
    game.advance(null as unknown as Place)
    expect(game.phase).toBe('lost')
  })
})

describe('A colony started', () => {
  const transporter = (w: World) => must(must(w.space, 'space').ships.find((s) => s.owner === 'player' && s.kind === 'TRANSPORTER'), 'transporter')
  const empty = (w: World) => must(w.belt.asteroids.find((a) => a.owner === 'none' && !a.colony), 'bare asteroid')

  it('by the transporter over a bare asteroid: 30000 paid, a C.P.U. going up, the transporter staying', () => {
    const { game, player, w, space } = start()
    const corporation = must(w.corporation, 'corporation')
    const ship = transporter(w)
    const target = empty(w)
    ship.at = target.slot
    const money = corporation.money
    game.act(player, { type: 'ship', ship: ship.id, then: 'colony' })
    space.orders.pass(ship)
    expect(corporation.money).toBe(money - 30000)
    expect(target.owner).toBe('player')
    expect(must(target.colony, 'colony').buildings.map((b) => w.catalogue.building(b.type)?.name)).toEqual(['C.P.U.'])
    expect(space.ships).toContain(ship)
    expect(ship.orders).toBe(null)
    expect(corporation.messages.map((m) => m.text)).toContain(285)
  })

  it('not over buildings, and nothing said', () => {
    const { game, player, w, home, space } = start()
    const corporation = must(w.corporation, 'corporation')
    const ship = transporter(w)
    ship.at = home.slot
    const money = corporation.money
    const told = corporation.messages.length
    game.act(player, { type: 'ship', ship: ship.id, then: 'colony' })
    space.orders.pass(ship)
    expect(corporation.money).toBe(money)
    expect(corporation.messages.length).toBe(told)
  })

  it('not by any other ship, and no yard builds an orbital shuttle', () => {
    const { game, player, w, home, space, colony } = start()
    space.give(home, 'ASSAULT FIGHTER', [])
    const fighter = must(space.ships.find((s) => s.kind === 'ASSAULT FIGHTER'), 'fighter')
    const answer = game.act(player, { type: 'ship', ship: fighter.id, then: 'colony' })
    expect(answer.map((e) => e.name === 'refused' && (e.data as { text: number }).text)).toContain(185)
    const site = colony.buildings[0].cells[0]
    const yard = w.putUp(home, w.catalogue.byName['CONSTRUCTION YARD'], home.surface.footprint(site[0] + 4, site[1], 4), 0)
    game.act(player, { type: 'yard', slot: home.slot, building: yard.id, ship: 'ORBITAL SHUTTLE', count: 1, weapons: [] })
    expect(yard.job).toBe(null)
    game.act(player, { type: 'yard', slot: home.slot, building: yard.id, ship: 'SCOUTSHIP', count: 1, weapons: [] })
    expect(yard.job?.ship).toBe('SCOUTSHIP')
  })
})
