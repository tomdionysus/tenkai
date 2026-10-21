// The twelve doors of the Battlepod bays (stops 0-3) and the airlocks to the outside (4-11): notes/lifts.md
// section 2, the original's door table. A door is a column of three map tiles showing one of eight pictures; it opens
// or closes over eight pictures, one a tick (and a ninth tick to finish), and an open door closes by itself
// after 32 ticks.

import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { OutsideData } from './types.ts'

/** A door's sequence of pictures, and the state it ends in. */
interface DoorSequence {
  pictures: number[]
  end: number
}

/** A door sequence's name. */
export type DoorSequenceName = 'bayOpen' | 'bayClose' | 'hatchOpen' | 'hatchClose'

const SEQUENCES: Record<DoorSequenceName, DoorSequence> = {
  bayOpen: { pictures: [0, 0, 1, 1, 2, 2, 3, 3], end: 1 },
  bayClose: { pictures: [3, 3, 2, 2, 1, 1, 0, 0], end: 0 },
  hatchOpen: { pictures: [4, 4, 5, 5, 6, 6, 7, 7], end: 1 },
  hatchClose: { pictures: [7, 7, 6, 6, 5, 5, 4, 4], end: 0 }
}
const CLOSED = 0
const OPEN = 1

/** A door: its stop, its map offset, whether a hatch, its state (bit 7 moving), its sequence and picture. */
export interface Door {
  stop: number
  offset: number
  hatch: boolean
  state: number
  step: number
  seq: DoorSequenceName | null
  picture: number
  openFor: number
}

/** The doors' state as plain data. */
export type DoorsSnapshot = ReturnType<Doors['snapshot']>

export class Doors {
  declare pictures: number[][][]
  declare zones: number[]
  declare setTile: (col: number, row: number, tile: number) => void
  declare sound: (id: number, channel: number) => void
  declare list: Door[]

  /**
   * @param data outside.json: doors (offset, hatch), doorZones, pictures
   * @param setTile (col, row, tile): patch the map
   * @param sound (id, channel)
   */
  constructor (data: OutsideData, setTile: (col: number, row: number, tile: number) => void, sound: (id: number, channel: number) => void = () => {}) {
    this.pictures = data.pictures
    this.zones = data.doorZones
    this.setTile = setTile
    this.sound = sound
    this.list = data.doors.map((d): Door => ({ stop: d.stop, offset: d.offset, hatch: d.hatch, state: CLOSED, step: 0, seq: null, picture: d.hatch ? 4 : 0, openFor: 0 }))
    // Stop 1 starts closing (its record in the program begins mid-sequence)
    this.start(this.list[1], 'bayClose')
    for (const d of this.list) this.patch(d)
  }

  /** The door stop of a zone (the original's list of door zones), or -1. */
  stopOfZone (zone: number): number {
    return this.zones.indexOf(zone)
  }

  isOpen (stop: number): boolean {
    return this.list[stop].state === OPEN
  }

  isClosed (stop: number): boolean {
    return this.list[stop].state === CLOSED
  }

  /** Start opening a door, unless it is moving already. */
  open (stop: number): void {
    const d = this.list[stop]
    this.start(d, d.hatch ? 'hatchOpen' : 'bayOpen')
  }

  close (stop: number): void {
    const d = this.list[stop]
    this.start(d, d.hatch ? 'hatchClose' : 'bayClose')
  }

  start (d: Door, seq: DoorSequenceName): void {
    if (d.state & 0x80) return
    d.state = 0x80
    d.seq = seq
    d.step = 0
    this.sound(2, 1)
    this.sound(2, 0)
  }

  // Each tick after movement: open doors close after 32 ticks; moving doors take their next picture
  tick (): void {
    for (const d of this.list) {
      if (d.state === OPEN) {
        if (!d.openFor) d.openFor = 32
        if (--d.openFor === 0) this.start(d, d.hatch ? 'hatchClose' : 'bayClose')
      } else d.openFor = 0
    }
    for (const d of this.list) {
      if (!(d.state & 0x80)) continue
      // (a moving door has a sequence)
      const seq = SEQUENCES[d.seq as DoorSequenceName]
      if (d.step === seq.pictures.length) {
        d.state = seq.end
        d.step = 0
        continue
      }
      d.picture = seq.pictures[d.step++]
      this.patch(d)
    }
  }

  // The door's picture into the map: a column of tiles, rows 128 apart
  patch (d: Door): void {
    this.pictures[d.picture].forEach((row, r) => {
      row.forEach((tile, c) => {
        const o = d.offset + r * 128 + c
        this.setTile(o % 128, Math.floor(o / 128), tile)
      })
    })
  }

  snapshot (): Copied<Doors, 'pictures' | 'zones' | 'setTile' | 'sound'> {
    return Snapshot.copy<Doors, 'pictures' | 'zones' | 'setTile' | 'sound'>(this, ['pictures', 'zones', 'setTile', 'sound'])
  }

  restore (s: DoorsSnapshot): void {
    Object.assign(this, Snapshot.clone(s))
  }
}
