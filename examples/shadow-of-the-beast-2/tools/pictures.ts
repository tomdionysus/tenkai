// Shadow of the Beast II's full pictures: the title, the pictures shown while a place loads, the game over and the
// ending, from the game's files (as tools/files.py unpacks them into build/files/) and their palettes from file 62's
// tables (in data/objects/common.bin, written by tools/objects.ts). notes/flow.md says when each is shown.
//
// Each picture is five planes one after another, a row of each plane 40 bytes (320 wide) or 32 (256 wide); its
// palette 31 colours (1 to 31; colour 0 is black).
//
// Writes:
//
//   data/pictures/<name>.png     the picture in the Amiga's colour numbers (0 to 31), with its palette
//   data/pictures.json           { <name>: { file, width, height, palette } }: palette the 32 colours ($RGB words)
//   data/pictures/title-pieces.bin  file 12 as the title loads it to $70400: the pieces it blits over its picture
//                                (five planes each, one after another), which src/TitleMode.ts reads by address
//
//   npx tsx tools/pictures.ts

import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import PNG from '../../../lib/PNG.ts'

const GAME = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const DATA = path.join(GAME, 'data')
const FILES = path.join(GAME, 'build', 'files')

/** Each picture: its file, its size, and its palette's address in file 62's tables */
const PICTURES: Record<string, { file: number, width: number, height: number, palette: number }> = {
  title: { file: 11, width: 320, height: 200, palette: 0x44fd2 },
  'cave-mouth': { file: 1, width: 256, height: 160, palette: 0x44efe },
  doorkeeper: { file: 36, width: 256, height: 160, palette: 0x44f18 },
  boat: { file: 40, width: 256, height: 160, palette: 0x44f56 },
  'game-over': { file: 51, width: 320, height: 200, palette: 0x44f94 },
  ending: { file: 54, width: 320, height: 200, palette: 0x45010 }
}

const PLANES = 5

function main (): void {
  const common = fs.readFileSync(path.join(DATA, 'objects', 'common.bin'))
  const { common: [base] } = JSON.parse(fs.readFileSync(path.join(DATA, 'objects.json'), 'utf8')) as { common: [number, number] }
  const word = (a: number): number => (common[a - base] << 8) | common[a - base + 1]
  fs.mkdirSync(path.join(DATA, 'pictures'), { recursive: true })
  const out: Record<string, unknown> = {}
  for (const [name, p] of Object.entries(PICTURES)) {
    const file = path.join(FILES, String(p.file).padStart(2, '0') + '.unpacked.bin')
    const bytes = fs.readFileSync(fs.existsSync(file) ? file : file.replace('.unpacked', ''))
    const row = p.width / 8
    const plane = row * p.height
    const data = new Uint8Array(p.width * p.height)
    for (let y = 0; y < p.height; y++) {
      for (let x = 0; x < p.width; x++) {
        let v = 0
        for (let k = 0; k < PLANES; k++) v |= ((bytes[k * plane + y * row + (x >> 3)] >> (7 - (x & 7))) & 1) << k
        data[y * p.width + x] = v
      }
    }
    const colours = [0, ...Array.from({ length: 31 }, (_, i) => word(p.palette + i * 2) & 0xfff)]
    const rgb = colours.flatMap((c) => [((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17])
    fs.writeFileSync(path.join(DATA, 'pictures', name + '.png'), PNG.encode({ width: p.width, height: p.height, data, palette: rgb }, (b: Uint8Array) => new Uint8Array(zlib.deflateSync(b))))
    out[name] = { file: p.file, width: p.width, height: p.height, palette: colours }
    console.log(name + ': file ' + p.file + ', ' + bytes.length + ' bytes')
  }
  fs.writeFileSync(path.join(DATA, 'pictures.json'), JSON.stringify(out))
  fs.copyFileSync(path.join(FILES, '12.unpacked.bin'), path.join(DATA, 'pictures', 'title-pieces.bin'))
}

main()
