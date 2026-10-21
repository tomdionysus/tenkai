// The officer dossier (src/Dossier.ts) against the emulator, pixel for pixel, headless:
//   npx tsx tools/dossiercheck.ts [officer]
// For each picture tools/dossier.py captured (one a pass, as the dossier types out), the remake draws the same pass
// from the same counter and bar lengths and the palette numbers are compared. The emulator's screen shows the pass
// drawn before the counter it reads, so the remake draws with the counter of the picture before.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Dossier } from '../src/Dossier.ts'
import { StatBars } from '../src/StatBars.ts'
import type { DossierData, MessagesData, ScreensData } from '../common/types.ts'

/** A picture tools/dossier.py captured: the screen (base64, a palette number a pixel), the counter and the bars. */
interface DossierPicture {
  screen: string
  counter: number
  bars: number[]
}

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
// The game's own data files and the captures, as the tools wrote them
const json = (p: string): unknown => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))
const data = json('data/dossier.json') as DossierData
const messages = json('data/messages.json') as MessagesData
const bars = (json('data/screens.json') as ScreensData).bars.colours
const only = process.argv[2] === undefined ? null : Number(process.argv[2])

let failed = 0
for (let k = 0; k < 3; k++) {
  if (only !== null && k !== only) continue
  const { pictures } = json(`build/dossier/verify-${k}.json`) as { pictures: DossierPicture[] }
  const statBars = new StatBars(bars)
  const dossier = new Dossier(data, messages, statBars)
  dossier.open(k, 0, capturedStats(k))
  let same = 0
  let first: { picture: number, counter: number, differ: number, at: number[] } | null = null
  for (let i = 1; i < pictures.length; i++) {
    const before = pictures[i - 1]
    const want = Buffer.from(pictures[i].screen, 'base64')
    // The pass that made picture i: from the counter and bars the picture before shows
    dossier.counter = before.counter - 1
    statBars.lengths = before.bars.slice()
    dossier.pass()
    let differ = 0
    let at: number[] | null = null
    for (let p = 0; p < want.length; p++) {
      if (want[p] !== dossier.pixels[p]) {
        if (!at) at = [p % 320, Math.floor(p / 320), want[p], dossier.pixels[p]]
        differ++
      }
    }
    if (!differ) same++
    else if (!first && at) first = { picture: i, counter: pictures[i].counter, differ, at }
  }
  const total = pictures.length - 1
  console.log(`officer ${k}: ${same} of ${total} passes identical` + (first ? `; first difference at picture ${first.picture} (counter ${first.counter}): ${first.differ} pixels, the first at (${first.at[0]}, ${first.at[1]}) ${first.at[2]} wanted, ${first.at[3]} drawn` : ''))
  if (same !== total) failed++
}
process.exit(failed ? 1 : 0)

// The officer's saved stats as tools/dossier.py read them ($1F73A + 4k; the commander state's, if the capture is
// older than the field)
function capturedStats (k: number): number[] {
  const d = json('build/dossier/data.json') as { stats?: number[][] }
  return d.stats ? d.stats[k].slice(0, 3) : [[255, 192, 255], [192, 255, 192], [255, 224, 192]][k]
}
