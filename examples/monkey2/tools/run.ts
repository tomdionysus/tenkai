// Boot Monkey Island 2 headless: run the engine for a number of seconds, saving frames as PNGs.
// Usage: npx tsx tools/run.ts <seconds> [snapshot every N seconds] [click script: "t:x,y;t:x,y" in seconds]
import fs from 'fs'
import path from 'path'
import { OriginalData } from '../src/data.ts'
import { Engine, SCREEN_W, SCREEN_H } from '../src/engine.ts'
import { writePNG } from './png.ts'
import { Sound } from '../src/sound.ts'
import type { SoundOutput } from '../src/sound.ts'
import type { SoundManifest } from '../src/types.ts'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const base = path.join(__dirname, '..', 'build')
const out = path.join(base, 'frames')
fs.mkdirSync(out, { recursive: true })
for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f))

const seconds = Number(process.argv[2] || 10)
const every = Number(process.argv[3] || 1)
/** A key press or a click at a time in seconds, and whether it has happened */
interface Click {
  t: number
  done: boolean
  key?: number
  x?: number
  y?: number
}

const clicks: Click[] = (process.argv[4] || '').split(';').filter(Boolean).map((c) => {
  const [t, what] = c.split(':')
  if (what.startsWith('key=')) return { t: Number(t), key: Number(what.slice(4)), done: false }
  const [x, y] = what.split(',').map(Number)
  return { t: Number(t), x, y, done: false }
})

const manifestPath = path.join(base, 'audio', 'manifest.json')
const manifest: SoundManifest | null = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : null
// Sound output that only logs, so a run shows what would play
const output: SoundOutput | null = process.env.SOUND_LOG ? {
  playMusic: (id, name) => console.log('[' + (jiffy / 60).toFixed(2) + 's] music ' + name),
  stopMusic: () => {},
  playSfx: (id) => console.log('[' + (jiffy / 60).toFixed(2) + 's] sfx ' + id),
  stopSfx: () => {},
  say: (name) => console.log('[' + (jiffy / 60).toFixed(2) + 's] say ' + name),
  stopSpeech: () => {},
  speaking: () => false
} : null
const vm = new Engine(new OriginalData(fs.readFileSync(path.join(base, 'classic/monkey2.000')), fs.readFileSync(path.join(base, 'classic/monkey2.001'))), {
  log: (m) => console.log('[' + (jiffy / 60).toFixed(2) + 's] ' + m),
  sound: new Sound(manifest, output)
})
let jiffy = 0
vm.boot()

function snapshot (name: string): void {
  const rgba = new Uint8Array(SCREEN_W * SCREEN_H * 4)
  vm.frame.toRGBA(vm.palette, rgba)
  writePNG(path.join(out, name + '.png'), SCREEN_W, SCREEN_H, rgba)
}

for (; jiffy < seconds * 60; jiffy++) {
  const t = jiffy / 60
  for (const c of clicks) {
    if (!c.done && t >= c.t) {
      if (c.key) vm.key(c.key)
      else {
        vm.setMouse(c.x!, c.y!)
        vm.click(0)
      }
      c.done = true
    }
  }
  vm.tick()
  if (jiffy % Math.round(every * 60) === 0) snapshot(String(Math.round(t * 10)).padStart(5, '0'))
}
snapshot('last')
const running = vm.slots.map((s, i) => s.status ? i + ':' + s.number + '/' + s.status + '@' + s.offs : null).filter(Boolean)
console.log('room', vm.currentRoom, 'scripts', running.join(' '), 'cursor', vm.cursor.state, 'userPut', vm.userPut)
