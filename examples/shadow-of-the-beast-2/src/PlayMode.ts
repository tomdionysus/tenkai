import type { IndexedScene, IndexedSurface, Input } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import { Colours } from './Colours.ts'
import { Copper } from './Copper.ts'
import type { Foreground } from './Foreground.ts'
import type { Hero } from './Hero.ts'
import type { Landscape } from './Landscape.ts'
import type { Panel } from './Panel.ts'
import type { TextStrip } from './TextStrip.ts'

/** Playing in a place: the hero moved each step, the camera kept on him, and the frame composed for the display. */
export class PlayMode implements Mode {
  declare frame: IndexedSurface
  declare display: IndexedScene
  declare copper: Copper
  declare landscape: Landscape
  declare foreground: Foreground
  declare hero: Hero
  declare panel: Panel
  declare text: TextStrip
  /** What each of the four slots holds (an icon number, or null), and the chosen slot */
  declare items: Array<number | null>
  declare chosen: number
  declare input: Input
  /** Where the hero stands on the screen, as the original keeps him: x from the left, his feet from the top */
  declare heroOnScreen: { x: number, y: number }
  /** The screen rows (from, to) where the foreground is in front of the hero */
  declare heroBehind: [number, number]
  declare cameraX: number
  declare cameraY: number

  constructor ({ frame, display, copper, landscape, foreground, hero, panel, text, input, heroOnScreen, heroBehind }: {
    frame: IndexedSurface
    display: IndexedScene
    copper: Copper
    landscape: Landscape
    foreground: Foreground
    hero: Hero
    panel: Panel
    text: TextStrip
    input: Input
    heroOnScreen: { x: number, y: number }
    heroBehind: [number, number]
  }) {
    this.frame = frame
    this.display = display
    this.copper = copper
    this.landscape = landscape
    this.foreground = foreground
    this.hero = hero
    this.panel = panel
    this.text = text
    this.items = [null, null, null, null]
    this.chosen = 0
    this.input = input
    this.heroOnScreen = heroOnScreen
    this.heroBehind = heroBehind
    this.cameraX = 0
    this.cameraY = 0
  }

  update (dt: number): void {
    this.hero.update(this.input)
    const maxX = this.foreground.width - this.frame.width
    this.hero.x = Math.max(this.heroOnScreen.x, Math.min(this.hero.x, maxX + this.heroOnScreen.x))
    this.cameraX = Math.max(0, Math.min(maxX, this.hero.x - this.heroOnScreen.x))
    this.cameraY = this.hero.y - this.heroOnScreen.y
    this.text.update()
    this.compose()
  }

  /** The frame as the display shows it: the landscape, the hero, the foreground over him, and the hero again over
   * the foreground outside the rows where it is in front, all in the playfields' rows; the panel over them; below
   * them the text strip; the copper's colours by row for the camera and the text. */
  compose (): void {
    const f = this.frame
    const [from, to] = this.heroBehind
    f.clear(0)
    this.landscape.draw(f, this.cameraX)
    // The mace is on the second and third pairs of sprites
    const mace = Colours.SPRITE_PAIRS.slice(1, 3)
    this.hero.draw(f, this.cameraX, this.cameraY, mace)
    this.foreground.draw(f, this.cameraX, this.cameraY)
    this.hero.draw(f, this.cameraX, this.cameraY, mace, { x: 0, y: 0, width: f.width, height: from })
    this.hero.draw(f, this.cameraX, this.cameraY, mace, { x: 0, y: to, width: f.width, height: f.height - to })
    f.fill(0, Copper.PLAY_ROWS, f.width, f.height - Copper.PLAY_ROWS, 0)
    this.panel.draw(f, this.hero.energy, this.items, this.chosen)
    this.text.draw(f, Copper.TEXT)
    this.display.regions = this.copper.regions(this.cameraY, this.text.lineColours(this.copper.textHeight), this.hero.colours)
  }
}
