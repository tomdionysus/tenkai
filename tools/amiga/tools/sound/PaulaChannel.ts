// One of Paula's four audio channels as its DMA plays it: the location, length, period and volume last written,
// whether its DMA is on, and the block it latched (its data and how far through it is).

export class PaulaChannel {
  declare lc: number
  declare len: number
  declare per: number
  declare vol: number
  declare on: boolean
  declare data: Int8Array | null
  declare pos: number

  constructor () {
    this.lc = 0
    this.len = 0
    this.per = 0
    this.vol = 0
    this.on = false
    this.data = null
    this.pos = 0
  }

  /** The block at the location latched (as when DMA starts, and each time the block ends). */
  latch (memory: Uint8Array): void {
    const n = (this.len || 0x10000) * 2
    const from = this.lc & 0x7fffe
    this.data = new Int8Array(memory.buffer, memory.byteOffset + from, Math.min(n, memory.length - from))
    this.pos = 0
  }
}
