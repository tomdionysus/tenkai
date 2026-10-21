import { describe, it, expect } from 'vitest'
import Typewriter from '../lib/Typewriter.ts'

describe('Typewriter', () => {
  it('should let out a letter a tick, telling each as it comes, and say when all are out', () => {
    const came: string[] = []
    const typing = new Typewriter({ letter: (ch, i) => came.push(ch + i) })
    expect(typing.tick('AB')).toBe(false)
    expect(typing.shown('AB')).toEqual('A')
    expect(typing.tick('AB')).toBe(true)
    expect(typing.tick('AB')).toBe(true)
    expect(came).toEqual(['A0', 'B1'])
    expect(typing.done('AB')).toBe(true)
    typing.reset()
    expect(typing.shown('AB')).toEqual('')
  })

  it('should wait so many ticks between letters, and take a count in place of the text', () => {
    const came: string[] = []
    const typing = new Typewriter({ every: 3, letter: (ch) => came.push(ch) })
    typing.tick(2)
    typing.tick(2)
    expect(typing.typed).toBe(0)
    typing.tick(2)
    expect(typing.typed).toBe(1)
    expect(came).toEqual([''])
  })

  it('should show each later text by the letters before it, and let the rest out at once', () => {
    const typing = new Typewriter()
    for (let i = 0; i < 4; i++) typing.tick('ABC' + 'DE')
    expect(typing.shown('ABC')).toEqual('ABC')
    expect(typing.shown('DE', 3)).toEqual('D')
    typing.all('ABCDE')
    expect(typing.shown('DE', 3)).toEqual('DE')
    expect(typing.done(5)).toBe(true)
  })
})

describe('Typewriter wait', () => {
  it('should wait so many steps before the first letter', () => {
    const t = new Typewriter({ every: 2, wait: 3 })
    const out = []
    for (let i = 0; i < 9; i++) { t.tick('ab'); out.push(t.typed) }
    expect(out).toEqual([0, 0, 0, 0, 1, 1, 2, 2, 2])
    t.reset()
    t.tick('ab')
    expect(t.typed).toBe(0)
  })
})
