// The original's tables of what things are (units.json, structures.json, landscape.json, houses.json,
// actions.json, exported from the program): looked up by the original's type numbers.

export class Catalogue {
  /**
   * @param {object} data The tables as loaded: { units, structures, landscape, houses, actions }
   */
  constructor ({ units, structures, landscape, houses, actions }) {
    this.units = Catalogue.list(units.types)
    this.structures = Catalogue.list(structures.types)
    this.landscape = Catalogue.list(landscape.types)
    this.houses = Catalogue.list(houses.types)
    this.actions = Catalogue.list(actions.types)
  }

  /** A table keyed by type number (an object of '0', '1', ... or an array) as an array. */
  static list (types) {
    if (Array.isArray(types)) return types
    const out = []
    for (const k of Object.keys(types)) out[Number(k)] = types[k]
    return out
  }

  unit (type) {
    return this.units[type]
  }

  structure (type) {
    return this.structures[type]
  }

  /** How fast a unit of a movement type crosses a kind of ground, 0 to 255 (0: it cannot). */
  speedOn (kind, movementType) {
    const l = this.landscape[kind]
    return l ? l.movementSpeed[movementType] : 0
  }

  /** Unit types by name, for the scenarios' and the checks' convenience. */
  unitType (name) {
    return this.units.findIndex((u) => u && u.name === name)
  }

  structureType (name) {
    return this.structures.findIndex((s) => s && s.name === name)
  }

  static get FOOT () { return 0 }
  static get TRACKED () { return 1 }
  static get HARVESTER () { return 2 }
  static get WHEELED () { return 3 }
  static get WINGED () { return 4 }
  static get SLITHER () { return 5 }
}
