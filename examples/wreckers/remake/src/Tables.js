// The remake's data tables (remake/data/*.json) by name, loaded through the page.

export class Tables {
  /** The tables' names (their files are data/<name>.json). */
  static get NAMES () {
    return ['map', 'world', 'officer', 'occluders', 'shots', 'lifts', 'aliens', 'messages', 'map-screen', 'bulb-screens',
      'officers', 'commander', 'sounds', 'droids', 'factory', 'outside', 'battlepod', 'screens', 'terminals', 'menu',
      'scanner', 'dossier']
  }

  /**
   * @param {object} byName Each table by its name
   */
  constructor (byName) {
    this.byName = byName
  }

  /** Every table loaded through the page. */
  static async load (page, base = 'data/') {
    const names = Tables.NAMES
    const loaded = await Promise.all(names.map((n) => page.json(base + n + '.json')))
    const byName = {}
    names.forEach((n, i) => { byName[n] = loaded[i] })
    return new Tables(byName)
  }

  /** Table `name`. */
  get (name) {
    return this.byName[name]
  }

  /** The data the station is built from (src/Station.js). */
  get station () {
    const t = this.byName
    return { world: t.world, officer: t.officer, shots: t.shots, lifts: t.lifts, aliens: t.aliens, messages: t.messages, officers: t.officers, droids: t.droids, outside: t.outside, battlepod: t.battlepod, screens: t.screens }
  }
}
