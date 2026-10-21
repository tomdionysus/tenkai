// A round of play as a mode: the stage made as it is entered, stepped each game step, its HUD drawn over the
// world, everything off the world as it is left.

import type { Mode } from '../../../lib/GameEngine.ts'
import type { Stage } from './Stage.ts'
import type { StageHud } from './StageHud.ts'
import type { Sound } from './Sound.ts'

/** What a {@link PlayMode} is given. */
export interface PlayModeParts {
  /** `make()`: the round's Stage (StageFactory.make with the layout and the carry) */
  make: () => Stage
  hud: StageHud
  /** The round's music */
  music: string
  sound: Sound
}

export class PlayMode implements Mode {
  declare make: () => Stage
  declare hud: StageHud
  declare music: string
  declare sound: Sound
  /** The round, once entered */
  declare stage: Stage | null

  /**
   * @param parts
   * @param parts.make `make()`: the round's Stage (StageFactory.make with the layout and the carry)
   * @param parts.hud
   * @param parts.music The round's music
   * @param parts.sound
   */
  constructor ({ make, hud, music, sound }: PlayModeParts) {
    this.make = make
    this.hud = hud
    this.music = music
    this.sound = sound
    this.stage = null
  }

  enter (): void {
    this.stage = this.make()
    this.sound.playTrack(this.music)
  }

  exit (): void { this.stage!.destroy() }
  update (): void { this.stage!.step() }
  draw (context: CanvasRenderingContext2D): void { this.hud.draw(context, this.stage!.view) }
}
