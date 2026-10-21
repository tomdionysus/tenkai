import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { Mob } from '../tools/original/Mob.ts'

const fields = (JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as { fields: Record<string, number> }).fields

describe('Mob', () => {
  let mob: Mob
  beforeEach(() => {
    mob = new Mob(fields)
  })

  it('should be the original\'s record\'s size', () => {
    expect(Mob.SIZE).toBe(0x9e)
  })

  it('should start every number at nought', () => {
    expect(mob.kind).toBe(0)
    expect(mob.x).toBe(0)
    expect(mob.pc).toBe(0)
  })

  it('should keep a field to its size, wrapped', () => {
    mob.kind = 0x12345
    expect(mob.kind).toBe(0x2345)
    mob.x = -1
    expect(mob.x).toBe(0xffffffff)
  })

  it('should read a field signed', () => {
    mob.draw = 0xfffe
    expect(mob.signed.draw).toBe(-2)
    mob.vx = 0x80000000
    expect(mob.signed.vx).toBe(-0x80000000)
  })

  it('should read and set a position\'s whole part, keeping its fraction', () => {
    mob.x = 0x01208000
    expect(mob.whole.x).toBe(0x0120)
    mob.whole.x = 0xfff0
    expect(mob.x).toBe(0xfff08000)
    expect(mob.signedWhole.x).toBe(-16)
  })

  it('should read and set a word\'s halves', () => {
    mob.heading = 0x40c0
    expect(mob.high.heading).toBe(0x40)
    expect(mob.low.heading).toBe(0xc0)
    mob.high.heading = 0x1ff
    expect(mob.heading).toBe(0xffc0)
    mob.low.heading = 0x12
    expect(mob.heading).toBe(0xff12)
  })

  it('should read and set parts of the record by place, across fields', () => {
    mob.setPartAt(mob.placeOf('x') + 2, 2, 0xbeef)
    expect(mob.x).toBe(0xbeef)
    mob.setPartAt(mob.placeOf('kind'), 4, 0x00010002)
    expect(mob.kind).toBe(1)
    expect(mob.flags).toBe(2)
    expect(mob.partAt(mob.placeOf('kind'), 4)).toBe(0x00010002)
    expect(mob.partAt(mob.placeOf('flags') + 1, 1)).toBe(2)
  })

  it('should give a field\'s place in the record', () => {
    expect(mob.placeOf('pc')).toBe(fields.pc)
    expect(() => mob.placeOf('nothing')).toThrow(/no field named nothing/)
  })

  it('should throw for a reference used as a number', () => {
    expect(() => mob.partAt(0, 2)).toThrow(/the next reference used as a number/)
    expect(() => mob.partAt(0x0a, 4)).toThrow(/the parent reference/)
    expect(() => mob.setPartAt(0x9a, 2, 1)).toThrow(/the linked reference/)
  })

  it('should take a long of nought at a reference as none, and refuse another number', () => {
    mob.parent = {} as Mob
    mob.setPartAt(0x0c, 4, 0)
    expect(mob.parent).toBeNull()
    expect(() => mob.setPartAt(0x00, 4, 0x1234)).toThrow(/a number set as the next reference/)
  })

  it('should keep its references as references', () => {
    const other = new Mob(fields)
    mob.next = other
    mob.linked = other
    expect(mob.next).toBe(other)
    expect(mob.linked).toBe(other)
  })

  it('should have every reference set until it is made fresh', () => {
    for (const r of ['next', 'bandNext', 'parent', 'linked'] as const) expect(mob.hasSet(r)).toBe(true)
    expect(mob.fresh()).toBe(mob)
    for (const r of ['next', 'bandNext', 'parent', 'linked'] as const) expect(mob.hasSet(r)).toBe(false)
    mob.parent = null
    expect(mob.hasSet('parent')).toBe(true)
  })

  it('should be made with numbers read from a record', () => {
    expect(Mob.of(fields, { kind: 7 }).kind).toBe(7)
  })

  it('should give its fields as the original\'s record, the references as noughts', () => {
    mob.kind = 0x1234
    mob.colour = 0xffff
    const record = mob.record()
    expect(record.length).toBe(Mob.SIZE * 2)
    expect(record.slice(0, 16)).toBe('0000000000000000')
    expect(record.slice(16, 20)).toBe('1234')
    expect(record.slice(0x9c * 2)).toBe('ffff')
  })

  it('should give and set bits of its flags', () => {
    mob.flags = 0x0201
    expect(mob.flag(0)).toBe(1)
    expect(mob.flag(9)).toBe(1)
    expect(mob.flag(1)).toBe(0)
    mob.setFlag(15, true)
    mob.setFlag(0, false)
    expect(mob.flags).toBe(0x8200)
  })
})
