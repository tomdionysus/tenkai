// Keeps the remake's source free of the original's addresses: fails if any file in remake/src names a routine
// (F_1D72, L_2D04) or a memory address ($18F6A). Where a rule came from is in notes/sources/ instead.
//
//   node tools/noaddresses.mjs        (run from local/wreckers)
import fs from 'fs'

const DIR = 'remake/src/'
const ADDRESS = /F_[0-9A-F]{4,5}|L_[0-9A-F]{4,5}|\$[0-9A-F]{3,5}\b/
let found = 0
for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.js'))) {
  fs.readFileSync(DIR + f, 'utf8').split('\n').forEach((line, i) => {
    if (ADDRESS.test(line)) {
      found++
      console.log(`${DIR}${f}:${i + 1}: ${line.trim()}`)
    }
  })
}
console.log(found ? `${found} lines name addresses` : 'no addresses')
process.exit(found ? 1 : 0)
