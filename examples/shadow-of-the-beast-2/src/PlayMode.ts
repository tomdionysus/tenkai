import type { IndexedScene, IndexedSurface, Input } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import { Colours } from './Colours.ts'
import { Copper } from './Copper.ts'
import { Hero } from './Hero.ts'
import type { Panel } from './Panel.ts'
import { Arms } from './Arms.ts'
import type { Place } from './Place.ts'
import type { Ram } from './Ram.ts'
import type { Soundtrack } from './Soundtrack.ts'
import { SpriteObject } from './SpriteObject.ts'
import type { TextStrip } from './TextStrip.ts'
import type { ExitData } from './types.ts'

/**
 * Playing in the world: the hero moved each step, the camera kept on him, the ways out of the place he is in
 * followed into the next, and the frame composed for the display.
 */
export class PlayMode implements Mode {
  /** The hero's jump and carry, and the camera's walls (left, then right: x, y from, y to), in the original's memory */
  static readonly JUMP_LEFT = 0x34e
  static readonly CARRIED = 0x34c
  static readonly WALLS = 0x3b8
  /** The map, a byte a tile, 32 to a column */
  static readonly MAP = 0x4d800

  declare frame: IndexedSurface
  declare display: IndexedScene
  declare places: Map<string, Place>
  declare place: Place
  declare hero: Hero
  declare panel: Panel
  declare text: TextStrip
  declare soundtrack: Soundtrack
  /** The original's low memory, which the creatures live in */
  declare ram: Ram
  declare arms: Arms
  declare input: Input
  /** Where the hero stands on the screen, as the original keeps him: x from the left, his feet from the top */
  declare heroOnScreen: { x: number, y: number }
  declare cameraX: number
  declare cameraY: number

  constructor ({ frame, display, places, place, hero, panel, text, soundtrack, ram, arms, input, heroOnScreen }: {
    frame: IndexedSurface
    display: IndexedScene
    places: Map<string, Place>
    place: Place
    hero: Hero
    panel: Panel
    text: TextStrip
    soundtrack: Soundtrack
    ram: Ram
    arms: Arms
    input: Input
    heroOnScreen: { x: number, y: number }
  }) {
    this.frame = frame
    this.display = display
    this.places = places
    this.place = place
    this.hero = hero
    this.panel = panel
    this.text = text
    this.soundtrack = soundtrack
    this.ram = ram
    this.arms = arms
    hero.use = (item, pose) => arms.use(item, pose)
    this.input = input
    this.heroOnScreen = heroOnScreen
    this.cameraX = 0
    this.cameraY = 0
    this.follow()
  }

  /** Play begins: the place, its tune. */
  enter (): void {
    this.arrive(this.place)
    this.soundtrack.arrive(this.place)
  }

  update (dt: number): void {
    this.choose()
    const r = this.ram
    const hero = this.hero
    hero.item = r.b(SpriteObject.IN_HAND)
    r.setB(Arms.FACING, hero.facing === 'right' ? 1 : 0)
    const swung = hero.swinging !== null
    hero.update(this.input)
    // A swing of the mace makes it the weapon in use, in its colours ($434AA)
    if (hero.swinging && !swung) {
      r.setB(Arms.THROWN, Hero.MACE)
      this.arms.colours = Arms.MACE_COLOURS
    }
    this.follow()
    const creatures = this.place.creatures
    if (creatures) {
      const camera = this.place.camera(this.cameraX, this.cameraY)
      this.ram.setB(PlayMode.JUMP_LEFT, this.hero.jumpLeft)
      this.ram.setB(PlayMode.CARRIED, this.hero.carried)
      creatures.update(camera)
      creatures.fight(camera, { ...this.hero.toCreatures, heavy: r.b(Arms.THROWN) === 16 })
      this.walls()
    }
    const object = this.place.object
    object?.update(this.hero.toCreatures)
    this.arms.update(creatures, object)
    const reach = this.hero.toCreatures
    if (object && reach.ball !== null) object.maced(reach.ball, reach.drop, this.place.camera(this.cameraX, this.cameraY), r.b(Arms.THROWN))
    // The ways out open only when no creature is alive
    const exit = this.place.creatures?.alive ? null : this.place.exitAt(this.place.camera(this.cameraX, this.cameraY), this.input.down('up'))
    if (exit) this.leave(exit)
    this.soundtrack.step(this.place, this.place.camera(this.cameraX, this.cameraY))
    this.text.update()
    this.compose()
  }

  /** What each of the panel's four slots holds (an item's number, 0 for none), as the original keeps them. */
  get items (): number[] {
    return [0, 1, 2, 3].map((i) => this.ram.b(SpriteObject.SLOTS + i))
  }

  /** The chosen slot. */
  get chosen (): number { return this.ram.b(SpriteObject.CHOSEN) }

