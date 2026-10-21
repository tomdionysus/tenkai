// The message line's words for what happens to the player's things, as the original says them: a unit selected,
// its house and name (Atreides Trike.; OpenDUNE's Unit_DisplayStatusText), a harvester's load too (is 34 percent
// full and harvesting); a unit destroyed, in its own house's words (DUNE.ENG's Harkonnen unit destroyed...).

export class Announcer {
  /**
   * @param {object} options
   * @param {TopBar} options.top The message line
   * @param {Battle} options.battle The houses' names
   * @param {object[]} options.units The unit table
   * @param {object} options.strings DUNE.ENG
   */
  constructor ({ top, battle, units, strings }) {
    this.top = top
    this.battle = battle
    this.units = units
    this.strings = strings
  }

  // DUNE.ENG's Harkonnen unit destroyed, the other houses' after it in house order
  static get UNIT_DESTROYED () { return 60 }
  // A harvester's load as DUNE.ENG words it (121-124 percent full, 125-128 empty: plain, harvesting, heading back)
  static get HARVESTER () { return 16 }
  static get RETURN () { return 6 }
  static get FULL () { return 121 }
  static get FULL_HARVESTING () { return 122 }
  static get FULL_HEADING_BACK () { return 123 }
  static get EMPTY () { return 4 }
  static get IMPORTANT () { return 2 }

  /** A unit selected: its house and name, and a harvester's load. */
  selected (unit) {
    const house = this.battle.houseOf(unit.house)
    const info = this.units[unit.type]
    if (!house || !info) return
    let text = house.name + ' ' + (this.strings[info.stringIdAbbrev] || info.name)
    if (unit.type === Announcer.HARVESTER) {
      let id = Announcer.FULL
      if (unit.harvesting && unit.spice < 100) id = Announcer.FULL_HARVESTING
      if (unit.action === Announcer.RETURN) id = Announcer.FULL_HEADING_BACK
      if (unit.spice === 0) id += Announcer.EMPTY
      text += (this.strings[id] || '').replace('%d', unit.spice)
    }
    this.top.say(text + '.', Announcer.IMPORTANT)
  }

  /** A unit destroyed ({ house }), said in its own house's words. */
  destroyed (data) {
    if (data.house === undefined) return
    const words = this.strings[Announcer.UNIT_DESTROYED + data.house]
    if (words) this.top.say(words)
  }
}
