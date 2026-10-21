// This player's view of the station through the link: their number, their seat (PlayerSeat), their officer (or,
// on the commander screen, the one woken last), what their screen mode says, the states the screens read, who
// else plays whom, and what the HUD's gauges and the ambient hum read. Every getter reads the station as the
// server last put it (common/Station.ts restore); nothing here changes it.

import type { Station } from '../common/Station.ts'
import type { Player } from '../../../index.ts'
import type { MapPoint } from '../common/types.ts'
import type { TerminalState } from './TerminalScreen.ts'

/** The client a view reads the player's number from: anything with the game client's `player`. */
export interface PlayerViewClient {
  player: Player | null
}

/** What the HUD's gauges read ({@link PlayerView#gauges}). */
export interface GaugeReading {
  levels: number[]
  health: number
  countdown: number
}

export class PlayerView {
  declare station: Station
  declare client: () => PlayerViewClient | null

  /**
   * @param station This page's station
   * @param client `client()`: the Tenkai GameClient, or null before the server is found
   */
  constructor (station: Station, client: () => PlayerViewClient | null) {
    this.station = station
    this.client = client
  }

  /** The player's number (1 before the server has said). */
  get number (): number {
    const c = this.client()
    return c && c.player ? c.player.number : 1
  }

  /** The player's seat on the station (PlayerSeat). */
  get seat () { return this.station.seat(this.number) }

  /** The officer this player plays, or on the commander screen the one woken last. */
  get me () { return this.station.officerOf(this.number) || this.station.crew[this.station.lastWoken || 0] }

  get player () { return this.me.player }
  get zone () { return this.me.zone }
  get outside () { return this.me.outside }
  get speech () { return this.seat.speech }
  get droidCamera () { return this.seat.map.camera }

  /** Whether the game is over: the station's. */
  get over () { return this.station.over }

  // The screen mode (common/ScreenMode.ts)
  /** The bulb console's bulb, or null. */
  get console () {
    const n = this.seat.screen.console
    return n === null ? null : this.station.bulbs.list[n]
  }

  get factoryOpen () { return this.seat.screen.factory }
  get terminalOpen () { return this.seat.screen.terminal }
  get archiveOpen () { return this.seat.screen.archive }

  /** A full screen (map, console, factory, terminal, archive, menu, scanner) shown instead of the view. */
  get fullScreen () { return this.station.fullScreen(this.seat) }

  /** The number of the other player who plays officer k, or null. */
  takenByOther (k: number): number | null {
    const n = this.station.takenBy(k)
    return n !== null && n !== this.number ? n : null
  }

  /** Whether officer k is awake, alive and played by no one: a player may take him over where he stands. */
  playableAwake (k: number): boolean {
    const o = this.station.crew[k]
    return o.awake && !o.player.dead && this.station.officers.alive[k] && this.station.takenBy(k) === null
  }

  /** Whether the seat has officer k awake (a wake asked for has happened). */
  hasAwake (k: number): boolean {
    return this.seat.officer === k && this.station.crew[k].awake
  }

  /** Whether anyone is outside (the airlocks' arrows blink for every player). */
  get anyoneOutside (): boolean {
    return this.station.crew.some((o) => o.awake && o.outside.active && !o.outside.dead)
  }

  /** What the terminal reads each tick. */
  terminalState (): TerminalState {
    const st = this.station
    const k = this.me.awake ? this.me.k : null
    const d = st.aliens.destruct
    return {
      officer: k || 0,
      rank: k === null ? 0 : st.officers.rank[k],
      zone: this.zone,
      counts: st.aliens.counts,
      levels: st.aliens.levels,
      bulbs: st.bulbs.list,
      pods: st.officers.pods,
      building: st.droids.list.filter((x) => x.building).length,
      status: this.seat.terminal ? this.seat.terminal.status : null,
      openZone: this.seat.terminal ? this.seat.terminal.openZone : null,
      countdown: d ? { minutes: Math.floor(d.seconds / 60), seconds: d.seconds % 60 } : null
    }
  }

  /** The game as the map and information screens read it, with the pointer. */
  screenState (pointer: MapPoint) {
    return Object.assign(this.station.screenState(this.seat), { pointer })
  }

  /** The word table as the original rewrites it for the officer under control: 48 his name, 51 his rank, 63 both. */
  word (n: number) {
    return this.station.word(n, this.seat)
  }

  /** Slot n's droid as the HUD's slots show it. */
  slotRecord (n: number) {
    // Slots 1-10 each have their droid's record, there or not
    const d = this.station.droids.droid(n)!
    return { cls: d.building ? d.building.type | 0x80 : d.model === null || d.model === undefined ? 0xff : d.model, state: d.state, stats: d.stats }
  }

  /**
   * What the HUD's gauges read: the generator, air and gravity levels (outside, the suit: power, oxygen, spray
   * fluid), the officer's health, the self-destruct's 80-second lines.
   */
  gauges (): GaugeReading {
    const a = this.station.aliens
    return {
      levels: this.outside.active ? this.outside.suit.slice() : a.levels.slice(0, 3),
      health: this.player.stats[0],
      countdown: a.destruct ? Math.floor((3600 - a.destruct.seconds) / 80) : 0
    }
  }

  /**
   * The ambient level for channel 2: the noise of the aliens in the officer's zone (min(4 x count, 48)), or null
   * where the hum is not restarted (outside, in the pod: the original does not)
   */
  ambient (): number | null {
    if (this.outside.active || this.me.piloting) return null
    const zone = this.zone
    return this.player.dead ? 0 : Math.min(4 * (((zone === undefined ? undefined : this.station.aliens.counts[zone]) || 0) >> 1), 48)
  }
}
