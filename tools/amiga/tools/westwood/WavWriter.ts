// A WAV file of mono 8-bit PCM, from the Amiga's signed bytes (WAV's 8-bit samples are unsigned, so each is
// offset by 128).

export class WavWriter {
  /**
   * @param samples Signed 8-bit samples
   * @param rate Samples a second
   * @returns the file
   */
  static pcm8 (samples: Int8Array, rate: number): Buffer {
    const header = Buffer.alloc(44)
    header.write('RIFF', 0)
    header.writeUInt32LE(36 + samples.length, 4)
    header.write('WAVEfmt ', 8)
    header.writeUInt32LE(16, 16)
    header.writeUInt16LE(1, 20)
    header.writeUInt16LE(1, 22)
    header.writeUInt32LE(Math.round(rate), 24)
    header.writeUInt32LE(Math.round(rate), 28)
    header.writeUInt16LE(1, 32)
    header.writeUInt16LE(8, 34)
    header.write('data', 36)
    header.writeUInt32LE(samples.length, 40)
    const data = Buffer.alloc(samples.length)
    for (let i = 0; i < samples.length; i++) data[i] = (samples[i] + 128) & 255
    return Buffer.concat([header, data])
  }
}
