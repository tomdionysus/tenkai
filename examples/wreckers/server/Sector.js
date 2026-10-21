// The game as a server runs it (a GameState): its stations, its players, its ticks. For now one station,
// Beacon 04523N, and up to three players, each playing one of its officers (TODO/ACTIVE/03g: more stations come later).
// It has no canvas, document or sound: a client is sent its state and its events.

import { GameState } from '../../../index.js'
import { Station } from '../common/Station.js'

export class Sector extends GameState {
  /** @param {object} data The station's data files by name (Station) */
  constructor (data) {
    const station = new Station(structuredClone(data))
    super({ places: [station], maxPlayers: 3 })
    this.data = data
    this.station = station
    // The players on a screen that holds the game (the menu, the commander screen, the promotion letter)
    this.held = new Set()
    station.me.setPods()
  }

  /** Whether the station's game has ended: lost, or all three officers dead. */
  get finished () {
    return this.station.over || this.station.officers.count === 0
  }

  /** A new game: a fresh station in place of the finished one, every player on it (on the commander screen). */
  newStation () {
    const station = new Station(structuredClone(this.data))
    station.me.setPods()
    // Its number, one more than the last game's: the clients see the game has changed
    station.round = (this.station.round || 0) + 1
    this.places[0] = station
    this.station = station
    this.held.clear()
    for (const p of this.players) station.join(p.number)
  }

  /**
   * A player joins on the station (a seat there, on the commander screen until they wake an officer). Joining a
   * game that has ended (a player starting again after it) starts a new one.
   */
  joined (player) {
    if (this.finished) this.newStation()
    player.place = 0
    this.station.join(player.number)
  }

  /**
   * A player gone: their officer, if any, stands where he is until a player takes him over. The last player gone,
   * the game is reset: a new station waits for the next.
   */
  left (player) {
    this.held.delete(player.number)
    this.station.leave(player.number)
    if (this.players.length === 0) this.newStation()
  }

  /**
   * A player's view: the snapshot, but for the Battlepod's drawing (its stars, sprites and trail, several kilobytes
   * a tick while it flies), which only its pilot's page draws: the others are sent the pod without it.
   */
  viewOf (player, snapshot) {
    const pod = this.station.battlepod
    const own = this.station.officerOf(player.number)
    if (pod.active && own && own.k === pod.pilot) return snapshot
    const place = snapshot.places[0]
    const battlepod = Object.assign({}, place.battlepod)
    delete battlepod.drawn
    delete battlepod.stars
    delete battlepod.trail
    return Object.assign({}, snapshot, { places: [Object.assign({}, place, { battlepod })].concat(snapshot.places.slice(1)) })
  }

  /** Whether the game is held: every player is on a screen that holds it (one player alone, as in the original). */
  get frozen () {
    return this.players.length > 0 && this.players.every((p) => this.held.has(p.number))
  }

  /**
   * One tick, unless the game is held: it holds only while every player's menu, commander screen or promotion
   * letter shows, so one player alone plays as the original does and others play on around a player's menu.
   */
  tick (commands) {
    // An empty game does not run: it waits, fresh, for its first player
    if (this.frozen || this.players.length === 0) return []
    return super.tick(commands)
  }

  /** A player's action: their screen holding the game or not ({ freeze }), one tick at once ({ tickOnce }), or the station's. */
  act (player, action) {
    if (action.freeze !== undefined) {
      if (action.freeze) this.held.add(player.number)
      else this.held.delete(player.number)
      return []
    }
    if (action.tickOnce) return super.tick([])
    return super.act(player, action)
  }
}
