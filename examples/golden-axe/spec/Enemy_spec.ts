import { describe, it, expect } from 'vitest'
import { Enemy } from '../src/Enemy.ts'
import enemiesJson from '../data/enemies.json' with { type: 'json' }
import type { Arena } from '../src/Arena.ts'
import type { Sprite } from '../src/Sprite.ts'
import type { Sound } from '../src/Sound.ts'
import type { Player } from '../src/Player.ts'
import type { Enemies } from '../src/types.ts'

// The game's own data file, as its interface says it is
const enemies = enemiesJson as unknown as Enemies

describe('Enemy', () => {
  const sprite = () => {
    const s = { played: [] as string[], frames: 3, play (anim: string) { this.played.push(anim) }, setFrame () {}, place () {}, has () { return false }, remove () {}, visible: true }
    return s as unknown as Sprite
  }
  const sound = () => ({ played: [] as string[], play (name: string) { this.played.push(name) } })
  const setUp = (player: Player, random = () => 0.5) => {
    const arena = { timer: 1000, player, attackers: new Set(), stops: [] as number[], opponentsOf: () => [player], hitStop (n: number) { this.stops.push(n) }, clamp () {}, offscreen: () => false }
    const make = (x: number, y: number, type = 'heninger') => new Enemy({ arena: arena as unknown as Arena, sprite: sprite(), sound: sound() as unknown as Sound, random, type: enemies.types[type], variant: enemies.variants.purple, maxAttackers: enemies.maxAttackers, options: { x, y, facing: -1 } })
    return { arena, make }
  }
  const player = (x: number, y: number) => ({ x, y, z: 0, width: 10, state: 'idle', hittable: true, score: 0, takeHit () {} }) as unknown as Player

  it('should take its health and speed from its type and variant', () => {
    const { make } = setUp(player(100, 150))
    const e = make(300, 150)
    expect(e.hp).toEqual(Math.round(16 * 1.25))
    expect(e.speed).toBeCloseTo(0.75 * 1.05, 9)
    expect(e.points).toEqual(100)
  })

  it('should walk to a slot beside the player, flanking a second attacker, and hover when the slots are full', () => {
    const p = player(100, 150)
    const { arena, make } = setUp(p)
    const a = make(300, 150)
    const b = make(320, 150)
    const c = make(340, 150)
    a.cooldown = 0
    b.cooldown = 0
    c.cooldown = 0
    a.update()
    b.update()
    c.update()
    expect([...arena.attackers]).toEqual([a, b])
    expect(a.side).toEqual(1)
    expect(b.side).toEqual(-1)
    expect(a.vx).toBeLessThan(0)
    expect(b.vx).toBeLessThan(0)
    // c waits 80 away on its side of the player
    expect(c.state).toEqual('walk')
    expect(arena.attackers.has(c)).toBe(false)
  })

  it('should attack when lined up and in range, and chain its combo while it lands', () => {
    const p = player(100, 150)
    const { make } = setUp(p)
    const e = make(130, 150)
    e.cooldown = 0
    e.update()
    expect(e.state).toEqual('attack')
    expect(e.attack).toBe(enemies.types.heninger.attacks[0])
    expect(e.combo).toEqual(1)
    // The first attack ends and the second begins in the same step, the first having landed
    let n = 0
    while (e.attack === enemies.types.heninger.attacks[0] && n++ < 100) e.update()
    expect(e.lastConnected).toBe(true)
    expect(e.attack).toBe(enemies.types.heninger.attacks[1])
    expect(e.combo).toEqual(2)
  })

  it('should charge from a distance on the random\'s say, and hold back until its wait is up', () => {
    const p = player(100, 150)
    const { make } = setUp(p, () => 0.01)
    const e = make(220, 150)
    e.cooldown = 0
    e.update()
    expect(e.attack).toBe(enemies.types.heninger.runAttack)
    const { make: makeWaiting, arena } = setUp(p)
    const w = makeWaiting(130, 150)
    w.waitUntil = arena.timer + 10
    w.cooldown = 0
    w.update()
    expect(w.state).toEqual('idle')
  })

  it('should give up its attack slot when knocked down, and score for the player when it dies', () => {
    const p = player(100, 150)
    const { arena, make } = setUp(p)
    const e = make(130, 150)
    e.cooldown = 0
    e.update()
    expect(arena.attackers.has(e)).toBe(true)
    e.knockdown(1, 1)
    expect(arena.attackers.has(e)).toBe(false)
    e.hp = 0
    e.die()
    expect(p.score).toEqual(100)
    expect((e.sound as unknown as { played: string[] }).played).toEqual(['scream'])
  })
})
