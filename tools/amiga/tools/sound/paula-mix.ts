// Mixes an emulator audio log (native/a500's `audio <path>`) to a WAV through the Paula model.
//
//   npx tsx tools/sound/paula-mix.ts <log> <chip.bin> <out.wav> [from-frame] [to-frame] [channels e.g. 0123]
import fs from 'fs'
import { AudioLog } from './AudioLog.ts'
import { PaulaMixer } from './PaulaMixer.ts'
import { WavFile } from './WavFile.ts'

const [logPath, chipPath, out, from, to, channels = '0123'] = process.argv.slice(2)
if (!out) {
  console.log('usage: paula-mix.ts <log> <chip.bin> <out.wav> [from-frame] [to-frame] [channels]')
  process.exit(2)
}
const log = new AudioLog(fs.readFileSync(logPath, 'utf8'))
const ev = log.events
const start = from !== undefined ? AudioLog.frame(Number(from)) : ev[0][0]
const end = to !== undefined ? AudioLog.frame(Number(to)) : ev[ev.length - 1][0] + AudioLog.FRAME
const mixer = new PaulaMixer({ chip: new Uint8Array(fs.readFileSync(chipPath)), channels: [...channels].map(Number) })
const samples = mixer.mix(ev, start, end)
fs.writeFileSync(out, WavFile.pcm16(samples, mixer.rate, 2))
console.log(out + ': ' + (samples.length / 2 / mixer.rate).toFixed(2) + ' s')
