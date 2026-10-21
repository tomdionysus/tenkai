// A running game kept on disk, to take up again after the server restarts with newer code: written whole to a file
// (a temporary file renamed over it, so a save cut short leaves the last one), and read back for --resume.

import fs from 'fs'
import path from 'path'

export class GameSaves {
  /**
   * @param {object} options
   * @param {string} options.file Where the game is saved
   * @param {Logger} options.log
   */
  constructor ({ file, log = null }) {
    this.file = file
    this.log = log
  }

  /** The game saved (its `save()`); whether it was. */
  write (game) {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true })
      const temporary = this.file + '.part'
      fs.writeFileSync(temporary, JSON.stringify(game.save()))
      fs.renameSync(temporary, this.file)
      if (this.log) this.log.info('game saved to ' + this.file)
      return true
    } catch (e) {
      if (this.log) this.log.error('saving the game failed', e)
      return false
    }
  }

  /** A saved game, read from a file. */
  static read (file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
}
