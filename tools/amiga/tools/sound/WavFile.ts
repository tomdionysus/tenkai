// A WAV file of 16-bit PCM, mono or interleaved stereo.

export class WavFile {
  /**
   * @param {Int16Array} samples
   * @param {number} rate samples a second
   * @param {number} channels 1 or 2
   * @returns {Buffer}
   */
  static pcm16 (samples, rate, channels = 2) {
    const header = Buffer.alloc(44)
    const bytes = samples.length * 2
    header.write('RIFF', 0)
    header.writeUInt32LE(36 + bytes, 4)
    header.write('WAVEfmt ', 8)
    header.writeUInt32LE(16, 16)
    header.writeUInt16LE(1, 20)
    header.writeUInt16LE(channels, 22)
    header.writeUInt32LE(rate, 24)
    header.writeUInt32LE(rate * channels * 2, 28)
    header.writeUInt16LE(channels * 2, 32)
    header.writeUInt16LE(16, 34)
    header.write('data', 36)
    header.writeUInt32LE(bytes, 40)
    return Buffer.concat([header, Buffer.from(samples.buffer, samples.byteOffset, bytes)])
  }
}
