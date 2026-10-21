// A game's saved games: so many named slots, a file each in a folder (written whole to a
// temporary file and renamed, so a save cut short leaves the last one), listed for the pages with their names and
// read back to load.

import fs from 'fs'
import path from 'path'

import type { Logger } from './Logger.ts'

/** A slot in use: its number and the name it was saved under. */
export interface SlotEntry {
  slot: number
  name: string
}

/** The options of a {@link SaveSlots}. */
export interface SaveSlotsOptions {
  folder: string
  log?: Logger | null
  slots?: number
  nameLength?: number
}

export class SaveSlots {
  declare folder: string
  declare log: Logger | null
  declare slots: number
  declare nameLength: number
  /** The slots in use, once read; null until then, and after a write. */
  declare listed: SlotEntry[] | null

  /**
   * @param options
   * @param options.folder Where the slots' files are
   * @param options.log
   */
  /**
   * @param options
   * @param options.folder Where the slots' files are kept
   * @param options.log
   * @param options.slots How many slots (default 5)
   * @param options.nameLength The most letters a name keeps (default 32)
   */
  constructor ({ folder, log = null, slots = 5, nameLength = 32 }: SaveSlotsOptions) {
    this.folder = folder
    this.log = log
    this.slots = slots
    this.nameLength = nameLength
    this.listed = null
  }

  file (slot: number): string {
    return path.join(this.folder, 'slot-' + slot + '.json')
  }

  /** The slots in use: [{ slot, name }], by slot (read once, then kept up to date). */
  list (): SlotEntry[] {
    if (this.listed) return this.listed
    const out: SlotEntry[] = []
    for (let slot = 0; slot < this.slots; slot++) {
      try {
        out.push({ slot, name: JSON.parse(fs.readFileSync(this.file(slot), 'utf8')).name })
      } catch (e) {}
    }
    this.listed = out
    return out
  }

  /** A game (its save()) written to a slot under a name; whether it was. */
  write (slot: number, name: unknown, saved: unknown): boolean {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.slots) return false
    try {
      fs.mkdirSync(this.folder, { recursive: true })
      const temporary = this.file(slot) + '.part'
      fs.writeFileSync(temporary, JSON.stringify({ name: String(name).slice(0, this.nameLength), saved }))
      fs.renameSync(temporary, this.file(slot))
      this.listed = null
      if (this.log) this.log.info('game saved in slot ' + slot)
      return true
    } catch (e) {
      if (this.log) this.log.error('saving in slot ' + slot + ' failed', e)
      return false
    }
  }

  /** The game saved in a slot (its save()), or null. */
  read (slot: number): unknown {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.slots) return null
    try {
      return JSON.parse(fs.readFileSync(this.file(slot), 'utf8')).saved
    } catch (e) {
      return null
    }
  }
}
