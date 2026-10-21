// The robot database's word list: the descriptions are word numbers (and a few marks), and each number names a word
// here, its letters (character codes).

export class WordList {
  declare words: number[][]

  /** @param words each word's letters */
  constructor (words: number[][]) {
    this.words = words
  }

  /** Word n's letters. */
  word (n: number): number[] {
    const w = this.words[n]
    if (!w) throw new Error('no word ' + n + ' in the word list')
    return w
  }
}
