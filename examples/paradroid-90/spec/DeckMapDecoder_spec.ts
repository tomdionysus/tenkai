import { describe, it, expect } from 'vitest'
import { DeckMapDecoder } from '../tools/original/DeckMapDecoder.ts'
import { Memory } from '../tools/original/Memory.ts'

describe('DeckMapDecoder', () => {
  const DICTIONARY = 0x1000
  const STREAM = 0x2000

  // Bits, most significant first, written as words from a place
  const bits = (m: Memory, at: number, fields: number[][]) => {
    const all = fields.map(([value, n]) => value.toString(2).padStart(n, '0')).join('')
    const padded = all.padEnd(Math.ceil(all.length / 16) * 16 + 16, '0')
    for (let i = 0; i < padded.length; i += 16) m.setWord(at + i / 8, parseInt(padded.slice(i, i + 16), 2))
  }
  const run = (n: number) => [[0, 1], [n, 8]]
  const code = (c: number) => [[1, 1], [1, 1], [c, 12]]
  const short = (c: number) => [[1, 1], [0, 1], [c, 10]]

  const setUp = ({ height = 2, vertical = 0, stream, pairs = [[5, 6]] }: { height?: number, vertical?: number, stream: number[][], pairs?: number[][] }) => {
    const m = new Memory()
    bits(m, DICTIONARY, pairs.flatMap(([a, b]) => [[a, 12], [b, 12]]))
    bits(m, STREAM, stream)
    const streams = Array.from({ length: 18 }, () => 0)
    streams[16] = DICTIONARY
    streams[3] = STREAM
    const heights = Array.from({ length: 16 }, () => 0)
    heights[3] = height
    const ship = { band: 0, vertical, limits: [0x400 + pairs.length - 1, 0x7fff, 0x7fff, 0x7fff, 0x7fff, 0x7fff, 0x7fff, 0x7fff], streams, heights }
    const decoder = new DeckMapDecoder(m)
    // Decoded to its end here (a stream ended early gives none)
    return { decoder, decode: () => decoder.decode(ship, 3)! }
  }

  it('should decode codes, short codes and runs of empty cells', () => {
    const { decode } = setUp({ stream: [...run(40), ...short(7), ...code(0x123), ...run(38)] })
    const { cells, height } = decode()
    expect(height).toBe(2)
    expect(cells.length).toBe(80)
    expect(cells[39]).toBe(1)
    expect(cells[40]).toBe(7)
    expect(cells[41]).toBe(0x123)
    expect(cells[42]).toBe(1)
  })

  it('should read the pair dictionary up to the band\'s limit', () => {
    const { decoder, decode } = setUp({ stream: run(80), pairs: [[5, 6], [8, 9]] })
    decode()
    expect(decoder.pairs).toEqual([[5, 6], [8, 9]])
  })

  it('should give null for a stream that ends early', () => {
    const { decode } = setUp({ stream: [...run(40), ...run(0)] })
    expect(decode()).toBeNull()
  })

  it('should put a pair\'s second code in the next empty cell to the right', () => {
    const { decode } = setUp({ stream: [...run(40), ...code(0x400), ...short(7), ...run(38)] })
    const { cells } = decode()
    expect(cells.slice(40, 44)).toEqual([5, 7, 6, 1])
  })

  it('should put a pair\'s second code below for a band that pairs vertically', () => {
    const { decode } = setUp({ height: 3, vertical: 1, stream: [...run(40), ...code(0x400), ...short(7), ...run(78)] })
    const { cells } = decode()
    expect(cells[40]).toBe(5)
    expect(cells[41]).toBe(7)
    expect(cells[80]).toBe(6)
  })

  it('should expand pairs within pairs', () => {
    const { decode } = setUp({ stream: [...run(40), ...code(0x401), ...run(39)], pairs: [[3, 4], [0x400, 9]] })
    const { cells } = decode()
    expect(cells.slice(40, 44)).toEqual([3, 4, 9, 1])
  })

  it('should throw when a pair has no empty cell for its second code', () => {
    const { decode } = setUp({ vertical: 1, stream: [...run(40), ...code(0x400), ...run(39)] })
    expect(() => decode()).toThrow('no empty cell for a pair at 40')
  })
})
