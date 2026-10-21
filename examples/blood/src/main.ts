// Blood remade on Tenkai: the client. It shows Tenkai's start screen, and draws what the server says through a WebGL
// scene (BuildView). Its parts are built, and the server found and joined, by src/ClientAssembly.ts. Its only own
// state is where the player looks (sent with the keys held); everything else, every step of the game, is the server's.
import { GameEngine, Page } from '../../../index.ts'
import World from './net/World.ts'
import ClientAssembly from './ClientAssembly.ts'
import { addImages, data, mapData } from './data.ts'
import type { GameEngineOptions } from '../../../index.ts'
import type { BloodGameClient, BloodParts } from './ClientAssembly.ts'
import type BuildView from './view/BuildView.ts'
import type Hud from './view/Hud.ts'
import type Sounds from './Sounds.ts'
import type { MouseLook } from '../../../index.ts'
import type { BloodEvent, HeldInput, MusicIndex, PalettesIndex, SoundsIndex, TilesIndex } from '../common/types.ts'

declare global {
  interface Window {
    /** The client, for a script driving the page (the checks in tools/) */
    blood?: BloodClient
  }
}

/** data/tiles.json, data/palettes.json and data/sounds.json */
export interface BloodIndexes {
  tiles: TilesIndex
  palettes: PalettesIndex
  sounds: SoundsIndex
}

/** The client's options: the engine's, the page's globals and the assembly that builds the parts */
export interface BloodClientOptions extends GameEngineOptions {
  page: Page
  assembly: ClientAssembly
}

// (no Ctrl key: with W it is the browser's close-tab, which a page cannot stop)
const KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'],
  strafeLeft: ['KeyA', 'Comma'], strafeRight: ['KeyD', 'Period'], jump: ['Space'], crouch: ['KeyC', 'KeyZ'],
  open: ['KeyE'], fire: ['KeyF'], scores: ['Tab'], medkit: ['KeyM'], beastVision: ['KeyB'], crystalBall: ['KeyK'], jumpBoots: ['KeyJ'],
  prevItem: ['BracketLeft'], nextItem: ['BracketRight'], useItem: ['Enter'], crosshair: ['KeyI'], altFire: ['KeyX'], walk: ['ShiftLeft', 'ShiftRight'], lookUp: ['PageUp'], lookDown: ['PageDown'], lookCenter: ['End'],
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n, i) => ['weapon' + (i + 1), ['Digit' + n]]))
}
const BUTTON = { jump: 1, crouch: 2, fire: 4, altFire: 8, lookUp: 16, lookDown: 32 }
const KEY = { action: 1, prevItem: 4, nextItem: 8, useItem: 16, lookCenter: 256 }

export default class BloodClient extends GameEngine implements BloodParts {
  declare indexes: BloodIndexes
  declare page: Page
  declare assembly: ClientAssembly
  /** Where the player looks: its angle and horizon (100 ahead) */
  declare look: { ang: number, horiz: number }
  declare worlds: Record<string, World>
  declare view: BuildView
  declare hud: Hud
  declare sounds: Sounds
  declare mouse: MouseLook
  declare client: BloodGameClient
  /** The server's address (null with a given socket) */
  declare address?: string | null
  declare mapName?: string
  declare world?: World
  declare music?: MusicIndex
  declare crosshair?: boolean
  /** Held by a script driving the page (the checks in tools/), over what the keys hold */
  declare forced?: Partial<HeldInput>
  /** The weapon's sway across and down, in the 320x200 screen's pixels */
  declare sway?: { x: number, y: number }
  /** The shade of the floor the player stands on, for the weapon in hand */
  declare weaponShade?: number

