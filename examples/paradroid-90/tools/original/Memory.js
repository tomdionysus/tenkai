// The original's memory as the game logic sees it: chip memory (512 KB from 0) and the trapdoor's slow memory (512 KB
// from 12 MB), big-endian, with the 68000's byte, word and long reads and writes. The game's tables, scripts and
// object records live here at the places the original keeps them, so its scripts (data that name places) run as
// they did. Nothing outside the two banks exists: reads give 0 and writes are dropped, as the original's are on
// its unmapped space.

const BANK = 0x80000
const SLOW = 0xc00000

export class Memory {
  /**
   * @param {object} options
   * @param {Uint8Array} options.chip 512 KB (copied)
   * @param {Uint8Array} options.slow 512 KB (copied)
   */
  constructor ({ chip = null, slow = null } = {}) {
    this.chip = new Uint8Array(BANK)
    this.slow = new Uint8Array(BANK)
    if (chip) this.chip.set(chip.subarray(0, BANK))
    if (slow) this.slow.set(slow.subarray(0, BANK))
    // Told of every address used, when a check watches for places that should no longer be used; and whether writes
    // are a mistake (the game's data, once nothing of the game's state is kept in it)
    this.guard = null
    this.frozen = false
  }

  /** The bank and offset of an address, or null. */
  place (address) {
    const a = address & 0xffffff
    if (this.guard !== null) this.guard(a)
    if (a < BANK) return [this.chip, a]
    if (a >= SLOW && a < SLOW + BANK) return [this.slow, a - SLOW]
    return null
  }

  byte (address) {
    const p = this.place(address)
    return p ? p[0][p[1]] : 0
  }

  word (address) {
    return (this.byte(address) << 8) | this.byte(address + 1)
  }

  long (address) {
    return ((this.word(address) << 16) | this.word(address + 2)) >>> 0
  }

  sbyte (address) { return (this.byte(address) << 24) >> 24 }
  sword (address) { return (this.word(address) << 16) >> 16 }
  slong (address) { return this.long(address) | 0 }

  setByte (address, value) {
    if (this.frozen) throw new Error('the original\'s data written at ' + (address & 0xffffff).toString(16))
    const p = this.place(address)
    if (p) p[0][p[1]] = value & 0xff
  }

  setWord (address, value) {
    this.setByte(address, value >> 8)
    this.setByte(address + 1, value)
  }

  setLong (address, value) {
    this.setWord(address, value >>> 16)
    this.setWord(address + 2, value & 0xffff)
  }

  /** A copy of both banks, to put back with `restore`. */
  snapshot () {
    return { chip: this.chip.slice(), slow: this.slow.slice() }
  }

  restore ({ chip, slow }) {
    this.chip.set(chip)
    this.slow.set(slow)
  }
}
