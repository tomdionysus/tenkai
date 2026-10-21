// The original's house loop (the Amiga program's at $297a8, called after the team, unit and structure loops; the
// economy part of OpenDUNE's GameLoop_House), run through the clock's game ticks: every game tick the credits of the
// house last worked on (the last structure's) are held to its storage (the player's to the larger of storage and
// the credits it started with, with a message); every 900 the house tick (the player's warnings, power and most hit
// points, the attack timers, a harvester for a house with none); every 10800 power maintenance, powerUsage / 32 + 1 credits. Starport deliveries,
// reinforcements and the missile countdown are the units' part, not in the remake.

import type { Airlift } from './Airlift.ts'
import type { Battle } from './Battle.ts'
import type { GameClock } from './GameClock.ts'
import type { House } from './House.ts'
import type { HousePower } from './HousePower.ts'

/** The options of a {@link HouseLoop}. */
export interface HouseLoopOptions {
  clock: GameClock
  power: HousePower
  campaign: number
  airlift?: Airlift | null
}

/** A house loop as saved: the game ticks of its next house tick and maintenance, and the player's credits without silos. */
export interface HouseLoopSnapshot {
  next: { house: number, maintenance: number }
  creditsNoSilo: number | null
}

export class HouseLoop {
  declare airlift: Airlift | null
  declare key: 'houseLoop'
  declare clock: GameClock
  declare power: HousePower
  declare campaign: number
  declare next: { house: number, maintenance: number }
  /** The credits the player may hold without silos (its starting credits, until storage passes them), null before the first tick */
  declare creditsNoSilo: number | null

  /**
   * @param options
   * @param options.clock
   * @param options.power
   * @param options.campaign The original's campaign number (0 for the first mission)
   * @param options.airlift Brings a house with no harvester one
   */
  constructor ({ clock, power, campaign, airlift = null }: HouseLoopOptions) {
    this.airlift = airlift
    this.key = 'houseLoop'
    this.clock = clock
    this.power = power
    this.campaign = campaign
    this.next = { house: 0, maintenance: 0 }
    /** The credits the player may hold without silos (its starting credits, until storage passes them) */
    this.creditsNoSilo = null
  }

  static get SPICE_LOST () { return 145 }
  static get STORAGE_LOW () { return 322 }
  static get CREDITS_LOW () { return 331 }

  tick (battle: Battle): void {
    if (this.creditsNoSilo === null) {
      const player = battle.houses.all().find((h) => !h.computerRules)
      this.creditsNoSilo = player ? player.credits : 0
    }
    for (const t of this.clock.ticks()) this.gameTick(battle, t)
  }

  gameTick (battle: Battle, t: number): void {
    let house = false
    let maintenance = false
    if (this.next.house <= t) {
      house = true
      this.next.house = t + 900
    }
    if (this.next.maintenance < t) {
      maintenance = true
      this.next.maintenance = t + 10800
    }
    this.cap(battle)
    for (const h of battle.houses.all()) {
      const say = (index: number) => this.say(battle, h, index)
      if (house) {
        if (!h.computerRules) {
          // Set by the first tick
          if (h.storage > (this.creditsNoSilo as number)) this.creditsNoSilo = 0
          if (this.creditsNoSilo === 0 && this.campaign > 1 && h.credits !== 0 && h.storage !== 0 && h.credits * 256 / h.storage > 200) say(HouseLoop.STORAGE_LOW)
          if (h.credits < 100 && this.creditsNoSilo !== 0) say(HouseLoop.CREDITS_LOW)
        }
        this.power.tick(battle, h, say)
        if (h.structuresBuilt === 0 && !h.computerRules) this.creditsNoSilo = 0
        for (const k of ['timerUnitAttack', 'timerSandwormAttack', 'timerStructureAttack'] as const) if (h[k]) h[k]--
        if (this.airlift) this.airlift.supply(battle, h)
      }
      if (maintenance) h.credits -= Math.min(h.credits, (h.powerUsed >> 5) + 1)
    }
  }

  /**
   * The original holds only the house it last worked on (the last structure's) to its storage, every game tick. Each
   * house's capacity (its storage; the player's, the larger of storage and its starting credits) is kept on it too,
   * for its harvesters and refineries to wait for room (the remake's: the original refines on and loses the spice).
   */
  cap (battle: Battle): void {
    for (const house of battle.houses.all()) house.capacity = house.computerRules ? house.storage : Math.max(house.storage, this.creditsNoSilo || 0)
    const all = battle.structures.all()
    const last = all.length ? all[all.length - 1] : null
    const h = last ? battle.houses.get(last.house) : null
    if (!h) return
    if (h.computerRules) {
      if (h.storage < h.credits) h.credits = h.storage
      return
    }
    // Set by the first tick
    const most = Math.max(h.storage, this.creditsNoSilo as number)
    if (h.credits > most) {
      h.credits = most
      this.say(battle, h, HouseLoop.SPICE_LOST)
    }
  }

  say (battle: Battle, h: House, index: number): void {
    const importance = index === HouseLoop.SPICE_LOST || index === 270 ? 1 : 0
    if (h.player) battle.emit({ name: 'message', data: { text: battle.strings[index] || '', importance }, to: { player: h.player } })
  }

  snapshot (): HouseLoopSnapshot {
    return { next: Object.assign({}, this.next), creditsNoSilo: this.creditsNoSilo }
  }

  restore (s: HouseLoopSnapshot): void {

    this.next = Object.assign({}, s.next)
    this.creditsNoSilo = s.creditsNoSilo
  }
}
