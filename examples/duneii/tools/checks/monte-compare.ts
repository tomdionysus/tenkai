// The Monte Carlo runs of the original (monte-original.ts) and the remake (monte-remake.ts) set against each
// other as distributions: at every bucket of game time, for each house, the units on the map, their hit points in
// all and how far they have moved from where they started (mean tiles), as the mean and spread over the runs; and
// the times of the first damage and each house's first loss. A measure differs when Welch's t passes 3: the
// remake's runs and the original's are then unlikely to come from the same game.
//
//   npx tsx tools/checks/monte-compare.ts <dir> [bucket-seconds 10]

import fs from 'fs'
import path from 'path'

/** A unit as both sides sample it. */
interface SampledUnit {
  index: number
  house: number
  x: number
  y: number
  hp: number
  onMap: boolean
}

/** A sample of a run: the game timer and the units. */
interface Sample {
  timer: number
  units: SampledUnit[]
}

/** A run: its header line and its samples. */
interface Run {
  header: unknown
  samples: Sample[]
}

/** What is measured of a house at a bucket. */
type Measure = 'units' | 'hp' | 'moved'

/** One run's measures: by bucket and house, and its first events. */
interface Measures {
  buckets: Record<number, Record<number, Record<Measure, number>>>
  firstDamage: number | null
  firstLoss: Record<number, number>
}

/** A measure over the runs: how many, the mean and the spread. */
interface Stats {
  n: number
  mean: number
  sd: number
}

const [dir, bucket = '10'] = process.argv.slice(2)
if (!dir) {
  console.log('usage: monte-compare.ts <dir> [bucket-seconds]')
  process.exit(2)
}
const step = Number(bucket) * 50
const load = (prefix: string): Run[] => fs.readdirSync(dir).filter((f) => f.startsWith(prefix + '-') && f.endsWith('.jsonl')).sort().map((f) => {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Sample)
  return { header: lines[0], samples: lines.slice(1) }
})
const sides = { original: load('original'), remake: load('remake') }

// One run's measures: by bucket and house, and its first events
const measure = (run: Run): Measures => {
  const start = new Map(run.samples[0].units.map((u) => [u.index, u]))
  const houses = new Set(run.samples[0].units.map((u) => u.house))
  const t0 = run.samples[0].timer
  const out: Measures = { buckets: {}, firstDamage: null, firstLoss: {} }
  const hp0 = new Map(run.samples[0].units.map((u) => [u.index, u.hp]))
  for (const s of run.samples) {
    const t = s.timer - t0
    const alive = new Set(s.units.filter((u) => u.onMap).map((u) => u.index))
    if (out.firstDamage === null && s.units.some((u) => hp0.has(u.index) && u.hp < (hp0.get(u.index) as number))) out.firstDamage = t
    for (const h of houses) {
      const lost = [...start.values()].some((u) => u.house === h && !s.units.some((v) => v.index === u.index))
      if (lost && out.firstLoss[h] === undefined) out.firstLoss[h] = t
    }
    if (t % step !== 0 && Math.floor(t / step) === Math.floor((t - 10) / step)) continue
    const b = Math.floor(t / step) * step
    if (out.buckets[b]) continue
    out.buckets[b] = {}
    for (const h of houses) {
      const mine = s.units.filter((u) => u.house === h && u.onMap)
      const moved = mine.filter((u) => start.has(u.index)).map((u) => {
        const o = start.get(u.index) as SampledUnit
        return Math.max(Math.abs(u.x - o.x), Math.abs(u.y - o.y)) / 256
      })
      out.buckets[b][h] = { units: mine.length, hp: mine.reduce((a, u) => a + u.hp, 0), moved: moved.length ? moved.reduce((a, d) => a + d, 0) / moved.length : 0 }
    }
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
  const se = Math.sqrt((a.sd ** 2) / Math.max(1, a.n) + (b.sd ** 2) / Math.max(1, b.n))
  if (se === 0) return a.mean === b.mean ? 0 : Infinity
  return Math.abs(a.mean - b.mean) / se
}
const show = (s: Stats) => (isNaN(s.mean) ? '   -    ' : s.mean.toFixed(1).padStart(6) + '±' + s.sd.toFixed(1).padEnd(5))

const m = { original: sides.original.map(measure), remake: sides.remake.map(measure) }
console.log('runs: original ' + m.original.length + ', remake ' + m.remake.length)
const houses = [...new Set(sides.original.concat(sides.remake).flatMap((r) => r.samples[0].units.map((u) => u.house)))].sort()
const buckets = [...new Set(m.original.concat(m.remake).flatMap((r) => Object.keys(r.buckets).map(Number)))].sort((a, b) => a - b)
let flagged = 0
for (const key of ['units', 'hp', 'moved'] as const) {
  console.log('\n' + key + ' by house (original | remake, mean±sd; * Welch t > 3)')
  for (const b of buckets) {
    const row = ['t ' + String(b / 50).padStart(4) + 's']
    for (const h of houses) {
      const o = stats(m.original.map((r) => r.buckets[b] && r.buckets[b][h] ? r.buckets[b][h][key] : null))
      const r = stats(m.remake.map((x) => x.buckets[b] && x.buckets[b][h] ? x.buckets[b][h][key] : null))
      const t = welch(o, r)
      if (t > 3) flagged++
      row.push('h' + h + ' ' + show(o) + '|' + show(r) + (t > 3 ? '*' : ' '))
    }
    console.log(row.join('  '))
  }
}
console.log('\nfirst events (seconds; original | remake; runs where it happened)')
const sec = (s: Stats): Stats => ({ n: s.n, mean: s.mean / 50, sd: s.sd / 50 })
const fd = [stats(m.original.map((r) => r.firstDamage)), stats(m.remake.map((r) => r.firstDamage))]
console.log('first damage   ' + show(sec(fd[0])) + ' (' + fd[0].n + ') | ' + show(sec(fd[1])) + ' (' + fd[1].n + ')' + (welch(fd[0], fd[1]) > 3 ? ' *' : ''))
for (const h of houses) {
  const fl = [stats(m.original.map((r) => r.firstLoss[h])), stats(m.remake.map((r) => r.firstLoss[h]))]
  console.log('h' + h + ' first loss ' + show(sec(fl[0])) + ' (' + fl[0].n + ') | ' + show(sec(fl[1])) + ' (' + fl[1].n + ')' + (welch(fl[0], fl[1]) > 3 ? ' *' : ''))
}
console.log('\n' + flagged + ' measures differ')
