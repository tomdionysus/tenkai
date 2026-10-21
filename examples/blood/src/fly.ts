// A fly-through of a map with no server: the view alone, to check the drawing against the original's.
//   fly.html?map=e1m1&x=..&y=..&z=..&ang=..&horiz=..
// Arrows turn and move, A and Z rise and fall, Page Up and Page Down look up and down.
import { GameEngine, Page } from '../../../index.ts'
import BuildView from './view/BuildView.ts'
import { addImages, image, data, mapData } from './data.ts'
import type { PalettesIndex, TilesIndex, ViewState } from '../common/types.ts'

declare global {
  interface Window {
    /** The fly-through, for a script driving the page (fidelity/views.ts) */
    fly?: Fly
  }
}

const page = new Page({ window })
const params = new URLSearchParams(page.search)

class Fly extends GameEngine {
  declare tilesIndex: TilesIndex
  declare palettesIndex: PalettesIndex
  declare view: BuildView

  constructor (tiles: TilesIndex, palettes: PalettesIndex) {
    super({ targetId: 'game', fullscreen: true, enableScroll: false, enableZoom: false, pixelated: true,
      keys: { left: ['ArrowLeft'], right: ['ArrowRight'], forward: ['ArrowUp'], back: ['ArrowDown'], up: ['KeyA'], down: ['KeyZ'], lookUp: ['PageUp'], lookDown: ['PageDown'], strafe: ['AltLeft'] } })
    this.tilesIndex = tiles
    this.palettesIndex = palettes
    addImages(this, tiles.pages.length)
  }

  async init (): Promise<void> {
    const name = params.get('map') || 'e1m1'
    const map = await mapData(page, name)
    this.view = this.addScene('view', new BuildView({ tiles: this.tilesIndex, palettes: this.palettesIndex, image: image(this) }))
    this.view.setMap(map)
    this.view.setVoxels(await data(page, 'voxels.json'))
    const s = map.start
    this.view.eye = {
      x: Number(params.get('x') || s.x), y: Number(params.get('y') || s.y), z: Number(params.get('z') || (map.sectors[s.sector].floorz - 0x2600)),
      ang: Number(params.get('ang') || s.ang), horiz: Number(params.get('horiz') || 100)
    }
    // A state saved by the server's game (fidelity/views.ts): its moved sectors and walls, its sprites, its eye
    // (the state is the game's own export, fidelity/views.ts's)
    const state = params.get('state')
    if (state) await this.loadState(await page.json(state) as ViewState)
    if (params.get('stretch')) this.view.stretch = Number(params.get('stretch'))
    if (params.get('vis')) this.view.visScale = 1 / Number(params.get('vis'))
    window.fly = this
  }

  async loadState (state: ViewState): Promise<void> {
    // (a state is loaded once the map is shown)
    const map = this.view.map!
    for (const [i, fields] of Object.entries(state.sectors || {})) Object.assign(map.sectors[Number(i)], fields)
    for (const [i, fields] of Object.entries(state.walls || {})) Object.assign(map.walls[Number(i)], fields)
    this.view.setMap(map)
    this.view.sprites = state.sprites || []
    if (state.eye) Object.assign(this.view.eye, state.eye)
    if (state.clock) this.view.clock = state.clock
  }

  update (dt: number): void {
    if (!this.view) return
    const e = this.view.eye, i = this.input
    this.view.clock += dt * 120
    e.ang = (e.ang + i.axis('left', 'right') * 600 * dt + 2048) % 2048
    const a = e.ang / 2048 * Math.PI * 2, speed = 2048 * dt * i.axis('back', 'forward')
    e.x += Math.cos(a) * speed
    e.y += Math.sin(a) * speed
    e.z += i.axis('up', 'down') * 16384 * dt
    e.horiz = Math.max(0, Math.min(200, e.horiz + i.axis('lookDown', 'lookUp') * 100 * dt))
  }
}

Promise.all([data(page, 'tiles.json'), data(page, 'palettes.json')]).then(([tiles, palettes]) => new Fly(tiles, palettes).start())
