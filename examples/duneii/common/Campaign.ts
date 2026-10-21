// One house's way through the game, as the original's single player goes (OpenDUNE's GameLoop_LevelEnd and
// GUI_StrategicMap_Show): the house chosen on the herald's screen, the Bene Gesserit's introduction of it (join or
// not), then for each mission the Mentat's briefing, the battle, and the Mentat's word on how it went. Won: on to the
// map of Dune for the next mission (the houses' progress shown, then a region chosen); lost: the map again for the
// same mission (the first mission simply again). Each region chosen is marked done and not offered again until all
// of a mission's are; the region chosen and its place in the mission's list give the scenario. The players in it are
// its members: one in the original's single player, several when they play one house together (allied play);
// campaigns of different houses meet in a shared battle for PvP. Plain state; DuneGame turns its battles into Battles.

import type { CampaignOrder, CampaignSnapshot, Order, IniFile, Scenario } from './types.ts'

/** A region the map offers: its number, its arrow, and where. */
export interface RegionOffer {
  region: number
  arrow: number
  x: number
  y: number
}

/** The map of Dune as shown: whether it follows a win, and the regions offered (null where one is done). */
export interface CampaignMap {
  won: boolean
  offered: (RegionOffer | null)[]
}

/** The options of a {@link Campaign}. */
export interface CampaignOptions {
  id: number
  scenario: (name: string) => Scenario | null
  regions?: (letter: string) => IniFile | null
}

export class Campaign {
  declare id: number
  declare scenarioOf: (name: string) => Scenario | null
  declare regionsOf: (letter: string) => IniFile | null
  /** Its players' numbers */
  declare members: number[]
  declare phase: string
  /** The house offered on the introduction, then the house chosen */
  declare offered: number | null
  declare house: number | null
  /** The mission (1-9) and its scenario's name (SCENA001...) */
  declare mission: number
  declare scenario: string | null
  /** Battles begun, so clients know a new one from the last */
  declare battles: number
  /** 'won' or 'lost' once the battle is decided */
  declare outcome: string | null
  /** The regions done, a bit each (the original's g_strategicRegionBits) */
  declare regionsDone: number
  /** On the map: whether it follows a win (the houses' progress is shown), and the regions offered */
  declare map: CampaignMap | null

  /**
   * @param options
   * @param options.id
   * @param options.scenario `(name) => scenario JSON or null`, for the briefing's pictures
   * @param options.regions `(letter) => REGION?.INI as JSON`, the map's regions for a house
   */
  constructor ({ id, scenario, regions = () => null }: CampaignOptions) {
    this.id = id
    this.scenarioOf = scenario
    this.regionsOf = regions
    /** Its players' numbers */
    this.members = []
    this.phase = Campaign.HOUSE
    /** The house offered on the introduction, then the house chosen */
    this.offered = null
    this.house = null
    /** The mission (1-9) and its scenario's name (SCENA001...) */
    this.mission = 0
    this.scenario = null
    /** Battles begun, so clients know a new one from the last */
    this.battles = 0
    /** 'won' or 'lost' once the battle is decided */
    this.outcome = null
    /** The regions done, a bit each (the original's g_strategicRegionBits) */
    this.regionsDone = 0
    /** On the map: whether it follows a win (the houses' progress is shown), and the regions offered */
    this.map = null
  }

  // Phases
  static get HOUSE () { return 'house' }
  static get INTRO () { return 'intro' }
  static get BRIEFING () { return 'briefing' }
  static get BATTLE () { return 'battle' }
  static get WON () { return 'won' }
  static get LOST () { return 'lost' }
  static get MAP () { return 'map' }

  // The houses a player may choose, and the letter of each house's files
  static get CHOICES (): number[] { return [1, 2, 0] }
  static get LETTERS (): Record<number, string> { return { 0: 'H', 1: 'A', 2: 'O' } }
  static get ORDERS (): string[] { return ['house', 'answer', 'proceed', 'region', 'restart', 'pickhouse'] }
  // The orders that end the game for everyone in it: a game of one person only
  static get ALONE (): string[] { return ['restart', 'pickhouse'] }

  /** Whether an order is one of the campaign's. */
  static isOrder (order: Order): order is CampaignOrder {
    return Campaign.ORDERS.includes(order.order)
  }
  static get LAST () { return 9 }

  /**
   * The scenario of a house's mission (OpenDUNE's GUI_StrategicMap_ScenarioSelection): mission 1 its one; later
   * ones by the place in the mission's list of the region chosen, three a mission (one less from the eighth).
   */
  static scenarioName (house: number | null, mission: number, choice = 0): string {
    const campaign = mission - 1
    let n = 1
    if (campaign > 0) {
      n = choice + (campaign - 1) * 3 + 2
      if (campaign > 7) n--
      if (campaign > 8) n--
    }
    return 'SCEN' + Campaign.LETTERS[house as number] + String(n).padStart(3, '0')
  }

  /** The mission a house's scenario is played in (the inverse of scenarioName), or 0 when none is. */
  static missionOf (name: string): number {
    for (let mission = 1; mission <= Campaign.LAST; mission++) {
      for (let choice = 0; choice < 3; choice++) {
        for (const house of Campaign.CHOICES) if (Campaign.scenarioName(house, mission, choice) === name) return mission
      }
    }
    return 0
  }

