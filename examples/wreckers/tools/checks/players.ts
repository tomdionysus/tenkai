// The three-player check (TODO/ACTIVE/03g step 5): one sector served to four clients over LocalSockets, as the Node server
// serves them over WebSockets. Each of the first three takes an officer from the commander screen and walks him;
// the fourth is refused; a taken officer cannot be woken by another player; the game holds only while every
// player's screen holds it; a player who leaves frees his officer for another to take over where he stands.
//
//   npx tsx tools/checks/players.ts
import { GameServer, LocalSocket } from '../../../../server.ts'
import fs from 'fs'
import { GameClient } from '../../../../index.ts'
import { Sector } from '../../server/Sector.ts'
import { StreamArea } from '../../common/StreamArea.ts'
import type { GameEvent } from '../../../../index.ts'
import type { WreckersClient } from '../../src/ServerLink.ts'
import type { StationData } from '../../common/types.ts'
import type { AlienEntity, OfficerContact } from '../../common/Aliens.ts'

/** A client of the check, which notes when its socket closes. */
type CheckClient = WreckersClient & { closed: boolean }

// The game's own data files, as the tools wrote them
const tables: Record<string, unknown> = {}
for (const k of ['world', 'officer', 'shots', 'lifts', 'aliens', 'messages', 'officers', 'droids', 'outside', 'battlepod', 'screens', 'terminals']) {
  tables[k] = JSON.parse(fs.readFileSync(new URL('../../data/' + k + '.json', import.meta.url), 'utf8'))
}
const data = tables as unknown as StationData
const server = new GameServer({ state: new Sector(data) })
const sector = server.state
const station = sector.station
let failed = 0
const check = (what: string, ok: unknown, detail = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + what + (detail ? ': ' + detail : ''))
  if (!ok) failed++
}
const ticks = (n: number) => { for (let i = 0; i < n; i++) server.step() }
const client = (name: string): CheckClient => {
  const joined: WreckersClient = new GameClient({ socket: new LocalSocket(server, { schedule: (fn) => fn() }), name })
  const c: CheckClient = Object.assign(joined, { closed: false })
  c.onClose = () => { c.closed = true }
  return c
}
// (a client has its state once welcomed)
const replicaOfficer = (c: WreckersClient, k: number) => c.state!.places[0].crew[k]

const players = [client('a'), client('b'), client('c')]
check('three players join', players.every((c, i) => c.player && c.player.number === i + 1), players.map((c) => c.player && c.player.number).join(','))
const fourth = client('d')
check('a fourth is refused', !fourth.player || fourth.closed, JSON.stringify(fourth.player))

// Each takes an officer: player n wakes officer n - 1
players.forEach((c, k) => c.act({ wake: k }))
check('each plays his own officer', [1, 2, 3].every((n, k) => station.officerOf(n) === station.crew[k]))
check('the officers are awake and shown', station.crew.every((o) => o.awake && o.shown))
// Player 2 asks for player 1's officer: refused (he keeps his own)
players[1].act({ wake: 0 })
check('a taken officer is refused', station.officerOf(2) === station.crew[1] && station.takenBy(0) === 1)

// Out of the pods (the wake freeze), then each walks his own way
ticks(40)
const start = station.crew.map((o) => ({ x: o.body.x, y: o.body.y }))
players[0].input({ left: true })
players[1].input({ right: true })
players[2].input({ down: true })
ticks(30)
const moved = station.crew.map((o, k) => ({ dx: o.body.x - start[k].x, dy: o.body.y - start[k].y }))
check('each officer walks to his own player\'s keys', moved.every((m) => m.dx !== 0 || m.dy !== 0) &&
  JSON.stringify(moved[0]) !== JSON.stringify(moved[1]) && JSON.stringify(moved[1]) !== JSON.stringify(moved[2]), JSON.stringify(moved))
const k2 = replicaOfficer(players[2], 1)
check('a replica sees another player\'s officer', k2 && k2.body && k2.body.x === station.crew[1].body.x, k2 && JSON.stringify(k2.body))
players.forEach((c) => c.input({ left: false, right: false, down: false }))

// The game holds only while every player is held
const t0 = sector.ticks
players[0].act({ freeze: true })
ticks(5)
check('one player\'s menu does not hold the others', sector.ticks === t0 + 5, `${sector.ticks - t0} ticks`)
players[1].act({ freeze: true })
players[2].act({ freeze: true })
const t1 = sector.ticks
ticks(5)
check('every player held holds the game', sector.ticks === t1, `${sector.ticks - t1} ticks`)
players[2].act({ freeze: false })
ticks(1)
check('one let go runs it again', sector.ticks === t1 + 1)
players[0].act({ freeze: false })
players[1].act({ freeze: false })

// Player 2's officer dies: the aliens see the living officers, not his body, even standing on it
players[1].act({ die: true })
ticks(2)
const seen = station.officerNear(station.crew[1].body)
check('an officer dies', station.crew[1].player.dead)
check('the aliens see a living officer, not the body', seen.alive && seen.k !== 1, JSON.stringify({ k: seen.k, alive: seen.alive }))
const touch = station.contactAt(station.crew[1].body)
// (what it bumped, read as an officer's contact: a droid's has no k or free)
const touched = touch as Partial<OfficerContact> | null
check('a plasmozomb on the body does not bump into it', !touched || touched.k !== 1, JSON.stringify(touched && { k: touched.k, free: touched.free }))

