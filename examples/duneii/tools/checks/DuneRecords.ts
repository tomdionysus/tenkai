// The original's records read out of the emulator's memory (layouts in notes/records.md): where the program sits
// (found by its bytes, since AmigaOS loads it wherever there is room; the BSS, from a4's small-data base on, is
// placed apart, $1d8 lower than the unpacked image puts it) and the unit pool, the game timer and the
// houses' credits, as plain objects to compare with the remake's state.

import fs from 'fs'
import type { A500 } from '../../../../tools/amiga/js/A500.ts'

/** The options of {@link DuneRecords}. */
export interface DuneRecordsOptions {
  a500: A500
  hunks: string
}

/** A unit of the original's pool, as read. */
export interface OriginalUnit {
  index: number
  type: number
  house: number
  onMap: boolean
  y: number
  x: number
  hp: number
  action: number
  facing: number
  turret: number
  amount: number
}

export class DuneRecords {
  declare a500: A500
  declare hunks: Buffer
  /** Listing address to emulator address, once located; the BSS's own */
  declare offset: number | null
  declare bssOffset: number

  /**
   * @param options
   * @param options.a500
   * @param options.hunks build/exe/hunks.bin (the unpacked program, listing addresses from $1088)
   */
  constructor ({ a500, hunks }: DuneRecordsOptions) {
    this.a500 = a500
    this.hunks = fs.readFileSync(hunks)
    this.offset = null
  }

  static get BASE () { return 0x1088 }
  static get SIGNATURE () { return 0x37b90 }      // 'Memory Allocation Error...': text (tables hold relocated pointers)
  static get SMALL_DATA () { return 0x449a8 }     // a4 in the listing; the BSS from here is placed apart at run time
  static get CODE_END () { return 0x39c88 }
  static get UNIT_POOL () { return 0x3ec20 }      // pointer
  static get HOUSE_POOL () { return 0x3ec38 }     // pointer
  static get TIMER () { return 0x45784 }
  static get UNIT_SIZE () { return 0x8a }
  static get UNITS () { return 102 }
  static get HOUSE_SIZE () { return 0x42 }

  /**
   * Finds the program: a text of its own in chip or slow memory (the decruncher explodes hunks 1-9 into one block,
   * so one offset serves them all); sets and returns listing address to emulator address offset.
   */
  async locate (): Promise<number> {
    const at = DuneRecords.SIGNATURE - DuneRecords.BASE
    const signature = this.hunks.subarray(at, at + 40)
    for (const [start, size] of [[0xc00000, 0x80000], [0, 0x80000]]) {
      const memory = await this.a500.peek(start, size)
      const k = memory.indexOf(signature)
      if (k >= 0) {
        const offset = start + k - DuneRecords.SIGNATURE
        this.offset = offset
        this.bssOffset = await this.smallData() - DuneRecords.SMALL_DATA
        return offset
      }
    }
    throw new Error('the program is not in memory (is the game running?)')
  }

  /** a4 as the game runs (sampled a frame at a time until the CPU is in the game's code). */
  async smallData (): Promise<number> {
    for (let i = 0; i < 50; i++) {
      const regs = await this.a500.send('regs')
      // The emulator's regs always lists pc and a4
      const pc = parseInt(regs.match(/pc (\w+)/)![1], 16) - (this.offset || 0)
      if (pc >= DuneRecords.BASE && pc < DuneRecords.CODE_END) return parseInt(regs.match(/a4 (\w+)/)![1], 16)
      await this.a500.send('run 1')
    }
    throw new Error('the code of the game never ran')
  }

  /** Where a listing address is in the emulator (the BSS, from the small-data base, by its own offset). */
  address (listing: number): number {
    return listing + (listing >= DuneRecords.SMALL_DATA ? this.bssOffset : (this.offset || 0))
  }

  async timer (): Promise<number> {
    return this.a500.long(this.address(DuneRecords.TIMER))
  }

  /** The units in use: index, type, house, position (x, y in 1/256 tile), hitpoints, action, orientation. */
  async units (): Promise<OriginalUnit[]> {
    const pool = await this.a500.long(this.address(DuneRecords.UNIT_POOL))
    const bytes = await this.a500.peek(pool, DuneRecords.UNITS * DuneRecords.UNIT_SIZE)
    const out: OriginalUnit[] = []
    for (let i = 0; i < DuneRecords.UNITS; i++) {
      const u = bytes.subarray(i * DuneRecords.UNIT_SIZE, (i + 1) * DuneRecords.UNIT_SIZE)
      const flags = u.readUInt16BE(4)
      if (!(flags & 1)) continue
      out.push({
        index: u.readUInt16BE(0),
        type: u[2],
        house: u[8],
        onMap: !(flags & 4),
        y: u.readUInt16BE(0x0a),
        x: u.readUInt16BE(0x0c),
        hp: u.readUInt16BE(0x0e),
        action: u[0x50],
        facing: u[0x66],
        turret: u[0x69],
        amount: u[0x5a]
      })
    }
    return out
  }
}