  /** The regions a mission offers (REGION?.INI's GROUPn REGk: region, arrow, x, y), in their order. */
  offers (mission: number): RegionOffer[] {
    const ini = this.regionsOf(Campaign.LETTERS[this.house as number])
    const group = ini && ini['GROUP' + (mission - 1)]
    const out: RegionOffer[] = []
    for (let k = 1; group && group['REG' + k]; k++) {
      const [region, arrow, x, y] = group['REG' + k].split(',').map((v) => Number(v.trim()))
      out.push({ region, arrow, x, y })
    }
    return out
  }

  /**
   * A member's order: the house chosen (the introduction follows), the answer to it, Proceed on a Mentat's screen
   * (or after the battle's last message), a region of the map; the Options window's Restart scenario (the battle
   * begun again from its scenario, as the original's, with no briefing) and Pick another house (back to the house
   * choice, the campaign begun again). Returns 'battle' when a battle is to begin.
   */
  apply (order: CampaignOrder): 'battle' | null {
    switch (order.order) {
      case 'house':
        if (this.phase === Campaign.HOUSE && Campaign.CHOICES.includes(order.house)) {
          this.offered = order.house
          this.phase = Campaign.INTRO
        }
        break
      case 'answer':
        if (this.phase !== Campaign.INTRO) break
        if (order.yes) {
          this.house = this.offered
          this.brief(1, Campaign.scenarioName(this.house, 1))
        } else {
          this.offered = null
          this.phase = Campaign.HOUSE
        }
        break
      case 'proceed':
        return this.proceed()
      case 'region':
        this.choose(order.region)
        break
      case 'restart':
        if (this.phase !== Campaign.BATTLE) break
        this.outcome = null
        this.battles++
        return 'battle'
      case 'pickhouse':
        if (this.phase !== Campaign.BATTLE) break
        this.phase = Campaign.HOUSE
        this.offered = null
        this.house = null
        this.mission = 0
        this.scenario = null
        this.outcome = null
        this.regionsDone = 0
        this.map = null
        break
      default:
    }
    return null
  }

  proceed (): 'battle' | null {
    switch (this.phase) {
      case Campaign.BRIEFING:
        this.phase = Campaign.BATTLE
        this.outcome = null
        this.battles++
        return 'battle'
      case Campaign.BATTLE:
        if (this.outcome) this.phase = this.outcome === 'won' ? Campaign.WON : Campaign.LOST
        break
      case Campaign.WON:
        this.mission++
        if (this.mission <= Campaign.LAST) this.openMap(true)
        break
      case Campaign.LOST:
        if (this.mission <= 1) this.brief(this.mission, this.scenario)
        else this.openMap(false)
        break
      default:
    }
    return null
  }

  /**
   * The map for the mission: the regions offered (those done taken out, unless the mission has none left, when all
   * are offered again).
   */
  openMap (won: boolean): void {
    const all = this.offers(this.mission)
    const done = (r: RegionOffer) => (this.regionsDone & (1 << r.region)) !== 0
    if (all.length && all.every(done)) for (const r of all) this.regionsDone &= ~(1 << r.region)
    this.map = { won, offered: all.map((r) => (done(r) ? null : r)) }
    this.phase = Campaign.MAP
  }

  /** A region chosen on the map: marked done, and its scenario briefed. */
  choose (region: number): void {
    if (this.phase !== Campaign.MAP || !this.map) return
    const i = this.map.offered.findIndex((r) => r && r.region === region)
    if (i < 0) return
    this.regionsDone |= 1 << region
    this.map = null
    this.brief(this.mission, Campaign.scenarioName(this.house, this.mission, i))
  }

  /** The Mentat's briefing for a mission on a scenario. */
  brief (mission: number, scenario: string | null): void {
    this.mission = mission
    this.scenario = scenario
    this.outcome = null
    this.phase = Campaign.BRIEFING
  }

  /** The battle decided for the house: shown when its members click its last message away. */
  ended (outcome: string): void {
    if (this.phase === Campaign.BATTLE) this.outcome = outcome
  }

  snapshot () {
    const s = this.scenario ? this.scenarioOf(this.scenario) : null
    const basic: Partial<Scenario['basic']> = s ? s.basic : {}
    return {
      id: this.id,
      phase: this.phase,
      offered: this.offered,
      house: this.house,
      mission: this.mission,
      scenario: this.scenario,
      battles: this.battles,
      outcome: this.outcome,
      regionsDone: this.regionsDone,
      map: this.map ? { won: this.map.won, offered: this.map.offered.map((r) => (r ? Object.assign({}, r) : null)) } : null,
      pictures: { briefing: basic.BriefPicture || null, win: basic.WinPicture || null, lose: basic.LosePicture || null }
    }
  }

  restore (s: CampaignSnapshot): void {
    Object.assign(this, { phase: s.phase, offered: s.offered, house: s.house, mission: s.mission, scenario: s.scenario, battles: s.battles, outcome: s.outcome, regionsDone: s.regionsDone || 0 })
    this.map = s.map ? { won: s.map.won, offered: s.map.offered.map((r) => (r ? Object.assign({}, r) : null)) } : null
  }
}
