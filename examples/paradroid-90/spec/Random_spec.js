import { describe, it, expect } from 'vitest'
import { Random } from '../common/Random.js'

describe('Random', () => {
  const table = () => Array.from({ length: 128 }, (_, i) => i * 3)
  const noise = () => Array.from({ length: 128 }, (_, i) => 0x1000 + i)
  const make = (over = {}) => new Random(Object.assign({ taps: [0, 0, 0], table: table(), sequence: 1, noise: noise(), noiseAt: 0 }, over))

  it('should step each tap by its fixed amount', () => {
    const r = make()
    r.next()
    expect(r.taps).toEqual([0xca, 0xce, 0xda])
  })

  it('should step only the low byte of a tap', () => {
    const r = make({ taps: [0x1f0, 0x2f0, 0x3f0] })
    r.next()
    expect(r.taps).toEqual([0x1ba, 0x2be, 0x3ca])
  })

  it('should draw the sum of the first two taps\' words and the sequence, and put it at the third', () => {
    const r = make()
    const sequence = ((1 * 0xab) % 0x7673 + 1) & 0xffff
    const expected = (table()[0xca >> 1] + table()[0xce >> 1] + sequence) & 0xffff
    expect(r.next()).toBe(expected)
    expect(r.sequence).toBe(sequence)
    expect(r.table[0xda >> 1]).toBe(expected)
  })

  it('should wrap the number drawn to a word', () => {
    const r = make({ table: new Array(128).fill(0xffff) })
    const n = r.next()
    expect(n).toBeLessThan(0x10000)
    expect(n).toBe((0xffff + 0xffff + r.sequence) & 0xffff)
  })

  it('should draw the same numbers from the same state', () => {
    const a = make()
    const b = make()
    for (let i = 0; i < 50; i++) expect(a.next()).toBe(b.next())
  })

  it('should walk the noise page a number a draw', () => {
    const r = make()
    expect(r.nextNoise()).toBe(0x1001)
    expect(r.nextNoise()).toBe(0x1002)
    expect(r.noiseAt).toBe(4)
  })

  it('should wrap the noise walk round its page', () => {
    const r = make({ noiseAt: 0xfe })
    expect(r.nextNoise()).toBe(0x1000)
    expect(r.noiseAt).toBe(0)
  })

  it('should give its state as the constructor takes it', () => {
    const r = make()
    r.next()
    r.nextNoise()
    const copy = new Random(r.state())
    expect(copy.state()).toEqual(r.state())
    expect(copy.next()).toBe(r.next())
  })

  it('should copy the arrays it is given and gives', () => {
    const t = table()
    const r = make({ table: t })
    r.next()
    expect(t).toEqual(table())
    const s = r.state()
    s.table[0] = 999
    expect(r.table[0]).toBe(0)
  })
})
