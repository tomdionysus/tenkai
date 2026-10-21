// The station check (tools/stationcheck.ts in a terminal, check.html in a browser): load the starting
// state that tools/stationtrace.py recorded into the remake's aliens, droids and bulbs, run the remake's own tick
// (src/StationTick.ts) against the trace, and find the first tick where the random seed, the wave clock, the
// spores, the aliens, the droids, the system levels, the officer or the shots differ.
import IsometricWorld from '../../../../lib/IsometricWorld.ts'
import IsometricProjection from '../../../../lib/IsometricProjection.ts'
import { StationRules } from '../../common/StationRules.ts'
import { Aliens } from '../../common/Aliens.ts'
import { Droids } from '../../common/Droids.ts'
import { Shots } from '../../common/Shots.ts'
import { Bulbs } from '../../common/Bulbs.ts'
import { Factory } from '../../common/Factory.ts'
import { Officers } from '../../common/Officers.ts'
import { StationTick } from '../../common/StationTick.ts'
import { Mover } from '../../common/Mover.ts'
import { PlayerOfficer } from '../../common/PlayerOfficer.ts'
import type { Droid } from '../../common/Droids.ts'
import type { AlienEntity } from '../../common/Aliens.ts'
import type { Shot } from '../../common/Shots.ts'
import type { DrawnCharacter, StationTickGame } from '../../common/StationTick.ts'
import type { TableLoader } from '../../common/types.ts'

/** A character of the original's entity table in a trace: its state, zone, place, counters and map place. */
export interface TraceEntity {
  id: number
  state: number
  zone: number
  x: number
  y: number
  z: number
  e: number
  f: number
  mx: number
  my: number
}

/** A character record of the original in a trace (slot 0 the officer, 1-10 droids, 11-18 aliens). */
export interface TraceRecord {
  slot: number
  id: number
  state: number
  zone: number
  x: number
  y: number
  z: number
  anim: number
  command: number
  c2: number
  delay: number
}

/** The original's station at one tick, as tools/stationtrace.py records it. */
export interface TraceTick {
  tick: number
  rng: number
  wave: { side: number, lull: number, count: number, arrivals: number, index: number }
  spores: [number, number, number, number][]
  aliens: TraceEntity[]
  droids: TraceEntity[]
  records: TraceRecord[]
  levels: number[]
  stats: number[][]
  shots?: [number, number, number, number, number, number][]
  cursor: number
  droidCursor: number
  cooldowns: number[]
  maps?: [number, number][]
  slotAnims?: number[]
  classes: number[]
  bulbs: { flags: number[], records: number[][], timers: number[] }
}

/** A trace from tools/stationtrace.py: the original's station tick by tick, and the officer's commands. */
export interface StationTrace {
  trace: TraceTick[]
  commands?: number[]
}

/** The options of {@link stationCheck}. */
export interface StationCheckOptions {
  limit?: number
  env?: Record<string, string | undefined>
  log?: (...args: unknown[]) => void
}

/** The first tick where one part differs: both sides then, and the events of that tick. */
export interface StationDifference {
  tick: number
  original: number
  mine: unknown
  theirs: unknown
  events: [string, unknown][]
}

/** A character's place for comparing: its id, state, zone and place (and a droid's destination). */
export interface Compared {
  id: number
  state: number
  zone: number
  x: number
  y: number
  z: number
  e?: number
}

/** A station check under way. */
export interface StationCheck {
  step (): boolean
  found: Record<string, StationDifference>
  n: number
  tick (): number
  positions (): {
    remake: { officer: number[], aliens: Compared[], droids: Compared[] }
    original: { officer: number[] | null, aliens: Compared[], droids: Compared[] }
  }
  report (): string[]
  project: IsometricProjection
}

export const STATION_KEYS = ['rng', 'wave', 'spores', 'aliens', 'droids', 'levels', 'officer', 'officerStats', 'shots']

