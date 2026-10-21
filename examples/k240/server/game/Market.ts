// The ore market and the Imperial transporters. Each ore has a price, drawn anew on the first day of each year unless
// the Imperial treasury holds it for some years: one market for the belt, every corporation selling at its prices. A
// corporation's transporter comes through its warp gate every 150 to 340 days, over its colony with the most ore in
// store; the corporation loads ore into it for 50 days (and it brings the blueprints ordered from Sci-Tek), and when
// it goes it pays for its cargo at the day's prices.

import type { Catalogue } from '../../common/Catalogue.ts'
import type { Random } from '../../common/Random.ts'
import type { MessageFields } from '../../common/types.ts'
import type { Asteroid, ColonyAsteroid } from './Asteroid.ts'

/** An ore's market: its price, the price's base, step and range, and the years the treasury still holds it. */
export interface OreMarket {
  price: number
  base: number
  step: number
  range: number
  heldYears: number
}

/**
 * A corporation's Imperial transporter: the days to its coming, the asteroid it comes to (a slot), its days loading,
 * its cargo of each ore.
 */
export interface Transporter {
  countdown: number
  asteroid: number | null
  loading: number
  cargo: number[]
}

/** What a transporter's day does to the world. */
export interface TransporterHooks {
  tell (message: MessageFields): void
  arrives (slot: number): void
  leaves (slot: number | null): void
  pays (amount: number): void
}

/** The options of a {@link Market}. */
export interface MarketOptions {
  catalogue: Catalogue
  random: Random
}

/** A market as plain data. */
export interface MarketSave {
  ores: OreMarket[]
  /** A save from before the seats: the one corporation's transporter. */
  transporter?: Transporter | null
}

export class Market {
  declare catalogue: Catalogue
  declare random: Random
  declare ores: OreMarket[]

  /**
   * @param options
   * @param options.catalogue
   * @param options.random
   */
  constructor ({ catalogue, random }: MarketOptions) {
    this.catalogue = catalogue
    this.random = random
    this.ores = catalogue.ores.map((o) => ({ price: o.startPrice, base: o.priceBase, step: o.priceStep, range: o.priceRange, heldYears: 0 }))
  }

  /**
   * A corporation's transporter on its way: the days to its coming; the asteroid it comes to (named five days
   * before); its days loading; its cargo.
   */
  newTransporter (): Transporter {
    return { countdown: this.catalogue.rules.market.transporterFirstDays, asteroid: null, loading: 0, cargo: new Array(10).fill(0) }
  }

  get prices (): number[] {
    return this.ores.map((o) => o.price)
  }

  /** The first day of a year: every price not held drawn anew. */
  newYear (): void {
    for (const ore of this.ores) {
      ore.heldYears--
      if (ore.heldYears >= 0) continue
      ore.heldYears = 0
      ore.price = (ore.base + (this.random.next(ore.range) & 0xffff) * (ore.step & 0xffff)) >>> 0
    }
  }

  /**
   * A corporation's cargo sold (several seats only: the original has one seller): each ore's price falls a step for
   * every container sold, not below its base, until the year's new prices.
   */
  sold (cargo: number[]): void {
    this.ores.forEach((ore, i) => {
      const containers = Math.trunc(cargo[i] / this.catalogue.ores[i].transferStep)
      ore.price = Math.max(ore.base, ore.price - containers * ore.step)
    })
  }

  /** The treasury holds some prices (an event): three to six ores drawn, each held for two to five years. */
  holdPrices (): void {
    const n = this.random.next(4) + 2
    for (let i = 0; i <= n; i++) {
      const ore = this.ores[this.random.next(10)]
      ore.heldYears = this.random.next(4) + 2
    }
  }

  /**
   * A corporation's transporter's day (at the half day).
   * @param t Its transporter
   * @param colonies The corporation's colonies
   * @param hooks { tell(message), arrives(slot), leaves(slot), pays(amount) }
   */
  day (t: Transporter, colonies: ColonyAsteroid[], hooks: TransporterHooks): void {
    if (t.asteroid !== null && !colonies.some((a) => a.slot === t.asteroid)) {
      t.loading = 0
      t.asteroid = null
      this.reschedule(t)
    } else {
      let count = true
      if (t.countdown === 5) {
        let best: ColonyAsteroid | null = null
        let most = -1
        for (const a of colonies) {
          if (a.colony.stored > most) {
            most = a.colony.stored
            best = a
          }
        }
        t.asteroid = best ? best.slot : null
        if (best) hooks.tell({ text: 338, asteroid: best.name })
        else count = false
      }
      if (count) {
        t.countdown--
        if (t.countdown === 0 && t.asteroid !== null) {
          t.cargo = new Array(10).fill(0)
          t.loading = this.catalogue.rules.market.loadingDays
          hooks.arrives(t.asteroid)
          return
        }
        if (t.countdown < 0) this.reschedule(t)
      }
    }
    if (!t.loading) return
    t.loading--
    if (t.loading === 7) hooks.tell({ text: 339 })
    if (t.loading === 2) {
      hooks.leaves(t.asteroid)
      t.asteroid = null
    }
    if (t.loading === 0) {
      let pay = 0
      for (let i = 0; i < 10; i++) pay += this.ores[i].price * t.cargo[i]
      pay >>>= 0
      if (pay) hooks.pays(pay)
    }
  }

  reschedule (t: Transporter): void {
    const m = this.catalogue.rules.market.transporterIntervalDays
    t.countdown = this.random.next(m.random) * m.times + m.base
  }

  /** Whether a transporter waits over this asteroid to be loaded. */
  loadingAt (t: Transporter | null, asteroid: Asteroid): boolean {
    return !!t && !!t.loading && t.asteroid === asteroid.slot
  }

  save (): MarketSave {
    return { ores: this.ores }
  }

  load (saved: MarketSave): void {
    this.ores = saved.ores
  }
}
