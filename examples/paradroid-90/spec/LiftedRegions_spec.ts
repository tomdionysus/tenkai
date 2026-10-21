import { describe, it, expect } from 'vitest'
import fs from 'fs'
import { LiftedRegions } from '../tools/original/LiftedRegions.ts'
import { Names } from '../common/Names.ts'
import { TransferBoard } from '../common/TransferBoard.ts'
import { ContactStrips } from '../tools/original/ContactStrips.ts'
import { OriginalTexts } from '../tools/original/OriginalTexts.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('LiftedRegions', () => {
  describe('all', () => {
    it('should give each region as a range with its start before its end', () => {
      for (const [from, to] of LiftedRegions.all) expect(from).toBeLessThan(to)
    })

    it('should not overlap one region with another once sorted', () => {
      const sorted = LiftedRegions.all.sort((a, b) => a[0] - b[0])
      for (let i = 1; i < sorted.length; i++) expect(sorted[i][0]).not.toBeLessThan(sorted[i - 1][1])
    })

    it('should include the transfer board, the contact strips and the written texts', () => {
      const has = (from: number, to: number) => LiftedRegions.all.some(([a, b]) => a === from && b === to)
      expect(has(names.at('rowOwners'), names.at('rowOwners') + TransferBoard.CELLS * 2)).toBe(true)
      expect(has(names.at('contactsAcross'), names.at('contactsAcross') + ContactStrips.ACROSS * 4)).toBe(true)
      expect(has(names.at('contactsDown'), names.at('contactsDown') + ContactStrips.DOWN * 4)).toBe(true)
      for (const [from, to] of OriginalTexts.SPANS) expect(has(from, to)).toBe(true)
    })

    it('should give fresh pairs each time, so a caller cannot change the table', () => {
      const r = LiftedRegions.all
      r[0][0] = -1
      expect(LiftedRegions.all[0][0]).not.toBe(-1)
    })
  })

  describe('overlaps', () => {
    it('should tell a span touching a region from one beside it', () => {
      const [from, to] = LiftedRegions.all[0]
      expect(LiftedRegions.overlaps(from - 4, from + 1)).toBe(true)
      expect(LiftedRegions.overlaps(to - 1, to + 3)).toBe(true)
      expect(LiftedRegions.overlaps(0, 4)).toBe(false)
    })
  })
})
