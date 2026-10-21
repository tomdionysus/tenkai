// The checks in a browser (check.html): the movement and station checks of tools/checks/, run against the
// traces recorded from the original (build/mc, served as traces/), drawing both sides on the station map as
// they go, so the run can be watched. The same checks run in a terminal as tools/movecheck.ts and
// tools/stationcheck.ts.
import IsometricProjection from '../../../lib/IsometricProjection.ts'
import { moveCheck } from '../tools/checks/move.ts'
import { stationCheck, STATION_KEYS } from '../tools/checks/station.ts'
import type { MoveCheck, MoveTrace } from '../tools/checks/move.ts'
import type { StationCheck, StationTrace } from '../tools/checks/station.ts'
import type { MapData, TableLoader, TablesData } from '../common/types.ts'

/** A check to run: its trace's name and which check it is. */
interface CheckEntry {
  name: string
  kind: 'station' | 'move'
}

/** A row of the page's table: its ticks and its result. */
interface CheckRow {
  ticks (text: string): void
  result (text: string, cls: string): void
}

/** A place on the map, on one side. */
interface Placed {
  id?: number | string
  x: number
  y: number
  z: number
}

/** A character drawn on the map: the side it is on, its kind and id, its place, and whether the sides differ. */
interface Mark extends Placed {
  side: 'original' | 'remake'
  kind: 'officer' | 'aliens' | 'droids'
  differs?: boolean
}

/** One side's characters, as a check gives them. */
interface Side {
  officer: number[] | null
  aliens?: Placed[]
  droids?: Placed[]
}

/** The page's results, for whoever drives it. */
type CheckWindow = Window & { checkResults?: string[][] }

const CHECKS = [
  ...['station-20', 'station-1300', 'station-2500', 'station-s3', 'station-s21', 'station-s22', 'station-s23',
    'station-s24', 'station-s31', 'station-s32', 'station-s33', 'station-s34'].map((name): CheckEntry => ({ name, kind: 'station' })),
  ...['move-11', 'move-12', 'move-13', 'move-14'].map((name): CheckEntry => ({ name, kind: 'move' }))
]
const P = new IsometricProjection({ xAxis: [-2, -1], yAxis: [2, -1], origin: [2048, 3072] })
const params = new URLSearchParams(window.location.search)
// Ticks a frame: about 30 seconds for the longest trace at the default
const SPEED = Number(params.get('speed')) || 6

// The page's elements (check.html has them)
const $ = (id: string) => document.getElementById(id) as HTMLElement
const canvas = (id: string) => document.getElementById(id) as HTMLCanvasElement
const log = (line: string) => { $('log').textContent += line + '\n'; $('log').scrollTop = 1e9 }

async function json (path: string): Promise<unknown> {
  const r = await window.fetch(path)
  if (!r.ok) throw new Error(path + ': ' + r.status)
  return r.json()
}

async function loadImage (src: string): Promise<HTMLImageElement> {
  const image = new window.Image()
  image.src = src
  await image.decode()
  return image
}

// The station map at a quarter size, drawn once from the tiles
function drawMap (map: MapData, tiles: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = map.width * 32
  canvas.height = map.height * 16
  const c = canvas.getContext('2d') as CanvasRenderingContext2D
  for (let row = 0; row < map.height; row++) {
    for (let col = 0; col < map.width; col++) {
      const t = map.tiles[row * map.width + col]
      if (t) c.drawImage(tiles, (t % 16) * 32, Math.floor(t / 16) * 16, 32, 16, col * 32, row * 16, 32, 16)
    }
  }
  return canvas
}

// Both sides' characters as marks: the original hollow, the remake filled, red where they differ
function marks (positions: { original: Side, remake: Side }): Mark[] {
  const out: Mark[] = []
  const add = (side: Mark['side'], kind: Mark['kind'], list: Placed[]) => {
    for (const p of list) out.push({ side, kind, id: p.id === undefined ? kind : p.id, x: p.x, y: p.y, z: p.z })
  }
  for (const side of ['original', 'remake'] as const) {
    const s = positions[side]
    if (s.officer) add(side, 'officer', [{ x: s.officer[0], y: s.officer[1], z: s.officer[2] }])
    if (s.aliens) add(side, 'aliens', s.aliens)
    if (s.droids) add(side, 'droids', s.droids)
  }
  const key = (m: Mark) => m.kind + ':' + m.id
  const other: Record<string, Mark> = {}
  for (const m of out) other[m.side + key(m)] = m
  for (const m of out) {
    const o = other[(m.side === 'remake' ? 'original' : 'remake') + key(m)]
    m.differs = !o || o.x !== m.x || o.y !== m.y || o.z !== m.z
  }
  return out
}

