// Animations on the map's tiles, as the original runs them (OpenDUNE's animation.c): each a list of commands on one
// tile, run on the game ticks: put an overlay tile of its icon group over the ground, pause (its ticks and 0-3 more
// from the battle's shared random numbers), or stop (the overlay taken off again). Starting one on a tile stops the
// one already there. Tracked vehicles leave tracks on sand this way, and a soldier driven over leaves his remains.
// The overlays are the landscape's, so every client draws them.

export class GroundAnimations {
  /**
   * @param {object} options
   * @param {GameClock} options.clock
   * @param {number[]} options.iconMap ICON.MAP's words (group offsets, then tile numbers)
   */
  constructor ({ clock, iconMap }) {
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
  static tracks (eighth) {
    const k = eighth & 3
    const H = GroundAnimations.HOLD
    return [['overlay', k], ['pause', H], ['overlay', k + 4], ['pause', H], ['stop', 0]]
  }

  /** A soldier's remains, driven over on sand or elsewhere, for a while. */
  static crushed (sand) {
    return [['overlay', sand ? 4 : 5], ['pause', GroundAnimations.HOLD], ['stop', 0]]
  }

  /** Whether an animation runs on a tile. */
  on (tile) {
    return this.running.has(tile)
  }

  /** Starts a list on a tile (stopping the one there), from the next game tick. */
  start (battle, tile, group, commands) {
    if (this.running.has(tile)) this.stop(battle, tile)
    this.running.set(tile, { group, commands, current: 0, next: this.clock.timer })
  }

  stop (battle, tile) {
    this.running.delete(tile)
    battle.landscape.overlay(tile, null)
  }

  tick (battle) {
    for (const t of this.clock.ticks()) {
      for (const [tile, a] of [...this.running]) {
        while (this.running.get(tile) === a && a.next <= t) this.command(battle, tile, a, t)
      }
    }
  }

  command (battle, tile, a, now) {
    const [name, parameter] = a.commands[a.current++] || [GroundAnimations.STOP, 0]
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

  snapshot () {
    const out = {}
    for (const [tile, a] of this.running) out[tile] = { group: a.group, commands: a.commands, current: a.current, next: a.next }
    return out
  }

  restore (s) {
    this.running = new Map(Object.keys(s).map((t) => [Number(t), Object.assign({}, s[t])]))
  }
}
