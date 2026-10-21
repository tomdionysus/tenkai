// What a structure may build now, as the original decides it (OpenDUNE's Structure_GetBuildable and
// Structure_IsUpgradable; the Amiga program's build routine works from the same answer): a bit per structure type
// for a construction yard, a bit per unit type for a factory or barracks. The campaign is the original's
// g_campaignID, 0 for the first mission, so a thing of availableCampaign n comes in mission n. The player's yard
// needs the structures a thing requires and its upgrade level; the computer's houses get everything of their
// campaign. A thing waiting on one more upgrade is offered as not yet available (-1 in the window).

import type { Catalogue } from './Catalogue.ts'
import type { Structure } from './Structure.ts'
import type { BuildOptions } from './types.ts'

export class Buildable {
  declare catalogue: Catalogue
  declare campaign: number

  /**
   * @param options
   * @param options.catalogue
   * @param options.campaign The original's campaign number (0 for the first mission)
   */
  constructor ({ catalogue, campaign }: { catalogue: Catalogue, campaign: number }) {
    this.catalogue = catalogue
    this.campaign = campaign
  }

  static get HARKONNEN () { return 0 }
  static get ORDOS () { return 2 }
  static get LIGHT_VEHICLE () { return 3 }
  static get HEAVY_VEHICLE () { return 4 }
  static get HIGH_TECH () { return 5 }
  static get WOR () { return 7 }
  static get CONSTRUCTION_YARD () { return 8 }
  static get BARRACKS () { return 10 }
  static get STARPORT () { return 11 }
  static get ROCKET_TURRET () { return 16 }
  static get TRIKE () { return 13 }
  static get RAIDER_TRIKE () { return 14 }
  static get SIEGE_TANK () { return 10 }

  /**
   * What a structure may build: { mask, waiting }: mask a bit per buildable type, waiting the types one upgrade off.
   * @param s
   * @param built The house's structuresBuilt (a bit per type standing)
   * @param human Whether the structure's house is the player's
   */
  of (s: Structure, built: number, human: boolean): BuildOptions {
    const out = { mask: 0, waiting: 0 }
    if (s.type === Buildable.CONSTRUCTION_YARD) {
      this.catalogue.structures.forEach((info, i) => {
        let campaign = info.availableCampaign
        let required = info.structuresRequired
        if (i === Buildable.WOR && s.house === Buildable.HARKONNEN && this.campaign >= 1) {
          required &= ~(1 << Buildable.BARRACKS)
          campaign = 2
        }
        if ((built & required) !== required && human) return
        if (s.house !== Buildable.HARKONNEN && i === Buildable.LIGHT_VEHICLE) campaign = 2
        if (this.campaign < campaign - 1 || !(info.availableHouse & (1 << s.house))) return
        if (s.upgradeLevel >= info.upgradeLevelRequired || !human) out.mask |= 1 << i
        else if (s.upgradeTimeLeft !== 0 && s.upgradeLevel + 1 >= info.upgradeLevelRequired) out.waiting |= 1 << i
      })
      return out
    }
    if (![Buildable.LIGHT_VEHICLE, Buildable.HEAVY_VEHICLE, Buildable.HIGH_TECH, Buildable.WOR, Buildable.BARRACKS].includes(s.type)) return out
    for (let unitType of this.catalogue.structure(s.type).buildableUnits) {
      if (unitType < 0) continue
      if (unitType === Buildable.TRIKE && s.creatorHouse === Buildable.ORDOS) unitType = Buildable.RAIDER_TRIKE
      const ui = this.catalogue.unit(unitType)
      let level = ui.upgradeLevelRequired
      if (unitType === Buildable.SIEGE_TANK && s.creatorHouse === Buildable.ORDOS) level--
      if ((built & ui.structuresRequired) !== ui.structuresRequired) continue
      if (!(ui.availableHouse & (1 << s.creatorHouse))) continue
      if (s.upgradeLevel >= level) out.mask |= 1 << unitType
      else if (s.upgradeTimeLeft !== 0 && s.upgradeLevel + 1 >= level) out.waiting |= 1 << unitType
    }
    return out
  }

  /** The types in a mask, in type order. */
  static types (mask: number): number[] {
    const out: number[] = []
    for (let i = 0; i < 32; i++) if (mask & (1 << i)) out.push(i)
    return out
  }

  /** Whether a structure can be upgraded once more now (OpenDUNE's Structure_IsUpgradable). */
  upgradable (s: Structure, built: number): boolean {

    const info = this.catalogue.structure(s.type)
    if (s.house === Buildable.HARKONNEN && s.type === Buildable.HIGH_TECH) return false
    const upgrades = info.upgradeCampaign || [0, 0, 0]
    if (s.house === Buildable.ORDOS && s.type === Buildable.HEAVY_VEHICLE && s.upgradeLevel === 1 && upgrades[2] > this.campaign) return false
    const next = upgrades[s.upgradeLevel]
    if (next && next <= this.campaign + 1) {
      if (s.type !== Buildable.CONSTRUCTION_YARD || s.upgradeLevel !== 1) return true
      const req = this.catalogue.structure(Buildable.ROCKET_TURRET).structuresRequired
      return (built & req) === req
    }
    return s.house === Buildable.HARKONNEN && s.type === Buildable.WOR && s.upgradeLevel === 0 && this.campaign > 3
  }
}
