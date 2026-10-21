import { GameEngine, TiledScene, Entity, Sheet, MessageLog, Page } from '../../../index.ts'
import type { GameEngineOptions } from '../../../lib/GameEngine.ts'
import type { ClipDef } from '../../../lib/Sheet.ts'
import MAP_JSON from '../data/map.json' with { type: 'json' }
import TILESET_JSON from '../assets/tileset_dungeon.json' with { type: 'json' }
import Editor from './editor.ts'
import type { Direction, GameMap, Tileset, TimMode } from './types.ts'

// The game's own room and tileset, in the shapes the game writes them
const ORIGINAL_MAP = MAP_JSON as unknown as GameMap
const TILESET = TILESET_JSON as unknown as Tileset

const TILE = 64
// Seconds to walk one tile, and how high a hop rises above the higher of its two ends, in pixels
const STEP_TIME = 0.4
const HOP_HEIGHT = 14

const DIRECTIONS: Record<Direction, { row: number, dx: number, dy: number }> = {
  down: { row: 0, dx: 0, dy: 1 },
  left: { row: 1, dx: -1, dy: 0 },
  right: { row: 2, dx: 1, dy: 0 },
  up: { row: 3, dx: 0, dy: -1 }
}

const SAVE_KEY = 'tenkai-tim-the-enchanter-map'

/**
 * Tim the Enchanter: Gallagher the cat explores a dungeon room, one tile at a time. The room is a
 * depth-sorted TiledScene, so Gallagher passes behind and in front of the furniture, and jumps up onto it.
 * Tab switches to the map editor.
 */
export class TimTheEnchanter extends GameEngine {
  declare page: Page
  declare messages: MessageLog
  declare dungeon: Sheet
  declare catSheet: Sheet
  declare room: TiledScene
  declare cat: Cat
  declare play: Play
  declare editor: Editor
  declare mode: TimMode
  declare map: GameMap
  declare torches?: Entity[]

