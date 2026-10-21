// Render every room's background, with its objects in state 1, to build/rooms/NNN.png
import fs from 'fs'
import path from 'path'
import { Resources } from '../src/resources.ts'
import { decodeImage } from '../src/gfx.ts'
import { writePNG } from './png.ts'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const base = path.join(__dirname, '..', 'build')
const res = new Resources(fs.readFileSync(path.join(base, 'classic/monkey2.000')), fs.readFileSync(path.join(base, 'classic/monkey2.001')))
const only = process.argv.slice(2).map(Number)
for (const n of Object.keys(res.roomOffsets).map(Number)) {
  if (only.length && !only.includes(n)) continue
  const room = res.room(n)!
  const t0 = Date.now()
  const bg = decodeImage(room.data, room.image!, room.width!, room.height!, room.transparent, room.numZBuffer!)
  const px = bg.pixels.slice()
  for (const o of room.objects) {
    const im = o.images[1]
    if (!im || !o.width || !o.height) continue
    const img = decodeImage(room.data, im, o.width, o.height, room.transparent, 0)
    for (let y = 0; y < o.height; y++) {
      for (let x = 0; x < o.width; x++) {
        const tx = o.x + x, ty = o.y + y
        if (tx >= room.width! || ty >= room.height!) continue
        if (img.opaque[y * o.width + x]) px[ty * room.width! + tx] = img.pixels[y * o.width + x]
      }
    }
  }
  const rgba = new Uint8Array(room.width! * room.height! * 4)
  for (let i = 0; i < px.length; i++) {
    const c = px[i] * 3
    rgba[i * 4] = room.palette![c]; rgba[i * 4 + 1] = room.palette![c + 1]; rgba[i * 4 + 2] = room.palette![c + 2]; rgba[i * 4 + 3] = 255
  }
  writePNG(path.join(base, 'rooms', String(n).padStart(3, '0') + '.png'), room.width!, room.height!, rgba)
  console.log(n, res.roomNames[n], room.width + 'x' + room.height, 'objects', room.objects.length, 'z', room.numZBuffer, (Date.now() - t0) + 'ms')
}
