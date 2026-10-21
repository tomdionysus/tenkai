import { describe, it, expect } from 'vitest'
import { Interaction } from '../src/Interaction.js'

describe('Interaction', () => {
  it('should start idle and know when it is', () => {
    const i = new Interaction()
    expect(i.idle).toBe(true)
    i.startPlacing(4)
    expect(i.placing).toEqual(4)
    expect(i.idle).toBe(false)
    i.stopPlacing()
    i.target(0)
    expect(i.targeting).toEqual(0)
    expect(i.idle).toBe(false)
    i.untarget()
    expect(i.idle).toBe(true)
  })

  it('should hold a placed structure panel and let it go, and clear everything', () => {
    const i = new Interaction()
    i.placedAt = { cell: { x: 1, y: 2 }, size: [2, 2] }
    i.hold(9)
    expect(i.held).toEqual(9)
    i.release()
    expect(i.held).toBeNull()
    expect(i.placedAt).not.toBeNull()
    i.box = { x0: 0, y0: 0, x1: 5, y1: 5 }
    i.clear()
    expect(i.box).toBeNull()
    expect(i.placedAt).toBeNull()
  })
})