  constructor (indexes: BloodIndexes, options: BloodClientOptions) {
    super(Object.assign({
      targetId: 'game', fullscreen: true, enableScroll: false, enableZoom: false, pixelated: true, keys: KEYS,
      startScreen: { title: 'BLOOD', year: 1997, publisher: 'Monolith Productions', cover: 'assets/cover.png' }
    }, options))
    this.indexes = indexes
    this.page = options.page
    addImages(this, indexes.tiles.pages.length)
    for (let k = 0; k < indexes.tiles.pages.length; k++) this.addAsset('tiles-' + k, 'data/tiles-' + k + '.png')
    this.look = { ang: 0, horiz: 100 }
    this.worlds = {}
  }

  /** The parts the assembly built (view, hud, sounds, mouse, client), once it has found and joined the server */
  async init (): Promise<void> {
    Object.assign(this, await this.assembly.start(this))
    window.blood = this
  }

  async welcome (client: BloodGameClient): Promise<void> {
    // (welcomed, the client has the server's state)
    const state = client.state!
    await this.loadMap(state.map)
    const you = state.you!
    this.look.ang = you.ang
    this.look.horiz = you.horiz
    this.hud.say(state.title)
  }

  async loadMap (name: string): Promise<void> {
    if (this.mapName === name) return
    this.mapName = name
    this.playSong(this.client.state!.song)
    const map = await mapData(this.page, name)
    this.world = new World(map)
    this.view.setMap(map)
  }

  /** The level's song (BLOOD.INI's Song), rendered to MP3 from the original's MIDI */
  async playSong (song: string): Promise<void> {
    if (!song || !this.sounds) return
    if (!this.music) this.music = await data(this.page, 'music.json').catch((): MusicIndex => ({}))
    const m = this.music[song]
    if (m) this.sounds.manager.playMusic('data/' + m.file, { volume: 0.5 })
  }

  event (e: BloodEvent): void {
    if (e.type === 'message') this.hud.say(e.text)
    else if (e.type === 'sound' && this.sounds) this.sounds.event(e, this.view.eye)
  }

  update (dt: number): void {
    if (this.hud) this.hud.messages.step()
    if (!this.client || !this.client.player || !this.world) return
    const i = this.input
    if (i.pressed('lookCenter')) this.look.horiz = 100
    // Blood's Toggle_Crosshair (I): the aim reticle, off unless BLOOD.CFG's AimReticle says so
    if (i.pressed('crosshair')) this.crosshair = !this.crosshair
    const run = !i.down('walk')
    const move = run ? 2048 : 1024
    let buttons = 0, keys = 0, newWeapon = 0
    if (i.down('jump')) buttons |= BUTTON.jump
    if (i.down('crouch')) buttons |= BUTTON.crouch
    if (i.down('fire') || this.mouse.buttons.left) buttons |= BUTTON.fire
    if (i.down('altFire') || this.mouse.buttons.right) buttons |= BUTTON.altFire
    if (i.down('open')) keys |= KEY.action
    if (i.down('prevItem')) keys |= KEY.prevItem
    if (i.down('nextItem')) keys |= KEY.nextItem
    if (i.down('useItem')) keys |= KEY.useItem
    for (let n = 1; n <= 10; n++) if (i.pressed('weapon' + n)) newWeapon = n
    // Blood's use keys: beast vision, the crystal ball, the jumping boots, the doctor's bag (the server acts on a press)
    let use = 0
    if (i.down('beastVision')) use |= 1
    if (i.down('crystalBall')) use |= 2
    if (i.down('jumpBoots')) use |= 4
    if (i.down('medkit')) use |= 8
    const held: HeldInput = {
      run: run ? 1 : 0, forward: i.axis('back', 'forward') * move, strafe: i.axis('strafeRight', 'strafeLeft') * move,
      ang: Math.round(this.look.ang) & 2047, horiz: Math.round(this.look.horiz), buttons, keys, newWeapon, use
    }
    // A script driving the page (the checks in tools/) holds keys by setting `forced`
    if (this.forced) { Object.assign(held, this.forced); if (this.forced.ang !== undefined) this.look.ang = this.forced.ang }
    // (the client numbers each change: the server says which it has taken, for prediction)
    this.client.input(held)
    this.view.clock += dt * 120
  }