/**
 * @param recorded a trace from tools/stationtrace.py
 * @param data (name) => the parsed data/<name>.json
 * @param options `limit` (ticks), `env` (WATCH, WATCH0, MAPS, HITS, DEBUG), `log`
 * @returns `step()` runs one tick (false at the end), `found` the first differences by key, `n` the ticks,
 *   `tick()` the ticks run, `positions()` both sides' characters for drawing, `report()` the result as lines
 */
export function stationCheck (recorded: StationTrace, data: TableLoader, options: StationCheckOptions = {}): StationCheck {
  const env = options.env || {}
  const log = options.log || (() => {})
  const limit = options.limit || 1e9
  const trace = recorded.trace
  const commands = recorded.commands || []
  const start = trace[0]

  const P = new IsometricProjection({ xAxis: [-2, -1], yAxis: [2, -1], origin: [2048, 3072] })
  // A console's eighth push opens a data terminal, and the officer stands from then on (see tools/movecheck.ts)
  let terminal = false
  const world = new StationRules({}, (name) => { if (name === 'console') terminal = true }).build(new IsometricWorld({ firstCollider: true }), data('world'))
  const shots = new Shots(world, data('shots'))
  // The officer: moved by the trace's commands through the remake's own movement (common/Mover.ts)
  // (the trace starts with the officer in slot 0)
  const me = start.records.find((r) => r.slot === 0) as TraceRecord
  const body = world.addBody({ x: me.x, y: me.y, z: me.z, size: [8, 8, 32], player: true })
  const mover = new Mover(data('officer'), world, body)
  mover.anim = me.anim
  body.mover = mover
  const officer = {
    get x () { return body.x }, get y () { return body.y }, get z () { return body.z },
    get zone () { const r = world.regionAt(body.x, body.y, body.z); return r ? r.id as number : me.zone },
    get anim () { return mover.anim },
    // Dead, the aliens and droids stop seeing him
    get alive () { return !player.dead },
    get exposed () { return !player.dead }
  }
  // The officer as a character, the game's own class (src/PlayerOfficer.ts): no sound and no messages here; his
  // corpse rises through the aliens and leaves the world
  const player = new PlayerOfficer({
    body,
    mover,
    shots,
    raise: (x, y, z) => A.raise(0, x, y, z),
    onRisen: () => world.removeBody(body)
  })
  // His stats and damage per hit (F_1826A; the trace's officer is Tweddell, class 0 row 16, 4, 4)
  player.stats = start.stats[0].slice(0, 3)
  player.damage = data('officers').traits[0].slice(0, 3)
  const hurt = (shot: Shot) => {
    if (env.HITS) log('hit at', tickIndex + 1, JSON.stringify(player.stats), 'shot', shot.x, shot.y, shot.z, shot.life)
    player.hurt(shot)
  }
  const events: [string, unknown][] = []
  const emit = (name: string, d?: unknown) => events.push([name, d])
  // The original's view origin (F_4FF8): map x - 120 rounded down to 8, map y - 96, not below 0
  const view = () => { const p = P.toScreen(officer.x, officer.y, officer.z); return { x: Math.max(0, p.x - 120) & ~7, y: Math.max(0, p.y - 96) } }
  // Characters come on screen only in play: not while the terminal is open (F_74EE)
  const streaming = () => !terminal
  const project = (x: number, y: number, z: number) => P.toScreen(x, y, z)

  const aliensData = data('aliens')
  const A = new Aliens(aliensData, world, {
    officer: () => officer, view, streaming, project, shots, emit,
    corpse: () => typeof player.corpse === 'number' ? { x: body.x, y: body.y, zone: officer.zone } : null,
    // The droids, made just after (looked up when asked)
    droids: () => D.records.map((r) => ({ x: r.body.x, y: r.body.y })),
    cleanerIn: (zone) => D.cleanerIn(zone),
    cleanerAte: (d: Droid) => D.swallowed(d)
  })
  const D = new Droids(data('droids'), aliensData.damage, world, A, { officer: () => officer, view, streaming, project, shots, emit })
  const bulbs = new Bulbs({ random: A.random, counts: () => A.counts, emit })
  const factory = new Factory(data('droids'), D, { level: () => A.levels[3], emit })
  const officers = new Officers(data('officers'), data('messages').words)
  officers.current = 0

  // ---- The starting state
  A.random.x = start.rng
  A.side = start.wave.side
  A.lull = start.wave.lull
  A.count = start.wave.count
  A.arrivals = start.wave.arrivals
  A.wave = start.wave.index / 4
  A.spores = start.spores.map(([side, direction, x, y]) => ({ side, direction, x, y }))
  A.tickCount = start.tick
  A.cursor = start.cursor
  A.levels = start.levels.slice()
  A.cooldown = start.cooldowns.slice()
  for (const e of start.aliens) Object.assign(A.entities[e.id] as AlienEntity, { state: e.state & 0x7f, zone: e.zone, x: e.x, y: e.y, z: e.z, e: e.e, f: e.f, mapX: e.mx, mapY: e.my })
  if (start.maps) start.maps.forEach(([mx, my], i) => { const e = A.entities[11 + i] as AlienEntity; if (e.mapX === undefined) { e.mapX = mx; e.mapY = my } })
  if (start.slotAnims) {
    for (let k = 0; k < 8; k++) A.slotAnim[k] = start.slotAnims[11 + k]
    for (let k = 0; k < 10; k++) D.slotAnim[k] = start.slotAnims[1 + k]
  }
  D.ticks = start.tick
  D.cursor = start.droidCursor
  for (const d of D.list) {
    const e = start.droids.find((x) => x.id === d.id)
    const model = start.classes[d.id]
    if (!e) Object.assign(d, { state: 0xff, model: null })
    else Object.assign(d, { state: e.state & 0x7f, zone: e.zone, x: e.x, y: e.y, z: e.z, e: e.e, f: e.f, mapX: e.mx, mapY: e.my, model: model === 0xff ? null : model & 0x7f })
    d.stats = start.stats[d.id].slice(0, 3)
  }
  bulbs.ticks = start.tick
  bulbs.list.forEach((b, i) => {
    b.unstable = !!start.bulbs.flags[2 * i]
    b.level = start.bulbs.flags[2 * i + 1]
    const r = start.bulbs.records[i]
    Object.assign(b.player, { px: r[0], fx: r[1], py: r[2], fy: r[3] })
    Object.assign(b.bulb, { px: r[4], fx: r[5], py: r[6], fy: r[7] })
    b.timer = start.bulbs.timers[i]
  })
  factory.ticks = start.tick

  const game: StationTickGame = {
    aliens: A, droids: D, shots, factory, officers, bulbs,
    // No command for a dead officer: his collapse and lying scripts run on (as in the game)
    liftTick () { if (officer.alive) mover.setCommand(terminal ? 0 : commands[tickIndex] || 0) },
    officerMove () {
      const before = [body.x, body.y]
      mover.tick()
      // Dead, as in the game: his collapse, lying and rising (src/PlayerOfficer.ts)
      player.afterMove()
      // DEBUG=<tick>: what stopped the officer's step at that tick
      if (env.DEBUG && Number(env.DEBUG) === tickIndex + 1 && mover.script) {
        const st = mover.script.steps[Math.min(mover.step, mover.script.steps.length - 1)]
        const to = { x: before[0] + st[0], y: before[1] + st[1], z: body.z }
        const region = world.regionAt(to.x, to.y, to.z)
        log('debug tick', tickIndex + 1, 'command', mover.command, 'from', before, 'step', st, 'blocked', mover.blocked,
          'region', region && region.name, 'colliders', world.collidersAt(to.x, to.y, to.z, region).map((c) => c.type + ' ' + [c.x0, c.x1, c.y0, c.y1]),
          'bodies', world.bodiesAt(body, to.x, to.y, to.z).map((b) => (b.alien ? 'alien' : b.droid ? 'droid' : '?') + ' ' + [b.x, b.y, b.z]))
      }
    },
    officerFire () {},
    // F_pointerFrame: the officer collapsing or dead ($0E, $0F) closes the data terminal (F_backToPlay)
    backToPlay () { if (!officer.alive) terminal = false },
    // Shots pass characters in state 5 and $4F (F_projectileHit, $180C4): the dead officer only once he lies
    // ($4F), so spit still bursts on him while he collapses ($4E)
    officerTargets: () => player.targets().map((t) => Object.assign(t, { hit: hurt })),
    event: emit,
    view,
    // As the game's drawn() (src/Wreckers.ts): the dead officer after his collapse ($0F), droids in their bays
    drawn () {
      const out: DrawnCharacter[] = []
      const at = (id: number, state: number, b: { x: number, y: number, z: number }, height: number) => { const p = P.toScreen(b.x, b.y, b.z); out.push({ id, state, mapX: p.x, mapY: p.y, width: 32, height }) }
      const seen = player.drawnState()
      if (seen) at(0, seen.state, body, seen.height)
      for (const d of D.list) if (d.record && d.state === 7) at(d.id, 7, d.record.body, 32)
      return out
    }
  }
  const tick = new StationTick(game)

  // ---- Run and compare
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const mineAliens = (): Compared[] => A.entities.filter((e): e is AlienEntity => !!e && e.state !== 0xff).map((e) => {
    const b = e.record ? e.record.body : e
    return { id: e.id, state: e.record ? e.record.state : e.state, zone: e.zone, x: b.x, y: b.y, z: b.z }
  })
  // On screen, the original's entity keeps its old place: the character record (by id, slots 11-18) has the live one
  const theirAliens = (s: TraceTick): Compared[] => s.aliens.map((e) => {
    const r = s.records.find((r) => r.slot >= 11 && r.id === e.id)
    const b = r || e
    return { id: e.id, state: (r ? r.state : e.state) & 0x7f, zone: r ? r.zone : e.zone, x: b.x, y: b.y, z: b.z }
  })
  const mineDroids = (): Compared[] => D.list.filter((d) => d.state !== 0xff).map((d) => {
    const b = d.record ? d.record.body : d
    return { id: d.id, state: d.state, zone: d.zone, x: b.x, y: b.y, z: b.z, e: d.e }
  })
  const theirDroids = (s: TraceTick): Compared[] => s.droids.map((e) => {
    const r = s.records.find((r) => r.slot >= 1 && r.slot <= 10 && r.id === e.id)
    const b = r || e
    return { id: e.id, state: (r ? r.state : e.state) & 0x7f, zone: r ? r.zone : e.zone, x: b.x, y: b.y, z: b.z, e: r ? r.c2 : e.e }
  })

  let tickIndex = 0
  const found: Record<string, StationDifference> = {}
  const n = Math.min(trace.length - 1, limit)
  let t = 0
  // One tick of the remake against the trace's next entry; false when the trace is done
  function step () {
    if (t >= n) return false
    t++
    events.length = 0
    tickIndex = t - 1
    tick.run()
    const s = trace[t]
    if (env.MAPS) { const id = Number(env.MAPS); const e = A.entities[id] as AlienEntity; const o = s.aliens.find((a) => a.id === id); log(t, 'remake map', e.mapX, e.mapY, 'view', JSON.stringify(view()), '| original', o && o.mx, o && o.my) }
    if (env.WATCH0) log(t, s.tick, 'remake officer', mover.anim, mover.command, mover.frame, 'corpse', player.corpse, 'rng', A.random.x, '| original rng', s.rng)
    // WATCH=<id>: one alien's record, both sides, each tick
    if (env.WATCH) {
      const id = Number(env.WATCH)
      const e = A.entities[id] as AlienEntity
      const r = s.records.find((r) => r.slot >= 11 && r.id === id)
      const o = s.aliens.find((a) => a.id === id)
      if (e.state !== 0xff || o) {
        log(t, s.tick, 'remake', e.record ? [e.record.state, e.record.counter, e.record.mover.command, e.record.mover.anim, e.record.body.z, e.record.delay].join(',') : [e.state, e.e, e.z].join(','),
          '| original', r ? [r.state, r.c2, r.command, r.anim, r.z, r.delay].join(',') : o ? [o.state, o.e, o.z].join(',') : '-')
      }
    }
    const checks = {
      rng: [A.random.x, s.rng],
      wave: [[A.side, A.lull, A.count, A.arrivals], [s.wave.side, s.wave.lull, s.wave.count, s.wave.arrivals]],
      spores: [A.spores.length, s.spores.length],
      aliens: [mineAliens(), theirAliens(s)],
      droids: [mineDroids(), theirDroids(s)],
      levels: [A.levels, s.levels],
      officer: [[body.x, body.y, body.z], (({ x, y, z }) => [x, y, z])(s.records.find((r) => r.slot === 0) as TraceRecord)],
      officerStats: [player.stats, s.stats[0].slice(0, 3)],
      // Shots as sets (the remake does not number its slots): class, direction, bursting, life, X, Y, Z
      shots: s.shots ? [
        // (direction left out while bursting: the original clears it on a hit on a character, F_181AC)
        shots.list.map((x) => [x.cls, x.bursting ? '-' : x.dir, x.bursting ? 1 : 0, x.life, Math.round(x.x), Math.round(x.y), x.z].join(',')).sort(),
        s.shots.map(([i, f, life, x, y, z]) => [(f >> 3) & 3, f & 4 ? '-' : f & 3, (f >> 2) & 1, life, x, y, z].join(',')).sort()
      ] : [0, 0]
    }
    for (const [k, [mine, theirs]] of Object.entries(checks)) {
      if (found[k] || same(mine, theirs)) continue
      found[k] = { tick: t, original: s.tick, mine: JSON.parse(JSON.stringify(mine)), theirs, events: events.slice() }
    }
    return true
  }

  function report () {
    const out = ['compared ' + t + ' ticks']
    for (const k of STATION_KEYS) {
      if (!found[k]) { out.push(k + ': identical'); continue }
      const f = found[k]
      out.push(k + ': first differs at tick ' + f.tick + ' (game tick ' + f.original + ')')
      // Lists of things with ids: only those that differ
      if (Array.isArray(f.mine) && f.mine.length && f.mine[0] && f.mine[0].id !== undefined) {
        const byId = (l: Compared[]) => Object.fromEntries(l.map((x) => [x.id, x]))
        // (both sides are lists of characters, as checks has them)
        const m = byId(f.mine as Compared[])
        const o = byId(f.theirs as Compared[])
        for (const id of new Set([...Object.keys(m), ...Object.keys(o)])) {
          if (JSON.stringify(m[id]) !== JSON.stringify(o[id])) out.push('  id ' + id + ' remake ' + JSON.stringify(m[id]) + ' original ' + JSON.stringify(o[id]))
        }
      } else {
        out.push('  remake    ' + JSON.stringify(f.mine).slice(0, 600))
        out.push('  original  ' + JSON.stringify(f.theirs).slice(0, 600))
      }
      if (f.events.length) out.push('  events    ' + JSON.stringify(f.events).slice(0, 300))
    }
    return out
  }

  // Where everyone is on both sides after the last tick: the officer, aliens and droids, in world coordinates
  function positions () {
    const s = trace[t]
    const me0 = s.records.find((r) => r.slot === 0)
    return {
      remake: { officer: [body.x, body.y, body.z], aliens: mineAliens(), droids: mineDroids() },
      original: { officer: me0 ? [me0.x, me0.y, me0.z] : null, aliens: theirAliens(s), droids: theirDroids(s) }
    }
  }

  return { step, found, n, tick: () => t, positions, report, project: P }
}
