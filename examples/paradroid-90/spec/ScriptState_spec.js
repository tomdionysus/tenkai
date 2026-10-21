import { describe, it, expect } from 'vitest'
import { ScriptState } from '../tools/original/ScriptState.js'

describe('ScriptState', () => {
  it('should start with every field nought', () => {
    expect(new ScriptState().values()).toEqual({ madeFrom: 0, childMadeFrom: 0, result: 0, lastPick: 0, shared: 0, alarm: 0 })
  })

  it('should wrap its words at 16 bits', () => {
    const s = new ScriptState({ shared: 0x18000 })
    expect(s.shared).toBe(0x8000)
    s.alarm = -1
    expect(s.alarm).toBe(0xffff)
  })

  it('should give the result and the alarm signed', () => {
    const s = new ScriptState({ result: 0xffff, alarm: 0x8000 })
    expect(s.signedResult).toBe(-1)
    expect(s.signedAlarm).toBe(-0x8000)
  })

  it('should keep the lists made from as given', () => {
    const s = new ScriptState({ madeFrom: 0x123456, childMadeFrom: 0x234567 })
    expect(s.madeFrom).toBe(0x123456)
    expect(s.childMadeFrom).toBe(0x234567)
  })

  it('should give back the same values when made from its values', () => {
    const s = new ScriptState({ madeFrom: 0x100, childMadeFrom: 0x200, result: 3, lastPick: 4, shared: 5, alarm: 6 })
    expect(new ScriptState(s.values()).values()).toEqual(s.values())
  })
})
