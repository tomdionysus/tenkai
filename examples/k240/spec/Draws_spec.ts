import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { Random } from '../common/Random.ts'
import { RandomEvents } from '../server/game/RandomEvents.ts'
import { Combat } from '../server/game/Combat.ts'
import type { World } from '../server/game/World.ts'
import type { Ship } from '../server/game/Ship.ts'
import type { SurfaceDamage } from '../server/game/SurfaceDamage.ts'
import type { AlienRaceData, BeltData, MilitaryData } from '../common/types.ts'

const belt: BeltData = JSON.parse(readFileSync(new URL('../data/belt.json', import.meta.url), 'utf8'))
const military: MilitaryData = JSON.parse(readFileSync(new URL('../data/military.json', import.meta.url), 'utf8'))

/** A generator that notes what it is asked. */
type Noting = Random & { asked: number[] }

/** A generator that notes the n of every draw. */
const noting = (seed: number): Noting => {
  const random: Noting = Object.assign(new Random(seed), { asked: [] as number[] })
  const next = random.next.bind(random)
  random.next = (n: number) => {
    random.asked.push(n)
    return next(n)
  }
  return random
}

// The original's draws, as its log shows them (notes/checks.md)
describe('The random draws made as the original makes them', () => {
  it('at the first event: the next countdown, the event (unless forced), and for the manual\'s word a short countdown and its place', () => {
    for (const [forced, asked] of [[18, [140, 30, 100]], [0, [140, 24, 30, 100]]] as [number, number[]][]) {
      const random = noting(0xf809f6)
      // A stand-in world: what the first event reads
      const events = new RandomEvents({ world: { data: { belt }, random, space: { hasTransporter: () => true } } as unknown as World })
      events.countdown = 1
      events.forced = forced
      events.day()
      expect(random.asked).toEqual(asked)
      expect(events.forced).toBe(forced)
    }
  })

  it('a ship\'s guns roll each volley with no enemy near, and a hit moves the state\'s last byte on by 7', () => {
    const random = new Random(0xf809f6)
    // A stand-in world and ship: what a volley reads
    const world = { random, catalogue: { military }, happen: () => {} } as unknown as World
    // Neither the surface nor the race is reached by a player's volley in space
    const combat = new Combat({ world, surface: null as unknown as SurfaceDamage, race: null as unknown as AlienRaceData })
    const ship = { owner: 'player', at: 0, weapons: ['LASER'], armour: 10, fire: 0, disabled: 0 } as unknown as Ship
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
