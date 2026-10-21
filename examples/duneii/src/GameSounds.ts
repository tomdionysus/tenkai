// The original's in-game sounds (notes/sound.md), by the Amiga program's own ids (its Voice_Play, $214e): each id
// an instrument of DUNEGAME.ENG played at a note (data/sound/effects.json, exported by tools/export-sound.ts),
// ids 1, 14 and 15 a phrase of parts one after another (Attack's acknowledgement, "unit deployed"). A Tenkai
// SoundBoard: effects take turns on two voices, as the original alternates its two (the toggle it passes its
// driver), a new one replacing what that voice played; speech on the voice channel, a new line stopping the last;
// silent until the player's first click or key.

import { SoundBoard } from '../../../index.ts'
import type { BoardSound, SoundBoardEngine } from '../../../index.ts'
import type { SoundFile } from '../common/types.ts'

/** The options of {@link GameSounds}. */
export interface GameSoundsOptions {
  engine: SoundBoardEngine
  table: SoundFile
}

export class GameSounds {
  declare board: SoundBoard

  /**
   * @param options
   * @param options.engine Its audio context, unlocked on the first gesture
   * @param options.table effects.json
   */
  constructor ({ engine, table }: GameSoundsOptions) {
    const sounds: Record<number, BoardSound> = {}
    for (const id of Object.keys(table.effects)) {
      const e = table.effects[id]
      const instrument = table.instruments[e.program]
      if (instrument) sounds[Number(id)] = { file: instrument.file, rate: e.rate, speech: GameSounds.SPEECH.includes(e.program) }
    }
    this.board = new SoundBoard({ engine, base: GameSounds.BASE, sounds, phrases: table.phrases, voices: GameSounds.VOICES })
  }

  static get BASE () { return 'data/sound/' }
  static get VOICES () { return 2 }
  // The programs that are speech (DUNEGAME's instruments 9-15, different in each language)
  static get SPEECH (): number[] { return [9, 10, 11, 12, 13, 14, 15] }

  /** The first click or key: the audio context unlocked and the sounds loaded. */
  unlock (): void {
    this.board.unlock()
  }

  /** Plays the original's sound of an id (a phrase part after part). */
  play (id: number): Promise<void> {
    return this.board.play(id)
  }
}
