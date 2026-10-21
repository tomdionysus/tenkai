// A player's keys and the HUD's buttons, decided on the server (the page only says what was pressed): the
// original's guard on the keys, and which of the player's screens opens or closes. The original's main loop reads
// the keys of its key table in every mode but the commander screen and the letter: F1-F10 (a slot's map), Q and
// Escape (back to play), G (the game control menu), B (the long range scanner), M (the archive; A in the remake),
// V (View Droid); the remake adds Tab (the map for the selected slot) and, on the map, M (move: pick a room for the
// droid's orders). The HUD's scanner and lifeforce panels open the scanner and the menu.

import type { Station } from './Station.ts'
import type { PlayerSeat } from './PlayerSeat.ts'
import type { Officer } from './Officer.ts'
import type { MapScreenState } from './MapScreenState.ts'
import type { ScreenState, SeatKey } from './types.ts'

/** What a map screen's step leaves to be carried out (its sounds, an order). */
type MapResult = Parameters<MapScreenState['finish']>[0]

/** The screens a key opens in place of the rest. */
type OpenScreen = 'menu' | 'scanner' | 'archive'

export class SeatKeys {
  declare station: Station

  /** @param station The station whose seats, officers and screens the keys act on */
  constructor (station: Station) {
    this.station = station
  }

  /**
   * A key or a button, from a player: { key, n } (n a slot for 'slot'). Keys: slot, quit, gameMenu, longRange,
   * archive, view, map, move, scannerPanel, menuPanel, continue (fire or a click with the officer dead).
   */
  press (seat: PlayerSeat, key: SeatKey, n?: number): void {
    const st = this.station
    const o = seat.officer !== null ? st.crew[seat.officer] : null
    if (!o || !o.awake || st.over) return
    if (key === 'continue') {
      if (o.player.dead) o.leave()
      return
    }
    // G is refused only off play (above); the panels have the remake's rule; the rest the original's guard
    if (key === 'gameMenu') return this.open(seat, 'menu')
    if (key === 'scannerPanel' || key === 'menuPanel') {
      if (seat.screen.letter || st.lifts.busy(o.k) || o.hatch) return
      st.emit('sound', { id: 0x29, channel: 1 }, o.k)
      return this.open(seat, key === 'menuPanel' ? 'menu' : 'scanner')
    }
    if (key === 'view') {
      // V runs the guard only for its dead officer's branch (its answer is ignored)
      this.allowed(seat, o)
      return this.map(seat, (ms, r, state) => { if (ms.open && ms.viewGroup) ms.toggleView(r, state) })
    }
    if (key === 'move') return this.map(seat, (ms, r, state) => { if (ms.open && !ms.view) ms.pickRoom(r, state) })
    if (!this.allowed(seat, o)) return
    if (key === 'slot') return this.slot(seat, n)
    if (key === 'quit') return this.close(seat)
    if (key === 'longRange') return this.open(seat, 'scanner')
    if (key === 'archive') {
      if (seat.screen.archive) return this.close(seat)
      return this.open(seat, 'archive')
    }
    if (key === 'map' && !seat.screen.factory) {
      if (seat.map.open) return this.close(seat)
      return this.slot(seat, seat.map.slot)
    }
  }

  /**
   * The keys' guard: refused while the officer goes through a hatch or bay door; standing in an open cryo pod the
   * answer is the wake latch (woken there and not moved yet); refused while he drifts out of an airlock or is
   * lowered into one, and while the letter shows. With the officer lying dead (after the collapse, risen, or dead
   * outside) his screens close, he leaves for the commander screen, and it refuses.
   */
  allowed (seat: PlayerSeat, o: Officer): boolean {
    if (o.hatch) return false
    if (o.inPodRect) return o.podLatch
    if (o.outside.active && (o.outside.drifting || o.outside.lowering)) return false
    if (seat.screen.letter) return false
    if (o.player.dead && o.player.corpse !== null) {
      this.close(seat)
      o.leave()
      return false
    }
    return true
  }

  /** Every screen of the seat closed: back to play. */
  close (seat: PlayerSeat): void {
    const s = seat.screen
    s.menu = false
    s.scanner = false
    s.terminal = false
    s.factory = false
    s.console = null
    s.archive = false
    if (seat.map.open) seat.map.finish(seat.map.quit())
  }

  // One screen in place of whatever shows (the original has one mode at a time)
  open (seat: PlayerSeat, name: OpenScreen): void {
    if (seat.screen[name]) return
    this.close(seat)
    seat.screen[name] = true
  }

  // Slot n's map (or its information screen), in place of any other screen; at the factory desk a slot is a
  // command port, which the desk's own page shows
  slot (seat: PlayerSeat, n: number | undefined): void {
    if (seat.screen.factory) return
    const s = seat.screen
    s.menu = false
    s.scanner = false
    s.terminal = false
    s.console = null
    s.archive = false
    // (a slot's number, as the page sends it)
    this.map(seat, (ms, r, state) => ms.choose(r, n as number, state))
  }

  // Something done on the seat's map screen, its result (sounds, an order) then carried out
  map (seat: PlayerSeat, fn: (ms: MapScreenState, r: MapResult, state: ScreenState) => void): void {
    const ms = seat.map
    const r: MapResult = { sounds: [] }
    fn(ms, r, this.station.screenState(seat))
    ms.finish(r)
  }

  /**
   * Each tick: an officer killed with a screen up has it closed (the letter too), so his death plays out.
   */
  upkeep (seat: PlayerSeat): void {
    const o = seat.officer !== null ? this.station.crew[seat.officer] : null
    if (!o || !o.player.dead) return
    const s = seat.screen
    if (s.menu || s.scanner || s.terminal || s.factory || s.console !== null || s.archive || s.letter || seat.map.open) {
      this.close(seat)
      s.letter = false
    }
  }
}
