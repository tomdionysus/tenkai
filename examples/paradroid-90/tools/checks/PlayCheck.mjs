// A play checked against the original by what the player sees: the same stick, fire and keys given to both games
// read by read, and at each checkpoint (a read about to begin) the two compared: their witnesses (the droid's game,
// the droid and the robots on the deck, see OriginalWitness) and their screens, pixel by pixel. The remake is driven
// through what any version of it offers the checks (a stick read by read, `witness()`, `snapshot()` drawn by the
// client's painters), so the check holds while the game's insides change.

import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.mjs'
import { ScriptedStick } from './ScriptedStick.mjs'
import { ScreenShooter } from './ScreenShooter.mjs'
import { Memory } from '../original/Memory.js'
import { OriginalWitness } from '../original/OriginalWitness.js'
import { Png } from '../export/Png.mjs'

const MOST_TICKS = 40000
// The original shows a pass's drawing one to three reads after it (it draws into a screen not yet shown, and some
// screens read the stick every frame): its frames at a checkpoint's read and the next few are taken, and the remake's
// screen compared with the one that matches best
const LAG = 3
const W = 320
const H = 200

export class PlayCheck {
  /**
   * @param {object} options
   * @param {string} options.name the play's name (tools/checks/plays/<name>.json)
   * @param {function} options.game `(stick) => game`: the remake, reading its stick and fire from `stick`
   * @param {Names} options.names the original's places, for its witness
   * @param {string} options.out where the screens go (build/plays/<name>)
   * @param {boolean} options.screens whether the screens are compared too (default true)
   */
  constructor ({ name, game, names, out, screens = true }) {
    this.screens = screens
    this.root = OriginalGame.root
    this.name = name
    this.play = JSON.parse(fs.readFileSync(path.join(this.root, 'tools/checks/plays', name + '.json'), 'utf8'))
    this.game = game
    this.names = names
    this.out = out
    fs.mkdirSync(out, { recursive: true })
    this.shooter = new ScreenShooter(this.root)
  }

  /** The remake's looks at each checkpoint: `{ read, witness, screen }` (the screen a PNG's path). */
  remake () {
    const looks = []
    let game = null
    const stick = new ScriptedStick(this.play, (read) => {
      const screen = this.screens ? path.join(this.out, `${read}-remake.png`) : null
      if (screen) this.shooter.shoot(game.viewOf({ number: 1 }, game.snapshot()), screen)
      looks.push({ read, witness: game.witness(), screen })
    })
    game = this.game(stick)
    for (let t = 0; t < MOST_TICKS && stick.reads <= stick.last; t++) {
      stick.tick()
      game.tick([{ player: 1, keys: stick.keys }])
    }
    if (stick.reads <= stick.last) throw new Error(`the remake made ${stick.reads} reads of ${stick.last + 1}`)
    return looks
  }

  /** The original's looks at each checkpoint, in the emulator. */
  async original () {
    const stick = new ScriptedStick(this.play, () => {})
    const game = await new OriginalGame().start()
    const looks = []
    try {
      await game.send('drawing 1'); await game.send('run 900'); await game.send('click')
      let r = await game.send('runto 9982 2000')
      if (!r.includes(' reached')) throw new Error(r)
      for (let i = 0; i <= stick.last + LAG; i++) {
        r = await game.send('runto b8ea 2000')
        if (!r.includes(' reached')) throw new Error(`read ${i}: ${r}`)
        if (stick.checkpoints.has(i)) looks.push(await this.look(game, i))
        for (let k = 1; k <= LAG; k++) if (stick.checkpoints.has(i - k)) await game.send(`frame ${this.frameFile(i - k, k)}`)
        for (const k of stick.keysAt(i)) {
          const code = k.code.toString(16)
          if (k.how === 'tap') {
            await game.send(`keydown ${code}`); await game.send(`run ${k.frames}`); await game.send(`keyup ${code}`)
          } else await game.send(`key${k.how} ${code}`)
        }
        const s = stick.at(i)
        await game.send('joy ' + ScriptedStick.stick(s))
        await game.send('fire ' + (s.fire ? 1 : 0))
      }
    } finally {
      await game.stop()
    }
    return looks
  }

