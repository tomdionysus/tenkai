// The explosions' command lists (data/explosions.json), from the Amiga program's own table: twenty pointers at
// $3de70, one per explosion type (the unit table's explosionType), each to a list of words, the command in the top
// four bits and its parameter in the low twelve, ending at 0. In type order the lists are OpenDUNE's step for step
// (checked: all twenty), but the sounds are the Amiga's own ids (7, the explosion, for nearly all; 0 none). Each
// command [name, parameter]; timeouts in GUI ticks; MOVE_Y_POSITION's parameter signed.
//
//   npx tsx tools/export-explosions.ts

import fs from 'fs'
import path from 'path'
import type { ExplosionCommand, ExplosionsFile } from '../common/types.ts'

class ExplosionExport {
  declare root: string

  constructor ({ root }: { root: string }) {
    this.root = root
  }

  // The image's offsets are listing addresses less this (build/exe/hunks.bin from $1088)
  static get BASE (): number { return 0x1088 }
  static get TABLE (): number { return 0x3de70 }
  static get TYPES (): number { return 20 }
  // The Amiga's command numbers (4 sets the sprite as 1 does, where OpenDUNE's second SET_SPRITE stands)
  static get COMMANDS (): Record<number, string> {
    return {
      0: 'STOP', 1: 'SET_SPRITE', 2: 'SET_TIMEOUT', 3: 'SET_RANDOM_TIMEOUT', 4: 'SET_SPRITE', 7: 'MOVE_Y_POSITION',
      8: 'TILE_DAMAGE', 9: 'PLAY_VOICE', 10: 'SCREEN_SHAKE', 11: 'SET_ANIMATION', 13: 'BLOOM_EXPLOSION'
    }
  }

  list (image: Buffer, address: number): ExplosionCommand[] {
    const commands: ExplosionCommand[] = []
    let at = address - ExplosionExport.BASE
    for (;;) {
      const word = image.readUInt16BE(at)
      at += 2
      const code = word >> 12
      let parameter = word & 0xfff
      if (code === 7 && parameter & 0x800) parameter -= 0x1000
      const name = ExplosionExport.COMMANDS[code]
      if (!name) throw new Error('unknown explosion command ' + code + ' at $' + (at - 2 + ExplosionExport.BASE).toString(16))
      commands.push([name, parameter])
      if (word === 0) return commands
    }
  }

  run (): void {
    const image = fs.readFileSync(path.join(this.root, 'build/exe/hunks.bin'))
    const lists: ExplosionCommand[][] = []
    for (let t = 0; t < ExplosionExport.TYPES; t++) lists.push(this.list(image, image.readUInt32BE(ExplosionExport.TABLE - ExplosionExport.BASE + 4 * t)))
    const out: ExplosionsFile = { note: 'From tools/export-explosions.ts: the explosion types\' command lists, the Amiga program\'s own (its table at $3de70; OpenDUNE\'s lists with the Amiga\'s sound ids). Timeouts in GUI ticks.', types: lists }
    fs.writeFileSync(path.join(this.root, 'data/explosions.json'), JSON.stringify(out, null, 1))
    console.log(lists.length + ' explosion types')
  }
}

new ExplosionExport({ root: new URL('..', import.meta.url).pathname }).run()
