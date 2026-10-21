// Lines up the original's random draws (original-draws.ts: the emulator's log of every call of the generator)
// with the remake's (remake-draws.ts), from the original's state at the belt's layout (f8 09 f6) on: each draw's n
// and caller side by side, the first place they part shown with what came before and after, and a count by caller of
// each side's draws. Callers in the original are named by the listing's functions (the return addresses on the
// stack); draws made inside the interrupt (the screen shake) are marked.
//
// Also writes <dir>/passes.json: the frames of the original's passes, for remake-draws.ts to run the remake on,
// <dir>/beat.json: the frame of four the original's screen wobble comes on, and <dir>/interrupts.json: where on the
// chain of draws the interrupt drew.
//
//   npx tsx tools/checks/compare-draws.ts <dir> [context 12]          (BYDAY=2,3,... counts those days' draws by caller)
import fs from 'fs'
import path from 'path'
import { Random } from '../../common/Random.ts'
import type { RemakeDraw } from './remake-draws.ts'

/** One of the original's passes from the start on: its frame, and what came in it. */
export interface ReplayPass {
  frame: number
  day?: boolean
  moves?: boolean
  quarter?: boolean
  half?: boolean
  turn?: number
  scripts?: string[]
  steps?: string[]
}

/** A call in the original's log: where, the a6 register, the frame, n, the state, the interrupt, the callers. */
interface OriginalCall {
  pc: string
  a6: string
  frame: number
  n: number
  state: string
  interrupt: boolean
  by: string[]
  day?: number
  nudges?: number
}

const dir = path.resolve(process.argv[2] || 'build/draws')
const context = Number(process.argv[3] || 12)
const root = new URL('../../', import.meta.url).pathname

// The listing's functions: their start addresses, to name a return address
const starts: number[] = []
for (const f of fs.readdirSync(path.join(root, 'listings/game')).filter((f) => f.endsWith('.asm'))) {
  for (const line of fs.readFileSync(path.join(root, 'listings/game', f), 'utf8').split('\n')) {
    const m = line.match(/^F_([0-9a-f]{6}):/)
    if (m) starts.push(parseInt(m[1], 16))
  }
}
starts.sort((a, b) => a - b)
const fn = (addr: number): string | null => {
  let lo = 0
  let hi = starts.length - 1
  if (addr < starts[0]) return null
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= addr) lo = mid
    else hi = mid - 1
  }
  return 'F_' + starts[lo].toString(16)
}
const CODE_LO = 0xc089a8
const CODE_HI = 0xc089a8 + 0x1a9dc

