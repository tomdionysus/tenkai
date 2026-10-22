import type { IndexedScene, IndexedSurface } from '../../../index.ts'
import type { Mode } from '../../../lib/GameEngine.ts'
import { Colours } from './Colours.ts'
import { Ram } from './Ram.ts'

/** What the intro does to the rest of the game: its sound, and what comes after it. */
export interface IntroWorld {
  /** The second part begins (its sound, rendered whole, starts with it) */
  secondPart (): void
  done (): void
}

/** What the animation player does each time it is its turn ($8F6): nothing, start an animation's frames, show the
 * next frame, or start them again. */
type Handler = 'idle' | 'start' | 'run' | 'restart'

/**
 * The intro, as the first stage plays it ($598, $7AE): two scripts, the first in the first stage and the second read
 * over it, each a list of commands that play animations (a picture, then frames that change it, on two screens shown
 * in turn), show stills, fade and flash the colours, wait, and play sounds (the sounds are the intro's rendering,
 * started with the second part). The scripts run between frames until something waits; the waits are counted by the
 * frame's interrupt ($14D8). `notes/intro.md` has the commands and the pictures' forms.
 */
export class IntroMode implements Mode {
  /** Where the first stage is loaded, where the scripts are, and the two screens */
  static readonly STAGE = 0x2b0
  static readonly BASE = 0x16c04
  static readonly SCREENS = [0x6c780, 0x763c0]
  /** The screen's row the play's window starts at, and the left of the intro's window against it */
  static readonly PLAY_TOP = 0x2c
  static readonly LEFT = -16
  static readonly ROW_BYTES = 40
  /** The palette's colours */
  static readonly COLOURS = 32
  /** The ticks the interrupt counts, of each six frames: the sixth is let go by ($1DEA, as the boot leaves $1C9C) */
  static readonly TICKS_OF_SIX = 5
  /** Reading the second part from disk: a track's side (11 sectors of 512 bytes) a turn of the disk, five a second,
   * the last picture of the first part shown meanwhile */
  static readonly SIDE_BYTES = 11 * 512
  static readonly FRAMES_A_TURN = 10

  declare frame: IndexedSurface
  declare display: IndexedScene
  declare world: IntroWorld
  declare stage: Uint8Array
  declare second: Uint8Array
  declare mem: Ram
  declare script: Generator<void, void, void> | null
  /** The script's place */
  declare pc: number
  /** The animation playing: its address, its frames' start, the next frame, the frames, the frame shown, the times
   * it plays again */
  declare anim: number
  declare deltas: number
  declare next: number
  declare frames: number
  declare shown: number
  declare repeats: number
  declare handler: Handler
  /** The colours' level (of 16), and the level to go back to after a flash */
  declare level: number
  declare kept: number
  /** Frames to wait (the script stopped, and the script stopped but the animation playing) */
  declare wait: number
  declare waitAnim: number
  /** A flash: on, and its frames left */
  declare flashing: boolean
  declare flash: number
  /** Frames since the script began */
  declare clock: number
  /** Frames to the one the interrupt lets go by */
  declare sixth: number
  /** Frames between the animation's frames, and frames left to the next */
  declare speed: number
  declare countdown: number
  /** The colours a change of level changes (a bit a colour) */
  declare mask: number
  /** The window's first line, its lines, the screens' planes, as the script and the pictures give them; whether the
   * window is to be set from them at the next swap ($E84); and the window as it is set ($D6A) */
  declare line: number
  declare height: number
  declare planes: number
  declare resize: boolean
  declare window: { line: number, height: number, planes: number }
  /** Which screen is drawn on; the one drawn on and the one shown */
  declare toggle: number
  declare back: number
  declare front: number
  /** A screen given to be shown, not yet taken */
  declare swapping: boolean
  /** The pictures' colours, and the colours shown */
  declare base: number[]
  declare colours: number[]

  constructor ({ frame, display, stage, second, world }: { frame: IndexedSurface, display: IndexedScene, stage: Uint8Array, second: Uint8Array, world: IntroWorld }) {
    this.frame = frame
    this.display = display
    this.stage = stage
    this.second = second
    this.world = world
    this.mem = new Ram()
    this.script = null
  }

  enter (): void {
    this.mem = new Ram()
    this.mem.load(IntroMode.STAGE, this.stage)
    this.base = new Array(IntroMode.COLOURS).fill(0)
    this.colours = new Array(IntroMode.COLOURS).fill(0)
    // $598: four planes of 150 lines from line 70
    this.planes = 4
    this.height = 0x96
    this.line = 0x46
    this.resize = true
    this.toggle = 0
    this.swapping = false
    this.handler = 'idle'
    this.speed = 3
    this.sixth = this.mem.sw(0x1dea)
    this.mask = this.mem.l(0xbb4)
    this.level = 0
    this.kept = 0
    this.swap()
    this.setLevel(1)
    this.script = this.play()
    this.draw()
  }

  update (): void {
    this.tick()
    if (this.script?.next().done) {
      this.script = null
      this.world.done()
      return
    }
    this.draw()
  }

