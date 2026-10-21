// The three officers (notes/officers.md): Tweddell, Hambleton and Knight, each with his own stats, damage taken,
// rate of fire, colours and rank. In the original one is under control at a time; here each player has one, so up
// to three are awake at once. The others sleep in the cryo pods of Cryogenics (zone 6), where they recover while
// the room is clean and die if it is overrun. Standing still in an open pod for 16 ticks puts an officer to sleep,
// and the commander screen chooses who wakes. With all three dead the game is over.

import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { MapBox, OfficersData } from './types.ts'

const SURNAMES = [60, 61, 62]
const RANKS = 51

/** What the officers save of themselves. */
export type OfficersSnapshot = ReturnType<Officers['snapshot']>

export class Officers {
  declare data: OfficersData
  declare words: string[]
  declare pristine: number[][]
  declare saved: number[][]
  declare alive: boolean[]
  declare rank: number[]
  declare pods: number[]
  declare awake: boolean[]
  declare letters: boolean[]
  declare ticks: number

  /**
   * @param data The exported officers.json
   * @param words The words table of messages.json (names, ranks, number words)
   */
  constructor (data: OfficersData, words: string[]) {
    this.data = data
    this.words = words
    this.pristine = data.stats.map((s) => s.slice())
    // The saved stats of each officer while not under control
    this.saved = data.stats.map((s) => s.slice())
    this.alive = [true, true, true]
    this.rank = [0, 0, 0]
    // Who sleeps in each pod: 255 for an empty pod
    this.pods = [0, 1, 2]
    // Who is awake (under a player's control)
    this.awake = [false, false, false]
    // A promotion letter waiting at the next data terminal, by officer
    this.letters = [false, false, false]
    this.ticks = 0
  }

  /** The first officer awake, or null (the original's officer under control, while one player plays). */
  get current (): number | null {
    const k = this.awake.indexOf(true)
    return k < 0 ? null : k
  }

  set current (k: number | null) {
    this.awake = [0, 1, 2].map((i) => i === k)
  }

  get count (): number {
    return this.alive.filter(Boolean).length
  }

  /** "<rank> <surname>": word 63 of the original, which it rewrites for the officer under control. */
  title (k: number | null = this.current): string {
    if (k === null) return ''
    return this.words[RANKS + this.rank[k]] + this.words[SURNAMES[k]]
  }

  /** Whether pod p is open: empty, or holding an officer who is awake (falling asleep in it). */
  isOpen (p: number): boolean {
    return this.pods[p] === 255 || this.awake[this.pods[p]] === true
  }

  /** The pod of a pod rectangle, from its far Y edge (348, 364, else) as the cryogenic pods' rule does. */
  podOf (collider: MapBox): number {
    const y1 = collider.y1 - 1
    return y1 === 348 ? 0 : y1 === 364 ? 1 : 2
  }

  /**
   * Every 64 ticks: with Cryogenics clean (8 aliens or fewer) the sleepers recover a point of each stat
   * up to their starting values; overrun, each sleeper loses 4 health, and at 0 dies in his pod. Returns the
   * officers who died.
   */
  tick (cryoCount: number): number[] {
    if (++this.ticks & 63) return []
    const died: number[] = []
    for (let k = 0; k < 3; k++) {
      if (!this.alive[k]) continue
      if (cryoCount <= 16) {
        for (let i = 0; i < 3; i++) this.saved[k][i] = Math.min(this.pristine[k][i], this.saved[k][i] + 1)
      } else if (!this.awake[k]) {
        this.saved[k][0] -= 4
        if (this.saved[k][0] < 0) {
          this.saved[k][0] = 0
          this.alive[k] = false
          died.push(k)
        }
      }
    }
    return died
  }

  /**
   * Promote the officers awake: each a rank up to 7 (AIR MARSHAL), and a letter waiting at his next data
   * terminal. Returns the officers promoted.
   */
  promote (): number[] {
    const promoted: number[] = []
    for (let k = 0; k < 3; k++) {
      if (!this.awake[k] || this.rank[k] >= 7) continue
      this.rank[k]++
      this.letters[k] = true
      promoted.push(k)
    }
    return promoted
  }

  // (the getters are named only so the snapshot's type leaves them out: they are not own fields)
  snapshot (): Copied<Officers, 'data' | 'words' | 'pristine' | 'current' | 'count'> {
    return Snapshot.copy<Officers, 'data' | 'words' | 'pristine' | 'current' | 'count'>(this, ['data', 'words', 'pristine', 'current', 'count'])
  }

  restore (s: OfficersSnapshot): void {
    Object.assign(this, Snapshot.clone(s))
  }
}
