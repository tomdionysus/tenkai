import type { IndexedScene, IndexedSurface, Input } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import { Colours } from './Colours.ts'
import { Copper } from './Copper.ts'
import type { Hero } from './Hero.ts'
import type { Panel } from './Panel.ts'
import type { Place } from './Place.ts'
import type { Soundtrack } from './Soundtrack.ts'
import type { TextStrip } from './TextStrip.ts'
import type { ExitData } from './types.ts'

/**
 * Playing in the world: the hero moved each step, the camera kept on him, the ways out of the place he is in
 * followed into the next, and the frame composed for the display.
 */
export class PlayMode implements Mode {
  declare frame: IndexedSurface
  declare display: IndexedScene
  declare places: Map<string, Place>
  declare place: Place
  declare hero: Hero
  declare panel: Panel
  declare text: TextStrip
  declare soundtrack: Soundtrack
  /** What each of the four slots holds (an icon number, or null), and the chosen slot */
  declare items: Array<number | null>
  declare chosen: number
  declare input: Input
  /** Where the hero stands on the screen, as the original keeps him: x from the left, his feet from the top */
  declare heroOnScreen: { x: number, y: number }
  declare cameraX: number
  declare cameraY: number

  constructor ({ frame, display, places, place, hero, panel, text, soundtrack, input, heroOnScreen }: {
    frame: IndexedSurface
    display: IndexedScene
    places: Map<string, Place>
    place: Place
    hero: Hero
    panel: Panel
    text: TextStrip
    soundtrack: Soundtrack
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
    this.items = [null, null, null, null]
    this.chosen = 0
    this.input = input
    this.heroOnScreen = heroOnScreen
    this.cameraX = 0
    this.cameraY = 0
    this.follow()
  }

  /** Play begins: the place's creatures, its tune. */
  enter (): void {
    this.place.creatures?.enter()
    this.soundtrack.arrive(this.place)
  }

  update (dt: number): void {
    this.choose()
    this.hero.update(this.input)
    this.follow()
    const creatures = this.place.creatures
    if (creatures) {
      const camera = this.place.camera(this.cameraX, this.cameraY)
      creatures.update(camera)
      creatures.fight(camera, this.hero.toCreatures)
    }
    // The ways out open only when no creature is alive
    const exit = this.place.creatures?.alive ? null : this.place.exitAt(this.place.camera(this.cameraX, this.cameraY), this.input.down('up'))
    if (exit) this.leave(exit)
    this.soundtrack.step(this.place, this.place.camera(this.cameraX, this.cameraY))
    this.text.update()
    this.compose()
  }

  /** Choose a slot of the panel by its key. */
  choose (): void {
    for (let i = 0; i < this.items.length; i++) {
      if (this.input.pressed('slot' + (i + 1))) this.chosen = i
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

  /** Be in a place: its ground under the hero. */
  arrive (place: Place): void {
    this.place = place
    place.creatures?.enter()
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
    // The mace is on the second and third pairs of sprites
    const mace = Colours.SPRITE_PAIRS.slice(1, 3)
    this.hero.draw(f, this.cameraX, this.cameraY, mace)
    place.foreground.draw(f, this.cameraX, this.cameraY)
    this.hero.draw(f, this.cameraX, this.cameraY, mace, { x: 0, y: 0, width: f.width, height: from })
    this.hero.draw(f, this.cameraX, this.cameraY, mace, { x: 0, y: to, width: f.width, height: f.height - to })
    f.fill(0, Copper.PLAY_ROWS, f.width, f.height - Copper.PLAY_ROWS, 0)
    this.panel.draw(f, this.hero.energy, this.items, this.chosen)
    this.text.draw(f, Copper.TEXT)
    this.display.regions = place.copper.regions(this.cameraY, this.text.lineColours(place.copper.textHeight), this.hero.colours, place.creatures?.colours ?? null)
  }
}
