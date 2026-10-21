import { describe, it, expect, vi } from 'vitest'
import { Arena } from '../src/Arena.js'

describe('Arena', () => {
  const setUp = () => {
    const sound = { played: [], play (name) { this.played.push(name) } }
    const camera = { x: 100, offscreen: (x, m) => x < 100 - m || x > 420 + m }
    const floor = { clamp: vi.fn() }
    const arena = new Arena({ floor, camera, sound, random: () => 0.5, onGameOver: vi.fn() })
    arena.player = { team: 'player', x: 200, update () {}, remove () {} }
    return { arena, sound, floor }
  }

  it('should give each team its opponents, thieves among the player\'s', () => {
    const { arena } = setUp()
    const enemy = { team: 'enemy' }
    const thief = { isThief: true }
    arena.enemies.push(enemy)
    arena.others.push(thief, { isThief: false })
    expect(arena.opponentsOf(arena.player)).toEqual([enemy, thief])
    expect(arena.opponentsOf(enemy)).toEqual([arena.player])
    expect(arena.clear).toBe(false)
    arena.enemies = []
    expect(arena.clear).toBe(false)
    arena.others = [{ isThief: false }]
    expect(arena.clear).toBe(true)
  })

  it('should hold the longest hit-stop asked, clamp through the floor at the camera, and tick its clocks', () => {
    const { arena, floor } = setUp()
    arena.hitStop(3)
    arena.hitStop(6)
    arena.hitStop(2)
    expect(arena.stop).toEqual(6)
    const f = {}
    arena.clamp(f)
    expect(floor.clamp).toHaveBeenCalledWith(f, 100)
    expect(arena.offscreen(50, 0)).toBe(true)
    arena.flash = 2
    arena.tick()
    expect([arena.timer, arena.flash]).toEqual([1, 1])
  })

  it('should cast magic on every enemy on screen that is up, shaking the ground and flashing', () => {
    const { arena, sound } = setUp()
    const hit = (x, extra = {}) => Object.assign({ x, hp: 20, alive: true, isDown: false, knocked: null, knockdown (d, p) { this.knocked = [d, p] } }, extra)
    const near = hit(250)
    const off = hit(600)
    const down = hit(260, { isDown: true })
    arena.enemies.push(near, off, down)
    arena.castMagic({ x: 200 }, 16)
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
    const log = []
    const one = { removed: false, update () { log.push('one') }, remove () { log.push('gone one') } }
    const gone = { removed: false, update () { this.removed = true }, remove () {} }
    arena.enemies.push(one, gone)
    arena.updateAll()
    expect(log).toEqual(['one'])
    expect(arena.enemies).toEqual([one])
    arena.removeAll()
    expect(log[1]).toEqual('gone one')
    arena.gameOver()
    expect(arena.onGameOver).toHaveBeenCalled()
  })
})
