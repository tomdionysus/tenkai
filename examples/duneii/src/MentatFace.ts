// A Mentat's face coming alive, as the original animates it (OpenDUNE's GUI_Mentat_Animation; the Amiga's positions
// and shapes are the PC's, checked against the emulator's captures): eyes that glance about and blink at random and
// look towards the pointer when it is near, a mouth that moves at random while the Mentat speaks, and the "other"
// (Cyril's book, the Ordos Mentat's ring) moved now and then. Each part is a shape of MENSHP?.SHP drawn over the
// background at its place: eyes 0-4 (ahead, left, right, half closed, closed), mouths 5-9, the shoulder 10 (drawn
// over the picture), the other 11-14.

import type { IndexedSheet, IndexedSurface } from '../../../index.ts'

/** Where a Mentat's eyes, mouth, other part and shoulder go: [x, y] each. */
export interface FacePlaces {
  eyes: [number, number]
  mouth: [number, number]
  other: [number, number]
  shoulder: [number, number]
}

/** The options of a {@link MentatFace}. */
export interface MentatFaceOptions {
  mentat: string
  shapes: IndexedSheet
  random: (min: number, max: number) => number
}

export class MentatFace {
  declare mentat: string
  declare shapes: IndexedSheet
  declare random: (min: number, max: number) => number
  declare place: FacePlaces
  declare eyes: number
  declare nextEyes: number
  declare eyesTimer: number
  declare mouth: number
  declare mouthTimer: number
  declare other: number
  declare otherTimer: number
  declare now: number

  /**
   * @param options
   * @param options.mentat 'A', 'H', 'O' or 'M' (the Bene Gesserit)
   * @param options.shapes Its MENSHP?.SHP
   * @param options.random `(min, max) => integer` in [min, max] (OpenDUNE's Tools_RandomLCG_Range)
   */
  constructor ({ mentat, shapes, random }: MentatFaceOptions) {
    this.mentat = mentat
    this.shapes = shapes
    this.random = random
    this.place = MentatFace.PLACES[mentat]
    this.eyes = 0
    this.nextEyes = 0
    this.eyesTimer = 0
    this.mouth = 0
    this.mouthTimer = 0
    this.other = 0
    this.otherTimer = 0
    this.now = 0
  }

  // Eyes, mouth, other and shoulder positions (OpenDUNE's s_mentatSpritePositions)
  static get PLACES (): Record<string, FacePlaces> {
    return {
      H: { eyes: [0x20, 0x58], mouth: [0x20, 0x68], other: [0, 0], shoulder: [0x80, 0x68] },
      A: { eyes: [0x28, 0x50], mouth: [0x28, 0x60], other: [0x48, 0x98], shoulder: [0x80, 0x80] },
      O: { eyes: [0x10, 0x50], mouth: [0x10, 0x60], other: [0x58, 0x90], shoulder: [0x80, 0x80] },
      M: { eyes: [0x40, 0x50], mouth: [0x38, 0x60], other: [0, 0], shoulder: [0, 0] }
    }
  }

  static get EYES () { return 0 }
  static get MOUTHS () { return 5 }
  static get SHOULDER () { return 10 }
  static get OTHERS () { return 11 }
  // Speaking modes: still, speaking, between sentences
  static get STILL () { return 0 }
  static get SPEAKING () { return 1 }
  static get PAUSING () { return 2 }

  /** A shape of the face, or null where the Mentat has none (an empty slot). */
  shape (n: number): IndexedSurface | null {
    const s = this.shapes.get(n)
    return s && s.width > 1 ? s : null
  }

  /** The eyes' rectangle. */
  get eyesRect (): { left: number, top: number, right: number, bottom: number } {
    const s = this.shape(MentatFace.EYES)
    const [x, y] = this.place.eyes
    return { left: x, top: y, right: x + (s ? s.width : 0), bottom: y + (s ? s.height : 0) }
  }

  /** One GUI tick, the pointer at (px, py) on the screen. */
  tick (speaking: number, px: number, py: number): void {
    this.now++
    this.moveOther()
    this.moveMouth(speaking)
    this.moveEyes(speaking, px, py)
  }

