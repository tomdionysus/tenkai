// The map screen (the original's mode 1) and the droid information screen (mode 2), drawn as the original draws
// them (notes/screens.md; tools/screens.py compose() is the checked description this follows) and run with the
// original's own state: the mode, the hotspot group (1 normal, 2 picking a room for orders), the selected slot,
// the room under the pointer, View Droid, the icons' looks ('?', '>' and 'V') and the two icon hotspots that can
// be switched off ('>' and 'V').
//
// Everything in the view is drawn again each tick, into a picture of palette numbers (the back buffer), in the
// original's order:
//
//   mode 1 (the background, then the overlay): the plan; the zones holding aliens recoloured; while
//     picking, the room under the pointer flashing; the markers of entities 0-13; the dots of the aliens
//     eating through the hull; the speech (small font); the face; the icons;
//     while picking, the room's name. With View Droid on, only the speech, face and icons, over the
//     station view drawn as in play.
//   mode 2 (the background, then the overlay): the view cleared; for a vacant slot the noise (words from the
//     game's generator) and the icons;
//     otherwise the speech (large font), the face, the icons, the labels and values and the three bars
//    .
//

import { IndexedSurface, Hotspots } from '../../../index.js'
import { ScreenText } from '../common/ScreenText.js'
import { ViewPicture } from './ViewPicture.js'
import { StatBars } from './StatBars.js'
import { BackBuffer } from './BackBuffer.js'
import { Random } from '../common/Random.js'

const VIEW = { x: 32, y: 7, width: 256, height: 128 }
// A pixel the screen leaves alone (View Droid: the station view shows through)
// Back buffer offsets (160 bytes a line, 8 bytes per 16 pixels, the odd byte the right 8 pixels)
const SPEECH_SMALL = 0x4b19 // first character (64, 120)
const SPEECH_LARGE = 0x16a1 // (72, 36)
const ROOM_NAME = 0x7b9 // first character (128, 12)
const FACE = { 1: 0x3fd0, 2: 0x1410 } // (32, 102), (32, 32)
const BARS = [0x4138, 0x4778, 0x4db8] // (112, 104), (112, 114), (112, 124)

export class Screens {
  /**
   * @param {object} images { plan (screens-map.png: the map screen's top 135 lines, the plan in the view),
   *   icons, markers, faces (screens-*.png), small, large (font-small.png, font-large.png) }
   * @param {object} data data/screens.json
   * @param {object} game What the screens need from the game:
   *   `speech` the selected droid's report as typed so far (`typed`: { glyphs, count }, or null),
   *   `texts` (messages.json text: the screens' text table), `word(n)` (the word table, with the current
   *   officer's name 48, rank 51 and title 63 as the game rewrites them)
   * @param {MapScreenState|function} state The screens' state, as the station runs it for this player (or a function
   *   that finds it: the player's seat may come later)
   * @param {StatBars} statBars The bars' shown lengths, shared with the officer dossier
   */
  constructor (images, data, game, state, statBars = new StatBars(data.bars.colours)) {
    this.data = data
    this.game = game
    this.stateOf = typeof state === 'function' ? state : () => state
    // The back buffer's view (src/ViewPicture.js: its surface, the fonts and the drawing shared with the menu and
    // the scanner), and the screens' own pictures as palette numbers
    this.picture = new ViewPicture({ icons: images.icons, small: images.small, large: images.large }, data.palette)
    this.plan = IndexedSurface.fromImage(images.plan, this.picture.palette, VIEW).pixels
    this.icons = this.picture.icons
    this.markerImages = this.picture.indexed(images.markers)
    this.faces = this.picture.indexed(images.faces)
    // Nothing under the pointer
    this.room = 0xff
    // Hotspots 33-43: the markers of entities 0-10, moved onto them each tick of the map (null: off)
    this.markerSpots = new Array(11).fill(null)
    this.statBars = statBars
    this.spots = this.hotspots()
    this.hit = null
  }

  /** A hotspot of the original's lists ({ x0, x1, y0, y1 }, both ends in) as a box; none as an empty one. */
  static box (h) {
    return h ? { x: h.x0, y: h.y0, width: h.x1 - h.x0 + 1, height: h.y1 - h.y0 + 1 } : { x: 0, y: 0, width: 0, height: 0 }
  }

  // The view's palette numbers (-1 where nothing is drawn)
  get pixels () { return this.picture.surface.pixels }

