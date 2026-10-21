// The Monte Carlo runs of the original (monte-original.ts) and the remake (monte-remake.ts) set against each other
// as distributions over the runs: at every bucket of days, the aliens' colonies, their population, their buildings
// standing and going up (and by type), their ships (and by code), the ships away from their colonies, the missiles in
// store and queued, the player's money; and the days of the decisions, of the player's first colony becoming known
// to the aliens, and of the game's end. A measure differs when Welch's t passes 3: the remake's runs and the
// original's are then unlikely to come from the same game.
//
//   npx tsx tools/checks/monte-compare.ts <dir> [bucket-days 25]
import fs from 'fs'
import path from 'path'
import type { AlienFacts } from './OriginalAliens.ts'
import type { Play } from './PlayActions.ts'

/** A run's first line: how it was started. */
export interface MonteHeader {
  delay?: number
  state: string
  play?: Play | null
}

/** A run's day: the aliens' decision counter, and every few days what the game shows of them. */
export interface MonteDay {
  day: number
  counter: number
  facts?: AlienFacts
}

/** A run's measures: by bucket of days, and its dated events. */
interface Measures {
  buckets: Record<number, Record<string, number>>
  decisions: number[]
  known: number | null
  end: number
}

/** A measure over the runs: how many, the mean and the deviation. */
interface Stats {
  n: number
  mean: number
  sd: number
}

const [dir, bucket = '25'] = process.argv.slice(2)
if (!dir) {
  console.log('usage: monte-compare.ts <dir> [bucket-days]')
  process.exit(2)
}
const step = Number(bucket)
const load = (prefix: string): { header: MonteHeader, days: MonteDay[] }[] => fs.readdirSync(dir).filter((f) => f.startsWith(prefix + '-') && f.endsWith('.jsonl')).sort().map((f) => {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  return { header: lines[0], days: lines.slice(1) }
})
const sides = { original: load('original'), remake: load('remake') }

const sum = <T>(list: T[], f: (x: T) => number): number => list.reduce((a, x) => a + f(x), 0)
// One run's measures: by bucket, and its dated events
const measure = (run: { header: MonteHeader, days: MonteDay[] }): Measures => {
  const out: Measures = { buckets: {}, decisions: [], known: null, end: run.days.length ? run.days[run.days.length - 1].day : 0 }
  let before: number | null = null
  for (const d of run.days) {
    // A decision day: the counter come round to 0 (a day held at 0, as after the authorisation screen, counts once)
    if (d.counter === 0 && before !== 0) out.decisions.push(d.day)
    before = d.counter
    if (!d.facts) continue
    if (d.facts.known && out.known === null) out.known = d.day
    if (d.day % step !== 0) continue
    const f = d.facts
    const m: Record<string, number> = {
      colonies: f.aliens.length,
      population: sum(f.aliens, (a) => a.population),
      standing: sum(f.aliens, (a) => a.standing),
      going: sum(f.aliens, (a) => a.going),
      ships: Object.values(f.ships).reduce((a, b) => a + b, 0),
      away: f.away,
      store: sum(f.aliens, (a) => a.store),
      queue: sum(f.aliens, (a) => a.queue),
      money: f.money / 1000
    }
    for (const [code, n] of Object.entries(f.ships)) m['ship ' + code] = n
    for (const a of f.aliens) for (const [t, n] of Object.entries(a.built)) m['type ' + t] = (m['type ' + t] || 0) + n
    out.buckets[d.day] = m
  }
  return out
}
const stats = (values: (number | null | undefined)[]): Stats => {
  const v = values.filter((x): x is number => x !== null && x !== undefined)
  const n = v.length
  const mean = n ? v.reduce((a, b) => a + b, 0) / n : NaN
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0
  return { n, mean, sd }
}
const welch = (a: Stats, b: Stats): number => {
  if (!a.n || !b.n) return 0
  const se = Math.sqrt((a.sd ** 2) / a.n + (b.sd ** 2) / b.n)
  if (se === 0) return a.mean === b.mean ? 0 : Infinity
  return Math.abs(a.mean - b.mean) / se
}
const show = (s: Stats): string => (isNaN(s.mean) ? '    -      ' : (s.mean.toFixed(1) + '±' + s.sd.toFixed(1)).padStart(11))

const m = { original: sides.original.map(measure), remake: sides.remake.map(measure) }
console.log('runs: original ' + m.original.length + ', remake ' + m.remake.length)
const buckets = [...new Set(m.original.concat(m.remake).flatMap((r) => Object.keys(r.buckets).map(Number)))].sort((a, b) => a - b)
const keys = [...new Set(m.original.concat(m.remake).flatMap((r) => Object.values(r.buckets).flatMap((b) => Object.keys(b))))]
const order = ['colonies', 'population', 'standing', 'going', 'ships', 'away', 'store', 'queue', 'money']
keys.sort((a, b) => (order.includes(a) ? order.indexOf(a) : 99) - (order.includes(b) ? order.indexOf(b) : 99) || a.localeCompare(b, 'en', { numeric: true }))
let flagged = 0
const flags = []
console.log('\nby day (original | remake, mean±sd over the runs that reached the day; a missing count is 0; * Welch t > 3)')
console.log('day'.padEnd(18) + buckets.map((b) => String(b).padStart(25)).join(''))
for (const key of keys) {
  const row = [key.padEnd(18)]
  for (const b of buckets) {
    const pick = (r: Measures): number | null => (r.buckets[b] ? r.buckets[b][key] || 0 : null)
    const o = stats(m.original.map(pick))
    const r = stats(m.remake.map(pick))
    const t = welch(o, r)
    if (t > 3) {
      flagged++
      flags.push(key + ' on day ' + b)
    }
    row.push((show(o) + '|' + show(r) + (t > 3 ? '*' : ' ')).padStart(25))
  }
  console.log(row.join(''))
}
const dated: [string, (r: Measures) => number | null][] = [
  ['decisions', (r) => r.decisions.length],
  ['first decision', (r) => r.decisions[0] ?? null],
  ['player known', (r) => r.known],
  ['last day', (r) => r.end]
]
console.log('\nevents (days; original | remake; runs where it happened)')
for (const [name, f] of dated) {
  const o = stats(m.original.map(f))
  const r = stats(m.remake.map(f))
  const t = welch(o, r)
  if (t > 3) {
    flagged++
    flags.push(name)
  }
  console.log(name.padEnd(16) + show(o) + ' (' + o.n + ') | ' + show(r) + ' (' + r.n + ')' + (t > 3 ? ' *' : ''))
}
console.log('\n' + flagged + ' measures differ' + (flags.length ? ': ' + flags.join(', ') : ''))
