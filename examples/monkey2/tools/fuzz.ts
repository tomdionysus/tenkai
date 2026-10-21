// Random play, run on the original interpreter and on the generated scripts with exported data, in lockstep,
// compared every frame.
//
//   npx tsx tools/fuzz.ts <seed> [minutes after the opening] [--save] [--original-data]
//
// The opening recording gets the game to Woodtick; after that, seeded random clicks (in the room, on verbs and
// inventory, some right clicks) and keys drive the scripts down paths no hand recording covers. --save writes
// the recording to recordings/fuzz-<seed>.json, to replay a divergence.
import fs from 'fs'
import path from 'path'
import { loadEngine, stateHashes } from './harness.ts'
import type { RecordedEvent, Recording } from './harness.ts'
import type { Engine } from '../src/engine.ts'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function mulberry (seed: number): () => number {
  var a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    var t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** What a lockstep run found: identical play and the rooms it reached, or the first crash or difference. */
export type LockstepResult =
  | { ok: true, rooms: number[] }
  | { ok?: undefined, jiffy: number, room: number, crash: { interpreter: string | null, generated: string | null, stack: string } }
  | { ok?: undefined, jiffy: number, room: number, differs: string[], details: string[] }

function makeRecording (seed: number, minutes: number): Recording {
  var opening: Recording = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'recordings', 'opening.json'), 'utf8'))
  var rnd = mulberry(seed)
  var start = 142 * 60
  var events: RecordedEvent[] = opening.events.filter((e) => e.jiffy < start)
  var end = start + Math.round(minutes * 60 * 60)
  var keys = [27, 46, 46, 13, 49, 50, 51]
  for (var j = start; j < end;) {
    j += 20 + Math.floor(rnd() * 160)
    var r = rnd()
    if (r < 0.06) {
      events.push({ jiffy: j, type: 'key', code: keys[Math.floor(rnd() * keys.length)] })
    } else {
      // Mostly the room, sometimes the verbs and inventory below it
      var y = rnd() < 0.65 ? Math.floor(rnd() * 144) : 144 + Math.floor(rnd() * 56)
      var x = Math.floor(rnd() * 320)
      events.push({ jiffy: j - 5, type: 'mouse', x, y })
      events.push({ jiffy: j, type: 'click', x, y, button: rnd() < 0.12 ? 1 : 0 })
    }
  }
  return { seed: 1, end, events }
}

function apply (vm: Engine, ev: RecordedEvent): void {
  if (ev.type === 'mouse') vm.setMouse(ev.x, ev.y)
  else if (ev.type === 'click') {
    vm.setMouse(ev.x, ev.y)
    vm.click(ev.button || 0)
  } else if (ev.type === 'key') vm.key(ev.code)
}

function details (a: Engine, b: Engine): string[] {
  var d: string[] = []
  var arr = (name: string, x: ArrayLike<number>, y: ArrayLike<number>) => { for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) d.push(name + '[' + i + '] ' + x[i] + ' vs ' + y[i]) }
  arr('var', a.vars, b.vars)
  arr('bit', a.bitVars, b.bitVars)
  arr('state', a.objectState, b.objectState)
  arr('owner', a.objectOwner, b.objectOwner)
  arr('class', a.classData, b.classData)
  for (var i = 0; i < a.actors.length; i++) {
    for (var k of ['room', 'x', 'y', 'costume', 'facing', 'moving', 'walkbox', 'elevation', 'frame'] as const) {
      if (a.actors[i][k] !== b.actors[i][k]) d.push('actor' + i + '.' + k + ' ' + a.actors[i][k] + ' vs ' + b.actors[i][k])
    }
  }
  for (i = 0; i < a.slots.length; i++) {
    for (var key of ['number', 'status', 'delay', 'freezeCount', 'cutsceneOverride'] as const) {
      if (a.slots[i][key] !== b.slots[i][key]) d.push('slot' + i + '.' + key + ' ' + a.slots[i][key] + ' vs ' + b.slots[i][key] + ' (' + (b.slots[i].key || a.slots[i].number) + ')')
    }
  }
  return d
}

function lockstep (recording: Recording): LockstepResult {
  // The original interpreter on the SCUMM files, against generated scripts on the exported data
  var a = loadEngine(1, false)
  var b = loadEngine(1, true, !process.argv.includes('--original-data'))
  a.boot()
  b.boot()
  var events = recording.events.slice().sort((x, y) => x.jiffy - y.jiffy)
  var e = 0
  var rooms = new Set<number>()
  for (var jiffy = 0; jiffy < recording.end; jiffy++) {
    while (e < events.length && events[e].jiffy <= jiffy) {
      apply(a, events[e])
      apply(b, events[e])
      e++
    }
    // The engines throw Errors
    var errA: Error | null = null
    var errB: Error | null = null
    try { a.tick() } catch (err) { errA = err as Error }
    try { b.tick() } catch (err) { errB = err as Error }
    if (errA || errB) {
      return { jiffy, room: a.currentRoom, crash: { interpreter: errA && errA.message, generated: errB && errB.message, stack: (errB || errA)!.stack!.split('\n').slice(0, 6).join('\n') } }
    }
    rooms.add(a.currentRoom)
    var ha = stateHashes(a)
    var hb = stateHashes(b)
    var differs = Object.keys(ha).filter((k) => ha[k] !== hb[k])
    if (differs.length) return { jiffy, room: a.currentRoom, differs, details: details(a, b).slice(0, 15) }
  }
  return { ok: true, rooms: [...rooms].sort((x, y) => x - y) }
}

if (process.argv[1] === __filename) {
  var seed = Number(process.argv[2] || 1)
  var minutes = Number(process.argv[3] || 10)
  var recording = makeRecording(seed, minutes)
  if (process.argv.includes('--save')) fs.writeFileSync(path.join(__dirname, '..', 'recordings', 'fuzz-' + seed + '.json'), JSON.stringify(recording))
  var t0 = Date.now()
  var result = lockstep(recording)
  console.log('seed ' + seed + ', ' + minutes + ' min: ' + (result.ok ? 'identical, rooms ' + result.rooms.join(' ') : JSON.stringify(result, null, 1)) + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)')
}

export { makeRecording, lockstep }
