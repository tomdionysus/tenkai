// The client's asset port in Node: remake/data's JSON files and pictures (as IndexedSurfaces of colour numbers), for
// the checks that draw the page's screens with the client's own painters.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { IndexedSurface } from '../../../../index.js'
import { Png } from './Png.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

export class ClientFiles {
  static get root () { return root }

  json (file) {
    return JSON.parse(fs.readFileSync(path.join(root, 'remake', file), 'utf8'))
  }

  picture (file) {
    const n = Png.numbers(path.join(root, 'remake', file))
    return new IndexedSurface({ width: n.width, height: n.height, transparent: true, pixels: n.pixels })
  }
}
