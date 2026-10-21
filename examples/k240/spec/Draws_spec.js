import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { Random } from '../common/Random.js'
import { RandomEvents } from '../server/game/RandomEvents.js'
import { Combat } from '../server/game/Combat.js'

const belt = JSON.parse(readFileSync(new URL('../data/belt.json', import.meta.url)))
const military = JSON.parse(readFileSync(new URL('../data/military.json', import.meta.url)))

/** A generator that notes the n of every draw. */
const noting = (seed) => {
  const random = new Random(seed)
  random.asked = []
  const next = random.next.bind(random)
  random.next = (n) => {
    random.asked.push(n)
    return next(n)
  }
  return random
}

// The original's draws, as its log shows them (notes/checks.md)
describe('The random draws made as the original makes them', () => {
  it('at the first event: the next countdown, the event (unless forced), and for the manual\'s word a short countdown and its place', () => {
    for (const [forced, asked] of [[18, [140, 30, 100]], [0, [140, 24, 30, 100]]]) {
      const random = noting(0xf809f6)
      const events = new RandomEvents({ world: { data: { belt }, random, space: { hasTransporter: () => true } } })
      events.countdown = 1
      events.forced = forced
      events.day()
      expect(random.asked).toEqual(asked)
      expect(events.forced).toBe(forced)
    }
  })

  it('a ship\'s guns roll each volley with no enemy near, and a hit moves the state\'s last byte on by 7', () => {
    const random = new Random(0xf809f6)
    const world = { random, catalogue: { military }, happen: () => {} }
    const combat = new Combat({ world, surface: null, race: null })
    const ship = { owner: 'player', at: 0, weapons: ['LASER'], armour: 10, fire: 0, disabled: 0 }
    let hits = 0
    for (let i = 0; i < 40; i++) {
      const expected = new Random([...random.bytes])
      if (expected.next(10) < 3) {
        expected.bytes[2] = (expected.bytes[2] + 7) & 255
        hits++
      }
      combat.volley(ship, [], null)
      expect(random.bytes).toEqual(expected.bytes)
    }
    expect(hits).toBeGreaterThan(0)
  })
})
