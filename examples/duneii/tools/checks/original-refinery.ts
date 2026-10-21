// The original's refinery and harvester: build a windtrap and a refinery, wait for the harvester, cheat its load
// near full, and shoot the trip home, the docking, the unloading and the leaving, with records logged
// (reference/refinery). Uses the a500 poke command for the cheats.
//
//   npx tsx tools/checks/original-refinery.ts <out-dir>
import fs from 'fs'
import { execFileSync } from 'child_process'
import { A500 } from '../../../../tools/amiga/js/A500.ts'
import { Png } from './Png.ts'
import { DuneRecords } from './DuneRecords.ts'

/** A structure of the original's pool, as read. */
interface StructureRecord {
  addr: number
  index: number
  type: number
  linked: number
  flags: number
  house: number
  y: number
  x: number
  hp: number
  objectType: number
  countDown: number
  state: number
  raw48: string
}

/** A unit of the original's pool, as read. */
interface UnitRecord {
  addr: number
  index: number
  type: number
  linked: number
  flags: number
  house: number
  y: number
  x: number
  tile: number
  action: number
  next: number
  amount: number
  facing: number
  spriteOffset: number
  dest: string
  targetMove: string
}

/** A line of the log: what was happening, the records, and what was done. */
interface Note {
  what: string
  timer: number
  refinery: StructureRecord | null
  yard: StructureRecord | null
  harvesters: UnitRecord[]
  carryalls: UnitRecord[]
  frame?: number
  cheat?: boolean
  hidCarryall?: number
  cheatUnload?: boolean
  outCount?: number
}

