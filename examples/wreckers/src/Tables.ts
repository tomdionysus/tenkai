// The remake's data tables (data/*.json) by name, loaded through the page.

import type { Page } from '../../../index.ts'
import type { StationData, TablesData } from '../common/types.ts'

export class Tables {
  declare byName: TablesData

  /** The tables' names (their files are data/<name>.json). */
  static get NAMES (): Array<keyof TablesData> {
    return ['map', 'world', 'officer', 'occluders', 'shots', 'lifts', 'aliens', 'messages', 'map-screen', 'bulb-screens',
      'officers', 'commander', 'sounds', 'droids', 'factory', 'outside', 'battlepod', 'screens', 'terminals', 'menu',
      'scanner', 'dossier']
  }

  /**
   * @param byName Each table by its name
   */
  constructor (byName: TablesData) {
    this.byName = byName
  }

  /** Every table loaded through the page. */
  static async load (page: Page, base = 'data/'): Promise<Tables> {
    const names = Tables.NAMES
    const loaded = await Promise.all(names.map((n) => page.json(base + n + '.json')))
    const byName: Record<string, unknown> = {}
    names.forEach((n, i) => { byName[n] = loaded[i] })
    // The game's own data files, as the tools wrote them
    return new Tables(byName as unknown as TablesData)
  }

  /** Table `name`. */
  get<N extends keyof TablesData> (name: N): TablesData[N] {
    return this.byName[name]
  }

  /** The data the station is built from (common/Station.ts). */
  get station (): StationData {
    const t = this.byName
    return { world: t.world, officer: t.officer, shots: t.shots, lifts: t.lifts, aliens: t.aliens, messages: t.messages, officers: t.officers, droids: t.droids, outside: t.outside, battlepod: t.battlepod, screens: t.screens }
  }
}
