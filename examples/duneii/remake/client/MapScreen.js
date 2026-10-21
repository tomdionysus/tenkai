// The map of Dune between missions, as the original shows it (OpenDUNE's GUI_StrategicMap_Show and its helpers; the
// Amiga's pictures and colours; no capture of the original's yet, TODO/ACTIVE/03h): the map machine's frame (MAPMACH.CPS)
// with the house's emblem in both bottom corners. After the first mission's win, the planet (PLANET.CPS) and the
// whole of Dune (DUNEMAP.CPS) dissolve in, told in the text strip below the map. Then the map of regions (DUNERGN.CPS)
// with each house's regions of the missions before in its colours; after a win, each house's new regions dissolve in
// one by one, each told in the strip. Last, "Select your next region", with a flashing arrow on each region offered:
// a click on one blinks it four times and chooses it. Everything is the original's tick for tick: a dissolve a row
// of the picture a tick (or all at once), the strip scrolling a line every 3 ticks, the arrows flashing every 7.
// The regions offered come from the server (the campaign's map); this screen only draws and asks.

import { Dissolve, IndexedSurface } from '../../../../index.js'
import { ModalScreen } from './ModalScreen.js'

export class MapScreen extends ModalScreen {
  /**
   * @param {object} options
   * @param {GameEngine} options.engine
   * @param {Layout} options.layout
   * @param {Palette} options.palette The game palette
   * @param {object} options.art The map of Dune's pictures (CampaignArt.map)
   * @param {object} options.regions REGION?.INI by house letter
   * @param {object} options.strings DUNE.ENG
   * @param {IndexedFont} options.messageFont
   * @param {Orders} options.orders
   */
  constructor ({ engine, layout, orders, palette, art, regions, strings, messageFont }) {
    super({ engine, layout, orders, width: 320, height: 200, palettes: { palette, regions: [] }, holds: false })
    this.art = art
    this.regions = regions
    this.strings = strings
    this.messageFont = messageFont
    /** What is drawn before it is shown (the original's SCREEN_1) */
    this.back = new IndexedSurface({ width: 320, height: 200 })
    /** The text strip's scratch: the new line above the old, scrolled through the strip's window */
    this.strip = new IndexedSurface({ width: MapScreen.STRIP.width, height: 35 })
    this.script = null
    this.arrows = []
    this.clicked = null
  }

  // The map's area on the screen, and where a region's piece is placed from (REGION?.INI's PIECES are from here)
  static get AREA () { return { x: 8, y: 24, width: 304, height: 120 } }
  // The planet's colours after the map's (32-63): the Amiga's 32 can't hold both, and the map dissolves in over the
  // planet (the original's way of showing both not yet checked)
  static get PLANET () { return IndexedSurface.table([...Array(31).keys()].map((i) => i + 1), [...Array(31).keys()].map((i) => i + 33)) }
  // The strip's text colour: black (the PC's 12 is the Amiga strip's own colour; the original's not yet checked)
  static get INK () { return 0 }
  // The text strip: 14 lines at (64, 165), 192 wide, the text 3 lines down
  static get STRIP () { return { x: 64, y: 165, width: 192, height: 14, text: 3 } }
  // The house emblems' places in MAPMACH.CPS (56 x 40), copied to both bottom corners: Harkonnen's, Ordos's, the rest's
  static get EMBLEMS () { return { 0: { x: 0, y: 152 }, 2: { x: 8, y: 24 }, other: { x: 264, y: 152 } } }
  static get CORNERS () { return [{ x: 0, y: 152 }, { x: 264, y: 152 }] }
  // REGION?.INI's keys for the houses (the first three letters of their names), in house order
  static get KEYS () { return ['HAR', 'ATR', 'ORD', 'FRE', 'SAR', 'MER'] }
  // Each house's three colours on the map, light to dark (the pieces' colours 1-3 drawn in them)
  static get RAMPS () { return { 0: [17, 18, 19], 1: [5, 6, 7], 2: [21, 22, 23], other: [9, 10, 11] } }
  // DUNE.ENG: "Three Houses have come to Dune.", "To take control of the land.", "That has become divided.",
  // "Select your next region"
  static get STRINGS () { return { three: 283, control: 284, divided: 285, select: 286 } }

