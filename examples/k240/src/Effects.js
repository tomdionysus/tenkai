// What the page shows and sounds of the server's happenings on the asteroid watched: explosions playing their frames
// on a cell (a building lost, a ship destroyed, a warhead), hits sparkling, guns and launches heard, the nuclear flash.
// Each lives a few frames; the MainView draws those of the asteroid shown.

export class Effects {
  /**
   * @param {object} options
   * @param {Gui} options.gui
   */
  constructor ({ gui }) {
    this.gui = gui
    this.list = []
    this.flash = 0
  }

  // The effects' sounds: the guns, a warhead, the nuclear flash, a launch (by the callers that play them)
  static get SOUNDS () { return { laser: 12, cannon: 13, warhead: 18, flash: 20, launch: 16 } }
  static get EXPLOSIONS () { return [8, 9, 10, 11] }

  /** A happening from the server. */
  happen (h) {
    const watched = this.gui.session.watching
    if (!watched || watched.slot !== h.slot) return
    const S = Effects.SOUNDS
    switch (h.kind) {
      case 'explosion':
        // A colony's buildings blown up come with the frame and sound the server drew (none for all but a building's first cell)
        this.list.push({ picture: 'explosion', cell: h.cell, height: h.height || 0, frame: h.frame || 0, frames: 8 })
        if (h.sound) this.gui.effect(h.sound)
        else if (h.sound === undefined) this.gui.effect(Effects.EXPLOSIONS[Math.floor(this.gui.fraction() * 4)])
        break
      case 'hit':
        this.list.push({ picture: 'sparkle', cell: h.cell, height: h.height || 0, frame: 0, frames: 4 })
        break
      case 'warhead':
        this.list.push({ picture: 'blast', cell: h.cell, height: 0, frame: 0, frames: 4 })
        this.gui.effect(S.warhead)
        break
      case 'shot':
        this.gui.effect(h.gun === 5 ? S.laser : S.cannon)
        break
      case 'launch':
        this.gui.effect(S.launch)
        break
      case 'flash':
        this.flash = 6
        this.gui.effect(S.flash)
        break
    }
  }

  /** A frame on: each effect's next picture; the finished ones gone. */
  step () {
    for (const e of this.list) e.frame++
    this.list = this.list.filter((e) => e.frame < e.frames * 2)
    if (this.flash > 0) this.flash--
  }

  /** The effects on a cell: { picture name, height }. */
  at (row, column, types) {
    const out = []
    for (const e of this.list) {
      if (e.cell[0] !== row || e.cell[1] !== column) continue
      const t = Object.values(types).find((x) => x.label === e.picture)
      if (t) out.push({ name: t.frames[Math.min(t.frames.length - 1, e.frame >> 1)], height: e.height })
    }
    return out
  }
}