  // The original at a checkpoint: its witness from a dump of its memory, its screen shot
  async look (game, read) {
    const chip = path.join(this.out, 'chip.bin')
    const slow = path.join(this.out, 'slow.bin')
    await game.send(`dump 0 80000 ${chip}`); await game.send(`dump c00000 80000 ${slow}`)
    const memory = new Memory({ chip: fs.readFileSync(chip), slow: fs.readFileSync(slow) })
    fs.unlinkSync(chip); fs.unlinkSync(slow)
    const screen = this.frameFile(read, 0)
    // The frame on screen as the read begins (the machine is not run on)
    await game.send(`frame ${screen}`)
    return { read, witness: new OriginalWitness({ memory, names: this.names }).facts(), screen }
  }

  // The original's frame `lag` reads after a checkpoint's
  frameFile (read, lag) {
    return path.join(this.out, `${read}-original${lag ? '+' + lag : ''}.png`)
  }

  /**
   * Both games' looks compared: a line per checkpoint, with the facts that differ (these fail the check) and the
   * pixels that differ at the original's frame that matches best (reported: the screens are the gate once the
   * rewritten client draws them), a diff picture written.
   */
  compare (theirs, mine) {
    const lines = []
    let failed = 0
    for (const want of theirs) {
      const got = mine.find((l) => l.read === want.read)
      const facts = PlayCheck.differences(want.witness, got.witness)
      if (facts.length) failed++
      lines.push(`  read ${want.read}: ${facts.length ? facts.join('; ') : 'facts the same'}${this.screens ? '; ' + this.screenReport(want.read, got.screen) : ''}`)
    }
    return { failed, report: lines.join('\n') }
  }

  // The screens compared: the original's frame that matches best of the next few reads', its diff written
  screenReport (read, screen) {
    let best = { pixels: Infinity, lag: 0 }
    for (let k = 0; k <= LAG; k++) {
      const pixels = this.pixels(this.frameFile(read, k), screen, null)
      if (pixels < best.pixels) best = { pixels, lag: k }
    }
    this.pixels(this.frameFile(read, best.lag), screen, path.join(this.out, `${read}-diff.png`))
    return `screen ${best.pixels} pixels differ (the original's ${best.lag} reads on)`
  }

  /** The facts that differ, as `path: original remake`. */
  static differences (a, b, at = '') {
    if (a === b) return []
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return [`${at || 'all'}: ${JSON.stringify(a)} ${JSON.stringify(b)}`]
    const out = []
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out.push(...PlayCheck.differences(a[k], b[k], at ? `${at}.${k}` : k))
    return out
  }

  // The pixels that differ between the emulator's shot (its lines from the offset where most agree) and the remake's
  // screen; the diff written, the remake's picture dimmed where they agree and magenta where not
  pixels (theirsFile, mineFile, diffFile) {
    const theirs = PlayCheck.numbers(Png.read(theirsFile))
    const mine = PlayCheck.numbers(Png.read(mineFile))
    const lines = theirs.length / W
    const at = (offset, x, y) => {
      const ly = y + offset
      return ly >= 0 && ly < lines ? theirs[ly * W + x] : -1
    }
    let offset = 0
    let least = Infinity
    for (let o = -20; o <= 60; o++) {
      let n = 0
      for (let i = 0; i < W * H && n < least; i++) if (at(o, i % W, (i / W) | 0) !== mine[i]) n++
      if (n < least) { least = n; offset = o }
    }
    const rgba = new Uint8Array(W * H * 4)
    for (let i = 0; i < W * H; i++) {
      const v = mine[i]
      rgba.set(at(offset, i % W, (i / W) | 0) === v ? [(v >> 18) & 63, (v >> 10) & 63, (v >> 2) & 63, 255] : [255, 0, 255, 255], i * 4)
    }
    if (diffFile) Png.write(diffFile, W, H, rgba)
    return least
  }

  // A picture's pixels as numbers (0xrrggbb), row by row, 320 a row
  static numbers (png) {
    const out = new Int32Array(W * png.h)
    for (let y = 0; y < png.h; y++) for (let x = 0; x < W; x++) out[y * W + x] = parseInt(png.pixel(x, y), 16)
    return out
  }
}
