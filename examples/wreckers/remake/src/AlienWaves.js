// The waves of spores (notes/aliens.md): a lull, then a wave from one side of the station, a spore launched one
// tick in sixteen until the wave's count runs out; spores in flight move until they reach the station, and one in
// three lands as a falling alien. Between waves, with no aliens left, the lull is cut short, the officers are
// promoted and a running self-destruct is called off. Its state is the wave clock and the spores; the aliens
// (src/Aliens.js) are its collaborator, for the random numbers, the entities and the messages.

import { Snapshot } from './Snapshot.js'

const FALLING = 0
const FREE = 0xff

export class AlienWaves {
  /** @param {Aliens} aliens */
  constructor (aliens) {
    this.aliens = aliens
    // The wave clock: between waves at the start, the first in 512 ticks
    this.side = -1
    this.lull = 0x200
    this.count = 0
    this.arrivals = 4
    this.wave = 0
    this.spores = []
    this.promoted = true
  }

  /** One tick: the wave launching and its spores flying, or the lull counting down. */
  tick () {
    const a = this.aliens
    if (this.side >= 0) {
      this.launch()
      this.flight()
      return
    }
    if (--this.lull === 0) {
      this.side = a.random.next() & 3
      const [lull, count] = a.data.waves[this.wave]
      if (this.wave < 15) this.wave++
      this.lull = lull
      this.count = count
      a.message(0x20, this.side)
      this.promoted = false
      this.flight()
      return
    }
    if (this.lull === 0x80) a.message(0x1f)
    if (this.flight()) return
    // Nothing in flight: with no aliens left the lull is cut short, and the self-destruct is called off
    if (a.alive.length) return
    if (this.lull >= 0x600) this.lull = 0x600
    // Plasmozombs still about: the self-destruct goes on (the original made them vulnerable only now, and said so)
    if ([11, 12, 13].some((id) => a.entities[id].state !== FREE)) return
    // The officer is promoted once a lull, and a running self-destruct is called off
    if (!this.promoted) {
      this.promoted = true
      a.game.emit('promote')
    }
    if (a.systems.destruct) {
      a.systems.destruct = null
      a.message(0x1b)
    }
  }

  // During a wave: one tick in 16 a spore is launched, until the wave's count runs out
  launch () {
    const a = this.aliens
    if (a.random.next() & 15) return
    if (--this.count === 0) {
      this.side = -1
      a.message(0x21)
      return
    }
    if ((this.count & 0xff) === 0) this.side ^= 1 << (a.random.next() & 1)
    if (this.spores.length >= 64) return
    const direction = a.random.next() & 7
    this.spores.push({ side: this.side, direction, x: a.random.next() & 0xff, y: 0 })
  }

  // Spores in flight move until they reach the station; one in three lands. Returns whether any are in flight.
  flight () {
    const any = this.spores.length > 0
    for (const s of this.spores.slice()) {
      // Held in the Battlepod's beam last tick (direction bit 3): it does not move this tick
      if (s.held) {
        s.held = false
        continue
      }
      const [dx, dy] = this.aliens.data.directions[s.direction]
      s.x = (s.x + dx) & 0xff
      s.y += dy
      if (s.y < 128) continue
      this.spores.splice(this.spores.indexOf(s), 1)
      if (--this.arrivals) continue
      this.arrivals = 3
      this.land(s.side)
    }
    return any
  }

  // A spore lands on its side: a free alien falls from one of the side's 32 landing places
  land (side) {
    const a = this.aliens
    const e = a.entities.find((x) => x && x.id >= 15 && x.state === FREE)
    if (!e) return
    const [x, y, z, ee, f] = a.data.landing[side][a.random.next() & 31]
    // Zone 0 until its first off-screen update works out the real one
    Object.assign(e, { state: FALLING, zone: 0, x, y, z, e: ee, f, record: null })
  }

  /** The wave clock and the spores as plain data. */
  snapshot () {
    return { side: this.side, lull: this.lull, count: this.count, arrivals: this.arrivals, wave: this.wave, spores: Snapshot.clone(this.spores), promoted: this.promoted }
  }

  restore (s) {
    Object.assign(this, { side: s.side, lull: s.lull, count: s.count, arrivals: s.arrivals, wave: s.wave, spores: Snapshot.clone(s.spores), promoted: s.promoted })
  }
}
