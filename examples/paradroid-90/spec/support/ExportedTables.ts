import { readFileSync } from 'fs'
import { GameTables } from '../../common/GameTables.ts'
import type { TablesJson } from '../../common/types.ts'

// A small export of the original's tables and records (shaped as data/tables.json) for specs: every part of
// the real export there, empty, but the parts a spec gives, and an empty shot table (the weapons need one).

const REAL = JSON.parse(readFileSync(new URL('../../data/tables.json', import.meta.url), 'utf8')) as Record<string, unknown>

export class ExportedTables {
  /**
   * The export with the parts given.
   * @param parts any of tables.json's parts ({ tables: { name: { kind, entries } }, boxes: { hexPlace: values } ...})
   */
  static of (parts: Record<string, unknown> & { tables?: Record<string, unknown> } = {}): TablesJson {
    const empty = Object.fromEntries(Object.entries(REAL).map(([k, v]) => [k, Array.isArray(v) ? [] : {}]))
    // Shaped as the export, its parts the spec's own stand-ins where given
    return {
      ...empty,
      database: { boxes: [], frames: [] },
      overlayPictures: {},
      palettes: {},
      ...parts,
      tables: { shotKinds: { kind: 'u32', entries: [] }, ...parts.tables }
    } as unknown as TablesJson
  }

  /** A GameTables of the export with the parts given. */
  static tables (parts: Parameters<typeof ExportedTables.of>[0] = {}): GameTables {
    return new GameTables(ExportedTables.of(parts))
  }
}
