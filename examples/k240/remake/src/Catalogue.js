// What every kind of thing in the game is: the buildings (the player's 1-40 and the alien race's 80-119), the ores,
// the ships, their weapons and shields, the missiles and the blueprints, by number and by name, from the exported
// tables (rules.json, military.json and the race's part of aliens.json).

export class Catalogue {
  /**
   * @param {object} options
   * @param {object} options.rules rules.json
   * @param {object} options.military military.json
   * @param {object} options.race The alien race's part of aliens.json, or null before a race is chosen
   */
  constructor ({ rules, military, race = null }) {
    this.rules = rules
    this.military = military
    this.ores = Object.entries(rules.ores).sort((a, b) => a[1].index - b[1].index).map(([name, o]) => Object.assign({ name }, o))
    this.buildings = []
    for (const [name, b] of Object.entries(rules.buildings)) this.buildings[b.id] = Object.assign({ name, type: b.id }, b)
    this.byName = {}
    for (const b of this.buildings) if (b) this.byName[b.name] = b
    this.powerOrder = rules.power.order.map((name) => this.byName[name].type)
    this.ships = Object.entries(rules.ships).sort((a, b) => a[1].index - b[1].index).map(([name, s]) => Object.assign({ name }, s))
    this.weapons = Object.entries(rules.weapons).sort((a, b) => a[1].index - b[1].index).map(([name, w]) => Object.assign({ name }, w))
    this.missiles = Object.entries(rules.missiles).map(([name, m], index) => Object.assign({ name, index }, m))
    this.blueprints = Object.entries(rules.blueprints).sort((a, b) => a[1].number - b[1].number).map(([name, b]) => Object.assign({ name }, b))
    this.race = null
    if (race) this.join(race)
  }

  /** The alien race's buildings take the types 80-119. */
  join (race) {
    this.race = race
    for (const b of race.buildings) {
      if (!b) continue
      const kind = Object.assign({ alien: true }, b, { type: b.type, name: b.name || 'BUILDING ' + b.type })
      this.buildings[b.type] = kind
    }
  }

  building (type) {
    return this.buildings[type] || null
  }

  /** A building kind's type number by its name. */
  type (name) {
    const b = this.byName[name]
    if (!b) throw new Error('no building ' + name)
    return b.type
  }

  ore (name) {
    return this.ores.findIndex((o) => o.name === name)
  }

  ship (name) {
    return this.ships.find((s) => s.name === name) || null
  }

  shipByCode (code) {
    return this.ships.find((s) => s.code === code) || null
  }

  missile (name) {
    return this.missiles.find((m) => m.name === name) || null
  }

  blueprint (name) {
    return this.blueprints.find((b) => b.name === name) || null
  }
}
