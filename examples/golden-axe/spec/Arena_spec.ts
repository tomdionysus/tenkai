import { describe, it, expect, vi } from 'vitest'
import { Arena } from '../src/Arena.ts'
import type { Bystander } from '../src/Arena.ts'
import type Camera from '../../../lib/Camera.ts'
import type { Floor } from '../src/Floor.ts'
import type { Sound } from '../src/Sound.ts'
import type { Fighter } from '../src/Fighter.ts'
import type { Player } from '../src/Player.ts'
import type { Enemy } from '../src/Enemy.ts'

describe('Arena', () => {
  const setUp = () => {
    const sound = { played: [] as string[], play (name: string) { this.played.push(name) } }
    const camera = { x: 100, offscreen: (x: number, m: number) => x < 100 - m || x > 420 + m }
    const floor = { clamp: vi.fn() }
    const arena = new Arena({ floor: floor as unknown as Floor, camera: camera as unknown as Camera, sound: sound as unknown as Sound, random: () => 0.5, onGameOver: vi.fn() })
    const player = { team: 'player', x: 200, update () {}, remove () {} } as unknown as Player
    arena.player = player
    return { arena, sound, floor, player }
  }

  it('should give each team its opponents, thieves among the player\'s', () => {
    const { arena, player } = setUp()
    const enemy = { team: 'enemy' } as unknown as Enemy
    const thief = { isThief: true } as unknown as Bystander
    arena.enemies.push(enemy)
    arena.others.push(thief, { isThief: false } as unknown as Bystander)
    expect(arena.opponentsOf(player)).toEqual([enemy, thief])
    expect(arena.opponentsOf(enemy)).toEqual([player])
    expect(arena.clear).toBe(false)
    arena.enemies = []
    expect(arena.clear).toBe(false)
    arena.others = [{ isThief: false } as unknown as Bystander]
    expect(arena.clear).toBe(true)
  })

  it('should hold the longest hit-stop asked, clamp through the floor at the camera, and tick its clocks', () => {
    const { arena, floor } = setUp()
    arena.hitStop(3)
    arena.hitStop(6)
    arena.hitStop(2)
    expect(arena.stop).toEqual(6)
    const f = {} as Fighter
    arena.clamp(f)
    expect(floor.clamp).toHaveBeenCalledWith(f, 100)
    expect(arena.offscreen(50, 0)).toBe(true)
    arena.flash = 2
    arena.tick()
    expect([arena.timer, arena.flash]).toEqual([1, 1])
  })

  it('should cast magic on every enemy on screen that is up, shaking the ground and flashing', () => {
    const { arena, sound } = setUp()
    const hit = (x: number, extra = {}) => Object.assign({ x, hp: 20, alive: true, isDown: false, knocked: null as number[] | null, knockdown (d: number, p: number) { this.knocked = [d, p] } }, extra)
    const near = hit(250)
    const off = hit(600)
    const down = hit(260, { isDown: true })
    arena.enemies.push(...[near, off, down] as unknown as Enemy[])
    arena.castMagic({ x: 200 } as Fighter, 16)
    expect(sound.played).toEqual(['magic'])
    expect(near.hp).toEqual(4)
    expect(near.knocked).toEqual([1, 1.2])
    expect(off.hp).toEqual(20)
    expect(down.hp).toEqual(20)
    expect(arena.flash).toEqual(30)
    expect(arena.quake.active).toBe(true)
    expect(arena.quake.pattern.length).toEqual(70)
    for (let i = 0; i < 70; i++) arena.quake.step()
    expect(arena.quake.active).toBe(false)
  })

  it('should update everyone and forget the removed, and remove everyone at the end', () => {
    const { arena } = setUp()
    const log: string[] = []
    const one = { removed: false, update () { log.push('one') }, remove () { log.push('gone one') } } as unknown as Enemy
    const gone = { removed: false, update () { this.removed = true }, remove () {} }
    arena.enemies.push(one, gone as unknown as Enemy)
    arena.updateAll()
    expect(log).toEqual(['one'])
    expect(arena.enemies).toEqual([one])
    arena.removeAll()
    expect(log[1]).toEqual('gone one')
    arena.gameOver()
    expect(arena.onGameOver).toHaveBeenCalled()
  })
})
