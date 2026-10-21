// One house in the battle: its credits and storage, its spice quota, who plays it (a player: a person, or the
// computer as just another player), the team it is on, its unit limit, and its power. Structures and units belong
// to a house by its number. The house is what may be built and fielded. The game does not know who plays it: only
// whether it is played under the original's computer rules (`computerRules`: the build-anything, capped-speed,
// varied-credit, slow-repair handicaps the original gives its computer), which the single player's campaign sets for
// the houses its computer plays and a game of several players may set for any seat.

import type { HouseSnapshot } from './types.ts'

/** The options of a {@link House}. */
export interface HouseOptions {
  number: number
  name: string
  credits?: number
  quota?: number
  brain?: string
  maxUnits?: number
  computerRules?: boolean
  team?: number
}

export class House {
  declare number: number
  declare name: string
  declare credits: number
  declare quota: number
  declare brain: string
  declare computerRules: boolean
  declare team: number
  declare maxUnits: number
  /** Credits the house's silos and refineries hold at most (set from its structures). */
  declare storage: number
  /** The credits it may hold (HouseLoop's: storage, or the player's starting credits if more), or undefined before the first tick */
  declare capacity: number | undefined
  /** House ticks before Wormsign! may be said again (OpenDUNE's timerSandwormAttack) */
  declare timerSandwormAttack: number
  /** House ticks before an enemy's approach, or an attack on its base, is told again */
  declare timerUnitAttack: number
  declare timerStructureAttack: number
  /** Whether its computer has woken (OpenDUNE's isAIActive): it has seen an enemy, or been seen */
  declare aiActive: boolean
  /** Harvesters owed it, that a carryall could not bring yet (OpenDUNE's harvestersIncoming) */
  declare harvestersIncoming: number
  /** Power made and used (set from its structures). */
  declare powerMade: number
  declare powerUsed: number
  /** Credits earned from spice so far (the quota counts these) */
  declare harvested: number
  /** The player playing it, or 0. */
  declare player: number
  /** A bit per structure type it has standing (the original's structuresBuilt) */
  declare structuresBuilt: number
  /** Whether its radar is on (the original's radarActivated): an outpost and power enough */
  declare radar: boolean
  /** The hints (MESSAGE.ENG) its player has seen, each shown once */
  declare hintsShown: number[]

  /**
   * @param options
   * @param options.number The house's number (the original's: see houses.json)
   * @param options.name
   * @param options.credits
   * @param options.quota Credits that win the scenario, when it is won by spice
   * @param options.brain Who the scenario has play it: 'human' or 'cpu'
   * @param options.maxUnits
   * @param options.computerRules Whether it is played under the original's computer rules
   * @param options.team Houses on one team are allies
   */
  constructor ({ number, name, credits = 0, quota = 0, brain = 'cpu', maxUnits = 0, computerRules = brain !== 'human', team = 0 }: HouseOptions) {
    this.number = number
    this.name = name
    this.credits = credits
    this.quota = quota
    this.brain = brain
    this.computerRules = computerRules
    this.team = team
    this.maxUnits = maxUnits
    /** Credits the house's silos and refineries hold at most (set from its structures). */
    this.storage = 0
    /** The credits it may hold (HouseLoop's: storage, or the player's starting credits if more), or undefined before the first tick */
    this.capacity = undefined
    /** House ticks before Wormsign! may be said again (OpenDUNE's timerSandwormAttack) */
    this.timerSandwormAttack = 0
    /** House ticks before an enemy's approach, or an attack on its base, is told again */
    this.timerUnitAttack = 0
    this.timerStructureAttack = 0
    /** Whether its computer has woken (OpenDUNE's isAIActive): it has seen an enemy, or been seen */
    this.aiActive = false
    /** Harvesters owed it, that a carryall could not bring yet (OpenDUNE's harvestersIncoming) */
    this.harvestersIncoming = 0
    /** Power made and used (set from its structures). */
    this.powerMade = 0
    this.powerUsed = 0
    /** Credits earned from spice so far (the quota counts these) */
    this.harvested = 0
    /** The player playing it, or 0. */
    this.player = 0
    /** A bit per structure type it has standing (the original's structuresBuilt) */
    this.structuresBuilt = 0
    /** Whether its radar is on (the original's radarActivated): an outpost and power enough */
    this.radar = false
    /** The hints (MESSAGE.ENG) its player has seen, each shown once */
    this.hintsShown = []
  }

  snapshot () {
    return { number: this.number, name: this.name, credits: this.credits, quota: this.quota, brain: this.brain, maxUnits: this.maxUnits, storage: this.storage, capacity: this.capacity, timerSandwormAttack: this.timerSandwormAttack, timerUnitAttack: this.timerUnitAttack, timerStructureAttack: this.timerStructureAttack, harvestersIncoming: this.harvestersIncoming, aiActive: this.aiActive, powerMade: this.powerMade, powerUsed: this.powerUsed, harvested: this.harvested, player: this.player, structuresBuilt: this.structuresBuilt, radar: this.radar, computerRules: this.computerRules, team: this.team, hintsShown: this.hintsShown.slice() }
  }

  restore (s: HouseSnapshot): void {
    Object.assign(this, s)
    this.hintsShown = (s.hintsShown || []).slice()
  }
}
