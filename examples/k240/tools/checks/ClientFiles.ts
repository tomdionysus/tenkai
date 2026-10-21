// The client's asset port in Node: data's JSON files and pictures (as IndexedSurfaces of colour numbers), for
// the checks that draw the page's screens with the client's own painters.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { IndexedSurface } from '../../../../index.ts'
import { Png } from './Png.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

export class ClientFiles {
  static get root () { return root }

  json (file: string): unknown {
    return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))
  }

  picture (file: string): IndexedSurface {
    const n = Png.numbers(path.join(root, file))
    return new IndexedSurface({ width: n.width, height: n.height, transparent: true, pixels: n.pixels })
  }
}