  /** The frame's interrupt ($142A, $14D8): the screen taken, the waits counted. */
  tick (): void {
    this.swapping = false
    if (--this.sixth < 0) {
      this.sixth = IntroMode.TICKS_OF_SIX
      return
    }
    this.clock++
    if (this.wait) this.wait--
    if (this.waitAnim > 0) this.waitAnim--
    if (this.flash) this.flash--
    if (this.countdown) this.countdown--
  }

  /** Both parts, one after the other. */
  * play (): Generator<void, void, void> {
    yield * this.run()
    const reading = Math.ceil(this.second.length / IntroMode.SIDE_BYTES) * IntroMode.FRAMES_A_TURN
    for (let i = 0; i < reading; i++) yield
    this.mem.load(IntroMode.BASE, this.second)
    this.world.secondPart()
    yield * this.run()
  }

  /** A part's script run ($7AE). */
  * run (): Generator<void, void, void> {
    const m = this.mem
    this.pc = IntroMode.BASE + 4
    this.handler = 'idle'
    this.waitAnim = 0
    this.wait = 0
    this.flash = 0
    this.flashing = false
    this.clock = 0
    this.countdown = 0
    this.speed = 3
    for (;;) {
      if (this.wait) {
        yield
        continue
      }
      if (this.countdown === 0) {
        this.countdown = this.speed
        this.handle()
      }
      if (this.flashing && this.flash === 0) {
        this.setLevel(this.kept)
        this.flashing = false
      }
      if (this.waitAnim > 0 || (this.waitAnim < 0 && this.handler !== 'idle')) {
        yield
        continue
      }
      this.waitAnim = 0
      const c = m.sw(this.pc)
      this.pc += 2
      if (c < 0) return
      yield * this.command(c >> 2)
    }
  }

  /** A word and a long of the script. */
  word (): number {
    const v = this.mem.sw(this.pc)
    this.pc += 2
    return v
  }

  long (): number {
    const v = this.mem.l(this.pc)
    this.pc += 4
    return v
  }

  /** An address the script gives: its long, from the base, holds another from the base. */
  pointed (): number {
    return (this.mem.l((this.long() + IntroMode.BASE) >>> 0) + IntroMode.BASE) >>> 0
  }

  /** A command ($8A6). */
  * command (c: number): Generator<void, void, void> {
    switch (c) {
      case 0: {
        // Play an animation: its picture shown at a level (or the level as it is), its frames, again and again
        const anim = this.pointed()
        this.repeats = this.word()
        const level = this.word()
        this.anim = anim
        this.flashing = false
        this.flash = 0
        this.frames = this.mem.w(anim + 4)
        while (this.swapping) yield
        if (this.mem.l(anim) & 0x80000000) return
        this.picture(anim + this.mem.l(anim))
        this.level = level >= 0 ? level : this.level
        this.setLevel(this.level)
        this.swap()
        return
      }
      case 1:
        this.handler = 'start'
        return
      case 2:
        this.setLevel(this.word())
        return
      case 3:
        // Fade in, a level every two frames
        for (let l = 1; l <= 16; l++) {
          this.setLevel(l)
          yield
          yield
        }
        this.level = this.kept = 16
        return
      case 4:
        for (let l = 16; l >= 1; l--) {
          this.setLevel(l)
          yield
          yield
        }
        this.level = this.kept = 1
        return
      case 5:
        this.wait = this.word()
        return
      case 6: {
        // A still: its picture shown, at a level
        this.picture(this.pointed())
        this.swap()
        this.setLevel(this.word())
        return
      }
      case 7:
        this.waitAnim = this.word()
        return
      case 8: {
        // A flash: another level for some frames, then the level as it was
        if (!this.flashing) this.kept = this.level
        this.setLevel(this.word())
        this.flash = this.word()
        this.flashing = true
        return
      }
      case 9:
        // A sample (heard in the rendering)
        this.pc += 10
        return
      case 10: {
        const at = this.word() - this.clock
        if (at >= 0) this.waitAnim = at
        return
      }
      case 11:
        // The music (heard in the rendering)
        this.pc += 4
        return
      case 12:
        this.mask = this.long()
        return
      case 13:
        this.speed = this.word()
        return
      case 14:
        this.line = this.word()
        return
      case 15:
        this.merge()
        return
      case 16:
      case 17:
        // A channel's volume sliding (heard in the rendering)
        this.pc += 4
        return
      case 18: {
        const n = this.word() >> 1
        const colour = this.word()
        this.base[n] = colour
        this.colours[n] = colour
      }
    }
  }

  /** The animation player's turn ($98A, $9BA, $9EA). */
  handle (): void {
    if (this.handler === 'start') {
      this.deltas = this.anim + 6
      this.next = this.deltas
      this.shown = 0
      this.handler = 'run'
      this.copy()
    } else if (this.handler === 'run') {
      this.step()
      if (this.shown === this.frames) {
        if (this.repeats > 0) {
          this.repeats--
          this.handler = 'restart'
        } else {
          this.handler = 'idle'
        }
      }
    } else if (this.handler === 'restart') {
      this.next = this.deltas
      this.shown = 0
      this.copy()
      this.handler = 'run'
      this.step()
    }
  }