declare global {
  /** The log so far, for the finally to write whatever happened */
  var log: Note[] | undefined
}
const root = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const S = process.argv[2]
if (!S) { console.log('usage: original-refinery.ts <out-dir>'); process.exit(2) }
fs.mkdirSync(S, { recursive: true })
const a500 = new A500({ binary: root + '/../../tools/amiga/native/a500/a500', rom: process.env.HOME + '/Amiga/Kickstart 1.3.rom', disks: [root + '/original/DUNE2-1.ADF', root + '/original/DUNE2-2.ADF'] })
await a500.start()
try {
  await a500.script(execFileSync('sh', [root + '/tools/checks/original-commands.sh'], { encoding: 'utf8' }))
  await a500.send('run 400')
  const r = new DuneRecords({ a500, hunks: root + '/build/exe/hunks.bin' })
  await r.locate()
  let px = 182, py = 179
  const moveTo = async (x: number, y: number) => {
    while (px !== x || py !== y) {
      const dx = Math.max(-2, Math.min(2, x - px)), dy = Math.max(-2, Math.min(2, y - py))
      await a500.send('mouse ' + dx * 4 + ' ' + dy * 4); await a500.send('run 1'); px += dx; py += dy
    }
  }
  let n = 0
  const shot = async (name: string, pal?: boolean) => {
    const base = S + '/' + String(++n).padStart(3, '0') + '-' + name
    await a500.send('shot ' + base + '.png')
    if (pal) await a500.send('palettes ' + base + '.json')
    return base
  }
  const click = async (x: number, y: number, wait = 40) => { await moveTo(x, y); await a500.send('run 3'); await a500.send('click 5'); await a500.send('run ' + wait) }
  const structures = async () => {
    const p = await a500.long(r.address(0x3ec30)); const b = await a500.peek(p, 0x5e * 82)
    const out: StructureRecord[] = []
    for (let i = 0; i < 82; i++) {
      const s = b.subarray(i * 0x5e, (i + 1) * 0x5e)
      if (!(s.readUInt16BE(4) & 1)) continue
      out.push({ addr: p + i * 0x5e, index: s.readUInt16BE(0), type: s[2], linked: s[3], flags: s.readUInt16BE(4), house: s[8], y: s.readUInt16BE(0xa), x: s.readUInt16BE(0xc), hp: s.readUInt16BE(0xe), objectType: s.readInt16BE(0x4e), countDown: s.readUInt16BE(0x52), state: s.readInt16BE(0x56), raw48: s.subarray(0x48, 0x5e).toString('hex') })
    }
    return out
  }
  const units = async () => {
    const pool = await a500.long(r.address(0x3ec20)); const b = await a500.peek(pool, 102 * 0x8a)
    const out: UnitRecord[] = []
    for (let i = 0; i < 102; i++) {
      const u = b.subarray(i * 0x8a, (i + 1) * 0x8a)
      const flags = u.readUInt16BE(4)
      if (!(flags & 1)) continue
      out.push({ addr: pool + i * 0x8a, index: u.readUInt16BE(0), type: u[2], linked: u[3], flags, house: u[8], y: u.readUInt16BE(0xa), x: u.readUInt16BE(0xc), tile: (u[0xa] * 64) + u[0xc], action: u[0x50], next: u[0x51], amount: u[0x5a], facing: u[0x66], spriteOffset: u[0x6f], dest: u.readUInt32BE(0x4a).toString(16), targetMove: u.readUInt16BE(0x58).toString(16) })
    }
    return out
  }
  const log: Note[] = globalThis.log = []
  const note = async (what: string, extra: Partial<Note> = {}) => {
    const all = await structures(); const us = await units()
    const e: Note = { what, timer: await r.timer(), refinery: all.find((s) => s.type === 12) || null, yard: all.find((s) => s.type === 8 && s.house === 1) || null, harvesters: us.filter((u) => u.type === 16), carryalls: us.filter((u) => u.type === 0), ...extra }
    log.push(e)
    return e
  }
  const save = () => fs.writeFileSync(S + '/log.json', JSON.stringify(log, null, 0))
  const probe = S + '/../probe.png'
  const hint = async () => {
    await a500.send('shot ' + probe)
    const p = Png.read(probe)
    return p.pixel(20, 80) === '9999cc' && p.pixel(230, 120) === '9999cc'
  }
  // Runs frames, dismissing each hint that shows; stops early after the first when once is set
  const hints = async (frames: number, once: boolean, name: string) => {
    let seen = 0
    for (let f = 0; f < frames; f += 10) {
      if (await hint()) {
        seen++
        if (name) await shot(name + '-hint' + seen)
        await click(160, 100, 30)
        if (once) return seen
      } else await a500.send('run 10')
    }
    return seen
  }
  const speedBuild = async () => {
    for (let k = 0; k < 300; k++) {
      if (await hint()) await click(160, 100, 30)
      await a500.send('run 15')
      // The player's yard, there all game
      const y = (await note('build')).yard!
      if ((y.state === 0 || (y.flags & 0x4000)) && k % 20 === 10) await click(288, 104, 20)
      if (y.state === 1 && y.countDown > 0x200) await a500.poke(y.addr + 0x52, [0x01, 0x00])
      if (y.state === 2) return true
    }
    return false
  }
  const build = async (iconX: number, placeX: number, placeY: number, name: string) => {
    await click(274, 63)
    await shot(name + '-window')
    // Each click on the strip or its arrows moves the selection a step (concrete first)
    for (let k = 0; k < iconX; k++) { await click(35, 188, 30); await moveTo(60, 140); await a500.send('run 80'); await shot(name + '-step' + k) }
    await shot(name + '-chosen')
    await click(145, 168, 20)
    await hints(250, true, name)
    const chosen = (await note(name + '-chosen')).yard!
    console.log(name, 'chosen objectType', chosen.objectType, 'state', chosen.state); if (chosen.objectType !== (name === 'refinery' ? 12 : 9)) throw new Error('wrong choice')
    if (chosen.state === 0) await click(288, 104)
    await shot(name + '-started')
    if (!(await speedBuild())) throw new Error(name + ' never finished')
    await shot(name + '-ready')
    await click(288, 104, 20)
    await a500.send('sprites 0')
    await moveTo(placeX, placeY); await a500.send('run 10'); await shot(name + '-placing')
    await a500.send('sprites 1')
    await a500.send('click 5'); await a500.send('run 30')
    await shot(name + '-placed')
    await hints(400, false, name + '-after')
    await shot(name + '-hints-closed')
    await note(name + '-placed')
  }
  await note('start'); await shot('start')
  await build(1, 90, 112, 'windtrap')
  await build(1, Number(process.env.PX) || 100, Number(process.env.PY) || 140, 'refinery')
  save()
  // The harvester: wait for it, then cheat its load
  let cheated = false, phase = 'wait', docked = 0
  const frames = Number(process.env.FRAMES) || 6000
  for (let f = 0; f < frames; f += 10) {
    await a500.send('run 10')
    if (f % 50 === 0 && await hint()) { await shot(phase + '-hint'); await click(160, 100, 30) }
    const e = await note(phase, { frame: f })
    const h = e.harvesters.find((u) => u.house === 1)
    if (h && !cheated && h.action === 5 && !(h.flags & 4) && h.amount > 0 && h.amount < 90) {
      await a500.poke(h.addr + 0x5a, [95]); cheated = true; e.cheat = true; phase = 'cheated'
      // No carryall: mark the player's carryalls off the map (finds and the unit loop skip them), so the harvester drives
      if (process.env.NOCARRY) for (const c of e.carryalls.filter((u) => u.house === 1)) { await a500.poke(c.addr + 5, [(c.flags & 0xff) | 4]); e.hidCarryall = c.index }
    }
    const st = e.refinery && e.refinery.state
    if (st === 2) docked++
    if (docked === 40 && h && h.amount > 6) { await a500.poke(h.addr + 0x5a, [6]); e.cheatUnload = true }
    const busy = cheated && (phase === 'out' || docked < 45 || docked % 5 === 0)
    if (f % 50 === 0 || busy) await shot(phase + '-t' + e.timer + '-s' + st + (h ? '-a' + h.action + '-m' + h.amount : ''), cheated)
    if (cheated && phase !== 'done' && h && h.amount === 0 && !(h.flags & 4) && h.action !== 7) { phase = 'out' }
    if (phase === 'out' && f % 10 === 0) { e.outCount = (log.filter((x) => x.what === 'out').length); if (e.outCount > 40) break }
    if (f % 500 === 0) save()
  }
  save()
} finally {
  fs.writeFileSync(S + '/log.json', JSON.stringify(globalThis.log || [], null, 0))
  await a500.stop()
}
console.log('done')
