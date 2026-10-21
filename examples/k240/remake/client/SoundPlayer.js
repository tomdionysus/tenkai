// The game's sounds on Tenkai's SoundBoard: the 23 effects by their numbers (on the effects' channel, a few voices
// taking turns) and the 21 speech lines (numbered from 100 here, on the voice channel, a new line stopping the
// last). The setup screen's FX and SPEECH switch the board's two groups on and off.

import { SoundBoard } from '../../../../index.js'

export class SoundPlayer {
  /**
   * @param {object} options
   * @param {GameEngine} options.engine
   * @param {object} options.table sounds.json
   */
  constructor ({ engine, table }) {
    const sounds = {}
    for (const [n, s] of Object.entries(table.effects)) sounds[n] = { file: s.file }
    for (const [n, s] of Object.entries(table.speech)) sounds[SoundPlayer.SPEECH + Number(n)] = { file: s.file, speech: true }
    this.board = new SoundBoard({ engine, base: 'data/sounds/', sounds, voices: 3 })
  }

  static get SPEECH () { return 100 }

  unlock () {
    this.board.unlock()
  }

  effect (n) {
    this.board.one(n)
  }

  speech (n) {
    this.board.one(SoundPlayer.SPEECH + n)
  }

  /** An effect kept going (played again whenever it ends) while this is called. */
  keep (n) {
    this.board.keep(n)
  }

  /** An effect stopped. */
  stop (n) {
    this.board.stop(n)
  }

  /** The effects or the speech switched: whether now on. */
  toggle (which) {
    return this.board.toggle(which)
  }
}