// Shot while down, he still dies properly: the collapse ends and he lies still
const fallen = station.crew[1]
for (let i = 0; i < 20; i++) {
  fallen.player.hurt({})
  ticks(1)
}
check('shots on a fallen officer do not keep him collapsing', !fallen.player.collapsing && typeof fallen.player.corpse === 'number', JSON.stringify({ collapsing: fallen.player.collapsing, corpse: fallen.player.corpse }))
check('a dead officer can be walked over', fallen.body.solid === false)
// His player goes back to the commander screen: the body stays lying, and with no plasmodian in the room it
// does not rise
const zoneOf = fallen.zone
for (const e of station.aliens.entities) if (e && e.id > 14 && e.zone === zoneOf) station.aliens.kill(e)
players[1].act({ leave: true })
ticks(200)
check('a left body stays lying', fallen.shown && fallen.awake && station.takenBy(1) === null && typeof fallen.player.corpse === 'number', JSON.stringify({ shown: fallen.shown, corpse: fallen.player.corpse }))
check('with no plasmodian it does not rise', fallen.player.corpse !== 'risen')
// A plasmodian in the room: it reaches the body, and the body rises as the plasmozomb in its place
// (a free entity is always there)
const spare = station.aliens.entities.find((e) => e && e.id > 14 && e.state === 0xff) as AlienEntity
Object.assign(spare, { state: 2, zone: zoneOf, x: fallen.body.x, y: fallen.body.y, z: fallen.body.z, e: 0xff, f: 0 })
ticks(20)
check('a plasmodian raises the body', fallen.player.corpse === 'risen' && !fallen.shown && !fallen.awake && spare.state === 0xff, JSON.stringify({ corpse: fallen.player.corpse, zombie: (station.aliens.entities[12] as AlienEntity).state }))

// Player 3 leaves: his officer stands where he is, taken by no one; a new player takes him over there
const at = { x: station.crew[2].body.x, y: station.crew[2].body.y }
players[2].leave()
ticks(5)
check('a player gone frees his officer', station.takenBy(2) === null && station.crew[2].awake)
check('his officer stands where he was', station.crew[2].body.x === at.x && station.crew[2].body.y === at.y)
const late = client('e')
check('a new player joins in the free place', late.player && late.player.number === 3, JSON.stringify(late.player))
late.act({ wake: 2 })
check('he takes the officer over where he stands', station.officerOf(3) === station.crew[2] && station.crew[2].body.x === at.x)
check('the game runs on with everyone joined', (() => { const t = sector.ticks; ticks(3); return sector.ticks === t + 3 })())

// Everyone dead: every player is told, the game ends; a player coming back starts a new game
{
  const seen: string[] = []
  const watch = (c: WreckersClient) => { const old = c.onTick; c.onTick = (cl: WreckersClient, evs: GameEvent[]) => { for (const e of evs) seen.push(e.name); if (old) old(cl, evs) } }
  watch(players[0])
  for (const o of station.crew) if (o.awake && !o.player.dead) o.player.die()
  station.officers.alive = [false, false, false]
  ticks(2)
  check('all dead: every player is told', seen.includes('all dead'), JSON.stringify([...new Set(seen)]))
  check('the game has ended', sector.finished)
  players[0].leave()
  const back = client('back')
  check('a player coming back starts a new game', sector.station !== station && !sector.finished && sector.station.officers.count === 3, JSON.stringify({ number: back.player && back.player.number }))
  back.act({ wake: 0 })
  check('the new game has a new number', sector.station.round === 1 && station.round !== 1, String(sector.station.round))
  // (welcomed)
  check('he can wake an officer in it', sector.station.officerOf(back.player!.number) === sector.station.crew[0])
  check('the others are seated in it too', sector.station.seats.length === sector.players.length, sector.station.seats.map((x) => x.number).join(','))
}

// A fresh game: the last officer alive is warned; the last player gone, the game is reset and waits
{
  const fresh = new GameServer({ state: new Sector(data) })
  const join = (name: string): WreckersClient => new GameClient({ socket: new LocalSocket(fresh, { schedule: (fn) => fn() }), name })
  const a = join('a')
  const b = join('b')
  a.act({ wake: 0 })
  b.act({ wake: 1 })
  const said: unknown[] = []
  const old = b.onTick
  b.onTick = (cl: WreckersClient, evs: GameEvent[]) => { for (const e of evs) if (e.name === 'message') said.push(e.data && (e.data as { text?: string }).text); if (old) old(cl, evs) }
  const st = fresh.state.station
  st.officers.alive[0] = false
  st.officers.alive[2] = false
  fresh.step()
  fresh.step()
  check('the last officer\'s player is warned', said.includes('YOU ARE THE LAST OFFICER'), JSON.stringify(said))
  const before = fresh.state.station
  a.leave()
  b.leave()
  check('the last player gone resets the game', fresh.state.station !== before && fresh.state.station.officers.count === 3)
  const t = fresh.state.ticks
  for (let i = 0; i < 10; i++) fresh.step()
  check('an empty game does not run', fresh.state.ticks === t, `${fresh.state.ticks - t} ticks`)
}

// Streaming follows each player's window: a character 300 pixels right of the officer is on a wide window's screen,
// beyond the original's view
{
  const origin = { x: 1000, y: 500 }
  const far = { x: origin.x + 120 + 300, y: origin.y + 96 }
  check('the original view does not take a character 300 to the right', !StreamArea.takes(origin, far))
  check('a wide window takes it', StreamArea.takes(Object.assign({ window: { width: 800, height: 450, focusX: 392, focusY: 224 } }, origin), far))
}

console.log(failed ? failed + ' failed' : 'all passed')
process.exit(failed ? 1 : 0)