  /**
   * Shows the map.
   * @param {object} options
   * @param {number} options.house The player's house
   * @param {number} options.mission The mission to choose a region for (2-9)
   * @param {object} options.map The campaign's map: `{ won, offered: [{ region, arrow, x, y } or null] }`
   * @param {function} options.chosen Called with the region chosen
   */
  choose ({ house, mission, map, chosen }) {
    this.house = house
    this.ini = this.regions[{ 0: 'H', 1: 'A', 2: 'O' }[house]]
    this.chosen = chosen
    this.arrows = []
    this.clicked = null
    const colours = this.art.colours.concat(this.art.planetColours)
    this.colour(colours, new Array(colours.length).fill('#000000'))
    this.script = this.play(mission - 1, map)
    this.show()
  }

  click (x, y) {
    const p = this.local(x, y)
    const a = MapScreen.AREA
    if (this.arrows.length && p.x >= a.x && p.y >= a.y && p.x < a.x + a.width && p.y < a.y + a.height) {
      const r = this.art.click
      const region = r.regions[Math.floor((p.y - r.y) / r.scale) * r.width + Math.floor((p.x - r.x) / r.scale)]
      if (this.arrows.some((o) => o.region === region)) this.clicked = region
    }
    return true
  }

  update () {
    if (this.script && this.script.next().done) this.script = null
  }

  paint () {}

  /** The original's steps, a yield a tick. `campaign`: the original's campaignID (the mission less one). */
  * play (campaign, map) {
    const s = this.surface
    const a = MapScreen.AREA
    const art = this.art
    // The frame, the house's emblem in its corners, the map's area plain
    s.blit(art.frame, {})
    const emblem = MapScreen.EMBLEMS[this.house] || MapScreen.EMBLEMS.other
    for (const c of MapScreen.CORNERS) s.blit(art.frame, { sx: emblem.x, sy: emblem.y, w: 56, h: 40, dx: c.x, dy: c.y })
    s.fill(a.x, a.y, a.width, a.height, 12)
    this.back.blit(s, {})
    this.stripLines = 0
    yield * this.wait(16)
    const previous = campaign - (map.won ? 1 : 0)
    if (map.won && campaign === 1) {
      this.back.blit(art.planet, { sx: a.x, sy: a.y, w: a.width, h: a.height, dx: a.x, dy: a.y, map: MapScreen.PLANET })
      yield * this.text(this.strings[MapScreen.STRINGS.three])
      yield * this.dissolve(a, 0)
      yield * this.wait(120)
      this.back.blit(art.dunemap, { sx: a.x, sy: a.y, w: a.width, h: a.height, dx: a.x, dy: a.y })
      yield * this.text(this.strings[MapScreen.STRINGS.control])
      yield * this.dissolve(a, 1)
      yield * this.wait(60)
      yield * this.text(this.strings[MapScreen.STRINGS.divided])
    }
    // The regions held after the missions before, each in its house's colours
    this.back.blit(art.regions, { sx: a.x, sy: a.y, w: a.width, h: a.height, dx: a.x, dy: a.y })
    const owners = {}
    for (let g = 1; g <= previous; g++) {
      for (const house of [0, 1, 2, 4]) for (const region of this.held(house, g)) owners[region] = house
    }
    for (const region of Object.keys(owners)) this.piece(owners[region], Number(region))
    yield * this.dissolve(a, 0)
    this.back.blit(s, {})
    // After a win: each house's new regions, the player's first, each told and dissolving in
    if (map.won) {
      const group = this.ini['GROUP' + campaign] || {}
      for (let i = 0; i < 6; i++) {
        const house = (this.house + i) % 6
        for (const region of this.held(house, campaign)) {
          const told = group['ENGTXT' + region]
          if (told) yield * this.text(told)
          yield * this.dissolve(this.piece(house, region), 1)
        }
      }
      yield * this.text('')
    }
    this.arrows = map.offered.filter((r) => r)
    if (!this.arrows.length) return
    yield * this.text(this.strings[MapScreen.STRINGS.select])
    while (this.clicked === null) {
      this.drawArrows()
      yield
    }
    const region = this.clicked
    yield * this.text('')
    yield * this.blink(region)
    const chosen = this.chosen
    this.chosen = null
    if (chosen) chosen(region)
  }

