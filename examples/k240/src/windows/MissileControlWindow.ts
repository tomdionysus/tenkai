// MISSILE CONTROL (the military menu's 17): the eleven warheads with what is in store and what is loaded for
// launching, as a bar (red: all there is, green over it: loaded) and "loaded/all". A left click in a row unloads one,
// a right click loads one; 41 unloads them all. 45 goes to the belt map to click the target and comes back; 17
// launches what is loaded at the target (only with one); EXIT leaves the loading as it was. The target's accuracy
// shows only with the missile guidance system: worked out when a target is picked and kept (one for the game, 100
// before the first pick), as the original's is. Needs a colony of the player's with a missile silo.

import type { IndexedSurface } from '../../../../index.ts'
import type { ColonyView } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WindowOptions, WithGui } from '../types.ts'
import { BarPatterns } from './BarPatterns.ts'

export class MissileControlWindow extends GameWindow {
  /** What the player has loaded so far in this window (sent when launching). */
  declare loaded: number[]
  /** The accuracy shown: the last picked target's. */
  declare shownAccuracy: number

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'missileControl' })
    /** What the player has loaded so far in this window (sent when launching). */
    this.loaded = new Array<number>(11).fill(0)
    /** The accuracy shown: the last picked target's. */
    this.shownAccuracy = MissileControlWindow.FIRST_ACCURACY
  }

  static get FIRST_ACCURACY (): number {
    return 100
  }

  /** The rows: the bars' x and first y, the counts' x and first y, the rows clicked. */
  static get ROWS (): { barX: number, barY: number, countX: number, countY: number, top: number, bottom: number } {
    return { barX: 98, barY: 54, countX: 178, countY: 52, top: 54, bottom: 163 }
  }

  /** What shows with no target (the program's own string, not among the texts). */
  static get NONE (): string {
    return GameWindow.NONE
  }

  get colony (): ColonyView | null {
    const a = this.state.watching
    return a && a.owner === 'player' && a.colony ? a.colony : null
  }

  /**
   * Opened from the menu (refused without a colony or a silo), or again after the target was picked (`picked`: the
   * loading kept).
   */
  openWith ({ picked = false }: WindowOptions = {}): void {
    const c = this.colony
    if (!c) return this.gui.say(391)
    if (!this.built('MISSILE SILO')) return this.gui.say(160)
    if (!picked) this.loaded = c.launchQueue.slice()
    this.show()
  }


  /** All of a warhead there is: in store and already loaded. */
  total (i: number): number {
    const c = this.colony
    return c ? Math.max(0, c.missiles[i]) + Math.max(0, c.launchQueue[i]) : 0
  }

  acts (): WindowActs {
    return {
      17: () => this.launch(),
      45: () => this.target(),
      41: () => this.loaded.fill(0)
    }
  }

  /** The belt map for the target; this window again after. */
  target (): void {
    // Open over a colony of the player's
    const slot = this.state.watching!.slot
    this.close()
    this.gui.pick(103, (target) => {
      this.session.act({ type: 'missile', slot, do: 'target', target })
      this.shownAccuracy = this.accuracy(target)
      if (this.gui.windows) this.gui.windows.open('missileControl', { picked: true })
    })
  }

  /** The loading sent and the silos told to launch (with a target only). */
  launch (): void {
    const c = this.colony
    if (!c || c.missileTarget === null || c.missileTarget === undefined) return
    // The colony is the watched asteroid's
    const slot = this.state.watching!.slot
    this.session.act({ type: 'missile', slot, do: 'unloadAll' })
    this.loaded.forEach((n, missile) => {
      for (let k = 0; k < Math.min(n, this.total(missile)); k++) this.session.act({ type: 'missile', slot, do: 'load', missile })
    })
    this.session.act({ type: 'launch', slot })
    this.close()
  }

  /** The row (0-10) under a point, or -1. */
  row (y: number): number {
    const r = MissileControlWindow.ROWS
    return y >= r.top && y <= r.bottom ? Math.floor((y - r.top) / 10) : -1
  }

  /** A left click: one fewer of the row's warhead loaded. */
  press (x: number, y: number): void {
    const i = this.row(y)
    if (i < 0 || !this.loaded[i]) return
    this.loaded[i]--
    this.gui.effect(2)
  }

  /** A right click: one more loaded, if there is one. */
  right (x: number, y: number): void {
    const i = this.row(y)
    if (i < 0 || this.loaded[i] >= this.total(i)) return
    this.loaded[i]++
    this.gui.effect(2)
  }

  /** The target's name (the comet's, while there is one), or none. */
  targetName (): string {
    // Asked while the colony shows
    const t = this.colony!.missileTarget
    if (t === 'comet') return this.state.comet ? this.text(558) : MissileControlWindow.NONE
    const a = (this.state.asteroids || []).find((x) => x.slot === t)
    return a ? a.name : MissileControlWindow.NONE
  }

  /** The chance of a hit at a target: from the distance, 0 at 225 or more, 100 at 25 or less. */
  accuracy (t: number | 'comet'): number {
    // The target is picked from the watched colony
    const here = this.state.watching!
    let to: { x: number, y: number } | null = null
    if (t === 'comet' && this.state.comet) to = { x: this.state.comet.x + 32, y: this.state.comet.y - 6 }
    else to = (this.state.asteroids || []).find((x) => x.slot === t) || null
    if (!to) return 0
    const d = Math.min(225, Math.max(25, Math.trunc(Math.hypot(to.x - here.x, to.y - here.y))))
    return (225 - d) >> 1
  }

  content (s: IndexedSurface): void {
    const c = this.colony
    if (!c) return
    const guided = this.state.corporation.blueprints.includes('MISSILE GUIDANCE SYSTEM')
    this.gui.blocks.draw(s, guided ? 'missileControlGuided' : 'missileControl', {
      param1: this.targetName(),
      targetAccuracy: guided ? this.shownAccuracy : 0
    })
    const r = MissileControlWindow.ROWS
    for (let i = 0; i < 11; i++) {
      const total = this.total(i)
      const loaded = Math.min(this.loaded[i], total)
      BarPatterns.draw(s, r.barX, r.barY + 10 * i, total, 'base')
      BarPatterns.draw(s, r.barX, r.barY + 10 * i, loaded, 'selection')
      const text = String(loaded).padStart(3, ' ') + '/' + String(total).padStart(2, ' ')
      this.write(text, r.countX, r.countY + 10 * i, { colour: 11 })
    }
  }
}
