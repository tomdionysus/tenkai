import type { IndexedSurface, Input } from '../../../index.ts'
import { Ground } from './Ground.ts'

/** Which way the hero faces. */
export type Facing = 'left' | 'right'

/** What the hero is doing. */
export type HeroAction = 'stand' | 'run'

/**
 * Aarbron, the beast-man: where he stands in the world, which way he faces and what he is doing, and his picture:
 * one of the frames of the game's sheet, 32 x 51, the Amiga's two sprites side by side.
 *
 * His place is the point the ground is felt at: x the column under him (FEET_X across his picture), y the line his
 * feet are on (his picture's last line), in pixels from the place's top left. Walking, his feet are kept on the
 * ground's line in that column, however far it is up or down; at the top of a tile with no ground he steps up onto
 * the tile above, at its foot he goes down a line, and elsewhere he falls. Falling, he drops faster each step (FALL)
 * until the ground is within the step's reach, or he is up to 3 lines into it, and he goes on the way he was going.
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
  /** The column of his picture the ground is felt under */
  static readonly FEET_X = 17
  /** Lines dropped on each step of a fall, the last held */
  static readonly FALL = [1, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 8]
  /** Lines into the ground a fall can end at, stepping back up onto it */
  static readonly LANDING_DEPTH = 3
  /** The sheet's frames for each action and facing */
  static readonly FRAMES: Record<HeroAction, Record<Facing, number[]>> = {
    stand: { left: [30], right: [29] },
    run: {
      left: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
      right: [34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45]
    }
  }

  declare sheet: IndexedSurface
  declare ground: Ground
  declare x: number
  declare y: number
  declare facing: Facing
  declare action: HeroAction
  /** Steps since the action's animation began */
  declare steps: number
  /** Whether he is falling, the way he goes as he falls (-1 left, 1 right, 0 straight down), and its steps so far */
  declare falling: boolean
  declare fallDirection: number
  declare fallSteps: number

  constructor ({ sheet, ground, x, y }: { sheet: IndexedSurface, ground: Ground, x: number, y: number }) {
    this.sheet = sheet
    this.ground = ground
    this.x = x
    this.y = y
    this.facing = 'right'
    this.action = 'stand'
    this.steps = 0
    this.falling = false
    this.fallDirection = 0
    this.fallSteps = 0
  }

  /** One step: run while left or right is held (on the way he was going while he falls), else stand; then keep to
   * the ground, or fall. */
  update (input: Input): void {
    const held = input.axis('left', 'right')
    const direction = this.falling ? this.fallDirection : held
    if (direction) this.facing = direction < 0 ? 'left' : 'right'
    const moving = direction !== 0 && !this.walled(direction)
    if (moving) this.x += direction * Hero.RUN_SPEED
    // His legs move only on his own way: a new action starts its animation from its first frame, the same action
    // goes on with it, and a fall holds it
    const action: HeroAction = moving && !this.falling ? 'run' : 'stand'
    if (!this.falling) this.steps = action === this.action ? this.steps + 1 : 0
    this.action = action
    if (this.falling) this.fall()
    else this.walk(held)
  }

  /** Whether a wall stops him going on to the next tile that way: at a tile's edge, the next tile along on the row
   * his body is in (the row above his feet when they are at a tile's top). */
  walled (direction: number): boolean {
    const edge = direction > 0 ? 30 : 0
    if ((this.x & 31) !== edge) return false
    const row = (this.y >> 5) - ((this.y & 31) ? 0 : 1)
    return this.ground.isWall(this.ground.tile(this.x + direction * 32, row), direction > 0 ? 'right' : 'left')
  }

  /** Keep his feet on the ground's line, step up or down onto the tile above or below, or begin to fall. */
  walk (held: number): void {
    const g = this.ground
    const row = this.y >> 5
    const into = this.y & 31
    const tile = g.tile(this.x, row)
    if (g.isGround(tile)) {
      const h = g.height(tile, this.x)
      if (h === Ground.NONE) this.startFall(held)
      else this.y += h - into
    } else if (into === 0) {
      const above = g.tile(this.x, row - 1)
      if (g.isGround(above)) this.y -= Ground.NONE - g.height(above, this.x)
    } else if (into >= 31) {
      this.y += 1
    } else {
      this.startFall(held)
    }
  }

  startFall (held: number): void {
    this.falling = true
    this.fallDirection = held
    this.fallSteps = 0
  }

  land (): void {
    this.falling = false
    this.fallDirection = 0
  }

  /** One step of a fall: down by the step's distance, or onto the ground when it is that close. */
  fall (): void {
    const g = this.ground
    const row = this.y >> 5
    const into = this.y & 31
    const tile = g.tile(this.x, row)
    let drop = Hero.FALL[this.fallSteps]
    const h = g.isGround(tile) ? g.height(tile, this.x) : Ground.NONE
    if (h !== Ground.NONE) {
      const depth = into - h
      if (depth > 0 && depth <= Hero.LANDING_DEPTH) {
        this.y -= depth
        this.land()
        return
      }
      if (depth <= 0 && drop >= -depth) {
        drop = -depth
        this.land()
      }
    } else {
      const below = g.tile(this.x, row + 1)
      if (g.isGround(below)) {
        const distance = g.height(below, this.x) + 32 - into
        if (drop >= distance) {
          drop = distance
          this.land()
        }
      }
    }
    this.y += drop
    this.fallSteps = Math.min(this.fallSteps + 1, Hero.FALL.length - 1)
  }

  /** The sheet's frame showing now. */
  get frame (): number {
    const frames = Hero.FRAMES[this.action][this.facing]
    return frames[Math.floor(this.steps / Hero.RUN_FRAME_STEPS) % frames.length]
  }

  /** Draw the hero into the frame, his place less the camera's, only inside `clip` when given. */
  draw (frame: IndexedSurface, cameraX: number, cameraY: number, clip?: { x: number, y: number, width: number, height: number }): void {
    const f = this.frame
    frame.blit(this.sheet, {
      sx: (f % Hero.SHEET_COLUMNS) * Hero.WIDTH,
      sy: Math.floor(f / Hero.SHEET_COLUMNS) * Hero.HEIGHT,
      w: Hero.WIDTH,
      h: Hero.HEIGHT,
      dx: this.x - cameraX - Hero.FEET_X,
      dy: this.y - cameraY - (Hero.HEIGHT - 1),
      key: 0,
      clip
    })
  }
}
