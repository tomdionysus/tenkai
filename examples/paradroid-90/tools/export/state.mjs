// Where the game stands at the start of its title, read from the title snapshot's memory (remake/data/start, made by
// tools/export/start.mjs) into remake/data/start.json: every concept's values (see OriginalState.start), the deck's
// overlay pictures by their number on the overlay sheet (overlays.json; none is null), the text cursor's font by name,
// and no texts (texts.json holds them as the game starts). The server's game starts from it.
//
//   node tools/export/state.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Memory } from '../original/Memory.js'
import { Names } from '../../remake/src/Names.js'
import { OriginalState } from '../original/OriginalState.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const data = (file) => fs.readFileSync(path.join(root, 'remake/data', file))
const names = new Names(JSON.parse(data('names.json')))
const memory = new Memory({ chip: data('start/chip.bin'), slow: data('start/slow.bin') })
const state = new OriginalState({ memory, names }).start()
const fonts = JSON.parse(data('fonts.json')).fonts
const { fontAt, ...text } = state.text
const font = fonts.find((f) => parseInt(f.place, 16) === fontAt)
if (!font) throw new Error('the text cursor\'s font is not exported')
state.text = Object.assign(text, { font: font.name })
delete state.texts
const pictures = JSON.parse(data('overlays.json')).places
for (const o of Object.values(state.deck.overlays)) {
  if (!o.picture) { o.picture = null; continue }
  o.picture = pictures.indexOf(o.picture)
  if (o.picture < 0) throw new Error('an overlay picture not on the sheet')
}
fs.writeFileSync(path.join(root, 'remake/data/start.json'), JSON.stringify(state))
console.log(`start.json: ${Object.keys(state).length} concepts, ${state.mobs.mobs.length} mobs, ${fs.statSync(path.join(root, 'remake/data/start.json')).size} bytes`)
