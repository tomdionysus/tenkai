import type { IndexedScene, IndexedSurface, Input } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import type { Flow } from './Flow.ts'
import { Colours } from './Colours.ts'
import { Copper } from './Copper.ts'
import { Hero } from './Hero.ts'
import type { Panel } from './Panel.ts'
import { Arms } from './Arms.ts'
import type { Place } from './Place.ts'
import type { Ram } from './Ram.ts'
import { PlaceTriggers } from './PlaceTriggers.ts'
import { Soundtrack } from './Soundtrack.ts'
import { SpriteObject } from './SpriteObject.ts'
import type { TextStrip } from './TextStrip.ts'
import type { Clip, ExitData } from './types.ts'

/**
 * Playing in the world: the hero moved each step, the camera kept on him, the ways out of the place he is in
 * followed into the next, and the frame composed for the display.
 */
export class PlayMode implements Mode {
  /** The hero's jump and carry, and the camera's walls (left, then right: x, y from, y to), in the original's memory */
  static readonly JUMP_LEFT = 0x34e
  static readonly CARRIED = 0x34c
  /** The hero on a ladder */
  static readonly ON_LADDER = 0x3c4
  static readonly WALLS = 0x3b8
  /** BPLCON2 for the screen's rows 72 to 128 and 129 to 191, in the copper lists; its bit setting playfield 2 in
   * front of the foreground */
  static readonly PRIORITY_72 = 0xdb8
  static readonly PRIORITY_129 = 0xe6c
  static readonly PF2_IN_FRONT = 0x40
  /** The hero jumping, and jumping not allowed */
  static readonly JUMPING = 0x349
  static readonly NO_JUMP = 0x3b0
  /** The tune playing, as the original notes it */
  static readonly TUNE = 0xbc0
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
  /** The game around play (the pictures, the game over, the ending), or none */
  declare flow: Flow | null
  /** Whether play has begun (its first place arrived in) */
  declare begun: boolean
  /** Whether play is over (the hero dead, or the ending) */
  declare over: boolean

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
    this.flow = null
    this.begun = false
    this.over = false
    this.follow()
  }

  /** Played within the game's flow. */
  with (flow: Flow): this {
    this.flow = flow
    return this
  }

  /** Play begins: the place, its tune (once: coming back from a picture it goes on). */
  enter (): void {
    if (this.begun) return
    this.begun = true
    this.arrive(this.place)
    this.tune(this.place)
  }

  /** Going into a place by a way that is not walking on: its tune, noted where the original notes it. */
  tune (place: Place): void {
    this.soundtrack.arrive(place)
    const tune = Soundtrack.ON_ARRIVAL[place.name]
    if (tune) this.ram.setB(PlayMode.TUNE, Soundtrack.number(tune))
  }

  update (dt: number): void {
    this.choose()
    const r = this.ram
    const hero = this.hero
    hero.item = r.b(SpriteObject.IN_HAND)
    r.setB(Arms.FACING, hero.facing === 'right' ? 1 : 0)
    const swung = hero.swinging !== null
    hero.update(this.input)
    // Dead: the tune faded ($4E64), then the game over
    if (hero.dead) {
      if (this.soundtrack.fade()) this.end(() => this.flow?.gameOver())
      return
    }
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
      this.ram.setB(PlayMode.ON_LADDER, this.hero.climbing ? 1 : 0)
      creatures.update(camera)
      creatures.fight(camera, { ...this.hero.toCreatures, heavy: r.b(Arms.THROWN) === 16 })
      this.walls()
    }
    // The place's triggers; a jump they stop becomes a fall
    r.setB(PlayMode.JUMPING, hero.action === 'jump' ? 1 : 0)
    PlaceTriggers.of(this.place.name)?.({ ram: r, tune: (n) => this.soundtrack.request(this.place.name, n), ending: () => this.end(() => this.flow?.ending(this.place.name)) })
    if (this.over) return
    hero.noJump = r.b(PlayMode.NO_JUMP) !== 0
    if (hero.action === 'jump' && r.b(PlayMode.JUMPING) === 0) hero.startFall(hero.jumpDirection)
    const object = this.place.object
    object?.update(this.hero.toCreatures)
    this.arms.update(creatures, object)
    const reach = this.hero.toCreatures
    if (object && reach.ball !== null) object.maced(reach.ball, reach.drop, this.place.camera(this.cameraX, this.cameraY), r.b(Arms.THROWN))
    // The ways out open only when no creature is alive
    const exit = this.place.creatures?.alive ? null : this.place.exitAt(this.place.camera(this.cameraX, this.cameraY), this.input.down('up'))
    if (exit && this.leave(exit)) return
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

  /** Play over: what comes next, once. */
  end (next: () => void): void {
    if (this.over) return
    this.over = true
    next()
  }

  /** Go out of the place by a way out: into the next place where he is, at the camera it gives, or moved by it. Going
   * into or out of a place with a picture shows it while the place loads (true then). */
  leave (exit: ExitData): boolean {
    const to = this.places.get(exit.to)
    if (!to) return false
    const picture = to.data.picture ?? (to !== this.place ? this.place.data.picture : null)
    const arrive = exit.arrive
    if (Array.isArray(arrive)) {
      const { left, top } = to.screen({ x: arrive[0], y: arrive[1] })
      this.hero.place(left + this.heroOnScreen.x, top + this.heroOnScreen.y)
      if (to.data.facing) this.hero.facing = to.data.facing
    } else if (arrive && arrive !== 'continuous') {
      this.hero.place(this.hero.x + arrive.dx, this.hero.y + arrive.dy)
    }
    // Jumping within a place (the plains wrapping round) moves the foreground's split with the camera ($85E2)
    const shift = arrive && typeof arrive === 'object' && !Array.isArray(arrive) && to === this.place ? to.copper.shift + arrive.dy : 0
    this.arrive(to)
    to.copper.shift = shift
    if (arrive !== 'continuous') this.tune(to)
    if (!picture || !this.flow) return false
    this.compose()
    this.flow.loading(picture.file, this)
    return true
  }

  /** The bands of the playfields' rows and the BPLCON2 each has (the place's two in the original's memory, where
   * its set-up and its triggers put them). */
  bands (): Array<[number, number, number]> {
    return [[0, 21, 0x22], [21, 72, 0x21], [72, 129, this.ram.w(PlayMode.PRIORITY_72)], [129, Copper.PLAY_ROWS, this.ram.w(PlayMode.PRIORITY_129)]]
  }

  /** Playfield 2 in a band: the distant landscape and the creatures. */
  playfield2 (clip: Clip): void {
    const place = this.place
    if (place.landscape) place.landscape.draw(this.frame, this.cameraX, clip)
    place.creatures?.draw(this.frame, place.camera(this.cameraX, this.cameraY), clip)
  }

  /** The sprites of the pairs asked for in a band, the lower pairs in front: the object (pair 3), the missiles and
   * the mace (pairs 1 and 2), the hero (pair 0). */
  sprites (clip: Clip, pairs: (pair: number) => boolean): void {
    const f = this.frame
    const camera = this.place.camera(this.cameraX, this.cameraY)
    const second = Colours.SPRITE_PAIRS.slice(1, 3)
    if (pairs(3)) this.place.object?.draw(f, camera, clip)
    if (pairs(1)) {
      this.arms.draw(f, camera, second, clip)
      this.hero.draw(f, this.cameraX, this.cameraY, second, clip, 'mace')
    }
    if (pairs(0)) this.hero.draw(f, this.cameraX, this.cameraY, second, clip, 'body')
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
    const priorities = place.object?.data.priorities ?? [0x20, 0x21]
    this.ram.setW(PlayMode.PRIORITY_72, priorities[0])
    this.ram.setW(PlayMode.PRIORITY_129, priorities[1])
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
    f.clear(0)
    // Each band of rows in its own order, as BPLCON2 there has the playfields and the sprites in front of each other:
    // its low bits the sprite pairs the foreground is in front of (those from that pair on), bit 6 playfield 2 in
    // front of the foreground
    for (const [from, to, priority] of this.bands()) {
      const clip = { x: 0, y: from, width: f.width, height: to - from }
      const front = priority & 7
      const pf2First = (priority & PlayMode.PF2_IN_FRONT) === 0
      if (pf2First) this.playfield2(clip)
      this.sprites(clip, (pair) => pair >= front)
      place.foreground.draw(f, this.cameraX, this.cameraY, clip)
      if (!pf2First) this.playfield2(clip)
      this.sprites(clip, (pair) => pair < front)
    }
    f.fill(0, Copper.PLAY_ROWS, f.width, f.height - Copper.PLAY_ROWS, 0)
    this.panel.draw(f, this.hero.energy, this.items.map((n) => (n ? n - 1 : null)), this.chosen)
    this.text.draw(f, Copper.TEXT)
    this.display.regions = place.copper.regions(this.cameraY, this.text.lineColours(place.copper.textHeight), this.hero.colours, place.creatures?.colours ?? null, place.object?.colours ?? null, this.arms.colours)
  }
}
