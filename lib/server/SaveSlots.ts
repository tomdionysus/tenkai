// A game's saved games: so many named slots, a file each in a folder (written whole to a
// temporary file and renamed, so a save cut short leaves the last one), listed for the pages with their names and
// read back to load.

import fs from 'fs'
import path from 'path'

export class SaveSlots {
  /**
   * @param {object} options
   * @param {string} options.folder Where the slots' files are
   * @param {Logger} options.log
   */
  /**
   * @param {object} options
   * @param {string} options.folder Where the slots' files are kept
   * @param {Logger} options.log
   * @param {number} options.slots How many slots (default 5)
   * @param {number} options.nameLength The most letters a name keeps (default 32)
   */
  constructor ({ folder, log = null, slots = 5, nameLength = 32 }) {
    this.folder = folder
    this.log = log
    this.slots = slots
    this.nameLength = nameLength
    this.listed = null
  }

  file (slot) {
    return path.join(this.folder, 'slot-' + slot + '.json')
  }

  /** The slots in use: [{ slot, name }], by slot (read once, then kept up to date). */
  list () {
    if (this.listed) return this.listed
    const out = []
    for (let slot = 0; slot < this.slots; slot++) {
      try {
        out.push({ slot, name: JSON.parse(fs.readFileSync(this.file(slot), 'utf8')).name })
      } catch (e) {}
    }
    this.listed = out
    return out
  }

  /** A game (its save()) written to a slot under a name; whether it was. */
  write (slot, name, saved) {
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
  read (slot) {
    if (!Number.isInteger(slot) || slot < 0 || slot >= this.slots) return null
    try {
      return JSON.parse(fs.readFileSync(this.file(slot), 'utf8')).saved
    } catch (e) {
      return null
    }
  }
}
