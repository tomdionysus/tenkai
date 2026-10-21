import { describe, it, expect } from 'vitest'
import { Spawner } from '../src/Spawner.ts'
import enemiesJson from '../data/enemies.json' with { type: 'json' }
import type { Arena } from '../src/Arena.ts'
import type { CharacterSheets } from '../src/CharacterSheets.ts'
import type { Sound } from '../src/Sound.ts'
import type { Thief } from '../src/Thief.ts'
import type { Pot } from '../src/Pot.ts'
import type { Villager } from '../src/Villager.ts'
import type Scene from '../../../lib/Scene.ts'
import type { Enemies } from '../src/types.ts'

// The game's own data file, as its interface says it is
const enemies = enemiesJson as unknown as Enemies

describe('Spawner', () => {
  const setUp = () => {
    const sprites: Array<{ atlas: string }> = []
    const sheets = { sprite: (layer: Scene, atlas: string) => { const s = { atlas, played: [] as string[], play (a: string) { this.played.push(a) }, setFrame () {}, place () {}, has () { return false }, remove () {}, visible: true }; sprites.push(s); return s } }
    const sound = { played: [] as string[], play (name: string) { this.played.push(name) } }
    const arena = { timer: 100, player: { x: 100, y: 150, z: 0, width: 10, state: 'idle', hittable: true, score: 0 }, enemies: [], others: [], attackers: new Set(), offscreen: () => false, clamp () {}, opponentsOf: () => [] } as unknown as Arena
    const spawner = new Spawner({ arena, sheets: sheets as unknown as CharacterSheets, world: 'world' as unknown as Scene, sound: sound as unknown as Sound, random: () => 0.5, enemies, lowerLevel: true, viewWidth: 320 })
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
    const thief = arena.others[0] as Thief
    expect([thief.x, thief.facing, thief.pots]).toEqual([850, -1, 2])
    thief.takeHit({ x: 900 })
    expect(arena.others.length).toEqual(2)
    expect(sprites[1].atlas).toEqual('items')
    const pot = arena.others[1] as Pot
    expect([Math.round(pot.x), pot.y]).toEqual([850, 180])
  })

  it('should run a villager across from the far side with a cry', () => {
    const { spawner, arena, sound } = setUp()
    spawner.spawn('villager', { kind: 'woman', y: 270, side: 'right' }, 500)
    const v = arena.others[0] as Villager
    expect([v.x, v.facing]).toEqual([470, 1])
    expect(sound.played).toEqual(['female'])
  })
})
