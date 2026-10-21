# Wreckers' game server

The game runs only here, under Node (`server/index.mjs`); every page is a client of it through Tenkai's
`GameClient` (Tenkai is a client-side framework). The classes it is built from are Tenkai's server kit
(`tenkai/server`, `docs/api/server.md`; its specs in the repository's `spec/server/`).

## How it is put together

`server/index.mjs` is the composition root and nothing else: it builds each part and gives it what it needs.

```
Logger ──────────────┬──────────────┬──────────────┐
Sector (GameState) → GameServer ← TickClock        │   (the kit: tenkai/server)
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

## The classes

`Place`, `GameState`, `GameServer`, `TickClock`, `WebSocketServer`, `WebSocketConnection`, `Logger`, `StatusReport`,
`LocalSocket` and `StaticFiles` are Tenkai's server kit (`tenkai/server`), documented in `docs/api/server.md`;
`Sector` extends `GameState` and `Station` extends `Place`.
