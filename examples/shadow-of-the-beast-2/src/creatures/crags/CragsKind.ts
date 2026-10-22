import type { Creature } from '../../Creature.ts'
import { Kind } from '../Kind.ts'
import type { Turns } from '../Kind.ts'

/** A flight step by step: so many frames of a move in x and in y. */
export type Steps = Array<[number, number, number]>

/** The smokes a creature goes up in: the small one every place shares, and the big one of the crags' own. */
export type Smoke = 'smoke' | 'big-smoke'

/**
 * What the crags' kinds share (the hall's are the same table): the slot's number, the frame by name, the flights the
 * scripts spell out step by step, the smokes a creature goes up in (small or big, looping on one counter and waiting
 * on the other as each script has it), what a missile does touching the hero, the spirit that rises from a man struck
 * down, the gate's guards coming out (three slots sent on at once), the place's kill flags set or cleared by number,
 * and the behaviours that end a creature.
 */
export abstract class CragsKind extends Kind {
  /** The smokes: SMOKE_STEPS steps after the first, SMOKE_WAIT frames each, at their sizes (raw frames); the sound */
  static readonly SMOKE_STEPS = 6
  static readonly SMOKE_WAIT = 4
  static readonly SMOKE_SIZE: [number, number] = [32, 32]
  static readonly BIG_SMOKE_SIZE: [number, number] = [48, 47]
  static readonly SMOKE_SOUND = 12
  /** The frame the big smoke steps on to after its last: the swooper's first, shown raw out of sight or not at all */
  static readonly AFTER_BIG_SMOKE = 'swooper-right-0'
  /** A creature struck down with a cry */
  static readonly DEATH_SOUND = 15
  /** A missile touching the hero: back and up by this before its smoke */
  static readonly SPENT_BACK: [number, number] = [-8, -5]
  /** The spirit rising from a man struck down: SPIRIT_RISES rises of a line, out of sight every other frame (by
   * FLICKER), then its second frame SPIRIT_OVER to the right, SPIRIT_HOLD frames */
  static readonly FLICKER = 2000
  static readonly SPIRIT_RISES = 200
  static readonly SPIRIT_OVER = 10
  static readonly SPIRIT_HOLD = 15
  /** The gate's slot, its guard's and its bar's */
  static readonly GATE_SLOT = 7
  static readonly GUARD_SLOT = 8
  static readonly BAR_SLOT = 9
  /** The bridge's pair's kill flag: the gate keeps them away while it is shut */
  static readonly BRIDGE_KILL = 4
  /** The sprite object's script when a creature ends it: gone */
  static readonly THING_GONE = 53830

  /** The number of the slot it lives in. */
  get slotNumber (): number { return this.creatures.slots.indexOf(this.c) }

  /** Whether a creature (this one unless given) shows a frame, by name. */
  shows (name: string, c: Creature = this.c): boolean {
    return c.frame === this.creatures.data.frames[name]?.address
  }

  /** The name of the frame it shows, or null for one the place's picture lacks. */
  frameName (): string | null {
    for (const [name, f] of Object.entries(this.creatures.data.frames)) if (f.address === this.c.frame) return name
    return null
  }

  /** A flight step by step: each so many frames of a move (a plain move and a yield for one frame, a loop on counter
   * B for more, as the scripts have them). */
  * flight (steps: Steps): Turns {
    for (const [frames, dx, dy] of steps) {
      if (frames === 1) {
        this.c.x += dx
        this.c.y += dy
        yield
        continue
      }
      this.c.countB = frames
      do {
        this.c.x += dx
        this.c.y += dy
        yield
      } while (--this.c.countB !== 0)
    }
  }

