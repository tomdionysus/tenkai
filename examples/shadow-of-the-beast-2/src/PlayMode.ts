import type { IndexedSurface, Input } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import type { Foreground } from './Foreground.ts'
import type { Hero } from './Hero.ts'

/** Playing in a place: the hero moved each step, the camera kept on him, and the frame composed for the display. */
export class PlayMode implements Mode {
  declare frame: IndexedSurface
  declare foreground: Foreground
  declare hero: Hero
  declare input: Input
  /** Where the hero stands on the screen, as the original keeps him: x from the left, his feet from the top */
  declare heroOnScreen: { x: number, y: number }
  declare cameraX: number
  declare cameraY: number

  constructor ({ frame, foreground, hero, input, heroOnScreen }: { frame: IndexedSurface, foreground: Foreground, hero: Hero, input: Input, heroOnScreen: { x: number, y: number } }) {
    this.frame = frame
    this.foreground = foreground
    this.hero = hero
    this.input = input
    this.heroOnScreen = heroOnScreen
    this.cameraX = 0
    this.cameraY = 0
  }

  update (dt: number): void {
    this.hero.update(this.input)
    const maxX = this.foreground.width - this.frame.width
    this.hero.x = Math.max(this.heroOnScreen.x, Math.min(this.hero.x, maxX + this.heroOnScreen.x))
    this.cameraX = Math.max(0, Math.min(maxX, this.hero.x - this.heroOnScreen.x))
    this.cameraY = this.hero.y - this.heroOnScreen.y
    this.compose()
  }

  /** The frame as the display shows it: the foreground, then the hero over it. */
  compose (): void {
    this.frame.clear(0)
    this.foreground.draw(this.frame, this.cameraX, this.cameraY)
    this.hero.draw(this.frame, this.cameraX, this.cameraY)
  }
}
