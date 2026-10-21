// Compare the remake's station with the original's, tick by tick (tools/checks/station.ts; check.html runs
// the same check in a browser, drawing both sides as it goes).
//   npx tsx tools/stationcheck.ts build/mc/station-2500.json [ticks]
// WATCH=<id>, WATCH0, MAPS=<id>, HITS and DEBUG=<tick> in the environment print more.
import fs from 'fs'
import type { TableLoader } from '../common/types.ts'
import { stationCheck } from './checks/station.ts'

const root = new URL('..', import.meta.url).pathname
// The game's own data files, as the tools wrote them
const data: TableLoader = (n) => JSON.parse(fs.readFileSync(root + 'data/' + n + '.json', 'utf8'))
const [file, limit] = [process.argv[2], Number(process.argv[3] || 1e9)]
const check = stationCheck(JSON.parse(fs.readFileSync(file, 'utf8')), data, { limit, env: process.env, log: console.log })
while (check.step());
for (const line of check.report()) console.log(line)
