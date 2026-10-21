// The original's campaign between battles: Atreides mission 1 won by a cheat (the house's credits kept over its
// quota with the a500 poke command), then the win sequence shot every few frames, clicking where a screen waits:
// the win message, the Mentat's congratulations, the score, and the territory map with its region choice. The clicks
// are given as `x,y@frame` (frames counted from the win), so the script can be steered by looking at the shots.
//
//   node examples/duneii/tools/checks/original-campaign.mjs <out-dir> [every] [frames] [x,y@frame | k<keycode>@frame ...]
import fs from 'fs'
import { execFileSync } from 'child_process'
const root = new URL('../..', import.meta.url).pathname.replace(/\/$/, '')
const [S, everyArg, framesArg, ...clickArgs] = process.argv.slice(2)
if (!S) { console.log('usage: original-campaign.mjs <out-dir> [every] [frames] [x,y@frame ...]'); process.exit(2) }
const every = Number(everyArg || 50)
const frames = Number(framesArg || 6000)
const clicks = clickArgs.map((c) => {
  const [xy, f] = c.split('@')
  if (xy.startsWith('k')) return { key: xy.slice(1), frame: Number(f) }
  const [x, y] = xy.split(',').map(Number)
  return { x, y, frame: Number(f) }
})
fs.mkdirSync(S, { recursive: true })
const { A500 } = await import(root + '/../../tools/amiga/js/A500.mjs')
const { DuneRecords } = await import(root + '/tools/checks/DuneRecords.mjs')
const a500 = new A500({ binary: root + '/../../tools/amiga/native/a500/a500', rom: process.env.HOME + '/Amiga/Kickstart 1.3.rom', disks: [root + '/original/DUNE2-1.ADF', root + '/original/DUNE2-2.ADF'], log: (line) => { if (process.env.LOG) console.log('a500:', line) } })
await a500.start()
try {
  await a500.script(execFileSync('sh', [root + '/tools/checks/original-commands.sh'], { encoding: 'utf8' }))
  await a500.send('run 100')
  const r = new DuneRecords({ a500, hunks: root + '/build/exe/hunks.bin' })
  await r.locate()
  // The player's house record ($3feec) and its credits (+$12): over the 1000 the mission asks for, written again
  // every 10 frames (the house loop caps credits at the storage its buildings give) until the win is checked,
  // every 300 game ticks after the first 7200
  const house = await a500.long(r.address(0x3feec))
  for (let f = 0; f < 8000; f += 10) {
    await a500.poke(house + 0x12, [0x07, 0xd0])
    await a500.send('run 10')
  }
  console.log('house record at', house.toString(16), 'credits kept at 2000')
  let px = 182
  let py = 179
  const moveTo = async (x, y) => {
    while (px !== x || py !== y) {
      const dx = Math.max(-2, Math.min(2, x - px))
      const dy = Math.max(-2, Math.min(2, y - py))
      await a500.send('mouse ' + dx * 4 + ' ' + dy * 4)
      await a500.send('run 1')
      px += dx
      py += dy
    }
  }
  for (let f = 0; f < frames; f += every) {
    for (const c of clicks.filter((c) => c.frame >= f && c.frame < f + every)) {
      // A key instead of a click: k<hex code>@frame
      if (c.key !== undefined) {
        await a500.send('key ' + c.key)
        continue
      }
      await moveTo(c.x, c.y)
      await a500.send('click 5')
    }
    await a500.send('run ' + every)
    const name = S + '/win-' + String(f).padStart(5, '0')
    await a500.send('shot ' + name + '.png')
    await a500.send('palettes ' + name + '.json')
  }
} finally {
  await a500.stop()
}
console.log('saved to', S)