  constructor (options: TimTheEnchanterOptions) {
    super(Object.assign({
      enableScroll: false,
      enableZoom: false,
      startScreen: { title: 'Tim the Enchanter', subtitle: 'A Tenkai example' },
      pixelated: true,
      keys: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['Space'], mode: ['Tab'] }
    }, options))
    this.addAsset('dungeon', 'assets/tileset_dungeon.png')
    this.addAsset('gallagher', 'assets/gallagher.png')
    this.page = options.page
    // A message under the room for three seconds
    this.messages = new MessageLog({ hold: 180 })
  }

  init (): void {
    this.dungeon = new Sheet(Object.assign({ image: this.getAsset('dungeon') }, TILESET))

    // Gallagher's sheet: three frames for each of four directions, one direction per row. His position is
    // the bottom middle of his tile, where he stands.
    var clips: Record<string, ClipDef> = {}
    for (var [dir, d] of Object.entries(DIRECTIONS)) clips[dir] = { row: d.row, columns: [0, 1, 2, 1], delay: 100, loop: true }
    this.catSheet = new Sheet({ image: this.getAsset('gallagher'), tileWidth: TILE, tileHeight: TILE, anchor: [TILE / 2, TILE], clips })

    this.room = this.addScene('room', new TiledScene({
      sheet: this.dungeon,
      perspectiveMode: TiledScene.PERSPECTIVE_DEPTH,
      foreground: (context) => this.drawOverlay(context)
    }))
    this.cat = new Cat(this, this.room.addEntity('gallagher', new Entity({ sheet: this.catSheet })))

    this.play = new Play(this)
    this.editor = new Editor(this)
    this.loadMap((this.page.stored(SAVE_KEY) as GameMap | null) || copy(ORIGINAL_MAP))
    this.setMode(this.play)

    this.addEventListener('mousedown', () => { if (this.mode.click) this.mode.click(this.mouseX, this.mouseY) })
  }

  // Put a map in the room: its layers, solidity overrides and torches, with Gallagher at the start
  loadMap (map: GameMap): void {
    this.map = map
    this.room.layers = map.layers
    this.room.clearSolid()
    for (var key in map.solid) {
      var [x, y] = key.split(',').map(Number)
      this.room.setSolid(x, y, map.solid[key])
    }

    for (var old of this.torches || []) if (old.name !== undefined) this.room.removeEntity(old.name)
    this.torches = map.torches.map((t, i) => {
      // A torch hangs on the face of the wall, which stands at the top of its row, so the torch stands just in
      // front of that line, behind anything on the floor below it
      var torch = new Entity({ sheet: this.dungeon, anchor: [TILE / 2, 1], x: t.x * TILE + TILE / 2, y: t.y * TILE + 1 })
      this.room.addEntity('torch' + i, torch).play('torch')
      return torch
    })

    this.cat.place(map.start.x, map.start.y, map.start.facing)
  }

  update (dt: number): void {
    this.messages.step()
    if (this.input.pressed('mode')) this.setMode(this.mode === this.play ? this.editor : this.play)
    super.update(dt)
  }

  say (text: string): void {
    this.messages.say(text)
  }

  saveMap (): void {
    this.page.store(SAVE_KEY, this.map)
    console.log(JSON.stringify(this.map))
  }

  revertMap (): void {
    this.page.store(SAVE_KEY, undefined)
    this.loadMap(copy(ORIGINAL_MAP))
  }

  // Over the room: the editor's markers, then the title and help in the room's empty corner, and messages
  drawOverlay (context: CanvasRenderingContext2D): void {
    if (this.mode.drawMarkers) this.mode.drawMarkers(context)
    context.save()
    context.textBaseline = 'top'
    context.fillStyle = '#e8d8b0'
    context.font = 'bold 28px Georgia, "Times New Roman", serif'
    context.fillText('Tim the Enchanter', 24, 456)
    context.font = '16px Georgia, "Times New Roman", serif'
    context.fillStyle = '#b8a888'
    this.mode.help.forEach((line, i) => context.fillText(line, 24, 500 + i * 22))
    if (this.messages.text) {
      context.font = 'italic 20px Georgia, "Times New Roman", serif'
      context.textAlign = 'center'
      var w = context.measureText(this.messages.text).width + 40
      context.fillStyle = 'rgba(0, 0, 0, 0.75)'
      context.fillRect(this.width / 2 - w / 2, 300, w, 40)
      context.fillStyle = '#f0e0b8'
      context.fillText(this.messages.text, this.width / 2, 310)
    }
    context.restore()
  }
}

/**
 * Gallagher: which cell he is in, which way he faces, and how high he stands. He walks a cell at a time on
 * the floor, or along the top of something at the same height, and jumps up onto things: a chair seat, the
 * bed, a table. Walking off something hops him down to the floor.
 */
class Cat {
  declare game: TimTheEnchanter
  declare entity: Entity
  declare step: Step | null
  declare height: number
  declare x: number
  declare y: number
  declare facing: Direction

  constructor (game: TimTheEnchanter, entity: Entity) {
    this.game = game
    this.entity = entity
    this.step = null
    this.height = 0
  }

  place (x: number, y: number, facing: Direction): void {
    this.x = x
    this.y = y
    this.facing = facing
    this.step = null
    this.height = 0
    this.moveEntity(x, y, 0)
    this.stand()
  }

  moveEntity (x: number, y: number, elevation: number): void {
    this.entity.x = Math.round(x * TILE + TILE / 2)
    this.entity.y = Math.round((y + 1) * TILE)
    this.entity.elevation = Math.round(elevation)
  }

  // Whether the floor of a cell is open to walk on
  floorOpen (x: number, y: number): boolean {
    return !this.game.room.isSolid(x, y)
  }

  // The height of the lowest thing in a cell he could stand on top of, or null
  surfaceAt (x: number, y: number): number | null {
    var room = this.game.room
    var heights = room.tilesAt(x, y).map((t) => room.sheet.info(t.tile, t.overrides ?? undefined).surface).filter((h): h is number => h != null)
    return heights.length ? Math.min(...heights) : null
  }

