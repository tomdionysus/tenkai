import { describe, it, expect } from 'vitest'
import { Fighter } from '../src/Fighter.js'

describe('Fighter', () => {
  // A sprite and a sound that record, and an arena with a given opponent
  const sprite = () => ({ played: [], frames: 3, play (anim, speed, loop, restart) { this.played.push(anim) }, setFrame () {}, place () {}, has () { return false }, remove () {}, visible: true })
  const sound = () => ({ played: [], play (name) { this.played.push(name) } })
  const arena = (opponents = []) => ({ stops: [], opponentsOf: () => opponents, hitStop (n) { this.stops.push(n) }, clamp () {} })
  const attack = { anim: 'attack1', windup: 5, active: 4, recover: 7, reach: 40, damage: 4 }

  it('should swing after the windup, hit a target in reach once while active, and recover to idle', () => {
    const opponents = []
    const a = arena(opponents)
    const target = new Fighter(a, sprite(), sound(), { x: 30, y: 0, hp: 10 })
    opponents.push(target)
    const s = sound()
    const f = new Fighter(a, sprite(), s, { x: 0, y: 0, facing: 1 })
    f.startAttack(attack)
    expect(f.state).toEqual('attack')
    for (let i = 0; i < 4; i++) f.update()
    expect(s.played).toEqual([])
    expect(target.hp).toEqual(10)
    // The fifth step is the windup's end: the swing sounds and the blow lands
    f.update()
    expect(s.played).toEqual(['swing'])
    expect(target.hp).toEqual(6)
    expect(target.state).toEqual('hurt')
    expect(f.connected).toBe(true)
    expect(a.stops).toEqual([3])
    // Hit once only while the attack is active
    for (let i = 0; i < 3; i++) f.update()
    expect(target.hp).toEqual(6)
    expect(f.state).toEqual('attack')
    for (let i = 0; i < 8; i++) f.update()
    expect(f.state).toEqual('idle')
    expect(f.attack).toBeNull()
  })

  it('should not reach a target behind, too deep, or too high, unless the attack is behind', () => {
    const f = new Fighter(arena(), sprite(), sound(), { x: 100, y: 0, facing: 1 })
    const near = { x: 130, y: 5, z: 0, width: 12 }
    expect(f.inReach(near, attack)).toBe(true)
    expect(f.inReach({ x: 60, y: 0, z: 0, width: 12 }, attack)).toBe(false)
    expect(f.inReach({ x: 130, y: 20, z: 0, width: 12 }, attack)).toBe(false)
    expect(f.inReach({ x: 130, y: 0, z: 50, width: 12 }, attack)).toBe(false)
    expect(f.inReach({ x: 60, y: 0, z: 0, width: 12 }, Object.assign({ behind: true }, attack))).toBe(true)
  })

  it('should be knocked down by a knockdown blow or at zero health, lie, then rise or die', () => {
    const s = sound()
    const f = new Fighter(arena(), sprite(), s, { x: 0, y: 0, hp: 4 })
    f.takeHit({ x: 10 }, { damage: 4 })
    expect(f.state).toEqual('knockdown')
    expect(f.facing).toEqual(1)
    expect(f.vx).toBeLessThan(0)
    expect(s.played).toEqual(['hit'])
    // Falls under gravity to the ground, then lies
    let n = 0
    while (f.state === 'knockdown' && n++ < 100) f.update()
    expect(f.state).toEqual('lying')
    expect(s.played[1]).toEqual('thud')
    for (let i = 0; i < 40; i++) f.update()
    expect(f.state).toEqual('dead')
    for (let i = 0; i < 70; i++) f.update()
    expect(f.removed).toBe(true)
    // With health left a fighter rises, invulnerable for a while
    const g = new Fighter(arena(), sprite(), sound(), { hp: 20 })
    g.takeHit({ x: -10 }, { damage: 4, knockdown: true })
    expect(g.facing).toEqual(-1)
    n = 0
    while (g.state !== 'lying' && n++ < 100) g.update()
    for (let i = 0; i < 40; i++) g.update()
    expect(g.state).toEqual('rising')
    expect(g.invulnerable).toBeGreaterThan(0)
    expect(g.hittable).toBe(false)
    for (let i = 0; i < 24; i++) g.update()
    expect(g.state).toEqual('idle')
  })
})