  moveOther (): void {
    if (this.otherTimer >= this.now) return
    if (this.otherTimer !== 0) {
      if (!this.shape(MentatFace.OTHERS + 1 + Math.abs(this.other))) this.other = 1 - this.other
      else this.other++
    }
    switch (this.mentat) {
      case 'H': this.otherTimer = this.now + 300 * 60; break
      case 'A': this.otherTimer = this.now + 60 * this.random(1, 3); break
      case 'O': this.otherTimer = this.now + (this.other !== 0 ? 6 : 60 * this.random(10, 19)); break
      default: this.otherTimer = this.now + 300 * 60
    }
  }

  moveMouth (speaking: number): void {
    if (speaking !== MentatFace.SPEAKING) {
      this.mouth = 0
      this.mouthTimer = 0
      return
    }
    if (this.mouthTimer >= this.now) return
    this.mouth = this.random(0, 4)
    const waits = [[7, 30], [6, 10], [6, 10], [6, 10], [5, 6]][this.mouth]
    this.mouthTimer = this.now + this.random(waits[0], waits[1])
  }

  moveEyes (speaking: number, px: number, py: number): void {
    const r = this.eyesRect
    const inside = (l: number, t: number, rt: number, b: number) => px >= l && px <= rt && py >= t && py <= b
    if (inside(r.left - 16, r.top - 8, r.right + 16, r.bottom + 24)) {
      // Looking towards the pointer: down, right, left or ahead
      let i
      if (inside(r.left - 8, r.bottom, r.right + 8, 199)) i = 3
      else if (inside(r.right, r.top - 8, r.right + 16, r.bottom + 8)) i = 2
      else i = inside(r.left - 16, r.top - 8, r.left, r.bottom + 8) ? 1 : 0
      if (i !== this.eyes) {
        this.eyes = i
        this.nextEyes = 0
        this.eyesTimer = this.now
      }
      return
    }
    if (this.eyesTimer >= this.now) return
    if (this.nextEyes !== 0) {
      this.eyes = this.nextEyes
      this.nextEyes = 0
      this.eyesTimer = this.now + (this.eyes !== 4 ? this.random(20, 180) : this.random(12, 30))
      return
    }
    let i
    if (speaking === MentatFace.STILL) {
      i = this.random(0, 7)
      if (i > 5) i = 1
      else if (i === 5) i = 4
    } else if (speaking === MentatFace.SPEAKING) {
      if (this.eyes !== 0) i = 0
      else {
        i = this.random(0, 17)
        if (i > 9) i = 0
        else if (i >= 5) i = 4
      }
    } else {
      i = this.random(0, 15)
      if (i > 10) i = 2
      else if (i >= 5) i = 4
    }
    if ((i === 2 && this.eyes === 1) || (i === 1 && this.eyes === 2)) {
      // Across the middle on the way
      this.nextEyes = i
      this.eyes = 0
      this.eyesTimer = this.now + this.random(1, 5)
    } else if (i !== this.eyes && (i === 4 || this.eyes === 4)) {
      // Through half closed
      this.nextEyes = i
      this.eyes = 3
      this.eyesTimer = this.now
    } else {
      this.eyes = i
      this.eyesTimer = this.now + (i !== 4 ? this.random(15, 180) : this.random(6, 60))
    }
  }

  /** The face's moving parts drawn over the background (on a surface the size of the screen). */
  draw (surface: IndexedSurface): void {
    const put = (n: number, [x, y]: [number, number]) => {
      const s = this.shape(n)
      if (s) surface.blit(s, { dx: x, dy: y })
    }
    put(MentatFace.OTHERS + Math.abs(this.other), this.place.other)
    put(MentatFace.EYES + this.eyes, this.place.eyes)
    put(MentatFace.MOUTHS + this.mouth, this.place.mouth)
  }

  /** The shoulder, drawn over the picture beside it. */
  drawShoulder (surface: IndexedSurface): void {
    const s = this.shape(MentatFace.SHOULDER)
    if (s && this.mentat !== 'M') surface.blit(s, { dx: this.place.shoulder[0], dy: this.place.shoulder[1] })
  }
}
