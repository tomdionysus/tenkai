import { describe, it, expect } from 'vitest'
import { PanelLayout } from '../src/PanelLayout.ts'
import type { PanelStep } from '../src/PanelLayout.ts'

const BLANK = 0x13
const ARROW = 0x12
const EMPTY = 0x11
const FULL = 0x0d

describe('PanelLayout', () => {
  const layout = new PanelLayout()
  // The glyph drawn last into each column, and the overlays by column
  const drawn = (steps: PanelStep[]) => {
    const out = []
    for (const s of steps) if (!s.over) out[s.column] = s.glyph
    return out
  }
  const overs = (steps: PanelStep[]) => steps.filter((s) => s.over).map((s) => [s.column, s.glyph])

  describe('the score', () => {
    it('should blank the leading noughts and always show the last digit', () => {
      expect(drawn(layout.layout(0, 0, 0)).slice(0, 8)).toEqual([BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, BLANK, 0])
    })

    it('should show noughts after the first other digit', () => {
      expect(drawn(layout.layout(100500, 0, 0)).slice(0, 8)).toEqual([BLANK, BLANK, 1, 0, 0, 5, 0, 0])
    })

    it('should show eight digits, the score taken below a hundred million', () => {
      expect(drawn(layout.layout(912345678, 0, 0)).slice(0, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    })
  })

  describe('the energy bar', () => {
    it('should start with the arrow', () => {
      expect(drawn(layout.layout(0, 0, 0))[8]).toBe(ARROW)
    })

    it('should give a full column for every 32 energy, blanks after its most', () => {
      expect(drawn(layout.layout(0, 128, 128)).slice(9)).toEqual([FULL, FULL, FULL, FULL, BLANK, BLANK, BLANK])
    })

    it('should give empty columns to its most, the column the energy ends in part filled over its empty one', () => {
      const steps = layout.layout(0, 40, 128)
      expect(drawn(steps).slice(9)).toEqual([FULL, EMPTY, EMPTY, EMPTY, BLANK, BLANK, BLANK])
      expect(overs(steps)).toEqual([[10, 9 + 1]])
    })

    it('should draw the most\'s last column in part when the most is not whole columns', () => {
      expect(drawn(layout.layout(0, 0, 80)).slice(9)).toEqual([EMPTY, EMPTY, 0x0d + 2, BLANK, BLANK, BLANK, BLANK])
    })

    it('should part fill the most\'s last column too', () => {
      const steps = layout.layout(0, 72, 80)
      expect(drawn(steps).slice(9, 12)).toEqual([FULL, FULL, 0x0d + 2])
      expect(overs(steps)).toEqual([[11, 9 + 1]])
    })

    it('should run past the sixteenth column for an energy far over its most, its last glyph out of the table', () => {
      const steps = layout.layout(0, 256, 32)
      expect(Math.max(...steps.map((s) => s.column))).toBe(17)
      expect(steps[steps.length - 1].glyph).toBeLessThan(0)
    })

    it('should take the energies as signed 16-bit numbers', () => {
      expect(PanelLayout.signed16(0x10004)).toBe(4)
      expect(PanelLayout.signed16(0xfffc)).toBe(-4)
    })
  })
})
