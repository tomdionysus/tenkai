// The station's systems as the aliens wear them down (notes/aliens.md): the aliens counted per zone (2 each), the
// four system levels (generator, atmosphere, gravity, factory) that fall while too many aliens crowd their zones
// and recover otherwise, and the self-destruct, started by the first alien inside, on its hour's clock. Its state is
// the counts, the levels and the self-destruct; the aliens (src/Aliens.ts) are its collaborator, for the entities
// and the messages.

import { Snapshot } from './Snapshot.ts'
import type { Aliens } from './Aliens.ts'

const WANDERING = 2
const FREE = 0xff
// The systems: the zone each stands in and the first of its messages
const SYSTEMS = [{ zone: 26, message: 0x08 }, { zone: 4, message: 0x0e }, { zone: 9, message: 0x14 }, { zone: 21, message: 0x30 }]
const FULL = 208

/** The self-destruct: the seconds left, and the part of a second run. */
export interface Destruct {
  seconds: number
  clock: number
}

/** The counts, the levels and the self-destruct as plain data. */
export interface StationSystemsSnapshot {
  counts: number[]
  levels: number[]
  destruct: Destruct | null
}

export class StationSystems {
  declare aliens: Aliens
  declare counts: number[]
  declare levels: number[]
  declare destruct: Destruct | null

  /** @param aliens */
  constructor (aliens: Aliens) {
    this.aliens = aliens
    // Alien counts per zone, 2 an alien; the four system levels; the self-destruct
    this.counts = new Array(34).fill(0)
    this.levels = SYSTEMS.map(() => FULL)
    this.destruct = null
  }

  /** Count the aliens inside, 2 each, per zone; the first one inside starts the self-destruct. */
  count (): void {
    this.counts.fill(0)
    for (const e of this.aliens.entities) {
      if (!e || e.state === FREE || e.state < WANDERING) continue
      if (e.zone >= 0 && e.zone < 34) this.counts[e.zone] += 2
    }
    if (!this.destruct && this.counts.some((c) => c)) {
      this.destruct = { seconds: 60 * 60, clock: 0 }
      this.aliens.message(0x1a)
      this.aliens.message(0x3a, 60)
    }
  }

  /** Every 8 ticks: a system with 7 or more aliens in its zone loses a level, one with 4 or fewer gains one. */
  wear (): void {
    SYSTEMS.forEach((s, i) => {
      const c = this.counts[s.zone]
      const was = this.levels[i]
      if (c > 12) this.levels[i] = Math.max(1, was - 1)
      else if (c <= 8) this.levels[i] = Math.min(FULL, was + 1)
      const now = this.levels[i]
      if (now === was) return
      const k = [160, 96, 24].indexOf(now)
      if (k >= 0) this.aliens.message(s.message + (now < was ? k : 3 + k))
    })
  }

  /**
   * The self-destruct clock, in real seconds (the original counts frames, not ticks). Returns true when it has
   * run out: the station is sterilised and the game lost.
   */
  clock (dt: number): boolean {
    const d = this.destruct
    if (!d) return false
    d.clock += dt
    while (d.clock >= 1) {
      d.clock -= 1
      d.seconds--
      const minutes = Math.floor(d.seconds / 60)
      if (d.seconds % 60 === 0 && (minutes % 10 === 0 || minutes < 10) && minutes > 0) this.aliens.message(0x3a, minutes)
      if (d.seconds < 0) return true
    }
    return false
  }

  /** The counts, the levels and the self-destruct as plain data. */
  snapshot (): StationSystemsSnapshot {
    return { counts: this.counts.slice(), levels: this.levels.slice(), destruct: Snapshot.clone(this.destruct) }
  }

  restore (s: StationSystemsSnapshot): void {
    this.counts = s.counts.slice()
    this.levels = s.levels.slice()
    this.destruct = Snapshot.clone(s.destruct)
  }
}
