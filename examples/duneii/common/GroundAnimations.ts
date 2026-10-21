// Animations on the map's tiles, as the original runs them (OpenDUNE's animation.c): each a list of commands on one
// tile, run on the game ticks: put an overlay tile of its icon group over the ground, pause (its ticks and 0-3 more
// from the battle's shared random numbers), or stop (the overlay taken off again). Starting one on a tile stops the
// one already there. Tracked vehicles leave tracks on sand this way, and a soldier driven over leaves his remains.
// The overlays are the landscape's, so every client draws them.

import type { Battle } from './Battle.ts'
import type { GameClock } from './GameClock.ts'

/** A ground animation's command: overlay (a picture of its group), pause (game ticks) or stop, and its parameter. */
export type GroundCommand = [string, number]

/** A ground animation running on a tile: its icon group, its commands, the one it is at, the game tick of the next. */
export interface GroundAnimation {
  group: number
  commands: GroundCommand[]
  current: number
  next: number
}

export class GroundAnimations {
  declare key: 'groundAnimations'
  declare clock: GameClock
  declare iconMap: number[]
  /** By tile: { group, commands, current, next } */
  declare running: Map<number, GroundAnimation>

  /**
   * @param options
   * @param options.clock
   * @param options.iconMap ICON.MAP's words (group offsets, then tile numbers)
   */
  constructor ({ clock, iconMap }: { clock: GameClock, iconMap: number[] }) {
    this.key = 'groundAnimations'
    this.clock = clock
    this.iconMap = iconMap
    /** By tile: { group, commands, current, next } */
    this.running = new Map()
  }

  static get OVERLAY () { return 'overlay' }
  static get PAUSE () { return 'pause' }
  static get STOP () { return 'stop' }

  // The icon groups and the original's lists (g_table_animation_unitMove, g_table_animation_unitScript1/2's
  // crushed rows; their voice is left out until the Amiga's is known)
  static get TRACKS_GROUP () { return 5 }
  static get REMAINS_GROUP () { return 4 }
  static get HOLD () { return 600 }

  /** Tracks for a vehicle facing a way (in eighths: opposite ways share a picture), then fainter, then gone. */
  static tracks (eighth: number): GroundCommand[] {
    const k = eighth & 3
    const H = GroundAnimations.HOLD
    return [['overlay', k], ['pause', H], ['overlay', k + 4], ['pause', H], ['stop', 0]]
  }

  /** A soldier's remains, driven over on sand or elsewhere, for a while. */
  static crushed (sand: boolean): GroundCommand[] {
    return [['overlay', sand ? 4 : 5], ['pause', GroundAnimations.HOLD], ['stop', 0]]
  }

  /** Whether an animation runs on a tile. */
  on (tile: number): boolean {
    return this.running.has(tile)
  }

  /** Starts a list on a tile (stopping the one there), from the next game tick. */
  start (battle: Battle, tile: number, group: number, commands: GroundCommand[]): void {
    if (this.running.has(tile)) this.stop(battle, tile)
    this.running.set(tile, { group, commands, current: 0, next: this.clock.timer })
  }

  stop (battle: Battle, tile: number): void {
    this.running.delete(tile)
    battle.landscape.overlay(tile, null)
  }

  tick (battle: Battle): void {
    for (const t of this.clock.ticks()) {
      for (const [tile, a] of [...this.running]) {
        while (this.running.get(tile) === a && a.next <= t) this.command(battle, tile, a, t)
      }
    }
  }

  command (battle: Battle, tile: number, a: GroundAnimation, now: number): void {
    const [name, parameter]: GroundCommand = a.commands[a.current++] || [GroundAnimations.STOP, 0]
    switch (name) {
      case GroundAnimations.OVERLAY:
        battle.landscape.overlay(tile, this.iconMap[this.iconMap[a.group] + parameter] & 0x1ff)
        break
      case GroundAnimations.PAUSE:
        a.next = now + parameter + (battle.random.next() % 4)
        break
      default:
        this.stop(battle, tile)
    }
  }

  snapshot (): Record<string, GroundAnimation> {
    const out: Record<string, GroundAnimation> = {}
    for (const [tile, a] of this.running) out[tile] = { group: a.group, commands: a.commands, current: a.current, next: a.next }
    return out
  }

  restore (s: Record<string, GroundAnimation>): void {

    this.running = new Map(Object.keys(s).map((t) => [Number(t), Object.assign({}, s[t])]))
  }
}
