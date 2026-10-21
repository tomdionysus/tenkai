// The robot database's word list as the original's data holds it: a table of word offsets, then the letters, a 0
// ending each word.

import { WordList } from '../../common/WordList.ts'
import type { Memory } from './Memory.ts'

export class WordListReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): WordList {
    const words: number[][] = []
    for (let n = 0; n < data.word(at) / 2; n++) {
      const w: number[] = []
      for (let p = at + data.word(at + n * 2); data.byte(p); p++) w.push(data.byte(p))
      words.push(w)
    }
    return new WordList(words)
  }
}
