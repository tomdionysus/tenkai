// The differential harness: replay a recorded game and hash the state after every SCUMM frame, so two
// implementations can be compared frame by frame.
//
//   node tools/harness.js run <recording.json> <out.json> [--generated] [--export]
//   node tools/harness.js compare <a.json> <b.json>
//
// A recording is { seed, events: [{ jiffy, type: 'mouse'|'click'|'key', x, y, button, code }], end }.
// The output lists, per frame, a hash for each part of the state, so a divergence says what differs first.
import fs from 'fs'
import path from 'path'
import { OriginalData } from '../src/data.js'
import { Engine, SCREEN_W } from '../src/engine.js'
import { Sound } from '../src/sound.js'
import { fileURLToPath } from 'url'

import zlib from 'zlib'
import { ExportedData } from '../src/data-exported.js'
import { decodePNG } from '../src/png.js'
import { Runtime } from '../src/runtime.js'
import generatedScripts from '../build/game/scripts.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const base = path.join(__dirname, '..', 'build')

function fnv (h, bytes) {
  for (var i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619) >>> 0
  return h
}

function hashInts (list) {
  var h = 2166136261
  for (var v of list) h = fnv(h, [v & 0xFF, (v >> 8) & 0xFF, (v >> 16) & 0xFF, (v >>> 24) & 0xFF])
  return h
}

/** Hashes of each part of the state the game can observe. */
function stateHashes (vm) {
  var actors = []
  for (var a of vm.actors) {
    actors.push(a.room, a.x, a.y, a.elevation, a.facing, a.costume, a.walkbox, a.moving, a.frame, a.scalex, a.visible ? 1 : 0, ...a.cost.curpos, a.cost.stopped)
  }
  var slots = []
  for (var s of vm.slots) slots.push(s.number, s.status, s.where, s.delay, s.freezeCount, s.cutsceneOverride)
  return {
    vars: fnv(2166136261, new Uint8Array(vm.vars.buffer)),
    bits: fnv(2166136261, vm.bitVars),
    objects: fnv(fnv(fnv(2166136261, vm.objectState), vm.objectOwner), new Uint8Array(vm.classData.buffer)),
    actors: hashInts(actors),
    scripts: hashInts(slots),
    room: hashInts([vm.currentRoom, vm.camera.cur.x, vm.xstart]),
    palette: fnv(2166136261, vm.palette.colors),
    frame: fnv(2166136261, vm.frame.pixels)
  }
}

var exported = null

/** The exported data, loaded once from build/game/data. */
function exportedData () {
  if (!exported) {
    var dir = path.join(base, 'game', 'data')
    var read = (p) => p.endsWith('.png') ? decodePNG(fs.readFileSync(path.join(dir, p)), zlib.inflateSync) : JSON.parse(fs.readFileSync(path.join(dir, p)))
    // Synchronous reads, wrapped as the loader expects; the promise settles straight away
    var game = read('game.json')
    var files = {}
    var want = (p) => { if (fs.existsSync(path.join(dir, p))) files[p] = read(p) }
    for (var n of game.rooms) ['.json', '.png', '-masks.png'].forEach((ext) => want('rooms/' + String(n).padStart(3, '0') + ext))
    for (n of game.costumes) ['.json', '.png'].forEach((ext) => want('costumes/' + String(n).padStart(3, '0') + ext))
    for (n of game.charsets) ['.json', '.png'].forEach((ext) => want('charsets/' + n + ext))
    for (n of game.songs) want('songs/' + String(n).padStart(3, '0') + '.json')
    exported = new ExportedData(game, files)
  }
  return exported
}

/**
 * An engine for the harness. `generated` runs the generated scripts in place of the bytecode; `fromExport`
 * also takes all data from the export instead of the original files, which implies generated scripts.
 */
function loadEngine (seed, generated, fromExport) {
  var manifestPath = path.join(base, 'audio', 'manifest.json')
  var manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath)) : null
  var data = fromExport ? freshExport() : new OriginalData(fs.readFileSync(path.join(base, 'classic/monkey2.000')), fs.readFileSync(path.join(base, 'classic/monkey2.001')))
  if (fromExport) generated = true
  var vm = new Engine(data, {
    seed,
    sound: new Sound(manifest, null)
  })
  if (generated) {
    // Run the generated JavaScript in place of the bytecode, wherever there is generated code for a script
    vm.runtime = new Runtime(vm)
    vm.compiled = generatedScripts(vm.runtime)
  }
  return vm
}

// The export's files are shared, but its models are rebuilt for each engine, as engines change them
function freshExport () {
  var e = exportedData()
  return new ExportedData(e.game, e.files)
}

/** Replay a recording, returning the per-frame hashes. */
function run (recording, generated, fromExport) {
  var vm = loadEngine(recording.seed == null ? 1 : recording.seed, generated, fromExport)
  vm.boot(recording.bootParam || 0)
  var events = recording.events.slice().sort((a, b) => a.jiffy - b.jiffy)
  var e = 0
  var frames = []
  for (var jiffy = 0; jiffy < recording.end; jiffy++) {
    while (e < events.length && events[e].jiffy <= jiffy) {
      var ev = events[e++]
      if (ev.type === 'mouse') vm.setMouse(ev.x, ev.y)
      else if (ev.type === 'click') {
        vm.setMouse(ev.x, ev.y)
        vm.click(ev.button || 0)
      } else if (ev.type === 'key') vm.key(ev.code)
    }
    if (vm.tick()) frames.push(Object.assign({ jiffy }, stateHashes(vm)))
  }
  return frames
}

function compare (a, b) {
  var n = Math.min(a.length, b.length)
  for (var i = 0; i < n; i++) {
    var diff = Object.keys(a[i]).filter((k) => a[i][k] !== b[i][k])
    if (diff.length) return { frame: i, jiffy: a[i].jiffy, differs: diff }
  }
  if (a.length !== b.length) return { frame: n, differs: ['length'] }
  return null
}

if (process.argv[1] === __filename) {
  var [cmd, x, y] = process.argv.slice(2)
  if (cmd === 'run') {
    var frames = run(JSON.parse(fs.readFileSync(x)), process.argv.includes('--generated'), process.argv.includes('--export'))
    fs.writeFileSync(y, JSON.stringify(frames))
    console.log(frames.length + ' frames')
  } else if (cmd === 'compare') {
    var result = compare(JSON.parse(fs.readFileSync(x)), JSON.parse(fs.readFileSync(y)))
    console.log(result ? 'diverges: ' + JSON.stringify(result) : 'identical')
    process.exitCode = result ? 1 : 0
  } else {
    console.log('usage: harness.js run <recording> <out> | compare <a> <b>')
  }
}

export { run, compare, stateHashes, loadEngine, exportedData, SCREEN_W }