  /** The bars' shown lengths (health, power, morale), stepping towards value / 2. */
  get bars () { return this.statBars.lengths }
  set bars (lengths) { this.statBars.lengths = lengths }

  // The screens' state (MapScreenState)
  get s () {
    return this.stateOf()
  }

  /** Mode 1 or 2 is showing. */
  get open () {
    return this.s.mode === 1 || this.s.mode === 2
  }

  /** The selected slot; View Droid on. */
  get slot () { return this.s.slot }
  get view () { return this.s.view }

  // ---- what the original does on clicks and keys ----

  /**
   * A press of a mouse button at (x, y) (tested on this screen's hotspots: Q 13, '?' 30, '>' 31, 'V' 32, the
   * markers 33-43, the rooms 45-78, the first one holding the pointer and answering the group). The game tries
   * its own first: the HUD's slots, scanner, lifeforce and message line (hotspots 0-12) come before these.
   * @returns {object|null} null when no hotspot answered, otherwise the station's action for it ({ map: name, ...,
   *   click: true }: src/Station.js act)
   */
  click (x, y) {
    if (!this.open) return null
    this.hit = null
    this.spots.click(x, y)
    return this.hit ? Object.assign({ click: true }, this.hit) : null
  }

  /**
   * The hotspots this screen owns (Tenkai's Hotspots, by box), in list order: each enabled while its group is in
   * the screen's group mask and it is within the list's size, the markers where they were moved last tick.
   */
  hotspots () {
    const spots = new Hotspots()
    const at = (n) => Screens.box(this.data.hotspots.find((h) => h.n === n))
    const add = (box, group, action) => spots.add({ box, enabled: () => !!(group() & this.s.group), onClick: () => { this.hit = action() } })
    add(at(13), () => 0xff, () => ({ map: 'leave' }))
    add(at(30), () => 3, () => ({ map: 'info' }))
    add(at(31), () => this.s.ordersGroup, () => ({ map: 'pickRoom' }))
    add(at(32), () => this.s.viewGroup, () => ({ map: 'toggleView' }))
    this.markerSpots.forEach((m, e) => {
      add(() => Screens.box(this.markerSpots[e]), () => (this.markerSpots[e] && 33 + e <= this.s.count ? 0xfd : 0), () => ({ map: 'choose', n: e }))
    })
    this.data.rooms.forEach((room, i) => {
      add(Screens.box(room), () => (45 + i <= this.s.count ? 2 : 0), () => ({ map: 'order', zone: room.zone }))
    })
    return spots
  }

  // ---- each tick ----

  /**
   * Each tick while mode 1 or 2 shows, after the station's step (MapScreenState.tick): the screen drawn into the
   * back buffer as the original draws it.
   * @param {object} state The game this tick (Station.screenState), with the pointer:
   *   `tick` the pass counter (as the drawing reads it),
   *   `pointer` { x, y } (the pointer's top left on the screen),
   *   `entities` the entity table's first 14 (0 the officer, 1-10 the droids, 11-13 the plasmozombs), each
   *     { state ($FF none, 7 in the factory), zone, destination, mapX, mapY (the map picture's pixel), cls (the
   *     class byte: 0 the officer, 1-8 the model, bit 7 being built, 9 and up the plasmozombs), stats ([health,
   *     power, morale]) },
   *   `hull` the aliens eating through the hull (state 1) as [{ mapX, mapY }],
   *   `counts` the 34 zones' alien counts (2 an alien),
   *   `suit` the officer in his spacesuit, `officer` the officer under control (0-2)
   */
  drawTick (state) {
    if (!this.open) return
    const tick = state.tick & 0xffff
    const v = this.pixels
    if (this.s.mode === 1) {
      if (this.s.view) this.picture.surface.clear()
      else {
        v.set(this.plan)
        // Zones holding aliens, by their count (2 an alien): colour 14 up to 16, 10 up to 32, then 9
        for (let z = 0; z < 34; z++) {
          const n = state.counts[z] || 0
          if (n) this.recolour(z, n <= 16 ? 1 : n <= 32 ? 5 : 6)
        }
        // While picking, the first room holding the pointer flashes, colour 15 - (tick & 7)
        if (this.s.group === 2) {
          this.room = 0xff
          const p = state.pointer || { x: -1, y: -1 }
          const r = this.data.rooms.find((h) => p.x >= h.x0 && p.x <= h.x1 && p.y >= h.y0 && p.y <= h.y1)
          if (r) {
            this.room = r.zone
            this.recolour(r.zone, tick & 7)
          }
        }
        this.drawMarkers(state, tick)
        this.drawHull(state)
      }
      // The speech for a droid slot whose class is not negative (none for the officer or a droid being built)
      const cls = this.s.entity(state, this.s.slot).cls & 0xff
      if (this.s.slot && !(cls & 0x80)) {
        const t = this.game.speech.typed
        if (t) this.drawSmall(t.glyphs, t.count, SPEECH_SMALL, true, tick)
      }
      this.drawFace(state, FACE[1])
      this.drawIcons()
      if (this.s.group === 2 && this.room !== 0xff) {
        const { glyphs } = ScreenText.expand(this.word(this.room), this.textContext(state, false))
        this.drawSmall(glyphs, 0x7f, ROOM_NAME, false, tick)
      }
    } else {
      v.fill(0)
      if ((this.s.entity(state, this.s.slot).state & 0xff) === 0xff) {
        // A vacant slot: a word of the game's generator for each 16 pixels of the view, the same in all four planes
        // (colour 0 or 15), the words the station drew this tick
        if (this.s.noiseSeed !== null) {
          const random = new Random()
          random.x = this.s.noiseSeed
          for (let y = 0; y < VIEW.height; y++) {
            for (let g = 0; g < 16; g++) {
              const w = random.next()
              for (let k = 0; k < 16; k++) v[y * VIEW.width + g * 16 + k] = (w >> (15 - k)) & 1 ? 15 : 0
            }
          }
        }
        this.drawIcons()
      } else {
        if (this.s.slot) {
          const t = this.game.speech.typed
          if (t) this.drawLarge(t.glyphs, t.count, SPEECH_LARGE, 15, true, tick)
        }
        this.drawFace(state, FACE[2])
        this.drawIcons()
        this.drawTexts(state, tick)
        this.drawBars(state)
      }
    }
  }

