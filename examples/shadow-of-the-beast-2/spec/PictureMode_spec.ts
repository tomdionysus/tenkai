import { describe, expect, it } from 'vitest'
import { PictureMode } from '../src/PictureMode.ts'

describe('PictureMode', () => {
  it('makes the fade as the original does: sixteen sets, each a step darker in every component, the first already darker', () => {
    const steps = PictureMode.fade([0, 0xfa3, 0x102])
    expect(steps.length).toBe(16)
    expect(steps[0]).toEqual([0, 0xe92, 0x001])
    expect(steps[1]).toEqual([0, 0xd81, 0x000])
    expect(steps[15]).toEqual([0, 0x000, 0x000])
  })
})
