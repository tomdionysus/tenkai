import { describe, it, expect } from 'vitest'
import { Waves } from '../src/Waves.ts'
import type { Spawner } from '../src/Spawner.ts'
import type { StageEvent } from '../src/types.ts'

describe('Waves', () => {
  const events = [
    { at: 120, waves: [{ enemies: [{ type: 'a' }, { type: 'b', delay: 40 }] }, { thieves: [{ pots: 2 }] }] },
    { at: 520, boss: true, waves: [{ enemies: [{ type: 'boss' }] }] }
  ] as unknown as StageEvent[]
  const setUp = () => {
    const log: string[] = []
    const camera = { x: 0, snap (x: number) { this.x = x; log.push('snap ' + x) } } // the camera's part: x and snap
    let clear = false
    const waves = new Waves(events, {
      spawner: { spawn: (kind: string, def: { type?: string, pots?: number }, camX: number) => log.push(kind + ' ' + (def.type || def.pots) + ' at ' + camX) } as unknown as Spawner,
      allClear: () => clear,
      onBoss: () => log.push('boss music'),
      onBossCleared: () => log.push('round clear')
    })
    return { waves, camera, log, setClear: (v: boolean) => { clear = v } }
  }

  it('should begin an event as the camera reaches it, snapping the camera, and spawn after the delays', () => {
    const { waves, camera, log } = setUp()
    expect(waves.limitX).toEqual(120)
    waves.update(10, camera)
    expect(log).toEqual([])
    camera.x = 120
    waves.update(11, camera)
    expect(waves.active).toBe(true)
    expect(waves.limitX).toEqual(120)
    expect(log).toEqual(['snap 120', 'enemy a at 120'])
    waves.update(50, camera)
    expect(log.length).toEqual(2)
    waves.update(51, camera)
    expect(log[2]).toEqual('enemy b at 120')
  })

  it('should go on to the next wave when all is clear, then GO, then the next event', () => {
    const { waves, camera, log, setClear } = setUp()
    camera.x = 120
    waves.update(0, camera)
    waves.update(40, camera)
    setClear(true)
    // All clear: the next wave is queued, and spawns the step after
    waves.update(41, camera)
    expect(log.length).toEqual(3)
    expect(waves.go).toBe(false)
    waves.update(42, camera)
    expect(log[3]).toEqual('thief 2 at 120')
    expect(waves.active).toBe(false)
    expect(waves.go).toBe(true)
    expect(waves.limitX).toEqual(520)
    for (let t = 43; t < 43 + 150; t++) waves.update(t, camera)
    expect(waves.go).toBe(false)
  })

  it('should play the boss music for a boss event and clear the round after it', () => {
    const { waves, camera, log, setClear } = setUp()
    camera.x = 120
    waves.update(0, camera)
    setClear(true)
    waves.update(40, camera)
    waves.update(41, camera)
    camera.x = 520
    // The boss event begins, its music plays, its wave spawns, and (all clear in this spec) it ends, in one step
    waves.update(42, camera)
    expect(log.slice(-4)).toEqual(['snap 520', 'boss music', 'enemy boss at 520', 'round clear'])
    // The GO from the event before still counts down
    expect(waves.go).toBe(true)
    expect(waves.limitX).toEqual(Infinity)
  })
})
