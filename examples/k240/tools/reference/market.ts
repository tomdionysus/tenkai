// The ore market and the Imperial Transporter, literally (playk240 F_c1e4c4 the yearly prices, F_c1e4f6 the fixed
// prices event, F_c1e53c the transporter's schedule and payment). notes/rules.md, "Ores and the market".
//
// market: [{ price, base, step, range, fixedYears }] by ore (0-9), as rules.json's ores give them.
// transporter: { countdown (days to arrival), loading (days left at the asteroid, 0 = gone), asteroid, cargo[10] }

import { OriginalRandom } from './random.ts'
import type { ReferenceEvent } from './colonyDay.ts'

/** An ore's market record. */
export interface MarketOre {
  price: number
  base: number
  step: number
  range: number
  fixedYears: number
}

/** A colony as the transporter sees it: the ore it holds. */
export interface TransporterColony {
  stored: number
  destroyed?: boolean
}

/** The Imperial Transporter. */
export interface ReferenceTransporter {
  countdown: number
  loading: number
  asteroid: TransporterColony | null
  cargo: number[]
}

/** The world the market sees. */
export interface MarketWorld {
  money: number
  events: ReferenceEvent[]
}

export class MarketReference {
  declare world: MarketWorld
  declare random: OriginalRandom

  constructor (world: MarketWorld, random = new OriginalRandom()) {
    this.world = world
    this.random = random
  }

  // Day 1 of every year (not the game's first day): each price not held is drawn anew.
  newYear (market: MarketOre[]): void {
    for (const ore of market) {
      ore.fixedYears--
      if (ore.fixedYears >= 0) continue
      ore.fixedYears = 0
      const roll = this.random.next(ore.range)
      ore.price = (ore.base + ((roll & 0xffff) * (ore.step & 0xffff))) >>> 0
    }
  }

  // Random event 19: 3-6 draws of an ore (repeats allowed), each held for random(4) + 2 year changes.
  fixPrices (market: MarketOre[]): void {
    const n = this.random.next(4) + 2
    for (let i = 0; i <= n; i++) {
      const ore = market[this.random.next(10)]
      ore.fixedYears = this.random.next(4) + 2
    }
    this.world.events.push({ what: 'message', text: 335 })
  }

  // Once a day (at the half-day point). colonies: the player's colonies with `stored` (total ore held).
  transporterDay (transporter: ReferenceTransporter, colonies: TransporterColony[], market: MarketOre[]): void {
    const wd = this.world
    if (transporter.asteroid && transporter.asteroid.destroyed) {
      transporter.loading = 0
      transporter.asteroid = null
      this.reschedule(transporter)
    } else {
      let count = true
      if (transporter.countdown === 5) {
        let best: TransporterColony | null = null
        let most = -1
        for (const c of colonies) if (c.stored > most) { most = c.stored; best = c }
        transporter.asteroid = best
        if (best) wd.events.push({ what: 'message', text: 338, asteroid: best })
        else count = false // no colony: the countdown waits at 5
      }
      if (count) {
        transporter.countdown--
        if (transporter.countdown === 0 && transporter.asteroid) {
          transporter.cargo = new Array(10).fill(0)
          transporter.loading = 50
          wd.events.push({ what: 'transporterArrives', asteroid: transporter.asteroid, deliversBlueprints: true })
          return
        }
        if (transporter.countdown < 0) this.reschedule(transporter)
      }
    }
    if (!transporter.loading) return
    transporter.loading--
    if (transporter.loading === 7) wd.events.push({ what: 'message', text: 339 })
    if (transporter.loading === 2) {
      wd.events.push({ what: 'transporterLeaves' })
      transporter.asteroid = null
    }
    if (transporter.loading === 0) {
      let pay = 0
      for (let i = 0; i < 10; i++) {
        const n = transporter.cargo[i] & 0xffff
        const p = market[i].price >>> 0
        pay += (p & 0xffff) * n + (((p >>> 16) * n) << 16)
      }
      pay >>>= 0
      if (pay) { wd.money += pay; wd.events.push({ what: 'message', text: 341, amount: pay }) }
    }
  }

  reschedule (transporter: ReferenceTransporter): void {
    transporter.countdown = this.random.next(20) * 10 + 150
  }
}
