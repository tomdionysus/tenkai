// The stars the original sprinkles over some screens (its routine at $A81E): each a pixel given as a screen byte
// offset (160 bytes a line, the four planes 40 bytes apart), a bit and a colour, drawn only where the screen shows
// colour 1. Read from the title snapshot into remake/data/stars.json as [x, y, colour].
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const chip = fs.readFileSync(path.join(root, 'remake/data/start/chip.bin'))
const TABLE = 0xa870
const stars = []
for (let at = TABLE; ; at += 4) {
  const offset = chip.readUInt16BE(at)
  const bit = chip[at + 2]
  const colour = chip[at + 3]
  if (colour === 0) break
  stars.push([(offset % 160) * 8 + (7 - bit), Math.floor(offset / 160), colour & 15])
}
fs.writeFileSync(path.join(root, 'remake/data/stars.json'), JSON.stringify(stars))
console.log(stars.length + ' stars')
