// A house's power and storage from its structures, as the original counts them (OpenDUNE's
// House_CalculatePowerAndCredit, the Amiga program's at $301da, and Structure_CalculateHitpointsMax at $29ee0):
// storage and use summed, a windtrap's output in full when unhurt, half when at half its hit points or less, else
// in proportion; and, short of power, every structure's most hit points brought down in proportion (never below
// half), one point of damage a time for those above it. Counted, the house's radar follows (HouseRadar).

export class HousePower {
  /**
   * @param {object} options
   * @param {Catalogue} options.catalogue
   * @param {HouseRadar} options.radar The radar, on or off as the power and the outpost say (optional)
   */
  constructor ({ catalogue, radar = null }) {
    this.catalogue = catalogue
    this.radar = radar
  }

  static get INSUFFICIENT_POWER () { return 270 }

  /** Counts a house's power use and production, storage and built structures. */
  calculate (battle, h) {
    h.powerUsed = 0
    h.powerMade = 0
    h.storage = 0
    for (const s of battle.structures.all()) {
      if (s.house !== h.number) continue
      const si = this.catalogue.structure(s.type)
      h.storage += si.creditsStorage
      if (si.powerUsage >= 0) {
        h.powerUsed += si.powerUsage
        continue
      }
      const full = -si.powerUsage
      if (s.hp >= si.hitpoints) h.powerMade += full
      else if (s.hp <= si.hitpoints >> 1) h.powerMade += full >> 1
      else h.powerMade += Math.floor(full * s.hp / si.hitpoints)
    }
    h.storage = Math.min(h.storage, 32000)
    h.structuresBuilt = battle.structures.builtBy(h.number)
    if (this.radar) this.radar.update(battle, h)
  }

  /** The tick's power check: the player is told when short, and every structure's most hit points follow the power. */
  tick (battle, h, say) {
    this.calculate(battle, h)
    if (!h.computerRules && h.powerUsed > h.powerMade) say(HousePower.INSUFFICIENT_POWER)
    const power = h.powerUsed === 0 ? 256 : Math.min(Math.floor(h.powerMade * 256 / h.powerUsed), 256)
    for (const s of battle.structures.all()) {
      if (s.house !== h.number) continue
      const si = this.catalogue.structure(s.type)
      s.hitpointsMax = Math.max(Math.floor(si.hitpoints * power / 256), si.hitpoints >> 1)
      if (s.hitpointsMax < s.hp) battle.structures.damage(battle, s, 1)
    }
  }
}
