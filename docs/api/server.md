# The server kit

`server.js` (`import { ... } from 'tenkai/server'`), `lib/server/`, `lib/GameState.js`, `lib/Place.js`

A game behind a server runs under Node: the game's rules tick there, and every page is a client of it through
[GameClient](GameClient.md). The kit is everything such a server needs apart from the game itself: the state's
base classes, the server that speaks the client's protocol, a drift-free clock, WebSockets with no dependencies,
the page's files, a status page, a log, and saves. A game's `server/index.mjs` is then the composition root and
nothing else: it builds each part and gives it what it needs (the standard one is below). The remakes behind a
server (Dune II, K240, Paradroid 90, Wreckers) are all built this way.

```
Logger ─────────────────┬──────────────┬─────────────────┐
MyGame (GameState) → GameServer ← TickClock               │
                          ↑                               │
http.Server → WebSocketServer → WebSocketConnection (one a client)
            → StaticFiles (index.html, dist/, data/, assets/)
            → StatusReport (/status)
```

`GameState` and `Place` have no Node in them and are exported from the main entry too: the page restores what it
is sent into the same classes, and a check can run a whole game in one process with a `LocalSocket`.

## The standard server/index.mjs

```js
import http from 'http'
import { GameServer, TickClock, WebSocketServer, StaticFiles, StatusReport, Logger } from 'tenkai/server'
import { MyGame } from './game/MyGame.js'

const port = Number(process.argv[2] || 8070)
const host = process.argv[3] || '127.0.0.1'
const log = new Logger({ level: process.env.MY_LOG || 'info' })
const game = new GameServer({ state: new MyGame({ maxPlayers: 4 }), log })
const clock = new TickClock({ tickTime: 1 / 25, tick: () => game.step(), log })
const files = new StaticFiles(new URL('..', import.meta.url).pathname, { allow: ['/index.html', '/dist/', '/data/', '/assets/'] })
const web = http.createServer((req, res) => {
  if (req.url.split('?')[0] === '/status') return status.serve(req, res)
  if (!files.serve(req, res)) { res.writeHead(405); res.end('not allowed\n') }
})
const sockets = new WebSocketServer({ http: web, server: game, path: '/game', log })
const status = new StatusReport({ state: game.state, clock, sockets, title: 'My game' })
web.listen(port, host, () => log.info(`my game: http://${host}:${port}/ (the game at ws://${host}:${port}/game)`))
sockets.start()
clock.start()
process.on('SIGINT', async () => { clock.stop(); await sockets.close(); web.close(); process.exit(0) })
```

The page is served from the same port, so [ServerFinder](ServerFinder.md) finds the game at the page's own
`/game` first.

## GameState

The whole state of a game: its places, its players, and its tick count, advanced by commands. It has no canvas,
document or sound: anything the clients must show or play comes out of `tick` as events. A game extends it with
its own rules.

| Member | |
|---|---|
| `new GameState({ places, maxPlayers })` | the places, ticked in this order; how many players may join (default 1) |
| `join(name, wish)` | a player joins (numbered from 1, the lowest free number), or null when full or `joined` refuses |
| `leave(number)` | |
| `player(number)` | `{ number, name, place }` or undefined |
| `tick(commands)` | one tick: the commands `{ player, ... }` go to their players' places in player order, the places tick in order, then `rules`; returns the events, each `{ name, data, to, place }` |
| `act(player, action)` | done at once between ticks, by the player's place (`place.act(action, player)`); returns its events |
| `isFor(event, player)` | whether an event is for a player: everyone, everyone in their place, or them alone |
| `snapshot()`, `restore(snapshot)` | the whole state as plain data, and back (the same places in the same order) |
| `view(player)`, `viewOf(player, snapshot)` | what a player is sent: their part of a snapshot (default all of it); a server makes one snapshot a tick and shares it, so `viewOf` must return a new object where it differs |
| `rules(events)`, `joined(player, wish)`, `left(player)` | for a subclass: the game's rules over a tick's events; a player's setting up (return false to refuse); a player gone |
| `players`, `ticks` | |

## Place

One level, room, map or station: its agents, ticked together in a fixed order. An agent is any object with
`tick(place, commands)`, and, to be saved and sent, `snapshot()` and `restore(snapshot)`. Agents report what
happened with `place.emit(event)`; a tick returns those events. A place knows nothing of players or of other
places, so it runs the same in a spec, a Worker or a server.

| Member | |
|---|---|
| `new Place({ name, agents })` | |
| `add(agent)`, `remove(agent)` | |
| `emit(event)` | `{ name, data, to }`: `to` omitted for everyone here, or `{ player }` |
| `tick(commands)` | the agents in order; returns the events |
| `snapshot()`, `restore(snapshot)` | the tick count and each agent's snapshot, in order |

## GameServer

Runs a `GameState` for its players in the protocol [GameClient](GameClient.md) speaks: takes each player's input,
commands and actions, and sends every player, after each tick (and each action), what changed in their view
(a `StateDiff` patch) and the events meant for them. It has no clock of its own (`step()` runs one tick) and no
transport: a connection is anything with `send(text)`.

Hardened for a long-running process: a message that is not what the protocol says is dropped; each connection
may queue only so many commands and do only so many actions a second; an error in a tick or a message is logged
and the game goes on. A connection whose `send` returns false (its client is not keeping up) is not sent that
tick; its next delta is made from the last view it was sent, with the events it missed (the latest 256 at most).

| Member | |
|---|---|
| `new GameServer({ state, log, maxPending, actsPerSecond, now })` | commands a connection may queue (default 64); actions a second (default 30) |
| `connect(send)` | a new connection; returns it |
| `receive(connection, text)` | a message from its client; an `input` message is kept for the ticks, and given at once to the state's `input(player, fields)` when it has one (a press between two ticks latched) |
| `disconnect(connection)` | its player leaves |
| `step()` | one tick: every player's input and due commands to the state, then each client its delta and events |
| `connections` | |

## TickClock

A tick every `tickTime` seconds, kept to the wall clock without drift, and measured. When the process falls
behind it runs at most `catchUp` ticks at once and lets the rest go, so the game slows for a moment rather than
spiralling.

| Member | |
|---|---|
| `new TickClock({ tickTime, tick, catchUp, slow, now, timers, log })` | the most ticks at once (default 4); milliseconds over which a tick is slow (default half a tick) |
| `start()`, `stop()`, `running` | |
| `stats` | `{ ticks, slow, dropped, lastMs, averageMs, worstMs }` |

## WebSocketServer and WebSocketConnection

Real WebSockets with no dependencies: the handshake on the HTTP server's upgrade path, each client then a
`WebSocketConnection` (its frames, limits and backpressure) and one of the game server's connections. A heartbeat
finds the clients that have gone without closing and closes them, so their players leave. With permessage-deflate
agreed, messages are compressed both ways.

| Member | |
|---|---|
| `new WebSocketServer({ http, server, path, maxClients, heartbeat, silence, connection, compress, log })` | the most clients (default 16); pings every 15 s; a client silent 45 s is closed; `connection` holds options for each connection |
| `start()`, `close()` | |
| `connections` | |
| `new WebSocketConnection({ socket, onMessage, onClose, maxMessage, highWater, stuckFor, now, deflate })` | the largest message taken (default 64 KiB); bytes buffered over which nothing more is sent (default 1 MiB); how long a client may stay stuck (default 10 s) |

## LocalSocket

A connection to a `GameServer` in the same process with the browser `WebSocket`'s surface (`send`, `close`,
`readyState`, the `open`, `message`, `close` and `error` events). A client written against it works unchanged with
a real `WebSocket`. Messages are strings both ways and delivered later, never inside `send`, as on a network;
`schedule: (fn) => fn()` delivers at once for a frame-exact check.

| Member | |
|---|---|
| `new LocalSocket(server, { schedule })` | |
| `LocalSocket.CONNECTING`, `OPEN`, `CLOSING`, `CLOSED` | |

## StaticFiles

The page's files: only the paths allowed, with their types, for GET and HEAD.

| Member | |
|---|---|
| `new StaticFiles(root, { allow })` | the paths served: a file (`'/index.html'`) or a folder's prefix (`'/data/'`) |
| `serve(req, res)` | answers with the file (index.html for a folder) or 404; false if the path is not one served |
| `allowed(name)` | |

## StatusReport

The `/status` page: the players and the tick, the clock's tick times and the ticks it let go, the connections,
the memory and how long the process has run, one line each.

| Member | |
|---|---|
| `new StatusReport({ state, clock, sockets, title, memory, uptime })` | |
| `text()`, `serve(req, res)` | |

## Logger

One line a message with the time and a level, to a stream. Repeats of the same message within `quiet`
milliseconds are counted rather than written, so a client sending nonsense cannot fill the log.

| Member | |
|---|---|
| `new Logger({ out, now, level, quiet })` | the lowest level written: `debug`, `info`, `warn` or `error` (default `info`) |
| `debug(text)`, `info(text)`, `warn(text)`, `error(text, error)` | |

## GameSaves and SaveSlots

A running game kept on disk to take up again after the server restarts (`GameSaves`), and a game's named saved
positions (`SaveSlots`). Both write whole files through a temporary file renamed over the last, so a save cut
short leaves the last one. The game gives `save()` and takes its result back.

| Member | |
|---|---|
| `new GameSaves({ file, log })`, `write(game)`, `GameSaves.read(file)` | |
| `new SaveSlots({ folder, log, slots, nameLength })` | how many slots (default 5); the most letters a name keeps (default 32) |
| `list()` | `[{ slot, name }]` in use |
| `write(slot, name, saved)`, `read(slot)` | |
