// The droid factory (notes/droids.md section 2): ten command ports, one per droid slot. A vacant port can
// commission any of the eight models (FIGHTER 4-6 need rank); the droid is built while the factory system is
// above 96, a step every 8 ticks, appears in its bay 16 steps before the end and reports for duty.
// The desk screen (game mode 4) is the original's, captured bare (tools/factoryscreen.py), with its texts,
// pictures and progress bar drawn over it as the original draws them.

import type { DroidsData, Emit } from './types.ts'

/** A droid build under way: its model, its counter and the count it is done at. */
export interface DroidBuild {
  type: number
  counter: number
  target: number
}

/** A droid as the factory sees it (its slot's record, src/Droids.ts). */
export interface FactoryDroid {
  id: number
  model: number | null
  building?: DroidBuild | null
  stats: number[]
  cause: number
  state: number
  zone: number
  e: number
  f: number
  x: number
  y: number
  z: number
  record: unknown
}

/** The droids as the factory uses them. */
export interface FactoryDroids<D extends FactoryDroid = FactoryDroid> {
  list: D[]
  droid (id: number): D | null | undefined
  setState (d: D, state: number): void
  restart (record: NonNullable<D['record']>, anim: number): void
}

/** What the factory asks of the station. */
export interface FactoryGame {
  /** The factory system's level. */
  level (): number
  emit: Emit
}

/** The factory's state as plain data. */
export interface FactorySnapshot {
  ticks: number
}

export class Factory<D extends FactoryDroid = FactoryDroid> {
  declare build: number[]
  declare droids: FactoryDroids<D>
  declare game: FactoryGame
  declare ticks: number

  /**
   * @param data droids.json (build times)
   * @param droids
   * @param game { level() (the factory system), emit(name, data) }
   */
  constructor (data: DroidsData, droids: FactoryDroids<D>, game: FactoryGame) {
    this.build = data.build
    this.droids = droids
    this.game = game
    this.ticks = 0
  }

  /** Which models (1-8) an officer of `rank` may commission: FIGHTER 4-6 need ranks 2-4. Index 0 unused. */
  models (rank: number): boolean[] {
    const types: (number | false)[] = [false, 1, 2, 3, 4, 5, 6, 7, 8]
    return types.map((type) => type !== false && !(type >= 4 && type <= 6 && rank < type - 2))
  }

  /** Whether model `type` can be commissioned at a port by an officer of `rank`: the port vacant, the rank enough. */
  canCommission (port: number, type: number, rank: number): boolean {
    const d = this.droids.droid(port)
    if (!d || d.model !== null || d.building) return false
    return this.models(rank)[type] === true
  }

  /** Commission model `type` at a vacant port for an officer of `rank`. Returns false if refused. */
  commission (port: number, type: number, rank: number): boolean {
    if (!this.canCommission(port, type, rank)) return false
    const d = this.droids.droid(port) as D
    d.building = { type, counter: 7, target: this.build[type] }
    d.stats = [255, 255, 255]
    d.cause = 4
    return true
  }

  /** Every tick: with the factory above 96, each build steps every 8 ticks. */
  tick (): void {
    if ((++this.ticks & 7) || this.game.level() <= 0x60) return
    for (const d of this.droids.list) {
      const b = d.building
      if (!b) continue
      b.counter++
      if (b.counter === b.target - 16) {
        // In its bay at X 1002 on the lower deck, five bays along Y shared by two ports each
        const k = (10 - d.id) % 5
        Object.assign(d, { model: b.type, state: 7, zone: 21, e: 21, f: 21, x: 1002, y: 794 - 16 * k, z: 0 })
      } else if (b.counter === b.target) {
        d.building = null
        this.droids.setState(d, 0)
        // On screen it walks out of the bay (-X)
        if (d.record) this.droids.restart(d.record, 3)
        this.game.emit('message', { id: 3, param: d.id })
      }
    }
  }

  snapshot (): FactorySnapshot {
    return { ticks: this.ticks }
  }

  restore (s: FactorySnapshot): void {
    this.ticks = s.ticks
  }
}
