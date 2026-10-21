// Westwood's Amiga sound bank and music file ("MXTX": Dune II's DUNEGAME.ENG, INTRO1B.MX, FINALE.MX), read as the
// Amiga Dune II's loader ($6756) reads it, big-endian throughout:
//
//   "MXTX", u16 tempo, u16 flags, u16 trackCount,
//   trackCount x { u32 eventCount, eventCount x 6-byte event (u8 a, u8 b, u16 delta, u16 data) },
//   u16 instrumentCount,
//   instrumentCount x { u16 program, s16 tune (1/24 semitones), u16 ($8000), u16 chunks, u32 attack, u32 loop,
//     u16 n1, u16 n2, n1 + n2 longs (not decoded), chunks x samples (chunk k: (attack + loop) << k signed bytes,
//     the same sound at double resolution each time, for lower notes) }
//
// Events are MIDI-like: a < $80 a note (a the note, b's low nibble the channel, data the duration); $b0 a
// controller (data: controller << 8 | value); $c0 a program change; $e0 a pitch bend ($4000 centre); $a0 a marker
// (the loop start); $ff the end. The pitch is the driver's ($491e-$49d8): the period for a note is
// 2^(9.99 - (note - 45 + tune / 24) / 12), Paula's clock over it the rate.

/** A track's event. */
export interface MxtxEvent {
  a: number
  b: number
  delta: number
  data: number
}

/** An instrument of the bank. */
export interface MxtxInstrument {
  program: number
  tune: number
  attack: number
  loop: number
  /** Each chunk's signed samples, the first at the lowest resolution */
  samples: Int8Array[]
}

export class MxtxFile {
  declare tempo: number
  declare flags: number
  declare tracks: MxtxEvent[][]
  declare instruments: MxtxInstrument[]
  declare end: number

  /** @param bytes The file */
  constructor (bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const magic = String.fromCharCode(...bytes.subarray(0, 4))
    if (magic !== 'MXTX') throw new Error('not an MXTX file: ' + magic)
    this.tempo = view.getUint16(4)
    this.flags = view.getUint16(6)
    const trackCount = view.getUint16(8)
    let o = 10
    this.tracks = []
    for (let t = 0; t < trackCount; t++) {
      const count = view.getUint32(o)
      o += 4
      const events: MxtxEvent[] = []
      for (let e = 0; e < count; e++, o += 6) {
        events.push({ a: bytes[o], b: bytes[o + 1], delta: view.getUint16(o + 2), data: view.getUint16(o + 4) })
      }
      this.tracks.push(events)
    }
    const instrumentCount = view.getUint16(o)
    o += 2
    this.instruments = []
    for (let i = 0; i < instrumentCount; i++) {
      const program = view.getUint16(o)
      const tune = view.getInt16(o + 2)
      const chunks = view.getUint16(o + 6)
      const attack = view.getUint32(o + 8)
      const loop = view.getUint32(o + 12)
      const tables = view.getUint16(o + 16) + view.getUint16(o + 18)
      o += 20 + 4 * tables
      const samples: Int8Array[] = []
      for (let k = 0; k < chunks; k++) {
        const length = (attack + loop) << k
        samples.push(new Int8Array(bytes.buffer, bytes.byteOffset + o, length))
        o += length
      }
      this.instruments.push({ program, tune, attack, loop, samples })
    }
    this.end = o
  }

  static get PAL (): number { return 3546895 }

  /** The instrument with a program number, or undefined. */
  instrument (program: number): MxtxInstrument | undefined {
    return this.instruments.find((i) => i.program === program)
  }

  /** Paula's period for a note of an instrument's first chunk (the driver's exp2 sum, in 16.16). */
  static period (note: number, tune: number): number {
    const x = note * 256 + Math.trunc(tune * 256 / 24) - 0x2d00
    return Math.pow(2, (0x9fd77 - (x * 4 / 3) * 16) / 65536)
  }

  /** The sample rate a note of an instrument plays its first chunk at, on a PAL Amiga. */
  static rate (note: number, tune: number): number {
    return MxtxFile.PAL / MxtxFile.period(note, tune)
  }
}
