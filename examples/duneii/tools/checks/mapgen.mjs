// Prints the remake's maps as JSON, { seed: [4096 ground tiles] }, for the seeds given (mapcheck.py runs it).
//
//   node tools/checks/mapgen.mjs <seed> ...
import fs from 'fs'
import { MapGenerator } from '../../common/MapGenerator.js'
import { Random } from '../../common/Random.js'

const iconMap = JSON.parse(fs.readFileSync(new URL('../../data/iconmap.json', import.meta.url), 'utf8')).words
const generator = new MapGenerator({ iconMap, random: new Random() })
const out = {}
for (const s of process.argv.slice(2)) out[s] = Array.from(generator.generate(Number(s)).ground)
process.stdout.write(JSON.stringify(out))
