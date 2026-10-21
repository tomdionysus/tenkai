import { describe, it, expect } from 'vitest'
import { Animation } from '../common/Animation.js'

describe('Animation', () => {
  const a = new Animation({ name: 'sliding', entries: [{ frame: true, step: 1, wait: 2 }, { jump: 'slid' }] })

  it('should give its entries in order', () => {
    expect(a.name).toBe('sliding')
    expect(a.entry(0)).toEqual({ frame: true, step: 1, wait: 2 })
    expect(a.entry(1)).toEqual({ jump: 'slid' })
  })

  it('should throw for an entry it does not have', () => {
    expect(() => a.entry(2)).toThrow('no entry 2 in the animation sliding')
  })
})
