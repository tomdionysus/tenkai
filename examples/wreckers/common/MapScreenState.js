// The map screen (mode 1) and the droid information screen (mode 2) as the station runs them for one player: which
// shows, the selected slot, picking a room for orders, View Droid and its camera, the icons' states (the original's
// own state, notes/screens.md). What the screens do to the game happens here: an order to a droid, the droid's
// report built or emptied (Speech), the vacant slot's noise drawn from the game's generator. The client draws them
// from this state (src/Screens.js) and plays the sounds it is sent.

import { Geometry } from './Geometry.js'

const PROJECTION = Geometry.projection
// Hotspot list sizes (the hotspot count - 1): the map, picking a room (the 34 rooms on), the information screen
const HOTSPOTS_MAP = 0x2c
const HOTSPOTS_PICKING = 0x4e
const HOTSPOTS_INFO = 0x20
// Sounds: the hum ($16 on channel 2)
const HUM = 0x16
// The vacant slot's noise: a word of the generator for each 16 pixels of the 256 by 128 view
const NOISE_WORDS = 128 * 16

export class MapScreenState {
  /**
   * @param {object} parts
   * @param {object} parts.data screens.json (speechReset: the entity states whose report is emptied)
   * @param {Speech} parts.speech The selected droid's report
   * @param {Droids} parts.droids The droids (orders, View Droid's camera)
   * @param {Random} parts.random The game's generator
   * @param {function} parts.state `state()`: the game as the screens read it (Station.screenState)
   * @param {function} parts.speaker `speaker(slot)`: who the report is about
   * @param {function} parts.emit `emit(name, data)`: 'sound' { id, channel }, 'silence', 'noise'
   */
  constructor ({ data, speech, droids, random, state, speaker, emit }) {
    this.data = data
    this.speech = speech
    this.droids = droids
    this.random = random
    this.state = state
    this.speaker = speaker
    this.emit = emit
    this.speechReset = data.speechReset
    // The original's state, as in play: no screen ($FF), group 1, the officer
    this.mode = -1
    this.group = 1
    this.slot = 0
    this.view = false
    this.help = 1 // '?' icon 1, or 3 (red) on the information screen
    this.orders = 2 // '>' 2, 4 (red) while picking; 'M' 22, 23 for the officer
    this.viewIcon = 24 // 'V' 24, 25 (red) while viewing
    this.ordersGroup = 3 // the '>' hotspot's groups: it answers in groups 1 and 2, or not at all
    this.viewGroup = 3 // the 'V' hotspot's groups likewise
    this.count = HOTSPOTS_MAP
    // View Droid's camera on the map, or null
    this.camera = null
    // The generator's state before this tick's noise, or null: the client draws the same words from it
    this.noiseSeed = null
  }

  /** Mode 1 or 2 is showing. */
  get open () {
    return this.mode === 1 || this.mode === 2
  }

  /**
   * A slot chosen (a HUD slot click, F1-F10, or a map marker): the map opens with it, or on the
   * information screen that slot's information shows (a vacant one: noise).
   * @returns {object} the result (see click)
   */
  select (n, state) {
    const result = { sounds: [] }
    this.choose(result, n, state)
    return result
  }

  choose (result, n, state) {
    if (this.mode === 2) {
      if (n === this.slot) return
      this.slot = n
      this.report(result, state)
      return
    }
    this.slot = n
    this.openMap(result, state)
  }

  /** The V key: View Droid, when its icon answers. */
  viewKey (state) {
    const result = { sounds: [] }
    if (this.open && this.viewGroup) this.toggleView(result, state)
    return result
  }

  /** Q, Space or the officer's death: back to play. */
  quit () {
    const result = { sounds: [] }
    this.leave(result)
    return result
  }

  // The map (mode 1) for the selected slot, the '?' icon normal; the sound silenced and the plan put back
  // unless View Droid stays on; then the speech starts again
  openMap (result, state) {
    this.endPicking()
    this.help = 1
    if (!(this.view && this.mode <= 2)) result.sounds.push({ stop: true })
    this.mode = 1
    this.update(state)
    this.report(result, state)
  }

  // By the selected entity's state, its report built or emptied
  report (result, state) {
    const e = this.entity(state, this.slot)
    result.speech = this.speechReset[e.state & 0xff] ? 'reset' : 'build'
  }

  // Room picking ends: the map's hotspots, group 1, '>' (or 'M' for the officer) normal
  endPicking () {
    this.count = HOTSPOTS_MAP
    this.group = 1
    this.orders = this.slot ? 2 : 22
  }

  // View Droid off (the plan back)
  viewOff (result) {
    if (!this.view) return
    this.view = false
    result.view = false
  }

  // '?': the information screen (mode 2), or from it back to the map
  info (result, state) {
    if (this.mode === 2) return this.openMap(result, state)
    this.mode = 2
    this.endPicking()
    this.viewOff(result)
    this.help = 3
    this.count = HOTSPOTS_INFO
  }

  // '>': pick a room for the selected droid's orders (the 34 rooms answer, group 2), or stop picking
  pickRoom (result, state) {
    this.viewOff(result)
    this.help = 1
    if (this.group !== 1) return this.endPicking()
    this.mode = 1
    this.count = HOTSPOTS_PICKING
    this.group = 2
    this.orders = this.slot ? 4 : 23
    this.update(state)
  }

  // A room: the order for a droid (the officer takes none), its report again, picking ends
  order (result, zone) {
    if (this.slot) {
      result.order = zone
      result.speech = 'build'
    }
    this.endPicking()
  }

