// The HUD's ten droid slots (once a tick; notes/ui.md "The bottom HUD panels"). Each slot shows its
// droid's model face, or the slot's empty picture when it has no droid. The face is drawn through its own mask
// (colour 0 shows what is beneath) and recoloured as a whole:
//
//   under construction, or a droid not active (its entity $FF): a silhouette in colour 6
//   the selected slot on the map, information and factory screens (modes 1, 2, 4): colour 2
//   out of control (the first rogue counter / 32 - 1 slots while the factory fails): colour 4
//   health, power or morale below $60: blank (colour 0) while bit 3 of the tick counter is clear
//
// later ones winning. A slot is drawn only when its picture changes (and on the next tick too: a counter of 1),
// and every tick while one of those looks applies, so what is on the screen stays until drawn over, as on the
// original's screen. The slots are kept on a layer of their own over the HUD.

// Palette B (the bottom HUD), the colours the slots are recoloured to
const COLOURS = { 0: '#000000', 2: '#cccccc', 4: '#22aa22', 6: '#888888' }
// The original's "always draw" marker for the last picture ($2E)
const FORCE = 0x2e
// The faces are drawn one pixel right of the original's place, to sit centred in their pods
const NUDGE = 1

export class Slots {
  /**
   * @param {HTMLImageElement} faces slot-faces.png: images 1-8 the models, 9 and 10 the empty pods, 16 by 16
   * @param {Array} positions [x, y] of slots 1-10 (index 0 unused)
   * @param {Array} empties each slot's empty picture (9 or 10)
   */
  constructor (faces, positions, empties, document) {
    this.faces = faces
    this.positions = positions
    this.empties = empties
    this.layer = document.createElement('canvas')
    this.layer.width = 320
    this.layer.height = 200
    this.context = this.layer.getContext('2d')
    this.scratch = document.createElement('canvas')
    this.scratch.width = this.scratch.height = 16
    // Nothing yet: the HUD shows through (its pods as the original's screen has them, tools/slot_base.py), and a
    // face is drawn through its mask onto that; each slot's record: last picture 0, counter 1
    this.records = []
    for (let n = 1; n <= 10; n++) this.records[n] = { last: 0, counter: 1 }
  }

  /**
   * One pass of the slots. `slot(n)` gives { cls, state, stats } for droid n: cls the class byte (model 1-8,
   * bit 7 under construction, $FF none), state the entity state ($FF none). `selecting` is modes 1, 2 or 4,
   * `selected` the chosen slot, `rogue` the factory's rogue counter, `tick` the tick counter.
   */
  tick (slot, selecting, selected, rogue, tick) {
    let left = rogue >> 5
    for (let n = 1; n <= 10; n++) {
      const d = slot(n)
      const r = this.records[n]
      let silhouette = false
      let chosen = false
      let blank = false
      if (left) left--
      let rogueLook = left !== 0
      let last = r.last
      let image
      if (d.state === 0xff && d.cls === 0xff) {
        image = this.empties[n - 1]
        rogueLook = false
      } else {
        if (d.state === 0xff) silhouette = true
        image = d.cls
        if (selecting) {
          chosen = selected === n
          last = FORCE
        }
        if (d.stats[0] < 0x60 || d.stats[1] < 0x60 || d.stats[2] < 0x60) {
          last = FORCE
          blank = !(tick & 8)
        }
        if (rogueLook) last = FORCE
      }
      r.last = image
      if (image !== last) r.counter = 1
      if (r.counter < 0) continue
      r.counter--
      if (image & 0x80) silhouette = true
      let colour = null
      if (silhouette) colour = 6
      if (chosen) colour = 2
      if (rogueLook && d.cls !== 0xff) colour = 4
      if (blank) colour = 0
      this.paint(n, image & 0x7f, colour)
    }
  }

  // Picture `image` at slot n through its mask, in its own colours or all in one
  paint (n, image, colour) {
    const s = this.scratch.getContext('2d')
    s.globalCompositeOperation = 'source-over'
    s.clearRect(0, 0, 16, 16)
    s.drawImage(this.faces, (image - 1) * 16, 0, 16, 16, 0, 0, 16, 16)
    if (colour !== null) {
      s.globalCompositeOperation = 'source-in'
      s.fillStyle = COLOURS[colour]
      s.fillRect(0, 0, 16, 16)
    }
    const [x, y] = this.positions[n]
    this.context.drawImage(this.scratch, x + NUDGE, y)
  }

  draw (context) {
    context.drawImage(this.layer, 0, 0)
  }
}
