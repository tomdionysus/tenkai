// Compare the remake's station with the original's, tick by tick (tools/checks/station.js; remake/check.html runs
// the same check in a browser, drawing both sides as it goes).
//   node tools/stationcheck.mjs build/mc/station-2500.json [ticks]
// WATCH=<id>, WATCH0, MAPS=<id>, HITS and DEBUG=<tick> in the environment print more.
import fs from 'fs'
import { stationCheck } from './checks/station.js'

const root = new URL('..', import.meta.url).pathname
const data = (n) => JSON.parse(fs.readFileSync(root + 'remake/data/' + n + '.json'))
const [file, limit] = [process.argv[2], Number(process.argv[3] || 1e9)]
const check = stationCheck(JSON.parse(fs.readFileSync(file)), data, { limit, env: process.env, log: console.log })
while (check.step());
for (const line of check.report()) console.log(line)
