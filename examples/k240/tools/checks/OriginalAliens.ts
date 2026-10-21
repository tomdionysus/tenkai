// What a game of the original shows of the aliens, read from its memory (notes/belt.md, notes/rules.md,
// notes/aliens.md give the records): the date and money, the player's colonies and whether the aliens know the first,
// each alien colony (population, buildings standing and going up by type, missiles in store and queued to launch),
// the aliens' ships by code and how many are away from their colonies, and the decision counter. The same facts
// are answered by the remake's RemakeAliens, so monte-compare.ts can set them side by side.
import type { OriginalRun } from './OriginalRun.ts'

/** An alien colony: its population, its buildings by type, those standing and going up, its missiles. */
export interface AlienColonyFacts {
  slot: number
  population: number
  built: Record<number, number>
  standing: number
  going: number
  store: number
  queue: number
}

/** What a game shows of the aliens. */
export interface AlienFacts {
  money: number
  playerColonies: number
  known: boolean
  aliens: AlienColonyFacts[]
  ships: Record<number, number>
  away: number
}

export class OriginalAliens {
  declare run: OriginalRun

  /** @param run */
  constructor (run: OriginalRun) {
    this.run = run
  }

  static get ASTEROIDS (): number { return 0xc08f02 }
  static get BUILDINGS (): number { return 0xc08efa }
  static get COUNTS (): number { return 0xc08f16 }
  static get OBJECTS (): number { return 0xc08ef6 }
  static get DECISION_COUNTER (): number { return 0xc28cbc }
  static get HOME (): number { return 0xc36818 }

  async long (address: number): Promise<number> {
    return (await this.run.peek(address, 4)).readUInt32BE(0)
  }

  /** The decision counter alone (read every day). */
  async counter (): Promise<number> {
    return (await this.run.peek(OriginalAliens.DECISION_COUNTER, 2)).readUInt16BE(0)
  }

  /** Whether the player's first asteroid is still the player's colony (the game goes on). */
  async homeStands (): Promise<boolean> {
    const home = await this.long(OriginalAliens.HOME)
    const a = await this.run.peek(home + 0x19, 0x41)
    return !(a[0] & 0x80) && (a[0x59 - 0x19] & 3) === 3
  }

  async facts (): Promise<AlienFacts> {
    const asteroidsAt = await this.long(OriginalAliens.ASTEROIDS)
    const asteroids = await this.run.peek(asteroidsAt, 24 * 0x2ee)
    const counts = await this.run.peek(await this.long(OriginalAliens.COUNTS), 24 * 0x50)
    const buildingsAt = await this.long(OriginalAliens.BUILDINGS)
    const home = await this.long(OriginalAliens.HOME)
    const out: AlienFacts = { money: (await this.run.peek(0xc3681c, 4)).readInt32BE(0), playerColonies: 0, known: false, aliens: [], ships: {}, away: 0 }
    const alienSlots = new Set<number>()
    const at = (slot: number): Buffer => asteroids.subarray(slot * 0x2ee, (slot + 1) * 0x2ee)
    for (let slot = 0; slot < 24; slot++) {
      const a = at(slot)
      if (a[0x19] & 0x80) continue
      const flags = a[0x59]
      if ((flags & 3) === 3) {
        out.playerColonies++
        if (asteroidsAt + slot * 0x2ee === home) out.known = (a[0x5a] & 8) !== 0
      }
      if (!(flags & 0x40)) continue
      alienSlots.add(slot)
      const built: Record<number, number> = {}
      for (let t = 80; t < 120; t++) {
        const n = counts.readUInt16BE(slot * 0x50 + (t - 80) * 2)
        if (n) built[t] = n
      }
      const records = await this.run.peek(buildingsAt + slot * 0x578, 0x578)
      let going = 0
      let standing = 0
      for (let k = 0; k < 100; k++) {
        if (!records[k * 14]) continue
        if (records[k * 14 + 2] & 0x80) going++
        else standing++
      }
      let store = 0
      let queue = 0
      for (let i = 0; i < 11; i++) {
        store += a.readUInt16BE(0x64 + 2 * i)
        queue += a.readUInt16BE(0x7a + 2 * i)
      }
      out.aliens.push({ slot, population: a.readInt16BE(0x2ac), built, standing, going, store, queue })
    }
    // The aliens' ships (codes 60-75) in the object table, and those at their own colonies (in the colonies' lists)
    const objectsAt = await this.long(OriginalAliens.OBJECTS)
    const objects = await this.run.peek(objectsAt, 700 * 0x36)
    let total = 0
    for (let k = 0; k < 700; k++) {
      const code = objects[k * 0x36 + 8]
      if (code < 0x3c || code > 0x4b) continue
      out.ships[code] = (out.ships[code] || 0) + 1
      total++
    }
    let home2 = 0
    for (const slot of alienSlots) {
      for (const list of [0, 8, 0x10]) {
        let p = at(slot).readUInt32BE(list)
        for (let guard = 0; p && guard < 700; guard++) {
          const k = (p - objectsAt) / 0x36
          if (!Number.isInteger(k) || k < 0 || k >= 700) break
          const code = objects[k * 0x36 + 8]
          if (code >= 0x3c && code <= 0x4b) home2++
          p = objects.readUInt32BE(k * 0x36)
        }
      }
    }
    out.away = total - home2
    return out
  }
}