  /** Every frame: the view's picture, in the 320 by 200 screen (the old frame's corner piece no longer drawn). */
  draw (context) {
    if (!this.open) return
    this.picture.draw(context)
  }

  // ---- the drawing ----

  set (x, y, c) {
    this.picture.set(x, y, c)
  }

  // In zone z's rectangle, every pixel with plane 3 set becomes colour 8 | (~d2 & 7)
  recolour (z, d2) {
    const r = this.data.zones[z]
    const c = 8 | (~d2 & 7)
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + r.width; x++) {
        const i = (y - VIEW.y) * VIEW.width + (x - VIEW.x)
        if (x < VIEW.x + VIEW.width && y < VIEW.y + VIEW.height && this.pixels[i] >= 0 && this.pixels[i] & 8) this.pixels[i] = c
      }
    }
  }

  // Entities 0-13 but those in the factory (7) or none ($FF), 8 by 8 at the map position / 16 less (4, 8);
  // the selected one a silhouette in colour 11, 12, 13, 12 by (tick >> 1) & 3. Entities 0-10 move their
  // hotspot (33 + entity) onto the marker, a line lower than the picture.
  drawMarkers (state, tick) {
    for (let e = 0; e < 14; e++) {
      const en = this.s.entity(state, e)
      const s = en.state & 0xff
      if (s === 7 || s === 0xff) {
        if (e <= 10) this.markerSpots[e] = null
        continue
      }
      const px = Math.min(248, Math.max(0, (Math.max(0, en.mapX) >> 4) - 4))
      const py = Math.min(120, Math.max(0, (Math.max(0, en.mapY) >> 4) - 8))
      if (e <= 10) this.markerSpots[e] = { x0: 32 + px, x1: 40 + px, y0: 8 + py, y1: 16 + py }
      let n
      if (e === 0 && state.suit) n = 0
      else {
        const cls = (en.cls << 24) >> 24
        // (a negative class would read past the images: not drawn)
        if (cls < 0) continue
        n = 1 + Math.min(cls, 9)
      }
      let colour = null
      if (e === this.s.slot) {
        const k = (tick >> 1) & 3
        colour = k === 0 ? 11 : k === 2 ? 13 : 12
      }
      const m = this.markerImages
      for (let r = 0; r < 8; r++) {
        for (let b = 0; b < 8; b++) {
          const c = m.pixels[r * m.width + n * 8 + b]
          if (c >= 0) this.set(32 + px + b, 7 + py + r, colour === null ? c : colour)
        }
      }
    }
  }

  // The aliens eating through the hull, 2 by 2 in colour 10 at the map position / 16 (the last column of
  // a 16-pixel group drawn a pixel to the left)
  drawHull (state) {
    for (const a of state.hull || []) {
      const x = Math.min(248, Math.max(0, a.mapX) >> 4)
      const y = Math.min(120, Math.max(0, a.mapY) >> 4)
      const x0 = (x & 15) === 15 ? x - 1 : x
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) this.set(32 + x0 + dx, 7 + y + dy, 10)
    }
  }

  // The selected slot's face, colour 0 transparent: the officer's portrait for class 0, none for
  // a negative class (being built, or no droid), the model's face otherwise
  drawFace (state, offset) {
    const cls = this.s.entity(state, this.s.slot).cls & 0xff
    if (cls & 0x80) return
    const n = cls === 0 ? 8 + (state.officer || 0) : cls - 1
    const [x0, y0] = BackBuffer.xy(offset)
    const f = this.faces
    for (let r = 0; r < 32; r++) {
      for (let b = 0; b < 32; b++) {
        const c = f.pixels[r * f.width + n * 32 + b]
        if (c >= 0) this.set(x0 + b, y0 + r, c)
      }
    }
  }

  // The screen's icon list: '?', '>', 'V' and Q, 16 by 16, opaque
  drawIcons () {
    const list = this.data.icons.modes012
    const numbers = [this.s.help, this.s.orders, this.s.viewIcon, list[3].icon]
    list.forEach((at, i) => {
      const n = numbers[i]
      for (let r = 0; r < 16; r++) {
        for (let b = 0; b < 16; b++) {
          const c = this.icons.pixels[r * this.icons.width + n * 16 + b]
          this.set(at.x + b, at.y + r, c < 0 ? 0 : c)
        }
      }
    })
  }

  // The small font's text at a back buffer offset (src/ViewPicture.js)
  drawSmall (glyphs, count, offset, cursor, tick) {
    this.picture.drawSmall(glyphs, count, offset, cursor, tick)
  }

  // The large font's text at a back buffer offset (src/ViewPicture.js)
  drawLarge (glyphs, count, offset, colour, cursor, tick) {
    this.picture.drawLarge(glyphs, count, offset, colour, cursor, tick)
  }

  word (n) {
    return this.game.word(n)
  }

  // What the texts' special characters read: the selected slot's entity
  textContext (state, cursor) {
    const e = this.s.entity(state, this.s.slot)
    return { word: (k) => this.word(k), text: (k) => this.game.texts[k], slot: this.s.slot, zone: e.zone, destination: e.destination, cls: e.cls & 0xff, cursor }
  }

  // The labels (texts 8-14; NAME and RANK for the officer) then the values: the number word, the model,
  // the location and the orders (the state's text: $11 115, 8 and up state + 80, standing by among aliens 25,
  // otherwise state + 18); for the officer his name, rank, location and IN COMMAND
  drawTexts (state, tick) {
    const e = this.s.entity(state, this.s.slot)
    const labels = this.data.texts.labels.map((t) => ({ ...t }))
    const values = this.data.texts.values.map((t) => ({ ...t }))
    if (this.s.slot === 0) {
      labels[0].text = 116
      labels[1].text = 117
      values[0].text = 59
      values[1].text = 61
      values[3].text = 118
    } else {
      labels[0].text = 8
      labels[1].text = 9
      values[0].text = 15
      values[1].text = 16
      const s = e.state & 0xff
      const signed = (s << 24) >> 24
      let t
      if (s === 0x11) t = 115
      else if (signed >= 8) t = s + 80
      else t = (s === 1 && state.counts[e.zone] ? 7 : s) + 18
      values[3].text = t
    }
    const context = this.textContext(state, false)
    for (const t of [...labels, ...values]) {
      const { glyphs } = ScreenText.expand(this.game.texts[t.text], context)
      this.drawLarge(glyphs, 0x77f, parseInt(t.offset.slice(1), 16), t.colour & 15, false, tick)
    }
  }

  // Health, power and morale (the slot's stats record) as bars from x 112 (src/StatBars.js)
  drawBars (state) {
    const stats = this.s.entity(state, this.s.slot).stats || [0, 0, 0]
    this.statBars.draw(stats, BackBuffer.xy(BARS[0])[0], BARS.map((o) => BackBuffer.xy(o)[1]), (x, y, c) => this.set(x, y, c))
  }
}
