// The robot database's word list as the original's data holds it: a table of word offsets, then the letters, a 0
// ending each word.

import { WordList } from '../../remake/src/WordList.js'

export class WordListReader {
  /**
   * @param {Memory} data the original's memory
   * @param {number} at the place
   */
  static read (data, at) {
    const words = []
    for (let n = 0; n < data.word(at) / 2; n++) {
      const w = []
      for (let p = at + data.word(at + n * 2); data.byte(p); p++) w.push(data.byte(p))
      words.push(w)
    }
    return new WordList(words)
  }
}
