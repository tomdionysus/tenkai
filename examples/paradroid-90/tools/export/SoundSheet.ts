// Several sounds joined into one FLAC, a little silence between them, and each sound's place in it: where it starts
// and how long it is, in seconds (the game plays one with Tenkai's SoundManager offset and duration). The sounds come
// as 16-bit mono WAVs of one rate; the joined file is encoded losslessly with the `flac` tool.
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'

const GAP = 0.05 // seconds of silence between two sounds
const HEADER = 44

/** A sound's place in the joined file, in seconds. */
export interface SoundPlace {
  start: number
  seconds: number
}

export class SoundSheet {
  /**
   * @param sounds { name, wav } each: the sound's name and its WAV file
   * @param file the FLAC to write
   * @param work a folder for the joined WAV
   * @returns { name: { start, seconds } } each sound's place
   */
  static join (sounds: { name: string, wav: string }[], file: string, work: string): Record<string, SoundPlace> {
    let rate = 0
    const parts: Buffer[] = []
    const places: Record<string, SoundPlace> = {}
    let at = 0
    for (const { name, wav } of sounds) {
      const b = fs.readFileSync(wav)
      const r = b.readUInt32LE(24)
      if (rate && r !== rate) throw new Error(`${name}: ${r} Hz, not ${rate}`)
      rate = r
      if (b.readUInt16LE(22) !== 1 || b.readUInt16LE(34) !== 16) throw new Error(name + ': not 16-bit mono')
      const pcm = SoundSheet.data(b)
      if (parts.length) {
        const gap = Buffer.alloc(Math.round(GAP * rate) * 2)
        parts.push(gap)
        at += gap.length / 2
      }
      places[name] = { start: +(at / rate).toFixed(6), seconds: +(pcm.length / 2 / rate).toFixed(6) }
      parts.push(pcm)
      at += pcm.length / 2
    }
    const pcm = Buffer.concat(parts)
    const header = Buffer.alloc(HEADER)
    header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8)
    header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22)
    header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34)
    header.write('data', 36); header.writeUInt32LE(pcm.length, 40)
    const joined = path.join(work, path.basename(file, '.flac') + '.wav')
    fs.writeFileSync(joined, Buffer.concat([header, pcm]))
    execFileSync('flac', ['-s', '--best', '-f', joined, '-o', file])
    return places
  }

  // A WAV's sample data (its 'data' chunk)
  static data (b: Buffer): Buffer {
    for (let at = 12; at < b.length;) {
      const id = b.toString('ascii', at, at + 4)
      const size = b.readUInt32LE(at + 4)
      if (id === 'data') return b.subarray(at + 8, at + 8 + size)
      at += 8 + size + (size & 1)
    }
    throw new Error('no data chunk')
  }
}
