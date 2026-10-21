// Checks the remake's game control menu and battlepod scanner (remake/src/menu.js, scanner.js) against the
// emulator, in headless Chrome: each picture of build/menu/verify (tools/menu_scanner_verify.py) is redrawn by
// remake/menu.html from the original's state, and the pixels of lines 0-134 that differ are counted.
//
//   node tools/menu_scanner_probe.mjs [http://127.0.0.1:8052/menu.html] [shot.png]
//
// (the page's script built first: npx esbuild local/wreckers/remake/src/menu-test.js --bundle --format=esm
// --outdir=local/wreckers/remake/out, from the repository root). With a second argument, a screenshot of the
// page's two running screens is saved there.
import { spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import os from 'os'

const url = process.argv[2] || 'http://127.0.0.1:8052/menu.html'
const shot = process.argv[3]
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'build', 'menu', 'verify')
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9343
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + fs.mkdtempSync(path.join(os.tmpdir(), 'menu-')), '--window-size=1400,700', 'about:blank'], { stdio: 'ignore' })
// Chrome never outlives this script: stopped on every way out (an error, Ctrl-C, a kill)
const stopChrome = () => { try { chrome.kill('SIGKILL') } catch (e) {} }
process.on('exit', stopChrome)
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { stopChrome(); process.exit(130) })
process.on('uncaughtException', (e) => { console.error(e.message); stopChrome(); process.exit(1) })
for (let i = 0; i < 100; i++) {
  try {
    await fetch(`http://127.0.0.1:${PORT}/json/version`)
    break
  } catch (e) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${url}`, { method: 'PUT' })).json()
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve) => { ws.onopen = resolve })
let id = 0
const waiting = {}
ws.onmessage = (m) => {
  const d = JSON.parse(m.data)
  if (d.id && waiting[d.id]) {
    waiting[d.id](d.result || d.error)
    delete waiting[d.id]
  }
  if (d.method === 'Runtime.exceptionThrown') console.log('exception', d.params.exceptionDetails.exception?.description)
  if (d.method === 'Runtime.consoleAPICalled') console.log('console', d.params.args.map((a) => a.value).join(' '))
}
const send = (method, params = {}) => new Promise((resolve) => {
  const n = ++id
  waiting[n] = resolve
  ws.send(JSON.stringify({ id: n, method, params }))
})
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) console.log('exception', r.exceptionDetails.exception?.description)
  return r.result?.value
}
await send('Runtime.enable')
await send('Page.enable')
for (let i = 0; i < 100 && !(await evaluate('!!window.ready')); i++) await new Promise((resolve) => setTimeout(resolve, 100))

let total = 0
let bad = 0
let beeps = 0
let spores = 0
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const pictures = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))
  let differ = 0
  const notes = []
  for (const pic of pictures) {
    const r = await evaluate(`window.verifyPicture(${JSON.stringify(pic)})`)
    total++
    if (!r) {
      bad++
      notes.push('no result')
      continue
    }
    differ += r.differ
    if (r.differ) {
      bad++
      notes.push(`tick ${r.tick}: ${r.differ} differ, first ${JSON.stringify(r.first)}`)
    }
    if (r.texts === false) notes.push(`tick ${r.tick}: the text list differs`)
    if (r.icons === false) notes.push(`tick ${r.tick}: the icon list differs`)
    if (r.group && r.group[0] !== r.group[1]) notes.push(`tick ${r.tick}: group ${r.group}`)
    if (r.beep && r.beep[0] !== r.beep[1]) notes.push(`tick ${r.tick}: beep ${r.beep}`)
    if (r.beep && r.beep[1]) beeps++
    if (r.spores) spores += r.spores
  }
  console.log(`${file.padEnd(22)} ${pictures.length} pictures, ${differ} pixels differ`)
  for (const n of notes.slice(0, 8)) console.log('   ', n)
}
console.log(`${total} pictures, ${bad} with differences (${beeps} beeps, ${spores} spores on the charts)`)
if (shot) {
  await new Promise((resolve) => setTimeout(resolve, 1500))
  const r = await send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(shot, Buffer.from(r.data, 'base64'))
  console.log('screenshot', shot)
}
ws.close()
chrome.kill()
