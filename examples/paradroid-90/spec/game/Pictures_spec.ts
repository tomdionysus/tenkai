import { describe, it, expect } from 'vitest'
import { Thing } from '../../server/game/Thing.ts'
import { Things } from '../../server/game/Things.ts'
import { Frames } from '../../server/game/Frames.ts'
import type { AnimationEntry } from '../../common/types.ts'
import type { Named } from '../../common/Named.ts'
import type { Animation } from '../../common/Animation.ts'

// Animation lists by name: three frames then stop, two frames over and over, a frame then on in another list
const LISTS: Record<string, AnimationEntry[]> = {
  once: [{ frame: true, step: 1, wait: 0 }, { frame: true, step: 2, wait: 1 }, { frame: true, step: 3, wait: 0 }, {}],
  over: [{ frame: true, step: 5, wait: 0 }, { frame: true, step: 6, wait: 0 }, { restart: true }],
  onward: [{ frame: true, step: 7, wait: 0 }, { jump: 'over' }]
}
// The fake stands in for the exported lists
const animations = { of: (list: string) => ({ entry: (at: number) => LISTS[list][at] }) } as unknown as Named<Animation>

// A thing that stays, a turn after another
class Standing extends Thing {
  * life () {
    for (;;) yield
  }
}

describe('Frames', () => {
  it('should read a frame a step, holding each for its wait', () => {
    const f = new Frames({ list: 'once' })
    const steps = []
    for (let i = 0; i < 4; i++) {
      f.advance(animations)
      steps.push(f.step)
    }
    expect(steps).toEqual([1, 2, 2, 3])
  })

  it('should stop at the list\'s end, held with its sign bit', () => {
    const f = new Frames({ list: 'once' })
    for (let i = 0; i < 5; i++) f.advance(animations)
    expect(f.stopped).toBe(true)
    expect(f.wait).toEqual(-0x8000)
    expect(f.step).toEqual(3)
  })

  it('should hold where it is and go on again', () => {
    const f = new Frames({ list: 'over' })
    f.advance(animations)
    f.hold()
    f.advance(animations)
    f.advance(animations)
    expect(f.step).toEqual(5)
    f.resume()
    f.advance(animations)
    expect(f.step).toEqual(6)
  })

  it('should go on in another list', () => {
    const f = new Frames({ list: 'onward' })
    f.advance(animations)
    expect(f.advance(animations)).toBe(Frames.JUMPED)
    expect(f.list).toBe('over')
    expect(f.step).toBe(5)
  })
})

describe('Thing pictures', () => {
  it('should not be drawn without a way of drawing, or while hidden', () => {
    const t = new Thing()
    expect(t.picture()).toBeNull()
    t.draw = 4
    t.hidden = true
    expect(t.picture()).toBeNull()
  })

  it('should give its frame from its base, turn and step, within the play window', () => {
    const t = new Thing({ x: 10 << 16, y: 20 << 16, depth: 8 })
    t.draw = 0x40
    t.frameBase = 0x100
    t.frameTurn = 3
    t.holdFrame(2)
    expect(t.picture()).toEqual([0x40, 0x105, 10, 20, 8, 0, 8, 200, 0, 320, 0, 0x100, 2])
  })

  it('should be drawn on a view of its deck', () => {
    const t = new Thing({ x: 10 << 16, y: 500 << 16 })
    t.draw = 4
    t.onDeck = true
    expect(t.picture({ y: 400 })![3]).toEqual(108)
  })

  it('should be drawn where a view stood at the end of its last turn', () => {
    const t = new Thing({ x: 10 << 16, y: 500 << 16 })
    t.draw = 4
    t.onDeck = true
    const view = { y: 400 }
    t.saw([view])
    view.y = 402
    expect(t.picture(view)![3]).toEqual(108)
  })

  it('should take a new frame base with an animation, its turn put back', () => {
    const t = new Thing()
    t.frameTurn = 5
    t.animate('once', 0xa4)
    expect(t.frameBase).toEqual(0xa4)
    expect(t.frameTurn).toEqual(0)
  })
})

describe('Things drawing', () => {
  it('should step each thing\'s animation at the end of its turn', () => {
    const things = new Things(null, animations)
    const t = things.add(new Standing())
    t.animate('over')
    things.pass()
    expect(t.frameStep).toEqual(5)
    things.pass()
    expect(t.frameStep).toEqual(6)
  })

  it('should draw band by band, each band\'s last to take its turn first', () => {
    const things = new Things()
    const near = things.add(new Thing({ depth: 0x20 }))
    const a = things.add(new Thing({ depth: 4 }))
    const b = things.add(new Thing({ depth: 6 }))
    expect(things.list).toEqual([b, a, near])
    expect(things.drawn()).toEqual([a, b, near])
  })
})
