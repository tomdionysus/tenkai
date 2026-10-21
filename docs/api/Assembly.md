# Assembly

`lib/Assembly.ts`

The one place a game is put together: its composition root. It loads what the game needs, builds every part with
the collaborators it is given, and, for a game behind a server, makes the [GameClient](GameClient.md) before the
server is found, finds and joins the server ([ServerFinder](ServerFinder.md)), reloads the page when the connection
is lost, and wires the client's callbacks to the parts. Nothing in it decides anything about the game; it only says
who is given what, so the parts stay small and the wiring is read in one file. The remakes in `examples/` each have
one (`src/ClientAssembly.ts`).

```js
class MyAssembly extends Assembly {
  async build (engine) {
    const art = await loadArt(this.page)
    const client = new GameClient({ name: 'player', tickTime: 1 / 30 })
    const play = new PlayScreen({ art, client })
    engine.addScene('play', play)
    return { client, play }
  }

  wire (client) {
    client.onEvent = (e) => this.parts.play.event(e)
  }
}
const game = new GameEngine({ assembly: new MyAssembly({ page, key: 'my-server', title: 'My server' }) })
```

A game whose engine is given the assembly is built and connected by the engine's default `init`. A game with an
`init` of its own calls `build` and `connect` itself, with its own steps between.

## Constructor options

| Option | Default | Meaning |
|--------|---------|---------|
| `page` | none | The page's globals (a [Page](Page.md)); `browser` is taken as the same. |
| `title` | `'Game server'` | What the server is called on the screen that asks for its address. |
| `key` | from the title | Where the browser keeps the server's address. |
| `server` | none | The server's suggested address. |
| `socket` | none | A socket to join through instead of finding the server (a test's). |

## Methods to override

| Method | |
|---|---|
| `build(engine)` | builds every part and returns them by name; may be async (assets load first). The base returns nothing |
| `wire(client, address)` | the client's callbacks wired to the parts before it joins (`address` is null with a given socket). The base does nothing |
| `finder()` | the [ServerFinder](ServerFinder.md) to use; the base makes one from the key, title and suggestion |
| `client` (getter) | the client among the parts: `parts.client`. A game that keeps it elsewhere overrides this |

## Methods

| Method | |
|---|---|
| `start(engine)` | `build`, then `connect`; returns the parts |
| `connect()` | finds and joins the server through the client (nothing without one): `onClose` reloads the page after telling the finder the address was lost, then `wire`, then the join |
| `reload()` | the page loaded again (the page's `reload`, else the window's) |

## Properties

| Property | Meaning |
|----------|---------|
| `parts` | What `build` made, by name, once `start` or the game has called `build`. |
