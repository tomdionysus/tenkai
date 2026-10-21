import { describe, it, expect } from 'vitest'
import { Ink } from '../common/Ink.ts'
import { Inks } from '../common/Inks.ts'

describe('Inks', () => {
  const ink = (name: number, colour: number) => new Ink({ name, dyed: false, colours: Uint8Array.from({ length: 16 }, () => colour) })

  it('should find an ink by its name along the list', () => {
    const inks = new Inks([ink(1, 0x11), ink(2, 0x22)])
    expect(inks.named(1)!.row(0)[0]).toBe(0x11)
    expect(inks.named(2)!.row(0)[0]).toBe(0x22)
  })

  it('should give null for a name not in the list', () => {
    expect(new Inks([ink(1, 0)]).named(3)).toBeNull()
    expect(new Inks([]).named(1)).toBeNull()
  })
})