const COLOURS = { officer: '#fff', aliens: '#5d5', droids: '#4cf' }

function drawView (canvas: HTMLCanvasElement, map: HTMLCanvasElement, list: Mark[], centre: { x: number, y: number } | null | undefined, scale: number): void {
  const c = canvas.getContext('2d') as CanvasRenderingContext2D
  c.imageSmoothingEnabled = false
  c.fillStyle = '#000'
  c.fillRect(0, 0, canvas.width, canvas.height)
  const w = canvas.width / scale
  const h = canvas.height / scale
  const sx = centre ? Math.max(0, Math.min(map.width - w, centre.x - w / 2)) : 0
  const sy = centre ? Math.max(0, Math.min(map.height - h, centre.y - h / 2)) : 0
  c.drawImage(map, sx, sy, w, h, 0, 0, canvas.width, canvas.height)
  const r = Math.max(2, scale * 4)
  for (const m of list) {
    const p = P.toScreen(m.x, m.y, m.z)
    const x = (p.x - sx) * scale
    const y = (p.y - sy) * scale
    c.strokeStyle = c.fillStyle = m.differs ? '#f44' : COLOURS[m.kind]
    c.lineWidth = Math.max(1, scale)
    if (m.side === 'original') {
      c.beginPath()
      c.arc(x, y, r + 2, 0, Math.PI * 2)
      c.stroke()
    } else c.fillRect(x - r / 2, y - r / 2, r, r)
  }
}

function row (check: CheckEntry): CheckRow {
  const tr = document.createElement('tr')
  tr.innerHTML = '<td>' + check.name + '</td><td class="ticks">-</td><td class="result">waiting</td>'
  $('checks').appendChild(tr)
  return {
    ticks: (text) => { (tr.querySelector('.ticks') as HTMLElement).textContent = text },
    result: (text, cls) => { const td = tr.querySelector('.result') as HTMLElement; td.textContent = text; td.className = 'result ' + cls }
  }
}

async function main () {
  const names = ['world', 'officer', 'shots', 'aliens', 'droids', 'officers', 'messages']
  const cache: Record<string, unknown> = {}
  for (const n of names) cache[n] = await json('data/' + n + '.json')
  // The game's own data files, as the tools wrote them
  const data: TableLoader = <N extends keyof TablesData>(n: N) => cache[n] as TablesData[N]
  const map = drawMap(await json('data/map.json') as MapData, await loadImage('data/tiles.png'))
  const only = params.get('only')
  const checks = CHECKS.filter((c) => !only || c.name.includes(only)).map((c) => Object.assign(c, { row: row(c) }))
  const results: string[][] = []
  for (const c of checks) {
    let trace: unknown
    try {
      trace = await json('traces/' + c.name + '.json')
    } catch (e) {
      c.row.result('no trace (' + (e as Error).message + ')', 'fail')
      results.push([c.name, 'no trace'])
      continue
    }
    c.row.result('running', 'run')
    // The traces as tools/movetrace.py and tools/stationtrace.py recorded them
    const move: MoveCheck | null = c.kind === 'move' ? moveCheck(trace as MoveTrace, data) : null
    const station: StationCheck | null = move ? null : stationCheck(trace as StationTrace, data)
    const check = (move || station) as MoveCheck | StationCheck
    await new Promise<void>((resolve) => {
      const frame = () => {
        let going = true
        for (let i = 0; i < SPEED && going; i++) going = check.step()
        const list = marks(check.positions())
        const me = list.find((m) => m.side === 'remake' && m.kind === 'officer')
        drawView(canvas('close'), map, list, me && P.toScreen(me.x, me.y, me.z), 2)
        drawView(canvas('overview'), map, list, null, 0.25)
        c.row.ticks(check.tick() + ' / ' + check.n)
        if (going) window.requestAnimationFrame(frame)
        else resolve()
      }
      window.requestAnimationFrame(frame)
    })
    const lines = check.report()
    const first = move ? move.first() : null
    const found = station ? station.found : {}
    const failed = move ? !!first : STATION_KEYS.some((k) => found[k])
    const summary = move
      ? (first ? 'differs at tick ' + first.tick : 'identical')
      : (failed ? 'differs: ' + STATION_KEYS.filter((k) => found[k]).map((k) => k + ' at ' + found[k].tick).join(', ') : 'identical')
    c.row.result(summary, failed ? 'fail' : 'pass')
    log('== ' + c.name + '\n' + lines.join('\n'))
    results.push([c.name, summary])
  }
  // For whoever drives the page (the results, as text)
  ;(window as CheckWindow).checkResults = results
  log('done: ' + results.filter((r) => r[1] === 'identical').length + ' of ' + results.length + ' identical')
}

main().catch((e: Error) => log('error: ' + (e.stack || e.message)))