  stand (): void {
    this.entity.stop()
    this.entity.tile = [1, DIRECTIONS[this.facing].row]
  }

  // Walk a cell: along the floor, along the top of something at his height, or down off it. Returns whether
  // a step started.
  go (dir: Direction): boolean {
    var d = DIRECTIONS[dir]
    this.facing = dir
    var x = this.x + d.dx
    var y = this.y + d.dy
    var to: number | null = null
    if (this.height > 0 && this.surfaceAt(x, y) === this.height) to = this.height
    else if (this.floorOpen(x, y)) to = 0
    return to === null ? (this.stand(), false) : this.startStep(x, y, to, dir)
  }

  // Jump a cell: up onto whatever can be stood on there, or down to the floor, or a hop along it
  jump (dir: Direction): boolean {
    var d = DIRECTIONS[dir]
    this.facing = dir
    var x = this.x + d.dx
    var y = this.y + d.dy
    var surface = this.surfaceAt(x, y)
    var to = surface !== null ? surface : (this.floorOpen(x, y) ? 0 : null)
    return to === null ? (this.stand(), false) : this.startStep(x, y, to, dir, true)
  }

  startStep (x: number, y: number, to: number, dir: Direction, jumping: boolean = false): boolean {
    this.step = { fromX: this.x, fromY: this.y, toX: x, toY: y, from: this.height, to, arc: jumping || to !== this.height, t: 0 }
    this.entity.play(dir)
    return true
  }

  // Move along the current step; at its end, report the cell arrived in
  update (dt: number): [number, number] | null {
    var s = this.step
    if (!s) return null
    s.t = Math.min(1, s.t + dt / STEP_TIME)
    var hop = s.arc ? Math.sin(Math.PI * s.t) * HOP_HEIGHT : 0
    this.moveEntity(s.fromX + (s.toX - s.fromX) * s.t, s.fromY + (s.toY - s.fromY) * s.t, s.from + (s.to - s.from) * s.t + hop)
    if (s.t < 1) return null
    this.x = s.toX
    this.y = s.toY
    this.height = s.to
    this.step = null
    return [this.x, this.y]
  }
}

/** Walking about. */
class Play implements TimMode {
  declare game: TimTheEnchanter
  declare help: string[]
  declare jumpWanted: boolean

  constructor (game: TimTheEnchanter) {
    this.game = game
    this.help = ['Arrow keys: walk', 'Space: jump up onto a chair, the bed or a table', 'Tab: map editor']
  }

  enter (): void {
    this.jumpWanted = false
    this.game.cat.stand()
  }

  // Returns what the cat's step returned, which the engine does not use
  update (dt: number): boolean | void {
    var game = this.game
    var cat = game.cat
    // A jump asked for in the middle of a step happens when the step ends
    if (game.input.pressed('jump')) this.jumpWanted = true
    const arrived = cat.update(dt)
    if (arrived) {
      var trigger = game.map.triggers.find((t) => t.x === arrived[0] && t.y === arrived[1])
      if (trigger && trigger.type === 'exit') game.say('A way out. There is nothing beyond it yet.')
    }
    if (cat.step) return

    // The most recently pressed arrow that is still held; he keeps walking while it is held
    var dir = game.input.latest('up', 'down', 'left', 'right')
    if (this.jumpWanted) {
      this.jumpWanted = false
      return cat.jump(dir || cat.facing)
    }
    if (!dir) return cat.stand()
    cat.go(dir)
  }
}

function copy<T> (o: T): T {
  return JSON.parse(JSON.stringify(o))
}

var game = new TimTheEnchanter({ targetId: 'game', page: new Page({ window }) })
game.start()
Object.assign(window, { game })

/** A step between two cells: where from and to, at what heights, whether it arcs, and how far along (0 to 1). */
interface Step {
  fromX: number
  fromY: number
  toX: number
  toY: number
  from: number
  to: number
  arc: boolean
  t: number
}

/** The options of {@link TimTheEnchanter}: the engine's, and the page the map is kept in. */
export interface TimTheEnchanterOptions extends GameEngineOptions {
  page: Page
}