  /** The next frame: its changes made on the screen drawn on, which is then shown ($A1A). */
  step (): void {
    this.next = this.delta(this.next, this.back)
    this.swap()
    this.shown++
  }

  /** The screen shown copied to the one drawn on ($F20). */
  copy (): void {
    const n = 5 * 8000
    for (let i = 0; i < n; i++) this.mem.setB(this.back + i, this.mem.b(this.front + i))
  }

  /** The screens swapped: the one drawn on shown ($DE0), the window set again first if a picture changed it. */
  swap (): void {
    if (this.resize) this.window = { line: this.line, height: this.height, planes: this.planes }
    this.resize = false
    this.toggle ^= 1
    const [a, b] = IntroMode.SCREENS
    this.back = this.toggle ? a : b
    this.front = this.toggle ? b : a
    this.swapping = true
  }

  /** The shown colours at a level of the pictures', those in the mask ($103E, $1066). */
  setLevel (level: number): void {
    for (let i = 0; i < IntroMode.COLOURS; i++) {
      if (!((this.mask >>> i) & 1)) continue
      const c = this.base[i]
      const r = Math.min(15, (((c >> 8) & 15) * level) >> 4)
      const g = Math.min(15, (((c >> 4) & 15) * level) >> 4)
      const b = Math.min(15, ((c & 15) * level) >> 4)
      this.colours[i] = (r << 8) | (g << 4) | b
    }
  }

  /** A picture at a, decoded onto the screen drawn on ($E86): its lines and planes, its colours, its bytes run by run. */
  picture (a: number): void {
    const m = this.mem
    const height = m.w(a)
    const planes = m.w(a + 2)
    this.height = height
    this.planes = planes
    this.resize = true
    a += 4
    for (let i = 0; i < IntroMode.COLOURS; i++, a += 2) this.base[i] = m.w(a)
    const runs = m.w(a) + 1
    a += 2
    // The last longs cleared
    let end = this.back + height * planes * IntroMode.ROW_BYTES
    const cleared = m.w(a) + 1
    a += 2
    for (let i = 0; i < cleared; i++) {
      end -= 4
      m.setL(end, 0)
    }
    let out = this.back
    for (let r = 0; r < runs; r++) {
      const n = m.sb(a++)
      if (n >= 0) {
        for (let k = 0; k <= n; k++) m.setB(out++, m.b(a++))
      } else {
        const v = m.b(a++)
        for (let k = 0; k <= (n & 0x7f); k++) m.setB(out++, v)
      }
    }
  }

  /** A frame's changes at a onto a screen ($BE8), column of bytes by column: in each, ops that skip lines, repeat a
   * byte down it, or put bytes down it. Gives where the next frame's changes are. */
  delta (a: number, screen: number): number {
    const m = this.mem
    const row = IntroMode.ROW_BYTES
    let column = screen
    for (;;) {
      const ops = m.b(a++)
      if (ops === 0xff) return a
      if (ops === 0xfe) {
        column++
        continue
      }
      if (ops === 0xfd) {
        column += m.b(a++)
        continue
      }
      let at = column
      for (let o = 0; o <= ops; o++) {
        const op = m.sb(a++)
        if (op === 0) {
          const n = m.b(a++)
          const v = m.b(a++)
          for (let k = 0; k <= n; k++, at += row) m.setB(at, v)
        } else if (op > 0) {
          at += op * row
        } else {
          for (let k = 0; k <= (op & 0x7f); k++, at += row) m.setB(at, m.b(a++))
        }
      }
      column++
    }
  }

  /** The screen drawn on laid over the one shown where its first four planes have anything ($F90). */
  merge (): void {
    const m = this.mem
    const plane = 8000
    for (let i = 0; i < plane; i++) {
      let any = 0
      for (let k = 0; k < 4; k++) any |= m.b(this.back + i + k * plane)
      for (let k = 0; k < 4; k++) {
        const at = this.front + i + k * plane
        m.setB(at, (m.b(at) & ~any) | m.b(this.back + i + k * plane))
      }
    }
  }

  /** The screen shown, in its window, in the colours shown. */
  draw (): void {
    const f = this.frame
    const m = this.mem
    f.clear(0)
    const { line, height, planes } = this.window
    const top = line - IntroMode.PLAY_TOP
    const plane = height * IntroMode.ROW_BYTES
    for (let y = 0; y < height; y++) {
      const fy = top + y
      if (fy < 0 || fy >= f.height) continue
      for (let x = 0; x < 320; x++) {
        const fx = x + IntroMode.LEFT
        if (fx < 0 || fx >= f.width) continue
        const byte = this.front + y * IntroMode.ROW_BYTES + (x >> 3)
        const bit = 7 - (x & 7)
        let v = 0
        for (let k = 0; k < planes; k++) v |= ((m.b(byte + k * plane) >> bit) & 1) << k
        f.pixels[fy * f.width + fx] = v
      }
    }
    const palette = Colours.palette(this.colours)
    this.display.palette = palette
    this.display.regions = [{ from: 0, palette }]
  }
}
