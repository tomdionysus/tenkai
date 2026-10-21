import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { Belt } from '../server/game/Belt.ts'
import { Random } from '../common/Random.ts'
import type { Asteroid } from '../server/game/Asteroid.ts'
import type { BeltData } from '../common/types.ts'

const data: BeltData = JSON.parse(readFileSync(new URL('../data/belt.json', import.meta.url), 'utf8'))

/** An asteroid that must be there. */
const there = (a: Asteroid | null): Asteroid => {
  if (!a) throw new Error('no asteroid')
  return a
}

describe('Belt', () => {
  it('makes the original\'s first asteroid from the seed it had at the start of a scripted game', () => {
    // The original stopped where it lays the belt out (notes/belt.md, "Checked")
    const random = new Random([0xf8, 0x09, 0xf6])
    const belt = new Belt({ data, random })
    const row = random.next(data.start.playerRegionRows)
    expect(row).toBe(1)
    const a = there(belt.appear(data.start.playerRegionBase + row))
    expect(a.name).toBe('AST:OHC-955')
    expect(a.number).toBe(7)
    expect([a.x, a.y, a.direction]).toEqual([106, 66, 6])
  })

  it('makes the original\'s eleven random asteroids from the seed before them', () => {
    const random = new Random([0xe7, 0xd6, 0xb6])
    const belt = new Belt({ data, random })
    // The two homes stand in their regions already (their boxes are not tried here: an empty field)
    for (let i = 0; i < data.start.randomAsteroidTries; i++) belt.appearAtRandom(true)
    expect(belt.count).toBeGreaterThanOrEqual(11)
  })

  it('works the distance as the original\'s square root does', () => {
    expect(Belt.distance(0, 0, 3, 4)).toBe(5)
    expect(Belt.distance(0, 0, 300, 300)).toBe(255)
    expect(Belt.distance(5, 5, 5, 5)).toBe(0)
  })

  it('holds asteroids near a nullifier and loses one leaving the sector', () => {
    const lost: string[] = []
    const belt = new Belt({ data, random: new Random(7), lost: (a, cause) => lost.push(cause) })
    const a = there(belt.appear(25))
    const b = there(belt.appear(30))
    a.nullifier = true
    b.x = a.x + 20
    b.y = a.y
    belt.hold()
    expect(b.held).toBe(true)
    b.x = 311
    b.held = false
    b.speed = 0
    b.steer(6, data.directions[6], 4)
    belt.cursor = b.slot - 1
    for (let i = 0; i < 10 && belt.slots[b.slot] === b; i++) {
      belt.cursor = b.slot - 1
      belt.turn()
    }
    expect(lost).toContain('left')
  })
})
