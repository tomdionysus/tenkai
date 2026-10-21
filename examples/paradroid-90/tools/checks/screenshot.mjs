// The remake's screen as the original shows it: the page opened headless at ?original (320 x 200, scale 1), given
// a few seconds and optional clicks, and its frame saved as a PNG of exactly 320 x 200, to set beside (and diff
// against) the emulator's pictures of the original (tools/compare.py).
//
//   node local/duneii/tools/checks/screenshot.mjs <out.png> [--url http://127.0.0.1:8061/] [--wait 3]
//        [--run "<javascript run in the page before the shot>"] [--limit 120]
//
// Use a private server port for this (never the user's 8053/8060 game): node local/duneii/remake/server.mjs 8061
import { spawn } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const args = process.argv.slice(2)
const option = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : fallback
}
const out = args[0]
const url = option('--url', 'http://127.0.0.1:8061/') + '?original'
const wait = Number(option('--wait', 3))
const run = option('--run', '')
if (!out) {
  console.log('usage: screenshot.mjs <out.png> [--url URL] [--wait seconds] [--run javascript]')
  process.exit(2)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const port = 9600 + Math.floor(Math.random() * 150)
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'dune-shot-' + process.pid + '-'))
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
  '--window-size=640,400', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
// Chrome is always killed and waited for before its profile goes, however this ends (a run cut short included)
let stopping = false
const stop = async (code) => {
  if (stopping) return
  stopping = true
  if (chrome.exitCode === null && chrome.signalCode === null) {
    const exited = new Promise((resolve) => chrome.once('exit', resolve))
    chrome.kill('SIGKILL')
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 3000))])
  }
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  process.exit(code)
}
process.on('exit', () => { if (chrome.exitCode === null && chrome.signalCode === null) chrome.kill('SIGKILL') })
process.on('SIGTERM', () => stop(143))
process.on('SIGHUP', () => stop(129))
process.on('SIGINT', () => stop(130))
// The whole run has a limit (--limit seconds, default 120): a page script that never ends cannot keep Chrome running
const limit = setTimeout(() => { console.error('took too long'); stop(1) }, Number(option('--limit', 120)) * 1000)
limit.unref()
process.on('uncaughtException', (e) => { console.error(e); stop(1) })
process.on('unhandledRejection', (e) => { console.error(e); stop(1) })

let target = null
// Chrome can take several seconds to start
for (let i = 0; i < 200 && !target; i++) {
  await sleep(100)
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page')
  } catch (e) {}
}
if (!target) {
  console.error('headless Chrome did not start')
  stop(1)
}
const ws = new globalThis.WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve) => ws.addEventListener('open', resolve))
let id = 0
const waiting = {}
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data)
  if (d.id && waiting[d.id]) {
    waiting[d.id](d)
    delete waiting[d.id]
  }
})
const send = (method, params = {}) => new Promise((resolve) => {
  const n = ++id
  waiting[n] = resolve
  ws.send(JSON.stringify({ id: n, method, params }))
})
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.result && r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400))
  return r.result && r.result.result ? r.result.result.value : undefined
}

await send('Page.navigate', { url })
await sleep(wait * 1000)
if (run) {
  // What the page script returns, if anything, is printed
  const value = await evaluate(`(async () => { ${run} })()`)
  if (value !== undefined) console.log(typeof value === 'string' ? value : JSON.stringify(value))
}
await sleep(300)
// The canvas's top left 320 x 200 (the page at ?original draws at scale 1 from the corner), as the player sees it:
// the scenes and the screens over them (the pointer is the system's, not in the picture)
const data = await evaluate(`(() => {
  const g = window.game
  g.draw(g.element.getContext('2d'))
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 200
  c.getContext('2d').drawImage(g.element, 0, 0, 320, 200, 0, 0, 320, 200)
  return c.toDataURL('image/png')
})()`)
if (!data) {
  console.error('no frame (is the server on that port running, and the page connected?)')
  stop(1)
}
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
fs.writeFileSync(out, Buffer.from(data.split(',')[1], 'base64'))
console.log('saved ' + out)
stop(0)
