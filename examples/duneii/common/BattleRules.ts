// Whether the battle is over and how, for each player's house, as the original decides it (OpenDUNE's
// GameLoop_LevelEnd, GameLoop_IsLevelFinished and GameLoop_IsLevelWon): every 300 game ticks, and only once 7200 have
// passed since the battle began, the scenario's WinFlags say whether it is finished (1: the enemy has no structures
// left, 2: the player has none, 4: the player's credits have reached the quota, 8: time is up); if so its LoseFlags
// say whether the player won (1: the enemy has no structures, 2: the player still has some, both when both are set;
// else 4: the credits reached the quota; else 8: time is not up). Slabs, walls and turrets are not counted.

import type { Battle } from './Battle.ts'
import type { GameClock } from './GameClock.ts'
import type { House } from './House.ts'

/** The options of a {@link BattleRules}. */
export interface BattleRulesOptions {
  clock: GameClock
  winFlags: number
  loseFlags: number
  timeOut?: number
}

/** The rules as saved: the game tick of the next check, and each house's outcome. */
export interface BattleRulesSnapshot {
  next: number
  outcome: Record<string, 'won' | 'lost'>
}

export class BattleRules {
  declare key: 'rules'
  declare clock: GameClock
  declare winFlags: number
  declare loseFlags: number
  declare timeOut: number
  declare next: number
  /** Per house number: 'won' or 'lost' once decided */
  declare outcome: Record<string, 'won' | 'lost'>

  /**
   * @param options
   * @param options.clock The original's game timer
   * @param options.winFlags
   * @param options.loseFlags
   * @param options.timeOut Game ticks until time is up (0: none)
   */
  constructor ({ clock, winFlags, loseFlags, timeOut = 0 }: BattleRulesOptions) {
    this.key = 'rules'
    this.clock = clock
    this.winFlags = winFlags
    this.loseFlags = loseFlags
    this.timeOut = timeOut
    this.next = 0
    /** Per house number: 'won' or 'lost' once decided */
    this.outcome = {}
  }

  static get EVERY () { return 300 }
  static get AT_LEAST () { return 7200 }
  // Structures that do not count: the slabs, the wall and the turrets
  static get UNCOUNTED (): number[] { return [0, 1, 14, 15, 16] }

  tick (battle: Battle): void {
    const now = this.clock.timer
    if (this.next > now) return
    this.next = now + BattleRules.EVERY
    if (now < BattleRules.AT_LEAST) return
    for (const house of battle.houses.all()) {
      if (house.computerRules || this.outcome[house.number]) continue
      if (!this.finished(battle, house, now)) continue
      const result: 'won' | 'lost' = this.won(battle, house, now) ? 'won' : 'lost'
      this.outcome[house.number] = result
      battle.emit({ name: result, data: { house: house.number }, to: house.player ? { player: house.player } : undefined })
    }
  }

  /** The player's and the enemy's structures that count. */
  count (battle: Battle, house: House): { own: number, enemy: number } {
    let own = 0
    let enemy = 0
    for (const s of battle.structures.all()) {
      if (BattleRules.UNCOUNTED.includes(s.type)) continue
      if (s.house === house.number) own++
      else enemy++
    }
    return { own, enemy }
  }

  finished (battle: Battle, house: House, now: number): boolean {
    const f = this.winFlags
    const { own, enemy } = this.count(battle, house)
    if ((f & 1) && enemy === 0) return true
    if ((f & 2) && own === 0) return true
    if ((f & 4) && house.credits >= house.quota) return true
    if ((f & 8) && this.timeOut > 0 && now >= this.timeOut) return true
    return false
  }

  won (battle: Battle, house: House, now: number): boolean {
    const f = this.loseFlags
    let win = false
    if (f & 3) {
      const { own, enemy } = this.count(battle, house)
      win = true
      if (f & 1) win = win && enemy === 0
      if (f & 2) win = win && own !== 0
    }
    if (!win && (f & 4)) win = house.credits >= house.quota
    if (!win && (f & 8)) win = now < this.timeOut
    return win
  }

  snapshot (): BattleRulesSnapshot {
    return { next: this.next, outcome: Object.assign({}, this.outcome) }
  }

  restore (s: BattleRulesSnapshot): void {

    this.next = s.next || 0
    this.outcome = Object.assign({}, s.outcome)
  }
}
