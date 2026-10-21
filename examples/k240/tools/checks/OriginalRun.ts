// A game of the original played for days with the player doing nothing: the scripted boot (original-commands.sh)
// into scenario 1, its language click moved by a number of frames (the click frame seeds the generator, so each
// delay is another game), then the days let run, the messages closed as they come (the information window's EXIT,
// the security report's EXIT, the colony summary's) and the manual's word typed when the authorisation screen stops the days. A hook is
// called on every new day, to read what it wants from memory.
import path from 'path'
import { execFileSync } from 'child_process'
import { OriginalGame } from './OriginalGame.ts'

/** The options of an {@link OriginalRun}. */
export interface OriginalRunOptions {
  delay?: number
  stalled?: string | null
  seed?: number | null
}

/** A new day of a run: the day's number and the emulator's frame. */
export interface RunDay {
  day: number
  frame: number
}

/** How a play ended: the days seen, the windows closed, and why it stopped early (or null). */
export interface PlayResult {
  days: number
  closed: number
  stalled: 'window' | 'days' | null
}

export class OriginalRun {
  declare delay: number
  declare stalled: string | null
  declare seed: number | null
  declare pointer: { x: number, y: number }
  declare game: OriginalGame

  /**
   * @param options
   * @param options.delay Frames added to the wait on the language screen (0: the scripted boot's game)
   * @param options.stalled Where to save the screen if the days stop for good (a PNG path)
   * @param options.seed The generator's state (three bytes) to put where the belt is laid out, or null to
   *   keep the boot's (runs seeded so are independent; delays give states close together in the generator's cycle)
   */
  constructor ({ delay = 0, stalled = null, seed = null }: OriginalRunOptions = {}) {
    this.delay = delay
    this.stalled = stalled
    this.seed = seed
    this.pointer = { x: 275, y: 187 }
  }

  static get DAY (): number { return 0xc36e0f }
  static get YEAR (): number { return 0xc36e10 }
  static get HELD (): number { return 0xc36e0c }
  static get MONEY (): number { return 0xc3681c }
  /** The generator's three state bytes, and where the belt's layout draws its first number. */
  static get STATE (): number { return 0xc09605 }
  static get LAYOUT_DRAW (): number { return 0xc0aa52 }

  /** The emulator started; `before` (commands) sent first, then the boot to the first game screen. */
  async boot (before: string[] = []): Promise<this> {
    this.game = await new OriginalGame().start()
    for (const c of before) await this.game.send(c)
    const boot = execFileSync('sh', [path.join(OriginalGame.root, 'tools/checks/original-commands.sh')], { encoding: 'utf8' })
      .split('\n').filter((l) => l.trim() && !l.startsWith('volume'))
    let waits = 0
    let seeded = this.seed === null
    for (const line of boot) {
      // The first long wait is on the language screen, before the pointer moves to the flag
      if (line === 'run 2700' && ++waits === 1 && this.delay) await this.game.send(`run ${2700 + this.delay}`)
      else if (line === 'run 1800' && !seeded) {
        // After END on the setup screen: stopped where the belt's layout draws its first number, the state put in
        seeded = true
        const at = Number((await this.game.send('run 0')).split(' ')[2])
        const reached = await this.game.send(`runto ${OriginalRun.LAYOUT_DRAW.toString(16)} 1800`)
        const now = Number(reached.split(' ')[3])
        const seed = this.seed ?? 0
        const bytes = [(seed >> 16) & 255, (seed >> 8) & 255, seed & 255]
        await this.game.poke(OriginalRun.STATE, Buffer.from(bytes))
        await this.game.send(`run ${Math.max(0, 1800 - (now - at))}`)
      } else await this.game.send(line)
    }
    return this
  }

  send (command: string): Promise<string> { return this.game.send(command) }
  peek (address: number, length: number): Promise<Buffer> { return this.game.peek(address, length) }
  stop (): Promise<void> | null { return this.game ? this.game.stop() : null }

  async byte (address: number): Promise<number> {
    return (await this.game.peek(address, 1))[0]
  }

  async to (x: number, y: number): Promise<void> {
    while (this.pointer.x !== x || this.pointer.y !== y) {
      const dx = Math.max(-4, Math.min(4, x - this.pointer.x))
      const dy = Math.max(-4, Math.min(4, y - this.pointer.y))
      await this.game.send(`mouse ${dx} ${dy}`)
      await this.game.send('run 1')
      this.pointer.x += dx
      this.pointer.y += dy
    }
  }

  async click (x: number, y: number, after = 20): Promise<void> {
    await this.to(x, y)
    await this.game.send('run 2')
    await this.game.send('click 5')
    await this.game.send(`run ${after}`)
  }

  async key (code: string, after = 4): Promise<void> {
    await this.game.send(`keydown ${code}`)
    await this.game.send('run 3')
    await this.game.send(`keyup ${code}`)
    await this.game.send(`run ${after}`)
  }

  /** A word and Return, for the authorisation screen (the cracked game takes any word). */
  async word (): Promise<void> {
    for (const c of ['20', '35', '33', '44']) await this.key(c, 6)
    await this.game.send('run 30')
  }

  /**
   * The days run until `days` new days have come (or the game stops for good); `onDay({ day, frame })` is awaited
   * on each (answering 'stop' ends the play). Answers { days, closed, stalled }.
   */
  async play (days: number, onDay: (day: RunDay) => Promise<unknown> = async () => {}): Promise<PlayResult> {
    let lastDay = await this.byte(OriginalRun.DAY)
    let seen = 0
    let stuck = 0
    let still = 0
    let stalls = 0
    let closed = 0
    while (seen < days) {
      if (await this.byte(OriginalRun.HELD)) {
        // A window: the information EXIT, then the security report's, the colony summary's (a building clicked by
        // mistake), then a word
        const tries = [() => this.click(232, 61), () => this.click(264, 5), () => this.click(232, 91), () => this.word()]
        await tries[stuck % tries.length]()
        stuck++
        closed++
        if (stuck > 30) {
          if (this.stalled) await this.game.send(`shot ${this.stalled}`)
          return { days: seen, closed, stalled: 'window' }
        }
        continue
      }
      stuck = 0
      await this.game.send('run 10')
      const day = await this.byte(OriginalRun.DAY)
      if (day === lastDay) {
        // The authorisation screen stops the days without holding the clock's flag
        if (++still > 30) {
          if (this.stalled) await this.game.send(`shot ${this.stalled}`)
          if (++stalls > 20) return { days: seen, closed, stalled: 'days' }
          await this.word()
          still = 0
        }
        continue
      }
      still = 0
      lastDay = day
      seen++
      const frame = Number((await this.game.send('run 0')).split(' ')[2])
      if (await onDay({ day, frame }) === 'stop') return { days: seen, closed, stalled: null }
    }
    return { days: seen, closed, stalled: null }
  }
}
