// Frozen references for refactoring the engine. `save` replays a fixed set of recordings (the opening and
// several seeded fuzz runs) with generated scripts on the exported data and keeps every frame's state hashes;
// `check` replays them on the current code and reports the first frame that differs in each.
//
//   npx tsx tools/baseline.ts save|check [name ...]
//
// Each recording runs in its own process, in parallel. Hashes go to build/baselines/<name>.json.
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'
import { fileURLToPath } from 'url'

import { makeRecording } from './fuzz.ts'
import { run, compare } from './harness.ts'
import type { Hashes, Recording } from './harness.ts'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const dir = path.join(__dirname, '..', 'build', 'baselines')
// A recording from recordings/, or a fuzz run's seed and minutes
const RECORDINGS: Record<string, [number, number] | null> = {
  opening: null,
  'fuzz-4': [4, 10],
  'fuzz-9': [9, 10],
  'fuzz-14': [14, 10],
  'fuzz-23': [23, 10],
  'fuzz-29': [29, 10],
  'fuzz-32': [32, 10]
}

function recording (name: string): Recording {
  var fuzz = RECORDINGS[name]
  if (fuzz === null) return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'recordings', name + '.json'), 'utf8'))
  return makeRecording(...fuzz)
}

// Run one recording in a child process, which writes its hashes to `out`
function runOne (name: string, out: string): Promise<Hashes[]> {
  return new Promise((resolve, reject) => {
    var child = spawn(process.execPath, [...process.execArgv, '--max-old-space-size=4096', __filename, '--one', name, out])
    var err: Buffer[] = []
    child.stderr.on('data', (d) => err.push(d))
    child.on('close', (code) => code ? reject(new Error(Buffer.concat(err).toString().split('\n').slice(0, 8).join('\n'))) : resolve(JSON.parse(fs.readFileSync(out, 'utf8'))))
  })
}

async function main (): Promise<void> {
  var [cmd, ...names] = process.argv.slice(2)
  if (!names.length) names = Object.keys(RECORDINGS)
  fs.mkdirSync(dir, { recursive: true })
  var t0 = Date.now()
  var failed = 0
  await Promise.all(names.map(async (name) => {
    var frames: Hashes[]
    try {
      frames = await runOne(name, path.join(dir, name + '.current.json'))
    } catch (e) {
      failed++
      console.log(name + ': crashed\n' + (e as Error).message)
      return
    }
    var file = path.join(dir, name + '.json')
    if (cmd === 'save') {
      fs.writeFileSync(file, JSON.stringify(frames))
      console.log(name + ': saved ' + frames.length + ' frames')
    } else {
      var result = compare(JSON.parse(fs.readFileSync(file, 'utf8')), frames)
      if (result) failed++
      console.log(name + ': ' + (result ? 'diverges ' + JSON.stringify(result) : 'identical, ' + frames.length + ' frames'))
    }
  }))
  console.log(((Date.now() - t0) / 1000).toFixed(0) + 's')
  process.exitCode = failed ? 1 : 0
}

if (process.argv[2] === '--one') {
  fs.writeFileSync(process.argv[4], JSON.stringify(run(recording(process.argv[3]), true, true)))
} else if (process.argv[2] === 'save' || process.argv[2] === 'check') {
  main()
} else {
  console.log('usage: baseline.ts save|check [name ...]')
}
