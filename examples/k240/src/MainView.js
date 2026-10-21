// The asteroid view as the original draws it each frame, from the state the server sent: the asteroid (its surface
// and buildings, or in the overlay its flat map of tiles, in the view's rotation), the ships over it and on it, the fires, vortices and
// falling warheads, the transporter parked top left, the selected building and its slot button bottom right, the
// buttons taken out of the menus, the status line (the money and the date in turn), the message line and the pause.

import { SpaceView } from './SpaceView.js'

export class MainView {
  /**
   * @param {object} options
   * @param {Pictures} options.pictures
   * @param {AsteroidPainter} options.asteroid
   * @param {WindowArt} options.art
   * @param {TextPainter} options.text
   * @param {object} options.layout screens.json
   * @param {object} options.rules rules.json (the space view's dock)
   */
  constructor ({ pictures, asteroid, art, text, layout, rules = null }) {
    this.pictures = pictures
    this.asteroid = asteroid
    this.art = art
    this.text = text
    this.layout = layout
    this.types = pictures.groups.space.types
    this.spaceView = new SpaceView({ pictures, rules })
  }

  // Where the selected building stands and its slot button; the status line
  static get SELECTED () { return { x: 296, y: 164 } }
  static get SLOT () { return { x: 288, y: 174 } }
  static get STATUS () { return { y: 190, money: 252, date: 268, every: 100 } }
  static get PARKED () { return { x: 24, y: 12 } }
  // The Imperial transporter while it waits over the asteroid to be loaded
  static get IMPERIAL () { return { x: 200, y: 8, w: 48, h: 32 } }

  /** A ship's or object's picture: its type's frames, by facing (the eight facings turned with the view). */
  shipPicture (code, facing, race, rotation = 0) {
    const t = this.types[code]
    if (!t) return null
    const rotations = this.asteroid.rotations
    const turned = t.frames.length === 8 && rotations ? rotations.facing(rotation, facing || 0) : (facing || 0)
    const name = t.frames[turned % t.frames.length]
    return race ? name.replace('{race}', race) : name
  }

  /**
   * The whole view.
   * @param {IndexedSurface} frame
   * @param {object} state The server's view for the player
   * @param {object} ui The page's own: { mode, frames, slot, raceKey, message, extracted, paused, version }
   */
  paint (frame, state, ui) {
    const a = state && state.watching
    frame.clear()
    if (!a) return
    const surface = a.surface
    const rotation = ui.rotation || 0
    if (ui.mode === 'space') this.spaceView.paint(frame, a, ui)
    else if (ui.mode === 'overlay') this.overlay(frame, surface, rotation)
    else {
      this.asteroid.background(frame, surface, rotation)
      const ships = (a.ships || []).slice()
      const effects = a.effects || []
      const falling = a.falling || []
      this.asteroid.cells(frame, surface, (r, c) => {
        for (const s of ships) if (s.cell[0] === r && s.cell[1] === c && !MainView.parked(s)) this.ship(frame, s, ui)
        if (ui.frames & 1) for (const e of effects) if (e.kind === 'fire' && e.cell[0] === r && e.cell[1] === c) this.object(frame, 'space.fireMarker', r, c, 0, rotation)
        for (const e of effects) if (e.kind !== 'fire' && e.cell[0] === r && e.cell[1] === c) this.object(frame, this.shipPicture(e.kind === 'vortex' ? 47 : 73, e.age >> 2), r, c, 0, rotation)
        for (const f of falling) if (f.cell[0] === r && f.cell[1] === c) this.object(frame, 'space.missileSmall1', r, c, f.height, rotation)
        if (ui.effects) for (const e of ui.effects.at(r, c, this.types)) this.object(frame, e.name, r, c, e.height, rotation)
      }, rotation)
      if (ui.effects && ui.effects.flash) frame.fill(0, 0, 320, 200, 12)
    }
    if (a.transporter) this.pictures.draw(frame, 'space.tetracorpShip', MainView.IMPERIAL.x, MainView.IMPERIAL.y)
    if ((a.ships || []).some((s) => MainView.parked(s))) this.pictures.draw(frame, 'space.imperialTransporter', MainView.PARKED.x, MainView.PARKED.y)
    this.selected(frame, state, ui)
    for (const b of ui.extracted || []) if (b.icon) this.art.button(frame, b.icon, b.x, b.y, { window: false, pressed: b.pressed })
    this.status(frame, state, ui)
    if (ui.version) ui.version.lines.forEach((line, i) => this.text.draw(frame, line, ui.version.x, ui.version.y + 10 * i, { colour: 12, font: 'game', window: false }))
  }