  /** Choose a slot of the panel by its key ($27A6): its item into the hand. */
  choose (): void {
    for (let i = 0; i < 4; i++) {
      if (!this.input.pressed('slot' + (i + 1))) continue
      this.ram.setB(SpriteObject.CHOSEN, i)
      this.ram.setB(SpriteObject.IN_HAND, this.ram.b(SpriteObject.SLOTS + i))
    }
  }

  /** Keep the camera on the hero, and him within the map. */
  follow (): void {
    const maxX = this.place.foreground.width - this.frame.width
    this.hero.x = Math.max(this.heroOnScreen.x, Math.min(this.hero.x, maxX + this.heroOnScreen.x))
    this.cameraX = this.hero.x - this.heroOnScreen.x
    this.cameraY = this.hero.y - this.heroOnScreen.y
  }

  /** Go out of the place by a way out: into the next place where he is, at the camera it gives, or moved by it. */
  leave (exit: ExitData): void {
    const to = this.places.get(exit.to)
    if (!to) return
    const arrive = exit.arrive
    if (Array.isArray(arrive)) {
      const { left, top } = to.screen({ x: arrive[0], y: arrive[1] })
      this.hero.place(left + this.heroOnScreen.x, top + this.heroOnScreen.y)
      if (to.data.facing) this.hero.facing = to.data.facing
    } else if (arrive && arrive !== 'continuous') {
      this.hero.place(this.hero.x + arrive.dx, this.hero.y + arrive.dy)
    }
    this.arrive(to)
    if (arrive !== 'continuous') this.soundtrack.arrive(to)
  }

  /** The camera's walls as the original keeps them (where the place's set-up and its creatures put them), into the
   * ground, in the hero's places. */
  walls (): void {
    const r = this.ram
    const p = this.place.data
    const limits: Record<string, { x: number, y: [number, number] }> = {}
    for (const [side, at] of [['left', PlayMode.WALLS], ['right', PlayMode.WALLS + 6]] as const) {
      const x = r.w(at)
      if (!x) continue
      limits[side] = {
        x: x - p.screenLeft + this.heroOnScreen.x,
        y: [r.w(at + 2) - p.screenTop + this.heroOnScreen.y, r.w(at + 4) - p.screenTop + this.heroOnScreen.y]
      }
    }
    this.place.ground.limits = limits
  }

  /** Be in a place: its walls and creatures into the original's memory, its ground under the hero. */
  arrive (place: Place): void {
    this.place = place
    // The place's number and its map, where the original keeps them
    this.ram.setB(Arms.PLACE, place.data.number)
    this.ram.load(PlayMode.MAP, Uint8Array.from(place.foreground.map.tiles))
    for (const [side, at] of [['left', PlayMode.WALLS], ['right', PlayMode.WALLS + 6]] as const) {
      const limit = place.data.limits?.[side]
      this.ram.setW(at, limit ? limit.x : 0)
      this.ram.setW(at + 2, limit ? limit.y[0] : 0)
      this.ram.setW(at + 4, limit ? limit.y[1] : 0)
    }
    place.creatures?.enter()
    place.object?.enter()
    this.walls()
    this.hero.ground = place.ground
    this.follow()
  }

  /** The frame as the display shows it: the landscape, the hero, the foreground over him, and the hero again over
   * the foreground outside the rows where it is in front, all in the playfields' rows; the panel over them; below
   * them the text strip; the place's colours by row for the camera and the text; the creatures in playfield 2,
   * behind the hero and the foreground. */
  compose (): void {
    const f = this.frame
    const place = this.place
    const [from, to] = place.heroBehind
    f.clear(0)
    if (place.landscape) place.landscape.draw(f, this.cameraX)
    place.creatures?.draw(f, place.camera(this.cameraX, this.cameraY))
    place.object?.draw(f, place.camera(this.cameraX, this.cameraY))
    // The missiles are on sprites 2 to 5
    this.arms.draw(f, place.camera(this.cameraX, this.cameraY), Colours.SPRITE_PAIRS.slice(1, 3))
    // The mace is on the second and third pairs of sprites
    const mace = Colours.SPRITE_PAIRS.slice(1, 3)
    this.hero.draw(f, this.cameraX, this.cameraY, mace)
    place.foreground.draw(f, this.cameraX, this.cameraY)
    this.hero.draw(f, this.cameraX, this.cameraY, mace, { x: 0, y: 0, width: f.width, height: from })
    this.hero.draw(f, this.cameraX, this.cameraY, mace, { x: 0, y: to, width: f.width, height: f.height - to })
    f.fill(0, Copper.PLAY_ROWS, f.width, f.height - Copper.PLAY_ROWS, 0)
    this.panel.draw(f, this.hero.energy, this.items.map((n) => (n ? n - 1 : null)), this.chosen)
    this.text.draw(f, Copper.TEXT)
    this.display.regions = place.copper.regions(this.cameraY, this.text.lineColours(place.copper.textHeight), this.hero.colours, place.creatures?.colours ?? null, place.object?.colours ?? null, this.arms.colours)
  }
}
