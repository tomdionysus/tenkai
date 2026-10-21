import { describe, it, expect } from 'vitest'
import { Spawner } from '../src/Spawner.js'
import enemies from '../data/enemies.json' with { type: 'json' }

describe('Spawner', () => {
  const setUp = () => {
    const sprites = []
    const sheets = { sprite: (layer, atlas) => { const s = { atlas, played: [], play (a) { this.played.push(a) }, setFrame () {}, place () {}, has () { return false }, remove () {}, visible: true }; sprites.push(s); return s } }
    const sound = { played: [], play (name) { this.played.push(name) } }
    const arena = { timer: 100, player: { x: 100, y: 150, z: 0, width: 10, state: 'idle', hittable: true, score: 0 }, enemies: [], others: [], attackers: new Set(), offscreen: () => false, clamp () {}, opponentsOf: () => [] }
    const spawner = new Spawner({ arena, sheets, world: 'world', sound, random: () => 0.5, enemies, lowerLevel: true, viewWidth: 320 })
    return { spawner, arena, sprites, sound }
  }

  it('should put an enemy of its type on the arena, from the side named, just off the screen, on the lower level', () => {
    const { spawner, arena, sprites } = setUp()
    spawner.spawn('enemy', { type: 'longmoan', variant: 'red', side: 'left', y: 200, wait: 30 }, 500)
    expect(arena.enemies.length).toEqual(1)
    const e = arena.enemies[0]
    expect([e.x, e.y, e.facing, e.level, e.waitUntil]).toEqual([470, 200, 1, 1, 130])
    expect(e.hp).toEqual(Math.round(20 * 1.6))
    expect(sprites[0].atlas).toEqual('longmoan')
    spawner.spawn('enemy', { type: 'heninger', y: 170, x: 900 }, 500)
    expect([arena.enemies[1].x, arena.enemies[1].facing]).toEqual([900, -1])
  })

  it('should put a thief among the others, who drops a pot there when hit', () => {
    const { spawner, arena, sprites } = setUp()
    spawner.spawn('thief', { pots: 2, side: 'right', y: 180 }, 500)
    const thief = arena.others[0]
    expect([thief.x, thief.facing, thief.pots]).toEqual([850, -1, 2])
    thief.takeHit({ x: 900 })
    expect(arena.others.length).toEqual(2)
    expect(sprites[1].atlas).toEqual('items')
    expect([Math.round(arena.others[1].x), arena.others[1].y]).toEqual([850, 180])
  })

  it('should run a villager across from the far side with a cry', () => {
    const { spawner, arena, sound } = setUp()
    spawner.spawn('villager', { kind: 'woman', y: 270, side: 'right' }, 500)
    const v = arena.others[0]
    expect([v.x, v.facing]).toEqual([470, 1])
    expect(sound.played).toEqual(['female'])
  })
})