  /** The regions a house took in a mission's group (GROUPn's ATR, HAR, ...). */
  held (house, group) {
    const list = (this.ini['GROUP' + group] || {})[MapScreen.KEYS[house]]
    return list ? list.split(',').map((v) => Number(v.trim())).filter((r) => r) : []
  }

  /** A region's piece drawn on the back in a house's colours; returns where. */
  piece (house, region, on = this.back) {
    const [x, y] = this.ini.PIECES[region].split(',').map((v) => Number(v.trim()))
    const sprite = this.art.pieces.get(region)
    const at = { x: x + MapScreen.AREA.x, y: y + MapScreen.AREA.y, width: sprite.width, height: sprite.height }
    on.blit(sprite, { dx: at.x, dy: at.y, map: this.ramp(house) })
    return at
  }

  /** Colours 1-3 as a house's three. */
  ramp (house) {
    const r = MapScreen.RAMPS[house] || MapScreen.RAMPS.other
    const map = IndexedSurface.table([1, 2, 3], r)
    return map
  }

  /** The back dissolving in over a rectangle of the screen: a row a tick, or (delay 0) all of it in a few. */
  * dissolve (rect, delay) {
    const d = new Dissolve(rect)
    while (!d.step(this.back, this.surface, delay ? 1 : 16)) {
      for (let i = 0; i < delay; i++) yield
      if (!delay) yield
    }
  }

  * wait (ticks) {
    for (let i = 0; i < ticks; i++) yield
  }

  /** A line of text in the strip, coming down into it over the line before, a line every 3 ticks. */
  * text (line) {
    const st = MapScreen.STRIP
    const s = this.strip
    const s0 = this.surface
    // The old line below, a fresh one above it in the strip's own colour, the text on it
    s.blit(s0, { sx: st.x, sy: st.y, w: st.width, h: st.height, dx: 0, dy: 21 })
    s.fill(0, 7, st.width, st.height, s.get(0, 21))
    this.messageFont.draw(s, line, 0, 7 + st.text, { colours: { 1: MapScreen.INK }, spacing: -1 })
    for (let y = 20; y > 7; y--) {
      s0.blit(s, { sx: 0, sy: y, w: st.width, h: st.height, dx: st.x, dy: st.y })
      yield * this.wait(3)
    }
  }

  /** The arrows on the regions offered, flashing through the house's colours every 7 ticks. */
  drawArrows () {
    this.arrowTicks = (this.arrowTicks || 0) + 1
    const ramp = MapScreen.RAMPS[this.house] || MapScreen.RAMPS.other
    const state = Math.floor(this.arrowTicks / 7) % 4
    const map = IndexedSurface.table([1], [[1, ramp[0], ramp[1], ramp[0]][state]])
    for (const o of this.arrows) this.surface.blit(this.art.arrows.get(o.arrow), { dx: o.x, dy: o.y, map })
  }

  /** The region chosen: the other arrows gone, then it blinks lit and plain four times, 20 ticks each. */
  * blink (region) {
    for (const o of this.arrows) if (o.region !== region) this.surface.blit(this.back, { sx: o.x, sy: o.y, w: 16, h: 16, dx: o.x, dy: o.y })
    const plain = new IndexedSurface({ width: 320, height: 200 })
    plain.blit(this.surface, {})
    const lit = new IndexedSurface({ width: 320, height: 200 })
    lit.blit(this.surface, {})
    const at = this.piece(this.house, region, lit)
    for (const o of this.arrows) if (o.region === region) lit.blit(this.art.arrows.get(o.arrow), { dx: o.x, dy: o.y, map: this.ramp(this.house) })
    for (let i = 0; i < 4; i++) {
      this.surface.blit(i % 2 === 0 ? lit : plain, { sx: at.x, sy: at.y, w: at.width, h: at.height, dx: at.x, dy: at.y })
      yield * this.wait(20)
    }
  }
}
