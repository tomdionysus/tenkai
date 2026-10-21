// The Amiga Dune II's in-game sounds for the remake (notes/sound.md): every instrument of DUNEGAME.ENG (effects and
// speech) as a WAV at the rate its note 60 plays at, and the program's effect table ($3b200: note, program,
// duration, velocity per id) with its spoken phrases ($3b364) as data/sound/effects.json, each effect's rate
// relative to its WAV. Also the in-game ambient track (19): its looped instrument's notes and loop.
//
//   npx tsx tools/export-sound.ts

import fs from 'fs'
import path from 'path'
import { MxtxFile } from '../../../tools/amiga/tools/westwood/MxtxFile.ts'
import { WavWriter } from '../../../tools/amiga/tools/westwood/WavWriter.ts'
import type { SoundEffect, SoundFile, SoundInstrument } from '../common/types.ts'

class SoundExport {
  declare root: string
  declare out: string

  constructor ({ root }: { root: string }) {
    this.root = root
    this.out = path.join(root, 'data/sound')
  }

  static get BASE (): number { return 0x1088 }
  static get EFFECTS (): number { return 0x3b200 }
  static get PHRASES (): number { return 0x3b364 }
  static get COUNT (): number { return 22 }
  static get MUSIC_TRACK (): number { return 19 }

  run (): void {
    const bank = new MxtxFile(fs.readFileSync(path.join(this.root, 'build/disks/1/DUNEGAME.ENG')))
    const program = fs.readFileSync(path.join(this.root, 'build/exe/hunks.bin'))
    const long = (address: number) => program.readUInt32BE(address - SoundExport.BASE)
    const word = (address: number) => program.readUInt16BE(address - SoundExport.BASE)
    fs.mkdirSync(this.out, { recursive: true })
    const instruments: Record<number, SoundInstrument> = {}
    for (const i of bank.instruments) {
      const rate = MxtxFile.rate(60, i.tune)
      const file = 'prog' + String(i.program).padStart(2, '0') + '.wav'
      fs.writeFileSync(path.join(this.out, file), WavWriter.pcm8(i.samples[0], rate))
      instruments[i.program] = { file, rate: Math.round(rate), attack: i.attack, loop: i.loop, tune: i.tune }
    }
    const effects: Record<number, SoundEffect> = {}
    for (let id = 1; id < SoundExport.COUNT; id++) {
      const at = SoundExport.EFFECTS + id * 16
      const note = long(at)
      const prog = long(at + 4)
      if (!instruments[prog]) continue
      effects[id] = { program: prog, note, rate: Math.pow(2, (note - 60) / 12), duration: long(at + 8), velocity: long(at + 12) }
    }
    // Phrases: ids 1, 14 and 15 play a row of parts, last to first (F_211e)
    const phrases: Record<number, number[]> = {}
    for (const [id, row] of [[1, 0], [14, 2], [15, 3]]) {
      const parts = [0, 1, 2].map((k) => word(SoundExport.PHRASES + row * 6 + k * 2))
      phrases[id] = parts.reverse()
    }
    const music = bank.tracks[SoundExport.MUSIC_TRACK].filter((e) => e.a < 0x80).map((e) => ({ note: e.a, channel: e.b & 15, duration: e.data }))
    const json: SoundFile = {
      note: 'From tools/export-sound.ts (notes/sound.md): instruments of DUNEGAME.ENG by program (WAV at the rate note 60 plays; attack and loop in samples), the program\'s effects by the Amiga\'s own id (rate relative to the WAV), phrases (ids played as a row of parts), and the in-game ambient track\'s notes.',
      instruments,
      effects,
      phrases,
      music
    }
    fs.writeFileSync(path.join(this.out, 'effects.json'), JSON.stringify(json, null, 1))
    console.log(Object.keys(instruments).length + ' instruments, ' + Object.keys(effects).length + ' effects, phrases ' + JSON.stringify(phrases) + ', music notes ' + JSON.stringify(music))
  }
}

new SoundExport({ root: new URL('..', import.meta.url).pathname }).run()