  // 'V': View Droid on (the station's tile map back, the hum, 'V' red; from the information screen to
  // mode 1) or off (the map again)
  toggleView (result, state) {
    this.endPicking()
    this.view = !this.view
    if (this.view) {
      result.view = true
      result.sounds.push({ id: HUM, channel: 2 })
      this.viewIcon = 25
      if (this.mode === 2) {
        this.mode = 1
        this.help = 1
      }
      return
    }
    result.view = false
    this.openMap(result, state)
    this.viewIcon = 24
  }

  // Back to play: silence, the hum on channel 2, mode $FF, View Droid off, group 1
  leave (result) {
    result.sounds.push({ stop: true }, { id: HUM, channel: 2 })
    if (this.view) result.view = false
    this.mode = -1
    this.view = false
    this.group = 1
    result.quit = true
  }

  /**
   * The icons' upkeep (every frame in the original, here each tick and after each action): the 'V' icon's look; for the
   * officer, View Droid off, 'V' switched off and 'M' in place of '>'; for a droid, both on, but 'V' off for a
   * vacant slot (on the map that selects the officer instead) and '>' off while the droid floats (8), is out of
   * control ($11), is being built (7) or is in states 3-6.
   */
  update (state) {
    this.viewIcon = this.view ? 25 : 24
    if (!this.open) return
    if (this.slot === 0) {
      this.view = false
      this.viewGroup = 0
      if (this.group !== 2) this.orders = 22
      else {
        this.ordersGroup = 3
        this.orders = 23
      }
      return
    }
    this.viewGroup = 3
    this.ordersGroup = 3
    this.orders = this.group === 2 ? 4 : 2
    let s = this.entity(state, this.slot).state & 0xff
    if (s === 0xff) {
      this.viewGroup = 0
      if (this.mode === 2) return
      this.slot = 0
      this.view = false
      return
    }
    s &= 0x1f
    if (s === 8 || s === 0x11 || s === 7 || (s >= 3 && s <= 6)) this.ordersGroup = 0
  }

  entity (state, n) {
    const e = state.entities[n]
    return e && e.state !== undefined ? e : { state: 0xff, zone: 0, destination: 0, mapX: 0, mapY: 0, cls: 0xff, stats: [0, 0, 0] }
  }

  /**
   * What an action asked of the game, done in the original's order: the sounds first (sent to the client), then
   * an order to the selected droid, its report built or emptied, View Droid's camera reset.
   */
  finish (result) {
    if (!result) return result
    for (const s of result.sounds || []) {
      if (s.stop) this.emit('silence')
      else this.emit('sound', { id: s.id, channel: s.channel })
    }
    if (result.order !== undefined) this.droids.order(this.slot, result.order)
    if (result.speech === 'build') this.speech.build(this.speaker(this.slot), this.state().counts)
    else if (result.speech === 'reset') this.speech.reset(this.speaker(this.slot))
    if (result.view === true) this.camera = null
    return result
  }

  /**
   * The screen's step in a tick while mode 1 or 2 shows (the mode's own routine): View Droid's camera, the
   * officer's death closing the screen, the icons' upkeep, then the speech typed or, for a vacant slot on the
   * information screen, the noise's words drawn. Returns whether the screen showed.
   */
  tick () {
    if (!this.open) return false
    if (this.view) this.viewDroid()
    const state = this.state()
    const result = { sounds: [] }
    this.noiseSeed = null
    if (state.officerState !== undefined && [0x0e, 0x0f].includes(state.officerState & 0x1f)) {
      this.leave(result)
      this.finish(result)
      return true
    }
    this.update(state)
    if (this.mode === 1) {
      // The speech for a droid slot whose class is not negative (none for the officer or a droid being built)
      const cls = this.entity(state, this.slot).cls & 0xff
      if (this.slot && !(cls & 0x80)) this.speech.tick(1, this.view, state.counts)
    } else if ((this.entity(state, this.slot).state & 0xff) === 0xff) {
      // A vacant slot: the noise's words, and its sound on channel 1 unless it was the last placed there
      this.noiseSeed = this.random.x
      for (let i = 0; i < NOISE_WORDS; i++) this.random.next()
      this.emit('noise')
    } else if (this.slot) this.speech.tick(2, this.view, state.counts)
    this.finish(result)
    return true
  }

  // View Droid's camera: on a droid off screen, (map x - 120) & ~7 and map y - 96; on one with a record, play's
  // camera on it: y every tick, x re-aimed when 88 pixels out and moved 8 a tick
  viewDroid () {
    const d = this.droids.droid(this.slot)
    if (!d) return
    if (!d.record) {
      const x = Math.max(d.mapX - 120, 0) & ~7
      this.camera = { x, y: Math.max(d.mapY - 96, 0), target: x }
      return
    }
    const p = PROJECTION.toScreen(d.record.body.x, d.record.body.y, d.record.body.z)
    const c = this.camera || { x: Math.max(p.x - 120, 0) & ~7, y: 0, target: Math.max(p.x - 120, 0) & ~7 }
    c.y = Math.max(0, Math.min(0x780, p.y - 96))
    const t = Math.max(p.x - 120, 0) & ~7
    if (Math.abs(t - c.x) >= 88) c.target = t
    if (c.x < c.target) c.x = Math.min(c.target, c.x + 8)
    else if (c.x > c.target) c.x = Math.max(c.target, c.x - 8)
    c.x = Math.max(0, Math.min(0xf00, c.x))
    this.camera = c
  }

  snapshot () {
    const { mode, group, slot, view, help, orders, viewIcon, ordersGroup, viewGroup, count, camera, noiseSeed } = this
    return { mode, group, slot, view, help, orders, viewIcon, ordersGroup, viewGroup, count, camera: camera && Object.assign({}, camera), noiseSeed }
  }

  restore (s) {
    Object.assign(this, s, { camera: s.camera && Object.assign({}, s.camera) })
  }
}
