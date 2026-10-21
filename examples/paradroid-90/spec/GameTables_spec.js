import { readFileSync } from 'fs'
import { GameTables } from '../remake/src/GameTables.js'
import { Animation } from '../remake/src/Animation.js'
import { ContactBox } from '../remake/src/ContactBox.js'
import { ClipBox } from '../remake/src/ClipBox.js'
import { BarFrame } from '../remake/src/BarFrame.js'
import { Table } from '../remake/src/Table.js'
import { ExportedTables } from './support/ExportedTables.js'

const EXPORTED = JSON.parse(readFileSync(new URL('../remake/data/tables.json', import.meta.url)))

describe('GameTables', () => {
  const tables = () => ExportedTables.tables({
    tables: { alertColours: { kind: 'u16', entries: [0x100, 0x200] }, shotKinds: { kind: 'u32', entries: [0x7000, 0x7100] } },
    classes: [{ speed: 1 }, { speed: 2 }],
    shotPlaces: { 1868: [[1, 2]] },
    sines: [0, 1, 2],
    database: { boxes: [{ x: 1, y: 2, step: 0 }], frames: [] },
    words: [[0x41]],
    globals: { 24: 0x1234 },
    boxes: { '2ed06': { across: 0, acrossCount: 1, down: 0, downCount: 1 } },
    clips: { '12e8': { top: 8, barTop: 7, bottom: 200, left: 0, right: 320 } },
    barFrames: { 10001: { last: 0, down: 0, colours: [0] } },
    animations: { droidMaterialising: [{ frame: true, step: 0, wait: 1 }, { restart: true }] },
    overlayPlaces: { 7176: [8, 0, 16, 0] }
  })

  it('should give a small table by its name', () => {
    const t = tables().table('alertColours')
    expect(t).toEqual(jasmine.any(Table))
    expect(t.entry(1)).toBe(0x200)
  })

  it('should refuse a table it was not given', () => {
    expect(() => tables().table('nothing')).toThrowError('no table named nothing')
  })

  it('should hold the robot classes, by their place 46 a class', () => {
    expect(tables().classes.of(0x2e).speed).toBe(2)
  })

  it('should hold the weapons, their shots from the shot table and their places by hex place', () => {
    const w = tables().weapons
    expect(w.shot(4)).toBe(0x7100)
    expect(w.place(0x1868, 0)).toEqual([1, 2])
  })

  it('should hold the sines, the database\'s picture and its word list', () => {
    const t = tables()
    expect(t.sines).toEqual([0, 1, 2])
    expect(t.database.boxes).toEqual([{ x: 1, y: 2, step: 0 }])
    expect(t.words.word(0)).toEqual([0x41])
  })

  it('should give a script global by its offset, and refuse one not exported', () => {
    const t = tables()
    expect(t.global(24)).toBe(0x1234)
    expect(() => t.global(28)).toThrowError('no script global exported at 28')
  })

  it('should hold the things named by place, each by its hex place', () => {
    const t = tables()
    expect(t.boxes.of(0x2ed06)).toEqual(new ContactBox({ across: 0, acrossCount: 1, down: 0, downCount: 1 }))
    expect(t.clips.of(0x12e8)).toEqual(new ClipBox({ top: 8, barTop: 7, bottom: 200, left: 0, right: 320 }))
    expect(t.barFrames.of(0x10001)).toEqual(new BarFrame({ last: 0, down: 0, colours: [0] }))
    expect(t.overlayPlaces.of(0x7176).entry(2)).toBe(16)
  })

  it('should make each animation list by its name, and refuse a name not exported', () => {
    const a = tables().animations.of('droidMaterialising')
    expect(a).toEqual(jasmine.any(Animation))
    expect(a.name).toBe('droidMaterialising')
    expect(a.entry(1)).toEqual({ restart: true })
    expect(() => tables().animations.of('dancing')).toThrowError('no animation list exported named dancing')
  })

  it('should refuse a place with nothing exported', () => {
    expect(() => tables().clips.of(0x1300)).toThrowError('no clip box exported at 1300')
  })

  it('should read the whole export', () => {
    const t = new GameTables(EXPORTED)
    expect(t.classes.droid.offset).toBe(0)
    expect(t.table('shotKinds').kind).toBe('u32')
  })
})
