import type { IndexedSurface, Input } from '../../../index.ts'

/** Which way the hero faces. */
export type Facing = 'left' | 'right'

/** What the hero is doing. */
export type HeroAction = 'stand' | 'run'

/**
 * Aarbron, the beast-man: where he stands in the world (his feet, in pixels from the place's top left), which way he
 * faces and what he is doing, and his picture: one of the frames of the game's sheet, 32 x 51, the Amiga's two
 * sprites side by side.
 */
export class Hero {
  static readonly WIDTH = 32
  static readonly HEIGHT = 51
  /** Frames to a row of the sheet */
  static readonly SHEET_COLUMNS = 8
  /** Pixels a step running */
  static readonly RUN_SPEED = 2
  /** Steps each running frame is shown */
  static readonly RUN_FRAME_STEPS = 3
  /** The sheet's frames for each action and facing */
  static readonly FRAMES: Record<HeroAction, Record<Facing, number[]>> = {
    stand: { left: [30], right: [29] },
    run: {
      left: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
      right: [34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45]
    }
  }

  declare sheet: IndexedSurface
  declare x: number
  declare y: number
  declare facing: Facing
  declare action: HeroAction
  /** Steps since the action's animation began */
  declare steps: number

  constructor ({ sheet, x, y }: { sheet: IndexedSurface, x: number, y: number }) {
    this.sheet = sheet
    this.x = x
    this.y = y
    this.facing = 'right'
    this.action = 'stand'
    this.steps = 0
  }

  /** One step: run while left or right is held, else stand. */
  update (input: Input): void {
    const direction = input.axis('left', 'right')
    const action: HeroAction = direction ? 'run' : 'stand'
    if (direction) this.facing = direction < 0 ? 'left' : 'right'
    // A new action starts its animation from its first frame; the same action goes on with it
    this.steps = action === this.action ? this.steps + 1 : 0
    this.action = action
    this.x += direction * Hero.RUN_SPEED
  }

  /** The sheet's frame showing now. */
  get frame (): number {
    const frames = Hero.FRAMES[this.action][this.facing]
    return frames[Math.floor(this.steps / Hero.RUN_FRAME_STEPS) % frames.length]
  }

  /** Draw the hero into the frame, his feet at his place less the camera's. */
  draw (frame: IndexedSurface, cameraX: number, cameraY: number): void {
    const f = this.frame
    frame.blit(this.sheet, {
      sx: (f % Hero.SHEET_COLUMNS) * Hero.WIDTH,
      sy: Math.floor(f / Hero.SHEET_COLUMNS) * Hero.HEIGHT,
      w: Hero.WIDTH,
      h: Hero.HEIGHT,
      dx: Math.round(this.x - cameraX - Hero.WIDTH / 2),
      dy: Math.round(this.y - cameraY - Hero.HEIGHT),
      key: 0
    })
  }
}
