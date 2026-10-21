// An init list, decoded: the fields a new mob (or a script's `setFields`) is given, in order, each a field's offset,
// its value and whether the value is 32 bits (else 16); and the place after the list, where a new mob's script starts
// unless the list set one. The original encodes it as 16-bit numbers: an offset and a 16-bit value, or an offset
// written inverted (over 0x8000) and a 32-bit value, ended by the record's size.

export class InitList {
  /**
   * @param {number} at its place
   * @param {Array[]} sets [offset, value, wide], wide when the value is 32 bits
   * @param {number} end the place after it
   */
  constructor (at, sets, end) {
    this.at = at
    this.sets = sets
    this.end = end
  }
}
