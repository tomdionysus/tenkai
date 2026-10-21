// The random generator where the original keeps it (see Random): its taps, table and sequence, and the noise page the
// sound driver walks too.

import { OriginalPart } from './OriginalPart.ts'

import type { RandomState } from '../../common/types.ts'

const RANDOM_TAPS = 3
const RANDOM_WORDS = 128
const NOISE_WORDS = 128
const PAGE = 0xff

export class OriginalRandom extends OriginalPart {
  read (): RandomState {
    const m = this.memory
    const pointer = m.long(this.at('noisePointer'))
    return {
      taps: this.words(this.at('randomTaps'), RANDOM_TAPS),
      table: this.words(this.at('randomTable'), RANDOM_WORDS),
      sequence: m.word(this.at('randomSequence')),
      noise: this.words(pointer & ~PAGE, NOISE_WORDS),
      noiseAt: pointer & PAGE
    }
  }

  write ({ taps, table, sequence }: Pick<RandomState, 'taps' | 'table' | 'sequence'>): void {
    const m = this.memory
    taps.forEach((v, i) => m.setWord(this.at('randomTaps') + i * 2, v))
    table.forEach((v, i) => m.setWord(this.at('randomTable') + i * 2, v))
    m.setWord(this.at('randomSequence'), sequence)
  }
}
