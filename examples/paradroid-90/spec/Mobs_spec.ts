import { describe, it, expect } from 'vitest'
import { Mobs } from '../tools/original/Mobs.ts'
import { Mob } from '../tools/original/Mob.ts'
import { MobLink } from '../tools/original/MobLink.ts'
import { FurnitureGroup } from '../tools/original/FurnitureGroup.ts'
import fs from 'fs'

describe('Mobs', () => {
  const fields = (JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as { fields: Record<string, number> }).fields
  const mob = () => new Mob(fields)
  // Chains mobs by `next` after a head
  const chain = (head: Mob | MobLink, ...mobs: Mob[]) => {
    let at: Mob | MobLink = head
    for (const o of mobs) { at.next = o; at = o }
    at.next = null
  }
  it('should start with its lists empty, the cursor at the list taking turns', () => {
    const m = new Mobs()
    for (const name of Mobs.LISTS) {
      expect(m[name]).toEqual(expect.any(MobLink))
      expect(m[name].name).toBe(name)
      expect(m.list(name)).toEqual([])
    }
    expect(m.cursor).toBe(m.objects)
    expect(m.bands.length).toBe(16)
    expect(m.bands[5].name).toBe('band5')
    expect(m.marked).toEqual([null, null, null])
    expect(m.slots.length).toBe(32)
    expect(m.count).toBe(0)
  })

  it('should name its four lists', () => {
    expect(Mobs.LISTS).toEqual(['objects', 'spares', 'paused', 'parked'])
  })

  it('should give the droid and the transfer\'s target from the marked mobs', () => {
    const m = new Mobs()
    const [a, b] = [mob(), mob()]
    m.marked[0] = a
    m.target = b
    expect(m.droid).toBe(a)
    expect(m.marked[2]).toBe(b)
    expect(m.target).toBe(b)
  })

  it('should give a list\'s mobs first to last', () => {
    const m = new Mobs()
    const [a, b, c] = [mob(), mob(), mob()]
    chain(m.spares, a, b, c)
    expect(m.list('spares')).toEqual([a, b, c])
  })

  it('should give the mobs in drawing order, band by band', () => {
    const m = new Mobs()
    const [a, b, c] = [mob(), mob(), mob()]
    m.bands[0].bandNext = b
    b.bandNext = null
    m.bands[3].bandNext = a
    a.bandNext = c
    c.bandNext = null
    expect(m.drawn()).toEqual([b, a, c])
  })

  it('should stop a band at a link rather than a mob', () => {
    const m = new Mobs()
    const a = mob()
    m.bands[1].bandNext = a
    a.bandNext = m.parked
    expect(m.drawn()).toEqual([a])
  })

  it('should swap the list taking turns with the one set aside', () => {
    const m = new Mobs()
    const [a, b] = [mob(), mob()]
    chain(m.objects, a)
    chain(m.paused, b)
    m.swapLists()
    expect(m.list('objects')).toEqual([b])
    expect(m.list('paused')).toEqual([a])
  })

  it('should empty a list, counting its mobs off', () => {
    const m = new Mobs()
    const [a, b] = [mob(), mob()]
    chain(m.parked, a, b)
    m.count = 5
    m.free('parked')
    expect(m.list('parked')).toEqual([])
    expect(m.count).toBe(3)
  })

  it('should wrap its count below nought', () => {
    const m = new Mobs()
    chain(m.objects, mob())
    m.free('objects')
    expect(m.count).toBe(0xffff)
  })

  describe('census', () => {
    it('should number the live mobs in list order and give their fields', () => {
      const m = new Mobs()
      const [a, b, c] = [mob(), mob(), mob()]
      chain(m.objects, a, b)
      chain(m.parked, c)
      a.flags = 0x1234
      const census = m.census()
      expect(census.mobs.length).toBe(3)
      expect(census.mobs[0].fields).toBe(a.record())
      expect(census.mobs[0].next).toBe('mob:1')
      expect(census.mobs[1].next).toBeNull()
      expect(census.lists).toEqual({ objects: 'mob:0', spares: null, paused: null, parked: 'mob:2' })
    })

    it('should name links, furniture groups and places in the data', () => {
      const m = new Mobs()
      const a = mob()
      chain(m.objects, a)
      a.bandNext = m.bands[2]
      a.parent = new FurnitureGroup(7)
      a.linked = 0x1a2b
      const [entry] = m.census().mobs
      expect(entry.bandNext).toBe('link:band2')
      expect(entry.parent).toBe('group:7')
      expect(entry.linked).toBe('data:1a2b')
    })

    it('should compare a reference never set, or to a mob that has ended, as anything', () => {
      const m = new Mobs()
      const [a, ended] = [mob().fresh(), mob()]
      chain(m.objects, a)
      a.parent = ended
      m.bands[4].bandNext = ended
      const census = m.census()
      expect(census.mobs[0].linked).toBe('..')
      expect(census.mobs[0].parent).toBe('..')
      expect(census.mobs[0].next).toBeNull()
      expect(census.bands[4]).toBe('..')
    })

    it('should give the places\' references and the count', () => {
      const m = new Mobs()
      const [a, b] = [mob(), mob()]
      chain(m.objects, a, b)
      m.cursor = a
      m.marked[0] = a
      m.slots[3] = b
      m.transferScreen = b
      m.count = 2
      const census = m.census()
      expect(census.cursor).toBe('mob:0')
      expect(census.marked).toEqual(['mob:0', null, null])
      expect(census.slots[3]).toBe('mob:1')
      expect(census.slots[0]).toBeNull()
      expect(census.transferScreen).toBe('mob:1')
      expect(census.count).toBe(2)
    })

    it('should name the cursor at a list\'s head as its link', () => {
      expect(new Mobs().census().cursor).toBe('link:objects')
    })

    it('should give the furniture groups\' owners', () => {
      const m = new Mobs()
      const a = mob()
      chain(m.objects, a)
      expect(m.census([[2, a], [5, null]]).groups).toEqual({ 2: 'mob:0', 5: null })
    })

    it('should count a mob on two lists once', () => {
      const m = new Mobs()
      const a = mob()
      chain(m.objects, a)
      m.spares.next = a
      expect(m.census().mobs.length).toBe(1)
    })
  })
})
