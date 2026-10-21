// The game's sounds on Tenkai's SoundBoard: the 23 effects by their numbers (on the effects' channel, a few voices
// taking turns) and the 21 speech lines (numbered from 100 here, on the voice channel, a new line stopping the
// last). The setup screen's FX and SPEECH switch the board's two groups on and off.

import { SoundBoard } from '../../../index.ts'
import type { BoardSound, SoundBoardEngine } from '../../../index.ts'
import type { SoundsData } from '../common/types.ts'

/** The options of a {@link SoundPlayer}. */
export interface SoundPlayerOptions {
  engine: SoundBoardEngine
  table: SoundsData
}

export class SoundPlayer {
  declare board: SoundBoard

  /**
   * @param options
   * @param options.engine
   * @param options.table sounds.json
   */
  constructor ({ engine, table }: SoundPlayerOptions) {
    const sounds: Record<number, BoardSound> = {}
    for (const [n, s] of Object.entries(table.effects)) sounds[Number(n)] = { file: s.file }
    for (const [n, s] of Object.entries(table.speech)) sounds[SoundPlayer.SPEECH + Number(n)] = { file: s.file, speech: true }
    this.board = new SoundBoard({ engine, base: 'data/sounds/', sounds, voices: 3 })
  }

  static get SPEECH (): number { return 100 }

  unlock (): void {
    this.board.unlock()
  }

  effect (n: number): void {
    this.board.one(n)
  }

  speech (n: number): void {
    this.board.one(SoundPlayer.SPEECH + n)
  }

  /** An effect kept going (played again whenever it ends) while this is called. */
  keep (n: number): void {
    this.board.keep(n)
  }

  /** An effect stopped. */
  stop (n: number): void {
    this.board.stop(n)
  }

  /** The effects or the speech switched: whether now on. */
  toggle (which: string): boolean {
    return this.board.toggle(which)
  }
}
