import { describe, it, expect, beforeEach } from 'vitest'
import Gamepads, { type PadState } from '../lib/Gamepads.ts'
import Input from '../lib/Input.ts'

/** A standard gamepad with the numbered buttons held. */
const pad = (held: number[] = [], axes = [0, 0, 0, 0], extra: Partial<PadState> = {}): PadState => ({
  connected: true,
  mapping: 'standard',
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), value: held.includes(i) ? 1 : 0 })),
  ...extra
})

describe('Gamepads', () => {
  let pads: (PadState | null)[], gamepads: Gamepads
  const read = (...now: (PadState | null)[]) => { pads = now; gamepads.read(); return [...gamepads.codes].sort() }
  beforeEach(() => {
    pads = []
    gamepads = new Gamepads({ source: () => pads })
  })

  it('should name the buttons held, of any gamepad and of the one', () => {
    expect(read(pad([0, 14]))).toEqual(['Pad1A', 'Pad1Left', 'PadA', 'PadLeft'])
    expect(read(null, pad([9]))).toEqual(['Pad2Start', 'PadStart'])
    expect(read(pad())).toEqual([])
  })

  it('should tell which gamepads there are', () => {
    read(null, pad(), pad([], [], { connected: false }))
    expect(gamepads.connected).toEqual([2])
  })

  it('should name a stick pushed over halfway, and keep it until it is well back', () => {
    expect(read(pad([], [-0.45, 0, 0, 0]))).toEqual([])
    expect(read(pad([], [-0.6, 0, 0, 0.9]))).toEqual(['Pad1LStickLeft', 'Pad1RStickDown', 'PadLStickLeft', 'PadRStickDown'])
    expect(read(pad([], [-0.45, 0, 0, 0]))).toEqual(['Pad1LStickLeft', 'PadLStickLeft'])
    expect(read(pad([], [-0.35, 0, 0, 0]))).toEqual([])
  })

  it('should give a stick 0 within the dead zone, then from 0 to 1 and never longer', () => {
    read(pad([], [0.1, 0.1, 0, 0]))
    expect(gamepads.stick('left')).toEqual({ x: 0, y: 0 })
    read(pad([], [0.6, 0, 0, -1]))
    expect(gamepads.stick('left').x).toBeCloseTo(0.5)
    expect(gamepads.stick('right').y).toBeCloseTo(-1)
    read(pad([], [1, 1, 0, 0]))
    expect(Math.hypot(gamepads.stick('left').x, gamepads.stick('left').y)).toBeCloseTo(1)
  })

  it('should give the stick pushed furthest, or the one of the gamepad asked for', () => {
    read(pad([], [0.6, 0, 0, 0]), pad([], [-1, 0, 0, 0]))
    expect(gamepads.stick('left').x).toBeCloseTo(-1)
    expect(gamepads.stick('left', 1).x).toBeCloseTo(0.5)
    expect(gamepads.stick('left', 3)).toEqual({ x: 0, y: 0 })
  })

  it('should take no right stick from a gamepad the browser does not know', () => {
    expect(read(pad([0], [0, 0, -1, -1], { mapping: '' }))).toEqual(['Pad1A', 'PadA'])
    expect(gamepads.stick('right')).toEqual({ x: 0, y: 0 })
  })

  it('should have no gamepads where the page may not use them', () => {
    gamepads = new Gamepads({ source: () => { throw new Error('SecurityError') } })
    gamepads.read()
    expect(gamepads.connected).toEqual([])
    expect(() => new Gamepads().read()).not.toThrow()
  })

  describe('in an Input', () => {
    let input: Input
    const step = (...now: (PadState | null)[]) => { pads = now; input.beginStep() }
    beforeEach(() => {
      input = new Input({ target: null, gamepads, bindings: { left: ['ArrowLeft', 'PadLeft', 'PadLStickLeft'], fire: ['Space', 'PadA'] } })
    })

    it('should press and release the actions bound, in the step that reads it', () => {
      step(pad([0]))
      expect([input.pressed('fire'), input.down('fire')]).toEqual([true, true])
      step(pad([0]))
      expect([input.pressed('fire'), input.down('fire')]).toEqual([false, true])
      step(pad())
      expect([input.released('fire'), input.down('fire')]).toEqual([true, false])
    })

    it('should hold an action until the last thing that holds it is let go', () => {
      step(pad([14], [-1, 0, 0, 0]))
      step(pad([], [-1, 0, 0, 0]))
      expect([input.released('left'), input.down('left')]).toEqual([false, true])
      input.keyDown({ code: 'ArrowLeft' })
      step(pad())
      expect(input.down('left')).toBe(true)
      input.keyUp({ code: 'ArrowLeft' })
      step(pad())
      expect([input.released('left'), input.down('left')]).toEqual([true, false])
    })

    it('should release the actions of a gamepad pulled out', () => {
      step(pad([0]))
      step(null)
      expect([input.released('fire'), input.down('fire')]).toEqual([true, false])
    })

    it('should not take a button pressed while the game was paused as a press', () => {
      step(pad())
      pads = [pad([0])]
      input.forgetPresses()
      step(pad([0]))
      expect([input.pressed('fire'), input.down('fire')]).toEqual([false, true])
    })

    it('should need a button pressed again after the window lost focus', () => {
      step(pad([0]))
      input.releaseAll()
      step(pad([0]))
      expect([input.released('fire'), input.down('fire')]).toEqual([true, false])
      step(pad())
      step(pad([0]))
      expect(input.pressed('fire')).toBe(true)
    })
  })
})
