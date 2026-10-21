import { describe, it, expect } from 'vitest'
import { FlowState } from '../tools/original/FlowState.ts'

describe('FlowState', () => {
  it('should start with every field nought', () => {
    expect(new FlowState().values()).toEqual({ startWanted: 0, framesPerWait: 0, shipCount: 0, inputDevice: 0, shipRecord: 0 })
  })

  it('should wrap its words at 16 bits', () => {
    const f = new FlowState({ startWanted: -1, framesPerWait: 0x10002, shipCount: 0x10005, inputDevice: 0x10001 })
    expect(f.values()).toEqual({ startWanted: 0xffff, framesPerWait: 2, shipCount: 5, inputDevice: 1, shipRecord: 0 })
  })

  it('should keep the ship\'s record as an unsigned long', () => {
    expect(new FlowState({ shipRecord: -1 }).shipRecord).toBe(0xffffffff)
  })

  it('should leave the frames a wait lasts out of the census', () => {
    const f = new FlowState({ startWanted: 1, framesPerWait: 2, shipCount: 3, inputDevice: 4, shipRecord: 5 })
    expect(FlowState.census(f.values())).toEqual({ startWanted: 1, shipCount: 3, inputDevice: 4, shipRecord: 5 })
  })

  it('should give back the same values when made from its values', () => {
    const f = new FlowState({ startWanted: 1, framesPerWait: 2, shipCount: 3, inputDevice: 4, shipRecord: 0x12345 })
    expect(new FlowState(f.values()).values()).toEqual(f.values())
  })
})
