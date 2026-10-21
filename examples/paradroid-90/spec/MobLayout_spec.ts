import { describe, it, expect } from 'vitest'
import fs from 'fs'
import { MobLayout } from '../tools/original/MobLayout.ts'

const fields = (JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as { fields: Record<string, number> }).fields

describe('MobLayout', () => {
  const layout = MobLayout.of(fields)

  it('should be made once for a set of fields', () => {
    expect(MobLayout.of(fields)).toBe(layout)
  })

  it('should size each field to the next, naming the handlers the names leave out', () => {
    expect(layout.field('kind').size).toBe(2)
    expect(layout.field('x').size).toBe(4)
    expect(layout.field('pc').size).toBe(4)
    expect(layout.field('handler3').offset).toBe(76)
    expect(layout.field('colour').size).toBe(2)
  })

  it('should know the references', () => {
    expect(MobLayout.REFERENCES).toEqual({ 0: 'next', 4: 'bandNext', 12: 'parent', 152: 'linked' })
    expect(layout.field('parent').reference).toBe(true)
    expect(layout.blank().parent).toBeUndefined()
  })

  it('should read and write a run of places across fields, high first', () => {
    const v = layout.blank()
    layout.write(v, fields.kind, 4, 0x00030004)
    expect([v.kind, v.flags]).toEqual([3, 4])
    expect(layout.read(v, fields.kind + 1, 2)).toBe(0x0300)
  })
})
