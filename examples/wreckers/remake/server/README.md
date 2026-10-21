# Wreckers' game server

The game runs only here, under Node (`remake/server.mjs`); every page is a client of it through Tenkai's
`GameClient` (Tenkai is a client-side framework). These classes came from Tenkai's `lib/` on 2026-10-12. Their
specs are in `local/wreckers/spec/` (run from the repository root:
`npx jasmine --config=local/wreckers/spec/support/jasmine.json`).

## How it is put together

`remake/server.mjs` is the composition root and nothing else: it builds each part and gives it what it needs.

```
Logger ──────────────┬──────────────┬──────────────┐
Sector (GameState) → GameServer ← TickClock        │
                         ↑                         │
http.Server → WebSocketServer → WebSocketConnection (one per client)
            → StaticFiles (index.html, out/, data/ only)
            → StatusReport (/status)
```

Built to run for days (2026-10-12, after the lag the user found a few minutes into play):

- **The clock** (`TickClock`) keeps to the wall clock without drift and catches up at most 4 ticks at once, letting
  the rest go, so a stall slows the game for a moment instead of spiralling. It times every tick.
- **Each update makes one snapshot**, shared by every player's view (`GameState.viewOf`); the Battlepod's drawing
  goes only to its pilot (`Sector.viewOf`).
- **Backpressure**: a client that is not reading what it is sent is not sent more (its socket's buffer over 1 MiB);
  its next delta is made from the last view it was sent, with the events it missed, so it catches up; one stuck for
  10 s is closed. Before this, unsent ticks piled up in the socket's buffer and a slow link fell further behind
  every minute as the waves grew.
- **Compression**: permessage-deflate when the browser offers it (every browser does), each message on its own;
  late-game deltas shrink to about a tenth.
- **Limits**: 16 connections, 64 KiB a message (inflated too), masked frames only, 64 queued commands and 30
  actions a second per connection; a bad message is dropped and logged (repeats counted, not written).
- **Liveness**: a ping every 15 s; a client silent for 45 s is closed, so its player leaves and the officer is free.
- **Errors** in a tick or a message are logged and the game goes on; nothing is kept for a connection once it closes.
- **`/status`** reports the players, the tick, the clock's times, the connections, the memory and the uptime.
- **The soak check** (`node --expose-gc tools/checks/soak.mjs [minutes]`) plays three clients for minutes of game
  time and prints the tick cost, what is sent and the heap every 500 ticks: the heap stays flat (about 9 MB over
  20 minutes); what is sent grows with the aliens.

## Place (`remake/src/Place.js`)

One place of the game, its agents ticked in order. An **agent** is any object with `tick(place, commands)` and,
to be saved and sent, `snapshot()` and `restore(snapshot)`; it reports what happened with
`place.emit({ name, data, to })`. `Station` extends it. It lives in `remake/src` because the page restores the
state it is sent into the same classes.

| Member | |
|---|---|
| `new Place({ name, agents })` | |
| `add(agent)`, `remove(agent)` | |
| `emit(event)` | `to` omitted (everyone in this place) or `{ player }` |
| `tick(commands)` | ticks every agent; returns the tick's events |
| `act(action, player)` | an action done at once |
| `snapshot()`, `restore(snapshot)` | |

## GameState (`remake/src/GameState.js`)

The whole game: places, players and the tick count. `Sector` extends it.

| Member | |
|---|---|
| `new GameState({ places, maxPlayers })` | |
| `join(name, wish)` | a player `{ number, name, place }` numbered from 1, or null if full or refused |
| `leave(number)`, `player(number)` | |
| `tick(commands)` | commands `{ player, ... }` to each player's place, in player order; returns the events |
| `act(player, action)` | an action done at once in the player's place; returns its events |
| `isFor(event, player)`, `view(player)`, `viewOf(player, snapshot)` | which events and what state a player is sent (`viewOf` from a snapshot shared by every player) |
| `snapshot()`, `restore(snapshot)` | |
| `rules(events)`, `joined(player, wish)`, `left(player)` | the game's hooks |

## GameServer (`server/GameServer.js`)

Runs a `GameState` and talks to its clients in the protocol Tenkai's `GameClient` speaks (`docs/api/GameClient.md`):
`join`, `input`, `command`, `act` and `leave` in; `welcome`, `tick` (a `StateDiff` patch and the player's events)
and `refused` out. Each tick the state gets one command per player: `{ player, ...input, actions }`.

| Member | |
|---|---|
| `new GameServer({ state, log, maxPending, actsPerSecond, now })` | |
| `step()` | one tick now (a `TickClock` calls it, or a check) |
| `connect(send)`, `receive(connection, text)`, `disconnect(connection)` | for a transport; `send(text)` returns false when its client is not keeping up |

## TickClock (`server/TickClock.js`)

`new TickClock({ tickTime, tick, catchUp, slow, now, timers, log })`, `start()`, `stop()`, `stats` (ticks, slow,
dropped, lastMs, averageMs, worstMs).

## WebSocketServer (`server/WebSocketServer.js`)

Real WebSockets for a `GameServer`, with no dependencies: `new WebSocketServer({ http, server, path, maxClients,
heartbeat, silence, connection, compress, log })` takes the HTTP server's upgrade requests on `path`, each client a
`WebSocketConnection` and one of the game server's connections. `start()` starts the heartbeat; `close()` tells
every client the server is going away and settles once they have been told.

## WebSocketConnection (`server/WebSocketConnection.js`)

One client's socket: frames read and written, permessage-deflate, the message limit, backpressure (`send` returns
false) and liveness (`alive(silence)`).

## Logger, StatusReport

`new Logger({ out, now, level, quiet })` writes timed lines and counts repeats (`WRECKERS_LOG=debug` for more);
`new StatusReport({ state, clock, sockets })` answers `/status`.

## LocalSocket (`server/LocalSocket.js`)

A connection to a `GameServer` in the same process, with the `WebSocket` surface: the Node checks
(`tools/checks/players.mjs`) use it to be several clients at once. `new LocalSocket(server, { schedule })`.

## StaticFiles (`server/StaticFiles.js`)

The page's files from `remake/`, so one port gives the client and the game: only the paths allowed
(`new StaticFiles(root, { allow })`), streamed.