// The original's log: the generator's calls, the new dates and the main loop's passes (the "p" field)
const RANDOM = 'c095b4'
const NEW_DATE = 'c1c8c0'
const PASS = 'c1c4fa'
const QUARTER = 'c1c54c'
const HALF = 'c1c57c'
const OTHERS = 'c15532'
const SCRIPT = 'c165ae'
const STEP = 'c166fc'
const lines = fs.readFileSync(path.join(dir, 'calls.txt'), 'utf8').trim().split('\n')
const all = lines.map((l): OriginalCall => {
  const p = l.split(' ')
  const longs = p.slice(5, 13).map((x) => parseInt(x, 16))
  const sr = parseInt(p[4], 16)
  const interrupt = (sr & 0x0700) !== 0
  const chain = longs.filter((a) => a >= CODE_LO && a < CODE_HI).map((a) => fn(a) + '@' + a.toString(16))
  const pc = p[15] === 'p' ? p[16] : RANDOM
  return { pc, a6: p[18], frame: Number(p[0]), n: parseInt(p[2], 16) & 0xffff, state: p[14].slice(2), interrupt, by: chain }
})
// The layout's first draw: f8 09 f6 in the scripted boot, or the state put in (SEED)
const SEED = (process.env.SEED || 'f809f6').padStart(6, '0')
const start = all.findIndex((d) => d.pc === RANDOM && d.state === SEED)
// Days since the start (the remake's clock.days) and the passes' frames from the start on
// A quarter makes way (`moves`: the half day's and the new day's flag, raised with the quarter's at their marks) when
// one of those marks came since the last quarter: the half day's is seen in the quarter's own pass; a new day that
// came while the pass was held (a warp's wobble, a message) is the next quarter's
let day = 0
const passes: ReplayPass[] = []
let pending = false
let quarterFrame = 0
for (const d of all.slice(start)) {
  const pass = passes[passes.length - 1]
  switch (d.pc) {
    case NEW_DATE:
      day++
      if (!pass) break
      pass.day = true
      if (pass.quarter && d.frame - quarterFrame <= 2) pass.moves = true
      else pending = true
      break
    case PASS: passes.push({ frame: d.frame }); break
    case QUARTER:
      if (!pass) break
      pass.quarter = true
      quarterFrame = d.frame
      if (pending) pass.moves = true
      pending = false
      break
    case HALF: if (pass) { pass.half = true; if (pass.quarter) pass.moves = true } break
    case OTHERS: if (pass) pass.turn = d.n & 3; break
    case SCRIPT: if (pass) (pass.scripts = pass.scripts || []).push(d.a6); break
    case STEP: if (pass) (pass.steps = pass.steps || []).push(d.a6); break
  }
  d.day = day
}
fs.writeFileSync(path.join(dir, 'passes.json'), JSON.stringify(passes))
// The beat of the frame interrupt's screen wobble (which frame of four its steps come on), for the replay
const wobble = all.find((d) => d.pc === RANDOM && d.interrupt && (d.by[0] || '').startsWith('F_c092d8'))
fs.writeFileSync(path.join(dir, 'beat.json'), JSON.stringify({ wobbleBeat: wobble ? wobble.frame & 3 : 0 }))
let original = all.filter((d) => d.pc === RANDOM)
const at = original.findIndex((d) => d.state === SEED)
if (at < 0) throw new Error('the layout state ' + SEED + ' is not in the log')
// The game's own sequence is one chain of states; the star field draws from a seed of its own and puts the state
// back, so its draws (off the chain) are left out
const hex = (bytes: number[]): string => bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
const step = (state: string): string => {
  const r = new Random([0, 2, 4].map((k) => parseInt(state.slice(k, k + 2), 16)))
  r.next(1)
  return hex(r.bytes)
}
const chain: OriginalCall[] = []
let expect = SEED
let aside = 0
// The ships' quick target pick moves the state's last byte on by 7 without a draw (the nudges are counted)
const nudged = (state: string, k: number): string => state.slice(0, 4) + ((parseInt(state.slice(4), 16) + 7 * k) & 255).toString(16).padStart(2, '0')
let nudges = 0
for (const d of original.slice(at)) {
  if (d.state !== expect) {
    const k = [1, 2, 3, 4, 5, 6, 7, 8].find((k) => nudged(expect, k) === d.state)
    if (!k) {
      aside++
      continue
    }
    d.nudges = k
    nudges += k
  }
  chain.push(d)
  expect = step(d.state)
}
original = chain
console.log(`(${aside} draws off the game's chain left out: the star field's; ${nudges} nudges)`)
// Where on the chain the frame interrupt drew (the screen's wobble): the replay makes its wobble's steps there, as the
// machine's timing put them between the game's own draws
// (each [index, whether the ships' target pick moved the state on just before it])
fs.writeFileSync(path.join(dir, 'interrupts.json'), JSON.stringify(original.map((d, i) => (d.interrupt ? [i, !!d.nudges] : null)).filter((x) => x)))

