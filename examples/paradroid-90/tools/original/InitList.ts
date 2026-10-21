// An init list, decoded: the fields a new mob (or a script's `setFields`) is given, in order, each a field's offset,
// its value and whether the value is 32 bits (else 16); and the place after the list, where a new mob's script starts
// unless the list set one. The original encodes it as 16-bit numbers: an offset and a 16-bit value, or an offset
// written inverted (over 0x8000) and a 32-bit value, ended by the record's size.

/** A field set: its offset, its value, and whether the value is 32 bits. */
export type FieldSet = [number, number, boolean]

export class InitList {
  declare at: number
  declare sets: FieldSet[]
  declare end: number

  /**
   * @param at its place
   * @param sets [offset, value, wide], wide when the value is 32 bits
   * @param end the place after it
   */
  constructor (at: number, sets: FieldSet[], end: number) {
    this.at = at
    this.sets = sets
    this.end = end
  }
}
