import { readFileSync } from 'fs'
import { GameTables } from '../../remake/src/GameTables.js'

// A small export of the original's tables and records (shaped as remake/data/tables.json) for specs: every part of
// the real export there, empty, but the parts a spec gives, and an empty shot table (the weapons need one).

const REAL = JSON.parse(readFileSync(new URL('../../remake/data/tables.json', import.meta.url)))

export class ExportedTables {
  /**
   * The export with the parts given.
   * @param {object} parts any of tables.json's parts ({ tables: { name: { kind, entries } }, boxes: { hexPlace: values } ...})
   */
  static of (parts = {}) {
    const empty = Object.fromEntries(Object.entries(REAL).map(([k, v]) => [k, Array.isArray(v) ? [] : {}]))
    return {
      ...empty,
      database: { boxes: [], frames: [] },
      overlayPictures: {},
      palettes: {},
      ...parts,
      tables: { shotKinds: { kind: 'u32', entries: [] }, ...parts.tables }
    }
  }

  /** A GameTables of the export with the parts given. */
  static tables (parts = {}) {
    return new GameTables(ExportedTables.of(parts))
  }
}
