// The ground a stage's fighters stand on: a walkable band between a top and a bottom edge, each [x, y] points
// interpolated along x; a stage may have two levels, and walking off the cliff edge (`dropAt`) drops a fighter
// from level 0 to level 1. Fighters are kept in the band and, once on screen, on the screen.

import Util from '../../../lib/Util.ts'
import type { Fighter } from './Fighter.ts'
import type { FloorLevel, StageDef } from './types.ts'

export class Floor {
  declare viewWidth: number
  declare levels: FloorLevel[]
  declare width: number
  declare dropAt: number | undefined

  /**
   * @param def The stage's layout: `floor` (a level each: `top` and `bottom` points), `width`, `dropAt`
   * @param viewWidth The screen's width (fighters on screen are kept within it)
   */
  constructor (def: Pick<StageDef, 'floor' | 'width' | 'dropAt'>, viewWidth: number) {
    this.viewWidth = viewWidth
    this.levels = def.floor
    this.width = def.width
    this.dropAt = def.dropAt
  }

  /** The band's [top, bottom] at x on a level. */
  at (x: number, level: number): [number, number] {
    const f = this.levels[level]
    return [Util.along(f.top, x), Util.along(f.bottom, x)]
  }

  /**
   * A fighter kept on the floor: dropped to the lower level past the cliff (the player thrown into a jump), held
   * in the stage's width and the band, and once on screen (the player always) within the screen from camX.
   */
  clamp (f: Fighter, camX: number): void {
    let level = f.level || 0
    if (this.dropAt && level === 0 && f.x > this.dropAt) {
      f.level = level = 1
      const [top1, bottom1] = this.at(f.x, 1)
      const ny = Math.min(bottom1, Math.max(top1, f.y + 130))
      f.z += ny - f.y
      f.y = ny
      if (f.team === 'player' && f.state !== 'jump') {
        f.setState('jump', 'jump', 0, false)
        f.vz = 0
        f.vx = 0.6
        f.vy = 0
      }
    }
    const minX = level === 1 && this.dropAt ? this.dropAt + 6 : 0
    f.x = Math.max(minX, Math.min(this.width, f.x))
    const [top, bottom] = this.at(f.x, level)
    f.y = Math.max(top, Math.min(bottom, f.y))
    // Once on screen, fighters stay on screen: nobody can attack from where the player cannot follow
    const w = this.viewWidth
    if (!f.entered && f.x > camX + 12 && f.x < camX + w - 12) f.entered = true
    if (f.team === 'player' || f.entered) f.x = Math.max(camX + 10, Math.min(camX + w - 10, f.x))
  }
}