  /** The player's transporter waiting over its asteroid is shown parked top left, not at a cell. */
  static parked (s) {
    return s.owner === 'player' && s.code === 55 && !s.busy && !s.fleet
  }

  /** A thing standing on (or above) a cell: its picture's anchor at the cell's place, raised by its height. */
  object (frame, name, row, column, height, rotation = 0) {
    if (!name) return
    const place = this.asteroid.placeOf(row, column, rotation)
    if (!place) return
    this.pictures.place(frame, name, place.x, place.y - height)
  }

  ship (frame, s, ui) {
    const rotation = ui.rotation || 0
    const name = this.shipPicture(s.code, s.facing, ui.raceKey, rotation)
    this.object(frame, name, s.cell[0], s.cell[1], s.landed ? 0 : s.height, rotation)
  }

  /** The overlay: each cell a flat diamond of its kind (ground, rock, building). */
  overlay (frame, surface, rotation = 0) {
    frame.clear()
    this.asteroid.inOrder(surface.tiles.length, surface.tiles[0].length, rotation, (r, c, p) => {
      const t = surface.tiles[r][c]
      if (!t) return
      const kind = surface.buildings[r][c] ? 'surfaceMap.building' : t >= 45 && t <= 47 ? 'surfaceMap.plain' : 'surfaceMap.ore'
      this.pictures.draw(frame, kind, p.x, p.y)
    })
  }

  /** The slot's building and its button with the slot's digit. */
  selected (frame, state, ui) {
    const keys = state.corporation ? state.corporation.quickKeys : []
    const name = keys[ui.slot]
    const tiles = this.pictures.groups.surface.buildings
    const entry = name && Object.values(tiles).find((b) => b.name === name)
    if (entry) this.pictures.place(frame, entry.picture, MainView.SELECTED.x, MainView.SELECTED.y)
    const s = MainView.SLOT
    this.art.button(frame, 9, s.x, s.y, { window: false, pressed: ui.slotPressed })
    this.text.draw(frame, String(ui.slot), s.x + 13, s.y + 3, { colour: 12, font: 'game', window: false })
  }

  /** The bottom line: the message if one shows, else the money and the date in turn; the pause. */
  status (frame, state, ui) {
    const st = MainView.STATUS
    if (ui.paused) {
      this.text.draw(frame, this.text.text(557), 16, st.y, { colour: 12, font: 'game', window: false })
      return
    }
    if (ui.message) {
      this.text.draw(frame, ui.message, 0, st.y, { colour: 12, font: 'game', window: false })
      return
    }
    if (state.watching && state.watching.stasis) this.text.draw(frame, this.text.text(106), 200, 4, { colour: 11, font: 'game', window: false })
    if (Math.trunc(ui.frames / st.every) % 2 === 0) {
      const money = String(state.corporation ? state.corporation.money : 0).padStart(7, ' ')
      this.text.draw(frame, 'CD: ' + money, st.money, st.y, { colour: 12, font: 'game', window: false })
    } else {
      const d = state.date ? state.date.replace(/\.(\d+)$/, '-$1') : ''
      this.text.draw(frame, d, st.date, st.y, { colour: 12, font: 'game', window: false })
    }
  }
}
