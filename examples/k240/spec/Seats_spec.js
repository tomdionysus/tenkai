import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { GameData } from '../common/GameData.js'
import { K240Game } from '../server/game/K240Game.js'
import { GraphDifference } from './support/GraphDifference.js'

const data = GameData.read((f) => readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'))

// The saved games' slots kept in memory, as the server's SaveSlots answers.
class MemorySlots {
  constructor () {
    this.files = {}
  }

  list () {
    return Object.entries(this.files).map(([slot, f]) => ({ slot: Number(slot), name: f.name }))
  }

  write (slot, name, saved) {
    this.files[slot] = JSON.parse(JSON.stringify({ name, saved }))
    return true
  }

  read (slot) {
    return this.files[slot] ? JSON.parse(JSON.stringify(this.files[slot].saved)) : null
  }
}

/** A belt for four with Ann's corporation set up (scenario 1) and Bob's joined into it, both past their briefings. */
const belt = (seed = 0xf809f6, slots = null) => {
  const game = new K240Game({ data, seed, players: 4, slots })
  const ann = game.join('ann')
  game.act(ann, { type: 'scenario', scenario: 1 })
  game.act(ann, { type: 'start' })
  game.act(ann, { type: 'play' })
  const bob = game.join('bob')
  game.act(bob, { type: 'play' })
  const w = game.world
  return { game, ann, bob, w, one: w.corporations.seat(1), two: w.corporations.seat(2) }
}

/** Days of the belt's time, the server's ticks. */
const days = (game, n) => {
  const until = game.world.clock.days + n
  while (game.world.clock.days < until && game.phase === 'playing') game.tick([])
}

const home = (w, seat) => w.coloniesOf(seat)[0]

describe('Several corporations in one belt', () => {
  it('give a player joining a running belt a new seat started as the first: an asteroid of its own, its C.P.U., a transporter, the money', () => {
    const { game, bob, w, one, two } = belt()
    expect(bob.seat).toBe(2)
    expect(w.corporations.count).toBe(2)
    expect(two.money).toBe(one.money)
    expect([...two.quickKeys]).toEqual([...one.quickKeys])
    const a = home(w, 2)
    expect(a.owner).toBe('player')
    expect(a.corporation).toBe(2)
    expect(a.colony.buildings.map((b) => w.catalogue.building(b.type).name)).toEqual(['C.P.U.'])
    expect(a).not.toBe(home(w, 1))
    expect(w.space.ships.filter((s) => s.kind === 'TRANSPORTER').map((s) => s.corporation).sort()).toEqual([1, 2])
    expect(w.space.fleets.ofSeat(2).length).toBe(w.space.fleets.ofSeat(1).length)
    expect(game.viewOf(bob).watching.slot).toBe(a.slot)
  })

  it('show a joining player the briefing for their seat while the belt goes on', () => {
    const game = new K240Game({ data, seed: 7, players: 4 })
    const ann = game.join('ann')
    game.act(ann, { type: 'start' })
    game.act(ann, { type: 'play' })
    days(game, 2)
    const bob = game.join('bob')
    expect(game.viewOf(bob).phase).toBe('briefing')
    expect(game.viewOf(bob).briefing.equipment).toEqual(game.viewOf(ann).corporation.blueprints)
    expect(game.act(bob, { type: 'fund', fund: 'CONSTRUCTION', amount: 1000 })).toEqual([])
    expect(game.world.corporations.seat(2).funds.CONSTRUCTION).toBe(0)
    const date = game.world.clock.date
    days(game, 1)
    expect(game.world.clock.date).not.toBe(date)
    game.act(bob, { type: 'play' })
    expect(game.viewOf(bob).phase).toBe('playing')
    expect(game.viewOf(ann).phase).toBe('playing')
  })

  it('keep the one player\'s game the original\'s: a belt for several with one seat draws and holds as the belt for one', () => {
    const run = (players) => {
      const game = new K240Game({ data, seed: 0xf809f6, players })
      const p = game.join('one')
      game.act(p, { type: 'start' })
      game.act(p, { type: 'play' })
      for (let t = 0; t < 4000; t++) {
        const w = game.world
        while (w.corporation.messages.length) game.act(p, { type: 'read', id: w.corporation.messages[0].id })
        game.tick([])
      }
      // A message unread holds the one seat's time, in either belt
      game.world.corporation.tell({ text: 289 })
      const date = game.world.clock.date
      game.tick([])
      expect(game.world.clock.date).toBe(date)
      return game.world.save()
    }
    expect(JSON.stringify(run(4))).toBe(JSON.stringify(run(1)))
  })

  it('build each on its own colonies, never on another\'s', () => {
    const { game, ann, bob, w } = belt()
    days(game, 2)
    const a = home(w, 1)
    const b = home(w, 2)
    // A solar panel tried cell by cell until one goes up (or the order is refused outright)
    const tryBuild = (p, x) => {
      const had = x.colony.buildings.length
      for (let r = 4; r < 28; r++) {
        for (let c = 2; c < 15; c++) {
          const events = game.act(p, { type: 'build', slot: x.slot, name: 'SOLAR PANEL', row: r, column: c })
          if (events[0] && events[0].data && events[0].data.text === 70) return 70
          if (x.colony.buildings.length > had) return 'built'
        }
      }
      return null
    }
    w.corporations.seat(1).setFund('CONSTRUCTION', 50000)
    w.corporations.seat(2).setFund('CONSTRUCTION', 50000)
    expect(tryBuild(ann, a)).toBe('built')
    expect(tryBuild(bob, b)).toBe('built')
    expect(tryBuild(ann, b)).toBe(70)
    expect(w.corporations.seat(1).funds.CONSTRUCTION).toBeLessThan(50000)
    expect(b.colony.buildings.length).toBe(2)
  })

  it('trade on the one market: one corporation\'s sale moves the price the other sees', () => {
    const { game, ann, bob, w, one } = belt()
    const a = home(w, 1)
    const before = game.viewOf(bob).market.prices.slice()
    Object.assign(one.transporter, { countdown: 99, asteroid: a.slot, loading: 1, cargo: [500, 0, 0, 0, 0, 0, 0, 0, 0, 0] })
    const money = one.money
    w.half()
    const paid = one.messages.find((m) => m.text === 341)
    expect(paid.amount).toBe(500 * before[0])
    game.act(ann, { type: 'read', id: paid.id })
    expect(one.money).toBeGreaterThanOrEqual(money + 500 * before[0])
    const after = game.viewOf(bob).market.prices
    expect(after[0]).toBeLessThan(before[0])
    expect(after.slice(1)).toEqual(before.slice(1))
    expect(game.viewOf(ann).market.prices).toEqual(after)
  })

  it('keep a leaving player\'s corporation idle, its colonies running on, the belt\'s time never held; rejoining by name takes the seat back', () => {
    const { game, ann, bob, w, one, two } = belt()
    days(game, 3)
    game.act(ann, { type: 'hold', on: true })
    one.tell({ text: 289 })
    game.leave(bob.number)
    const money = two.money
    const date = w.clock.date
    days(game, 10)
    expect(w.clock.date).not.toBe(date)
    expect(two.money).toBeGreaterThan(money)
    expect(home(w, 2).colony.population).toBeGreaterThan(0)
    const carol = game.join('carol')
    expect(carol.seat).toBe(3)
    const back = game.join('bob')
    expect(back.seat).toBe(2)
    expect(game.viewOf(back).phase).toBe('playing')
    expect(game.viewOf(back).colonies.map((c) => c.slot)).toEqual([home(w, 2).slot])
  })

  it('put a corporation with no colony left out while the other plays on', () => {
    const { game, ann, bob, w, two } = belt()
    days(game, 2)
    const b = home(w, 2)
    b.colony.population = 0
    w.emptied(b)
    expect(two.ending).toEqual({ result: 'lost', halfDays: 4 })
    expect(w.ending).toBe(null)
    days(game, 5)
    expect(two.out).toBe('lost')
    expect(w.over).toBe(null)
    expect(game.phase).toBe('playing')
    expect(game.viewOf(bob).phase).toBe('lost')
    expect(game.viewOf(ann).phase).toBe('playing')
    // Its player passes the outro and watches; the belt is not ended for the other
    game.act(bob, { type: 'quit' })
    expect(game.world).toBe(w)
    expect(game.viewOf(bob).phase).toBe('playing')
    expect(game.viewOf(bob).out).toBe('lost')
    expect(game.act(bob, { type: 'fund', fund: 'MISSILES', amount: 1000 })).toEqual([])
    expect(two.funds.MISSILES).toBe(0)
    const date = w.clock.date
    days(game, 1)
    expect(w.clock.date).not.toBe(date)
  })

  it('end the belt when the last corporation is out', () => {
    const { game, w } = belt()
    for (const seat of [1, 2]) {
      const a = home(w, seat)
      a.colony.population = 0
      w.emptied(a)
    }
    days(game, 5)
    expect(game.phase).toBe('lost')
  })

  it('are all the aliens\' targets alike', () => {
    const { w } = belt()
    for (const seat of [1, 2]) w.aliens.found(home(w, seat))
    expect(w.aliens.targets.map((a) => a.corporation).sort()).toEqual([1, 2])
    const fleet = w.space.fleets.free('alien')
    for (const seat of [1, 2]) {
      w.aliens.attackWith(fleet, home(w, seat), w.asteroid(w.alienHome))
      expect(fleet.destination).toBe(home(w, seat).slot)
    }
  })

  it('never fight one another: missiles, satellites, fleets and ships refuse another corporation\'s asteroid', () => {
    const { game, ann, w } = belt()
    const a = home(w, 1)
    const b = home(w, 2)
    const text = (events) => events.map((e) => e.data && e.data.text)
    expect(text(game.act(ann, { type: 'missile', slot: a.slot, do: 'target', target: b.slot }))).toEqual([70])
    expect(a.colony.missileTarget).toBe(null)
    expect(text(game.act(ann, { type: 'satellite', slot: a.slot, do: 'target', target: b.slot }))).toEqual([70])
    const transporter = w.space.ships.find((s) => s.corporation === 1)
    expect(text(game.act(ann, { type: 'ship', ship: transporter.id, goTo: b.slot, then: 'colony' }))).toEqual([70])
    const other = w.space.ships.find((s) => s.corporation === 2)
    game.act(ann, { type: 'ship', ship: other.id, goTo: a.slot })
    expect(other.orders).toBe(null)
    w.space.fleets.join(transporter, w.space.fleets.numbered(1, 1).id)
    b.learn(1)
    expect(w.space.fleets.order(w.space.fleets.numbered(1, 1), 'deploy', b.slot)).toBe(70)
    expect(w.space.fleets.numbered(1, 1).state).toBe('idle')
  })

  it('tell each corporation of its own colonies, and all of the belt\'s news', () => {
    const { w, one, two } = belt()
    const table = w.data.belt.randomEvents
    const n = (name) => table.findIndex((e) => e.name === name)
    const texts = (c) => c.messages.map((m) => m.text)
    w.events.happen(n('magneticStorm'))
    expect(texts(one)).toContain(293)
    expect(texts(two)).toContain(293)
    w.events.happen(n('meteorShower'))
    const struck = w.colonies.find((a) => a.colony.meteors.left)
    const [mine, theirs] = struck.corporation === 1 ? [one, two] : [two, one]
    expect(texts(mine)).toContain(332)
    expect(texts(theirs)).not.toContain(332)
  })

  it('show each player their own corporation, the others\' colonies as a rival\'s with their owner', () => {
    const { game, ann, bob, w } = belt()
    const view = game.viewOf(ann)
    expect(view.players).toBe(2)
    expect(view.rivals).toEqual([{ seat: 2, name: 'bob', out: null, colonies: 1, playing: true }])
    const theirs = view.asteroids.find((a) => a.slot === home(w, 2).slot)
    expect(theirs.owner).toBe('rival')
    expect(theirs.by).toBe('bob')
    expect(view.asteroids.find((a) => a.slot === home(w, 1).slot).owner).toBe('player')
    expect(view.colonies.map((c) => c.slot)).toEqual([home(w, 1).slot])
    expect(view.ships.every((s) => w.space.ship(s.id).corporation === 1)).toBe(true)
    game.act(ann, { type: 'watch', slot: home(w, 2).slot })
    const watched = game.viewOf(ann).watching
    expect(watched.owner).toBe('rival')
    expect(watched.colony).toBeUndefined()
    expect(game.viewOf(bob).watching.colony).toBeDefined()
  })

  it('refuse a seat when no asteroid is free, with the view saying so', () => {
    const { game, w } = belt()
    // Every asteroid held, and none to drift in where the start would look
    for (const a of w.belt.asteroids) if (a.owner === 'none') a.owner = 'alien'
    w.belt.appear = () => null
    const carol = game.join('carol')
    expect(carol.seat).toBe(null)
    expect(game.viewOf(carol).phase).toBe('full')
    expect(w.corporations.count).toBe(2)
  })

  it('save every seat; resumed, the players take their seats back by name', () => {
    const slots = new MemorySlots()
    const { game, ann, w } = belt(4243, slots)
    days(game, 5)
    game.act(ann, { type: 'save', slot: 1, name: 'TWO' })
    const again = new K240Game({ data, slots, seed: 1, players: 4 })
    const bob = again.join('bob')
    again.act(bob, { type: 'load', slot: 1 })
    expect(bob.seat).toBe(2)
    expect(new GraphDifference().between(w, again.world)).toEqual([])
    const ann2 = again.join('ann')
    expect(ann2.seat).toBe(1)
    expect(again.viewOf(ann2)).toEqual(game.viewOf(ann))
    days(game, 20)
    days(again, 20)
    expect(JSON.stringify(again.world.save())).toBe(JSON.stringify(w.save()))
  })
})
