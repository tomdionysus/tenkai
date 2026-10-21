// The effects joined into one FLAC (remake/data/sounds/effects.flac, see SoundSheet) from their own FLACs, each
// effect's start and length in it written into sounds.json beside its priority, the separate files removed. The
// sound exporter (sounds.mjs) does the same as it renders them; this takes the files already there.
//
//   node tools/export/effects.mjs
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { OriginalGame } from '../checks/OriginalGame.mjs'
import { SoundSheet } from './SoundSheet.mjs'

const root = OriginalGame.root
const dir = path.join(root, 'remake/data/sounds')
const work = path.join(root, 'build/sound')
fs.mkdirSync(work, { recursive: true })
const index = JSON.parse(fs.readFileSync(path.join(root, 'remake/data/sounds.json'), 'utf8'))
const numbers = Object.keys(index.effects).map(Number).sort((a, b) => a - b)
const sounds = numbers.map((n) => {
  const wav = path.join(work, `effect-${n}.wav`)
  execFileSync('flac', ['-s', '-d', '-f', path.join(dir, `effect-${n}.flac`), '-o', wav])
  return { name: String(n), wav }
})
const places = SoundSheet.join(sounds, path.join(dir, 'effects.flac'), work)
for (const n of numbers) Object.assign(index.effects[n], places[n])
fs.writeFileSync(path.join(root, 'remake/data/sounds.json'), JSON.stringify(index, null, 1) + '\n')
for (const n of numbers) fs.unlinkSync(path.join(dir, `effect-${n}.flac`))
console.log(numbers.length, 'effects joined into effects.flac')