  /**
   * The view angles, once a drawn frame (the engine's frame hook; a frame holds none, one or two steps): the mouse
   * and the turning keys. The steps send them on to the server, which turns the player by them
   */
  beforeDraw (dt: number): void {
    super.beforeDraw(dt)
    if (!this.client || !this.client.player || !this.world) return
    const i = this.input, m = this.mouse.read()
    this.look.ang = (this.look.ang + m.dx * 2 + i.axis('left', 'right') * 1024 * dt + 2048 * 4) % 2048
    this.look.horiz = Math.max(0, Math.min(200, this.look.horiz - m.dy * 0.6 + i.axis('lookDown', 'lookUp') * 120 * dt))
  }

  /**
   * Playing, the frame is all WebGL: the world and the HUD drawn by the view straight to the page, the engine's 2D
   * canvas hidden and not drawn; otherwise (the start screen) the engine draws as usual
   */
  draw (context: CanvasRenderingContext2D): void {
    const playing = this.client && this.client.state && this.world && this.view && this.view.gl && !this.screenStack.some((s) => s.visible)
    if (playing) {
      this.drawWorld()
      this.view.hud = this.hud.build()
      this.view.present(this.element)
      return
    }
    if (this.view) this.view.withdraw(this.element)
    super.draw(context)
  }

  drawWorld (): void {
    // (drawn only with a state and a world: see draw)
    const c = this.client, state = c.state!, previous = c.previous, t = c.fraction(), world = this.world!
    if (state.map !== this.mapName) { this.loadMap(state.map); return }
    for (const s of world.apply(state)) this.view.changed(s)
    const you = state.you
    if (!you) return
    const was = (previous && previous.you) || you
    const lerp = (a: number, b: number): number => a + (b - a) * t
    // The view shakes after a shot or a blast, by the server's amount
    const shake = you.shake ? (this.page.fraction() * 2 - 1) * you.shake / 4 : 0
    // The bob, as the server works it out each tick (Blood's playerProcess), between the last two: the eye moves
    // across by its width and up and down by its height (Blood's view bobbing, both on by default), the weapon by
    // the sway (viewDrawScreen, BLOOD.EXE 0x1d3a2 and 0x1e282)
    const nb = you.bob || [0, 0, 0, 0], ob = was.bob || nb
    const bob = nb.map((v, i) => lerp(ob[i], v))
    const a = this.look.ang / 2048 * Math.PI * 2
    const across = bob[0] / 16
    this.view.eye = { x: lerp(was.x, you.x) - across * Math.sin(a), y: lerp(was.y, you.y) + across * Math.cos(a), z: lerp(was.z, you.z) + bob[1] + shake, ang: this.look.ang, horiz: you.dead ? 100 : this.look.horiz, sectnum: you.sectnum }
    this.sway = { x: bob[2] / 256, y: bob[3] / 256 }
    const sec = world.map.sectors[you.sectnum]
    this.weaponShade = sec ? sec.floorshade : 0
    // Under water the world is seen through WATER.PAL (Blood's palette 1)
    const xs = sec && sec.extra >= 0 ? world.map.xsectors[sec.extra] : null
    this.view.palette = xs && xs.underwater ? 1 : 0
    this.view.sprites = world.sprites(previous, state, t, you.sprite)
    // Hurt, the screen reddens; picking up, it flashes gold (Blood's palette fades)
    const hurt = Math.min(0.5, (you.hurt || 0) / 64), flash = Math.min(0.5, (you.flash || 0) / 40)
    this.view.tint = hurt >= flash ? [0.63, 0, 0, hurt] : [1, 0.86, 0.47, flash]
  }
}

const page = new Page({ window })
Promise.all([data(page, 'tiles.json'), data(page, 'palettes.json'), data(page, 'sounds.json')]).then(([tiles, palettes, sounds]) => new BloodClient({ tiles, palettes, sounds }, { page, assembly: new ClientAssembly({ page, indexes: { tiles, palettes, sounds } }) }).start())
