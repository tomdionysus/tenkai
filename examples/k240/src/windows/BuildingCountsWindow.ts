// BUILDING COUNTS: how many of each kind of building stand on the watched asteroid, ten kinds a page over four pages in
// the original's order; beside a kind that stands, what it is doing: the engines' speed, the days to the Imperial
// transporter (the command centre), the missiles held (the silos), the nullifier on or off. The arrows turn the pages.

import type { IndexedSurface } from '../../../../index.ts'
import type { AsteroidView } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

export class BuildingCountsWindow extends GameWindow {
  /** The kinds' types on each page. */
  declare pages: number[][]
  declare page: number

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'buildingCounts' })
    // Its descriptor has the pages
    this.pages = this.descriptor!.pages!
    this.page = 0
  }

  openWith (): void {
    if (!this.state.watching) return
    this.page = 0
    this.show()
  }

  acts (): WindowActs {
    const n = this.pages.length
    return {
      36: () => { this.page = (this.page + n - 1) % n },
      35: () => { this.page = (this.page + 1) % n }
    }
  }

  /** Standing buildings of a type on the asteroid. */
  count (a: AsteroidView, type: number): number {
    let n = 0
    for (const b of a.buildings) if (b.type === type && !b.days) n++
    return n
  }

  content (s: IndexedSurface): void {
    const a = this.state.watching
    if (!a) return
    this.gui.blocks.draw(s, 'buildingCounts', { param1: a.name, param2: this.page + 1, param3: this.pages.length })
    this.pages[this.page].forEach((type, i) => {
      const y = 62 + i * 10
      const n = this.count(a, type)
      this.number(n, 16, y, 3, { colour: 11 })
      this.write(this.gui.buildingName(type), 56, y, { colour: 12 })
      if (n) this.doing(a, type, y)
    })
  }

  /** What a kind standing on the asteroid is doing, at the end of its row. */
  doing (a: AsteroidView, type: number, y: number): void {
    switch (this.gui.buildingName(type)) {
      case 'ASTEROID ENGINES':
        this.write(this.text(324), 224, y, { colour: 12 })
        this.number(a.speed + 1, 264, y, 3, { colour: 12 })
        break
      case 'COMMAND CENTRE':
        this.write(this.text(470), 232, y, { colour: 12 })
        this.number(this.state.market ? this.state.market.transporter.countdown : 0, 264, y, 3, { colour: 12 })
        break
      case 'MISSILE SILO': {
        const c = a.colony
        const held = c ? c.missiles.concat(c.launchQueue).reduce((x, m) => x + m, 0) : 0
        this.write(this.text(471), 232, y, { colour: 12 })
        this.number(held, 280, y, 3, { colour: 12 })
        break
      }
      case 'GRAVITY NULLIFIER':
        this.write(this.text(a.nullifier ? 121 : 122), 232, y, { colour: 12 })
        break
    }
  }
}
