// A running game kept on disk, to take up again after the server restarts with newer code: written whole to a file
// (a temporary file renamed over it, so a save cut short leaves the last one), and read back for --resume.

import fs from 'fs'
import path from 'path'

import type { Logger } from './Logger.ts'

/** A game that can be saved: its `save()` is plain data. */
export interface SavableGame {
  save (): unknown
}

/** The options of a {@link GameSaves}. */
export interface GameSavesOptions {
  file: string
  log?: Logger | null
}

export class GameSaves {
  declare file: string
  declare log: Logger | null

  /**
   * @param options
   * @param options.file Where the game is saved
   * @param options.log
   */
  constructor ({ file, log = null }: GameSavesOptions) {
    this.file = file
    this.log = log
  }

  /** The game saved (its `save()`); whether it was. */
  write (game: SavableGame): boolean {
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
  static read (file: string): unknown {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  }
}
