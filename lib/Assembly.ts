import GameClient from './GameClient.ts'
import ServerFinder from './ServerFinder.ts'
import ServerConfig from './ServerConfig.ts'
import type { ClientSocket } from './GameClient.ts'
import type GameEngine from './GameEngine.ts'
import type Page from './Page.ts'

/**
 * The parts an assembly builds, by name: among them the game's `client`, for a game behind a server (a game's own
 * parts add theirs; a game without a server has no `client`, or a null one).
 */
export interface AssemblyParts<Client extends GameClient = GameClient> {
  client?: Client | null
}

/** The options of an {@link Assembly}. */
export interface AssemblyOptions {
  page?: Page | null
  browser?: Page | null
  key?: string
  title?: string
  server?: string | null
  socket?: ClientSocket | null
}

/**
 * An Assembly is the one place a game is put together: its composition root. It loads what the game needs, builds
 * every part with the collaborators it is given, and, for a game behind a server, makes the {@link GameClient}
 * before the server is found, finds and joins the server, and wires the client's callbacks to the parts. Nothing in
 * it decides anything about the game; it only says who is given what, so the parts stay small and the wiring is
 * read in one file.
 *
 * Override `build(engine)` to make the parts (it may be async: assets load first). For a game behind a server, the
 * parts hold the `client`; the base `connect` then finds the server ({@link ServerFinder}), reloads the page when
 * the connection is lost, calls `wire(client, address)` for the game's own callbacks, and joins. A game whose
 * engine is given the assembly (`new GameEngine({ assembly })`) is built and connected by the engine's default
 * `init`; a game with an `init` of its own calls `build` and `connect` itself, with its own steps between.
 *
 * @example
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
 *
 * `Client` is the game's {@link GameClient}, and `Parts` what `build` makes.
 */
class Assembly<Client extends GameClient = GameClient, Parts extends AssemblyParts<Client> = AssemblyParts<Client>> {
  declare page: Page | null
  declare title: string
  declare key: string
  declare server: string | null
  declare socket: ClientSocket | null
  /** The parts `build` made, by name. */
  declare parts: Parts | null

  /**
   * @param options
   * @param options.page The page's globals (a {@link Page}); `browser` is taken as the same
   * @param options.key Where the browser keeps the server's address (ServerFinder's key); default the title
   * @param options.title What the server is called on the screen that asks for its address
   * @param options.server The server's suggested address (optional)
   * @param options.socket A socket to use instead of finding the server (a test's; optional)
   */
  constructor (options: AssemblyOptions = {}) {
    this.page = options.page || options.browser || null
    this.title = options.title || 'Game server'
    this.key = options.key || this.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
    this.server = options.server || null
    this.socket = options.socket || null
    /** The parts `build` made, by name. */
    this.parts = null
  }

  /**
   * Builds every part and returns them by name. Does nothing; override it.
   * @param engine
   * @returns The parts
   */
  build (engine: GameEngine): Parts | Promise<Parts> {
    // No parts: a subclass that has parts builds them
    return {} as Parts
  }

  /** The game's client among the parts (`parts.client`), or null for a game without a server. */
  get client (): Client | null {
    return this.parts && this.parts.client instanceof GameClient ? this.parts.client : null
  }

  /**
   * The client's callbacks wired to the parts, before it joins. Does nothing; override it.
   * @param client
   * @param address The server's address, or null with a given socket
   */
  wire (client: Client, address: string | null): void {}

  /** The finder for the server; a subclass or a test may give another. */
  finder (): ServerFinder {
    const doc = this.page && this.page.document
    return new ServerFinder({ key: this.key, config: new ServerConfig({ document: doc, title: this.title }), suggestion: this.server })
  }

  /** The page loaded again, after the connection is lost. */
  reload (): void {
    if (this.page && this.page.reload) this.page.reload()
    else if (typeof window !== 'undefined') window.location.reload()
  }

  /**
   * Finds and joins the server through the client among the parts: nothing without one. With a given socket,
   * joins through that.
   */
  async connect (): Promise<void> {
    const client = this.client
    if (!client) return
    if (this.socket) {
      this.wire(client, null)
      client.connect(this.socket)
      return
    }
    const finder = this.finder()
    const { socket, address } = await finder.find()
    client.onClose = async () => {
      await finder.lost(address)
      this.reload()
    }
    this.wire(client, address)
    client.connect(socket)
  }

  /**
   * Builds, then connects.
   * @param engine
   * @returns The parts
   */
  async start (engine: GameEngine): Promise<Parts> {
    this.parts = await this.build(engine)
    await this.connect()
    return this.parts
  }
}

export default Assembly