  /** Up in smoke ($C214, $C232, $C5EC, $CB46, $D162): the smoke's first frame at its size (the mode set raw by the
   * caller), then its steps SMOKE_WAIT frames apart, looping on one counter and waiting on the other. */
  * smoking (which: Smoke, loop: 'countA' | 'countB', wait: 'countA' | 'countB'): Turns {
    const c = this.c
    this.show(which + '-0')
    this.size(...(which === 'smoke' ? CragsKind.SMOKE_SIZE : CragsKind.BIG_SMOKE_SIZE))
    c[loop] = CragsKind.SMOKE_STEPS
    do {
      yield * this.waitOn(wait, CragsKind.SMOKE_WAIT)
      const step = CragsKind.SMOKE_STEPS + 1 - c[loop]
      this.show(which === 'big-smoke' && step === CragsKind.SMOKE_STEPS ? CragsKind.AFTER_BIG_SMOKE : which + '-' + step)
    } while (--c[loop] !== 0)
  }

  /** A missile that touched the hero, or is done ($CB46): harmless and unhittable, back and up a little, up in smoke
   * and gone. */
  * spent (): Turns {
    this.c.energy = 0
    this.touches(false)
    this.c.mode = -1
    this.c.x += CragsKind.SPENT_BACK[0]
    this.c.y += CragsKind.SPENT_BACK[1]
    yield * this.smoking('smoke', 'countB', 'countA')
    this.vanish()
  }

  /** The spirit of a man struck down ($C914): it rises a line every other frame, out of sight between, then stands
   * a moment to the right. */
  * passing (): Turns {
    this.show('spirit-0')
    this.c.countB = CragsKind.SPIRIT_RISES
    do {
      yield
      this.c.y -= CragsKind.FLICKER
      yield
      this.c.y += CragsKind.FLICKER
      this.c.y -= 1
    } while (--this.c.countB !== 0)
    this.show('spirit-1')
    this.c.x += CragsKind.SPIRIT_OVER
    yield * this.waitB(CragsKind.SPIRIT_HOLD)
  }

  /** What it does when the gate's guards come out, or null for nothing (the gate opens, the guard marches, the bar
   * goes along). */
  comeOut (): Turns | null { return null }

  /** What it does placed with the guards already out, or null for nothing (the guard stands, the bar stands). */
  placedOut (): Turns | null { return null }

  /** Whether it is the gate holding still, far from the camera, for its guards to wait on. */
  get holding (): boolean { return false }

  /** The gate's guards come out ($BE5A): the flag set, and the gate, the guard and the bar each sent on in their
   * own way; this one, being one of them, goes on at once. */
  guardsComeOut (): void {
    this.world.flags.guardsOut = 1
    let mine: Turns | null = null
    for (const n of [CragsKind.GATE_SLOT, CragsKind.GUARD_SLOT, CragsKind.BAR_SLOT]) {
      const s = this.slot(n)
      if (!(s.kind instanceof CragsKind)) continue
      const turns = s.kind.comeOut()
      if (!turns) continue
      if (s === this.c) mine = turns
      else this.creatures.send(s, turns)
    }
    if (mine) this.become(mine)
  }

  /** A creature of another slot sent on in a behaviour of its own, when it is one of the crags' kinds and the
   * behaviour is for it (null: not for it). */
  sendTo (n: number, what: (kind: CragsKind) => Turns | null): void {
    const s = this.slot(n)
    if (!s.used || !(s.kind instanceof CragsKind)) return
    const turns = what(s.kind)
    if (turns) this.creatures.send(s, turns)
  }

  /** A kill flag of the place's set or cleared, by its number: the creatures spawned with it kept away or let back
   * (the gate keeps the bridge's pair away until its guards fall). Creatures has no way to clear one, so this reaches
   * the flags where it keeps them. */
  killFlag (n: number, set: boolean): void {
    this.creatures.setKilled(n, set)
  }

  /** Gone for good: its kill flag set. */
  * dead (): Turns {
    this.kill()
  }

  /** Gone, to come again. */
  * gone (): Turns {
    this.vanish()
  }

  /** Doing nothing, for ever. */
  * idle (): Turns {
    for (;;) yield
  }
}
