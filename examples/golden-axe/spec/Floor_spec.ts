import { describe, it, expect, vi } from 'vitest'
import { Floor } from '../src/Floor.ts'
import type { Fighter } from '../src/Fighter.ts'
import type { StageDef, Team } from '../src/types.ts'

describe('Floor', () => {
  const def: Pick<StageDef, 'width' | 'dropAt' | 'floor'> = {
    width: 1000,
    dropAt: 440,
    floor: [
      { top: [[0, 96], [440, 96]], bottom: [[0, 226], [440, 226]] },
      { top: [[440, 214], [560, 250]], bottom: [[440, 300], [700, 330]] }
    ]
  }
  const fighter = (x: number, y: number, team: Team = 'enemy') => ({ x, y, z: 0, team, level: 0, entered: false, setState () {} }) as unknown as Fighter

  it('should read the band along its points', () => {
    const floor = new Floor(def, 320)
    expect(floor.at(500, 1)).toEqual([232, 300 + 30 * 60 / 260])
  })

  it('should keep a fighter in the band and the stage, and on screen once entered', () => {
    const floor = new Floor(def, 320)
    const f = fighter(100, 50)
    floor.clamp(f, 0)
    expect(f.y).toEqual(96)
    f.y = 500
    floor.clamp(f, 0)
    expect(f.y).toEqual(226)
    // Off screen to the right: not entered, so not held on screen
    const far = fighter(350, 150)
    floor.clamp(far, 0)
    expect([far.x, far.entered]).toEqual([350, false])
    // On screen: entered, and held within 10 of the edges from then on
    far.x = 200
    floor.clamp(far, 0)
    expect(far.entered).toBe(true)
    far.x = 400
    floor.clamp(far, 0)
    expect(far.x).toEqual(310)
    // The player is always held on screen
    const p = fighter(-50, 150, 'player')
    floor.clamp(p, 100)
    expect(p.x).toEqual(110)
  })

  it('should drop a fighter over the cliff to the lower level, throwing the player into a jump', () => {
    const floor = new Floor(def, 320)
    const p = fighter(441, 150, 'player')
    p.state = 'idle'
    p.setState = vi.fn()
    floor.clamp(p, 300)
    expect(p.level).toEqual(1)
    expect(p.y).toEqual(280)
    expect(p.z).toEqual(130)
    expect(p.setState).toHaveBeenCalledWith('jump', 'jump', 0, false)
    expect([p.vz, p.vx, p.vy]).toEqual([0, 0.6, 0])
    // On the lower level the stage starts 6 past the cliff
    p.x = 300
    floor.clamp(p, 300)
    expect(p.x).toEqual(446)
  })
})
