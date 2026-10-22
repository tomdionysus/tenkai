import { describe, it, expect } from 'vitest'
import { IndexedSurface } from '../../../index.ts'
import { Foreground } from '../src/Foreground.ts'
import { Ground } from '../src/Ground.ts'
import { Place } from '../src/Place.ts'
import { PlaceTriggers } from '../src/PlaceTriggers.ts'
import { Ram } from '../src/Ram.ts'
import { Sounds } from '../src/Sounds.ts'
import { Soundtrack } from '../src/Soundtrack.ts'
import type { Copper } from '../src/Copper.ts'
import type { PlaceData, SoundsData } from '../src/types.ts'

const data = (over: Partial<PlaceData> = {}): PlaceData => ({
  name: 'karamoon',
  number: 1,
  folder: 'karamoon',
  screenLeft: 11504,
  screenTop: 16128,
  columns: [0, 319],
  start: [16608, 16320],
  picture: null,
  facing: 'right',
  landscape: 22,
  mode: 0,
  limits: null,
  exits: [
    { to: 'crags', kind: 'walk', at: { x: 15184 }, arrive: 'continuous' },
    { to: 'goblins', kind: 'walk', at: { x: 18564, y: [16560, 32767] }, arrive: [18496, 16736] },
    { to: 'keep', kind: 'up', at: { x: [12256, 12280], y: 16768 }, arrive: [16384, 16384] },
    { to: 'plains', kind: 'event', at: { flag: '$458' }, arrive: null }
  ],
  ...over
})
const place = (d: PlaceData): Place => {
  const foreground = new Foreground({ tiles: new IndexedSurface({ width: 8, height: 8 }), map: { columns: 1, rows: 1, tiles: [0] } })
  return new Place({ data: d, foreground, ground: new Ground({ foreground, data: { first: 0x90, heights: [] } }), copper: null as unknown as Copper, landscape: null, heroBehind: [72, 129] })
}

describe('Place', () => {
  it('should turn the original camera into world pixels and back', () => {
    const p = place(data())
    expect(p.screen({ x: 16608, y: 16320 })).toEqual({ left: 5104, top: 192 })
    expect(p.camera(5104, 192)).toEqual({ x: 16608, y: 16320 })
  })

  it('should find a way out at the camera value, in its range, and with up held where it asks', () => {
    const p = place(data())
    expect(p.exitAt({ x: 15184, y: 16000 }, false)?.to).toBe('crags')
    expect(p.exitAt({ x: 15186, y: 16000 }, false)).toBe(null)
    expect(p.exitAt({ x: 18564, y: 16500 }, false)).toBe(null)
    expect(p.exitAt({ x: 18564, y: 16560 }, false)?.to).toBe('goblins')
    expect(p.exitAt({ x: 12260, y: 16768 }, false)).toBe(null)
    expect(p.exitAt({ x: 12260, y: 16768 }, true)?.to).toBe('keep')
  })
})

describe('Ground limits', () => {
  it('should stop the hero at an invisible wall only within its y range', () => {
    const foreground = new Foreground({ tiles: new IndexedSurface({ width: 8, height: 8 }), map: { columns: 1, rows: 1, tiles: [0] } })
    const g = new Ground({ foreground, data: { first: 0x90, heights: [] }, limits: { left: { x: 100, y: [50, 60] } } })
    expect([g.isLimit(100, 55, 'left'), g.isLimit(100, 61, 'left'), g.isLimit(102, 55, 'left'), g.isLimit(100, 55, 'right')]).toEqual([true, false, false, false])
  })
})

describe('Soundtrack', () => {
  const silent = (): Sounds => new Sounds({ manager: null, data: { rate: 44100, music: {}, effects: {} } as SoundsData })

  it('should start the tune of a place on arriving there', () => {
    const sounds = silent()
    const track = new Soundtrack(sounds)
    track.arrive(place(data()))
    expect(sounds.tune).toBe('karamoon')
    track.arrive(place(data({ name: 'crags' })))
    expect(sounds.tune).toBe('karamoon')
    track.arrive(place(data({ name: 'lake' })))
    expect(sounds.tune).toBe('tune2')
  })
})

describe('PlaceTriggers', () => {
  const world = (): { ram: Ram, tunes: number[], tune: (n: number) => void, ending: () => void } => {
    const ram = new Ram()
    const tunes: number[] = []
    return { ram, tunes, tune: (n: number) => tunes.push(n), ending: () => tunes.push(-1) }
  }

  it('should bring Karamoon\u2019s first groups again with the camera at their points', () => {
    const w = world()
    w.ram.setB(0xb5f, 1)
    w.ram.setW(0x2be, 0x4824)
    PlaceTriggers.of('karamoon')!(w)
    expect(w.ram.b(0xb5f)).toBe(0)
  })

  it('should ask for the crags\u2019 tune once, at its point', () => {
    const w = world()
    w.ram.setW(0x2be, 0x3670)
    PlaceTriggers.of('crags')!(w)
    PlaceTriggers.of('crags')!(w)
    expect(w.tunes).toEqual([4])
  })

  it('should put the hero in front of the foreground at the plains\u2019 arch going one way, behind it the other', () => {
    const w = world()
    w.ram.setW(0x2be, 0x2dc4)
    w.ram.setB(0x2d9, 1)
    PlaceTriggers.of('plains')!(w)
    expect([w.ram.w(0xdb8), w.ram.w(0xe6c)]).toEqual([0x24, 0x24])
    w.ram.setB(0x2d9, 0)
    PlaceTriggers.of('plains')!(w)
    expect([w.ram.w(0xdb8), w.ram.w(0xe6c)]).toEqual([0x20, 0x21])
  })
})