const remake: RemakeDraw[] = JSON.parse(fs.readFileSync(path.join(dir, 'remake.json'), 'utf8'))
const show = (o: OriginalCall | undefined, r: RemakeDraw | undefined): string => {
  const left = o ? `${o.interrupt ? 'I ' : ''}d${o.day} n${o.n} ${o.state} ${o.by.slice(0, 3).join(' < ')}` : '-'
  const right = r ? `${r.date} f${r.frame} n${r.n} ${r.state} ${r.by.slice(0, 3).join(' < ')}` : '-'
  return left.padEnd(70) + ' | ' + right
}
// In step while the states and the n asked for agree
let i = 0
while (i < original.length && i < remake.length && original[i].state === remake[i].state && original[i].n === (remake[i].n & 0xffff)) i++
console.log(`in step for ${i} draws (original ${original.length}, remake ${remake.length}), to ${original[i] ? 'day ' + original[i].day : 'the end'}`)
for (let k = Math.max(0, i - context); k < Math.min(Math.max(original.length, remake.length), i + context); k++) {
  console.log((k === i ? '>> ' : '   ') + show(original[k], remake[k]))
}

// Each side's draws by day and caller (the original's first caller, the remake's first two)
if (process.env.BYDAY) {
  const count = <D>(list: D[], key: (d: D) => number, name: (d: D) => string): Map<number, Record<string, number>> => {
    const m = new Map<number, Record<string, number>>()
    for (const d of list) {
      const k = key(d)
      let c = m.get(k)
      if (!c) m.set(k, c = {})
      const n = name(d)
      c[n] = (c[n] || 0) + 1
    }
    return m
  }
  const o = count(original, (d) => d.day ?? 0, (d) => (d.interrupt ? 'I ' : '') + (d.by[0] || '?').split('@')[0] + ' n' + d.n)
  const r = count(remake, (d) => d.day, (d) => d.by.slice(0, 2).join('<') + ' n' + d.n)
  const want = process.env.BYDAY.split(',').map(Number)
  for (const day of want) {
    console.log('day ' + day + ' original: ' + JSON.stringify(o.get(day) || {}))
    console.log('day ' + day + ' remake:   ' + JSON.stringify(r.get(day) || {}))
  }
}

// The day's work side by side: each day's draws but those of the passes (the ships' guns and their wandering, whose
// timing differs), as the callers and n in order; the days where they differ are listed
if (process.env.DAYWORK) {
  const PASS_ORIGINAL = ['F_c1945c', 'F_c1941c', 'F_c1940c', 'F_c19414', 'F_c19454', 'F_c19458', 'F_c19384', 'F_c193b8', 'F_c19490', 'F_c194fe', 'F_c195a8', 'F_c19614', 'F_c161be', 'F_c160d4', 'F_c16108', 'F_c1613c', 'F_c192de']
  const PASS_REMAKE = ['Combat.', 'Space.waypoint', 'Space.drift', 'SurfaceDamage.']
  const byDay = <D>(list: D[], key: (d: D) => number, name: (d: D) => string, skip: (d: D) => boolean): Map<number, string[]> => {
    const m = new Map<number, string[]>()
    for (const d of list) {
      if (skip(d)) continue
      const k = key(d)
      let names = m.get(k)
      if (!names) m.set(k, names = [])
      names.push(name(d))
    }
    return m
  }
  const o = byDay(original, (d) => d.day ?? 0, (d) => (d.by[0] || '?').split('@')[0] + ' ' + d.n, (d) => PASS_ORIGINAL.includes((d.by[0] || '').split('@')[0]))
  const r = byDay(remake, (d) => d.day, (d) => d.by[0] + ' ' + (d.n & 0xffff), (d) => PASS_REMAKE.some((p) => (d.by[0] || '').startsWith(p)))
  const last = Math.max(...o.keys(), ...r.keys())
  let differ = 0
  for (let day = 1; day <= last; day++) {
    const a = (o.get(day) || []).map((x) => x.split(' ')[1]).join(',')
    const b = (r.get(day) || []).map((x) => x.split(' ')[1]).join(',')
    if (a === b) continue
    differ++
    if (differ <= Number(process.env.DAYWORK)) {
      console.log('day ' + day + ' original: ' + (o.get(day) || []).join(' | '))
      console.log('day ' + day + ' remake:   ' + (r.get(day) || []).join(' | '))
    }
  }
  console.log(differ + ' days of ' + last + ' differ in the day\'s work (n asked for, in order)')
}
