// The twelve doors of the Battlepod bays (stops 0-3) and the airlocks to the outside (4-11): notes/lifts.md
// section 2, the original's door table. A door is a column of three map tiles showing one of eight pictures; it opens
// or closes over eight pictures, one a tick (and a ninth tick to finish), and an open door closes by itself
// after 32 ticks.

import { Snapshot } from './Snapshot.js'

const SEQUENCES = {
  bayOpen: { pictures: [0, 0, 1, 1, 2, 2, 3, 3], end: 1 },
  bayClose: { pictures: [3, 3, 2, 2, 1, 1, 0, 0], end: 0 },
  hatchOpen: { pictures: [4, 4, 5, 5, 6, 6, 7, 7], end: 1 },
  hatchClose: { pictures: [7, 7, 6, 6, 5, 5, 4, 4], end: 0 }
}
const CLOSED = 0
const OPEN = 1

export class Doors {
  /**
   * @param {object} data outside.json: doors (offset, hatch), doorZones, pictures
   * @param {function} setTile (col, row, tile): patch the map
   * @param {function} sound (id, channel)
   */
  constructor (data, setTile, sound = () => {}) {
    this.pictures = data.pictures
    this.zones = data.doorZones
    this.setTile = setTile
    this.sound = sound
    this.list = data.doors.map((d) => ({ stop: d.stop, offset: d.offset, hatch: d.hatch, state: CLOSED, step: 0, seq: null, picture: d.hatch ? 4 : 0, openFor: 0 }))
    // Stop 1 starts closing (its record in the program begins mid-sequence)
    this.start(this.list[1], 'bayClose')
    for (const d of this.list) this.patch(d)
  }

  /** The door stop of a zone (the original's list of door zones), or -1. */
  stopOfZone (zone) {
    return this.zones.indexOf(zone)
  }

  isOpen (stop) {
    return this.list[stop].state === OPEN
  }

  isClosed (stop) {
    return this.list[stop].state === CLOSED
  }

  /** Start opening a door, unless it is moving already. */
  open (stop) {
    const d = this.list[stop]
    this.start(d, d.hatch ? 'hatchOpen' : 'bayOpen')
  }

  close (stop) {
    const d = this.list[stop]
    this.start(d, d.hatch ? 'hatchClose' : 'bayClose')
  }

  start (d, seq) {
    if (d.state & 0x80) return
    d.state = 0x80
    d.seq = seq
    d.step = 0
    this.sound(2, 1)
    this.sound(2, 0)
  }

  // Each tick after movement: open doors close after 32 ticks; moving doors take their next picture
  tick () {
    for (const d of this.list) {
      if (d.state === OPEN) {
        if (!d.openFor) d.openFor = 32
        if (--d.openFor === 0) this.start(d, d.hatch ? 'hatchClose' : 'bayClose')
      } else d.openFor = 0
    }
    for (const d of this.list) {
      if (!(d.state & 0x80)) continue
      const seq = SEQUENCES[d.seq]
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
  patch (d) {
    this.pictures[d.picture].forEach((row, r) => {
      row.forEach((tile, c) => {
        const o = d.offset + r * 128 + c
        this.setTile(o % 128, Math.floor(o / 128), tile)
      })
    })
  }

  snapshot () {
    return Snapshot.copy(this, ['pictures', 'zones', 'setTile', 'sound'])
  }

  restore (s) {
    Object.assign(this, Snapshot.clone(s))
  }
}
