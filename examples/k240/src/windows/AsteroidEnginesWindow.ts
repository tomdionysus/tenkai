// ASTEROID ENGINES: steering the watched colony's asteroid. A dial of 24 directions (marks round an asteroid's
// picture), the course it holds drawn dashed, the one chosen solid; a click anywhere off the buttons chooses the nearest mark. The arrows
// change the speed (-1 to 4, shown one more); EXIT sets the new course and speed. Refused with NO ASTEROID ENGINES ON
// THIS ASTEROID! (no engines standing, or not the player's) and BUILDING WITHOUT POWER! (any power failure).

import type { IndexedSurface } from '../../../../index.ts'
import type { WindowLayout } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

/** The dial's marks round its centre. */
export type Dial = NonNullable<WindowLayout['dial']>

export class AsteroidEnginesWindow extends GameWindow {
  declare dial: Dial
  declare engines: number
  declare direction: number
  declare speed: number

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'asteroidEngines' })
    // Its descriptor has the dial and the asteroid's picture
    this.dial = this.descriptor!.dial!
    this.engines = gui.assets.rules.buildings['ASTEROID ENGINES'].id
    this.direction = 0
    this.speed = 0
  }

  openWith (): void {
    const a = this.state.watching
    if (!a || a.owner !== 'player' || !a.colony || !a.buildings.some((b) => b.type === this.engines && !b.days)) {
      this.gui.say(52)
      return
    }
    if (a.colony.shortfall >= 1) {
      this.gui.say(210)
      return
    }
    this.direction = a.direction
    this.speed = a.speed
    this.show()
  }

  acts (): WindowActs {
    return {
      35: () => { this.speed = Math.min(4, this.speed + 1) },
      36: () => { this.speed = Math.max(-1, this.speed - 1) },
      10: () => {
        const a = this.state.watching
        if (a) this.session.act({ type: 'engines', slot: a.slot, direction: this.direction, speed: this.speed })
        this.close()
      }
    }
  }

  /** A click off the buttons: the nearest of the dial's marks chosen (the last of equals). */
  press (x: number, y: number): void {
    const [cx, cy] = this.dial.centre
    let best = Infinity
    this.dial.points.forEach(([dx, dy], i) => {
      const d = Math.hypot(cx + dx - x, cy + dy - y)
      if (d <= best) {
        best = d
        this.direction = i
      }
    })
  }

  /** A line from the dial's centre to a mark: every pixel, or dashed (every fourth from the second, as the original's). */
  line (s: IndexedSurface, i: number, colour: number, dashed: boolean): void {
    const [cx, cy] = this.dial.centre
    const [dx, dy] = this.dial.points[i]
    const n = Math.max(Math.abs(dx), Math.abs(dy))
    for (let k = 0; k <= n; k++) {
      if (dashed && k % 4 !== 1) continue
      s.set(cx + Math.round((dx * k) / n), cy + Math.round((dy * k) / n), colour)
    }
  }

  content (s: IndexedSurface): void {
    const a = this.state.watching
    if (!a) return
    const [cx, cy] = this.dial.centre
    for (const [dx, dy] of this.dial.points) s.set(cx + dx, cy + dy, 7)
    this.line(s, a.direction, 11, true)
    this.line(s, this.direction, 11, false)
    // The asteroid over the lines' inner ends
    const p = this.descriptor!.picture!
    this.gui.pictures.draw(s, p.name, p.x, p.y, { map: this.gui.art.upWindow })
    this.gui.blocks.draw(s, 'asteroidEngines', { param1: this.speed + 1 })
  }
}
