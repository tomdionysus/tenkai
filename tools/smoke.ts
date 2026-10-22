// Smoke test of the Tenkai games: each served by esbuild (built in memory, nothing written), loaded in headless
// Chrome, started (a click and Space), run a few seconds; page errors reported, the largest canvas checked for
// drawing, and a screenshot of each saved. For checking that a change to Tenkai leaves the other games working
// (no baselines compared).
//
//   npx tsx tools/smoke.ts [outdir] [game...]        (default outdir: a temporary folder; games: all)
/* global WebSocket */
import { spawn } from 'child_process'
import type { ChildProcess } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
const ROOT = path.resolve(new URL('..', import.meta.url).pathname)
const args = process.argv.slice(2)
const OUT = args[0] && !args[0].match(/^[a-z0-9-]+$/) ? String(args.shift()) : fs.mkdtempSync(path.join(os.tmpdir(), 'tenkai-smoke-'))
const CHROME: string | undefined = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p))
// The first of a game's files that exists: its TypeScript, else its JavaScript
const first = (dir: string, names: string[]): string => {
  const found = names.map((n) => path.join(dir, n)).find((p) => fs.existsSync(path.join(ROOT, p)))
  if (!found) throw new Error('none of ' + names.join(', ') + ' in ' + dir)
  return found
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
// Samples the page's largest canvas: its size and how many colours a sparse grid of its pixels has
const SAMPLE = `(() => {
  const cs = [...document.querySelectorAll('canvas')].filter((c) => c.style.visibility !== 'hidden' && c.style.display !== 'none').sort((a, b) => b.width * b.height - a.width * a.height)
  if (!cs.length) return 'no canvas'
  const c = cs[0]
  // A WebGL canvas (a 3D view presented on the page) read through a 2D copy
  let ctx = c.getContext('2d')
  if (!ctx) { const t = document.createElement('canvas'); t.width = c.width; t.height = c.height; ctx = t.getContext('2d'); ctx.drawImage(c, 0, 0) }
  const d = ctx.getImageData(0, 0, c.width, c.height).data
  const seen = new Set()
  for (let i = 0; i < d.length; i += 4 * 97) seen.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2])
  return c.width + 'x' + c.height + ', ' + seen.size + ' colours sampled'
})()`
// [name, folder] for a game esbuild serves from its src/main, or [name, folder, how to start its own server (the
// game's page comes from it: PORT is put in; built first with its npm build)]
// How a game with its own server is started: the server's arguments and environment (PORT put in)
interface Serve {
  args: string[]
  env?: Record<string, string>
}
const games: Array<[string, string, Serve?]> = [
  ['1945', 'examples/1945'],
  ['arkanoid', 'examples/arkanoid'],
  ['tim', 'examples/tim-the-enchanter'],
  ['golden-axe', 'examples/golden-axe'],
  ['myst', 'examples/myst'],
  ['monkey2', 'examples/monkey2'],
  ['blood', 'examples/blood', { args: [], env: { PORT: 'PORT' } }],
  ['duneii', 'examples/duneii', { args: ['PORT', '127.0.0.1'] }],
  ['k240', 'examples/k240', { args: ['PORT', '127.0.0.1'] }],
  ['paradroid-90', 'examples/paradroid-90', { args: ['PORT', '127.0.0.1'] }],
  ['wreckers', 'examples/wreckers', { args: ['PORT', '127.0.0.1'] }],
  ['beast2', 'examples/shadow-of-the-beast-2']
]
const only = args
fs.mkdirSync(OUT, { recursive: true })
console.log('screenshots in ' + OUT)
for (const [index, [name, dir, serve]] of games.entries()) {
  if (only.length && !only.includes(name)) continue
  // Each game on its own port, so smoke runs of different games can run side by side
  const port = 8601 + index
  let esb: ChildProcess
  if (serve) {
    // The game's own server, its page built first
    const built = spawn('npm', ['run', 'build'], { cwd: path.join(ROOT, dir), stdio: 'ignore' })
    await new Promise((resolve) => built.on('exit', resolve))
    const put = (v: string) => String(v).replace('PORT', String(port))
    const env = Object.assign({}, process.env)
    for (const [k, v] of Object.entries(serve.env || {})) env[k] = put(v)
    const server = path.relative(dir, first(dir, ['server/index.ts', 'server/index.mjs']))
    esb = spawn(path.join(ROOT, 'node_modules/.bin/tsx'), [server, ...serve.args.map(put)], { cwd: path.join(ROOT, dir), env, stdio: ['pipe', 'ignore', 'ignore'] })
  } else esb = spawn(path.join(ROOT, 'node_modules/.bin/esbuild'), [first(dir, ['src/main.ts', 'src/main.js']), '--bundle', '--outfile=' + dir + '/dist/main.js', '--servedir=' + dir, '--serve=127.0.0.1:' + port], { cwd: ROOT, stdio: ['pipe', 'ignore', 'ignore'] })
  const cport = 9500 + Math.floor(Math.random() * 90)
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-'))
  if (!CHROME) throw new Error('no Chrome found: set CHROME to its path')
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + cport, '--user-data-dir=' + profile, '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' })
  const errors: string[] = []
  let drawnInfo = ''
  try {
    // The game's server answering first (esbuild takes a moment to build)
    let up = false
    for (let i = 0; i < 100 && !up; i++) { try { up = (await fetch(`http://127.0.0.1:${port}/`)).ok } catch (e) { await sleep(100) } }
    if (!up) throw new Error('the game server did not answer')
    for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${cport}/json/version`); break } catch (e) { await sleep(100) } }
    const target = await (await fetch(`http://127.0.0.1:${cport}/json/new?about:blank`, { method: 'PUT' })).json() as { webSocketDebuggerUrl: string }
    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve) => { ws.onopen = resolve })
    let n = 0
    const waiting: Record<number, (result: CdpResult) => void> = {}
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data) as CdpMessage
      if (d.id && waiting[d.id]) { waiting[d.id](d.result); delete waiting[d.id] }
      const details = d.params?.exceptionDetails
      if (d.method === 'Runtime.exceptionThrown' && details) errors.push(String(details.exception?.description || details.text).slice(0, 300))
      if (d.method === 'Runtime.consoleAPICalled' && d.params?.type === 'error') errors.push('console: ' + JSON.stringify((d.params.args || []).map((a) => a.description || a.value)).slice(0, 300))
    }
    const send = (method: string, params: object = {}) => new Promise<CdpResult>((resolve) => { n++; waiting[n] = resolve; ws.send(JSON.stringify({ id: n, method, params })) })
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: `http://127.0.0.1:${port}/` })
    await sleep(2500)
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: 640, y: 400, button: 'left', clickCount: 1 })
    await sleep(800)
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
    // A canvas drawing something: its largest canvas, sampled for colours every 1.5 seconds for up to 15 (a game
    // may load for a while, or be between scenes, black, at any one moment); the best look counts, and looking stops
    // once it draws
    let drawn = 'unknown'
    let best = -1
    for (let k = 0; k < 10 && best < 8; k++) {
      await sleep(1500)
      const look = await send('Runtime.evaluate', { returnByValue: true, expression: SAMPLE })
      const value = String((look.result && look.result.value) || 'unknown')
      const colours = Number((value.match(/, (\d+) colours/) || [0, -1])[1])
      if (colours > best) {
        best = colours
        drawn = value
      }
    }
    if (best < 2) errors.push('not drawing: ' + drawn)
    else drawnInfo = drawn
    const png = await send('Page.captureScreenshot', { format: 'png' })
    fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(png.data || '', 'base64'))
    ws.close()
  } catch (e) {
    errors.push('smoke: ' + (e instanceof Error ? e.message : String(e)))
  } finally {
    chrome.kill()
    esb.kill()
  }
  console.log(name.padEnd(11), errors.length ? 'ERRORS ' + errors.slice(0, 3).join(' | ') : 'ok: no page errors, canvas ' + drawnInfo)
}

// The DevTools protocol, as much of it as is read here
interface CdpResult {
  result?: { value?: unknown }
  data?: string
}
interface CdpMessage {
  id?: number
  method?: string
  result: CdpResult
  params?: {
    type?: string
    args?: Array<{ description?: string, value?: unknown }>
    exceptionDetails?: { text?: string, exception?: { description?: string } }
  }
}
