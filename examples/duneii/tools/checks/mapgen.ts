// Prints the remake's maps as JSON, { seed: [4096 ground tiles] }, for the seeds given (mapcheck.py runs it).
//
//   npx tsx tools/checks/mapgen.ts <seed> ...
import fs from 'fs'
import { MapGenerator } from '../../common/MapGenerator.ts'
import { Random } from '../../common/Random.ts'

const iconMap = JSON.parse(fs.readFileSync(new URL('../../data/iconmap.json', import.meta.url), 'utf8')).words
const generator = new MapGenerator({ iconMap, random: new Random() })
const out: Record<string, number[]> = {}
for (const s of process.argv.slice(2)) out[s] = Array.from(generator.generate(Number(s)).ground)
process.stdout.write(JSON.stringify(out))
