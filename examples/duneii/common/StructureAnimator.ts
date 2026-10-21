// Structures' animations, as the original runs them (OpenDUNE's animation.c; the Amiga program's command lists, a
// word each, exported in structures.json's `animations`): setting a structure's state shows its standing tiles and
// starts the state's list (idle, busy, ready; a just-placed structure its foundation), and every game tick each
// running list does one command: show a tile set of the structure's icon group, pause (for its ticks and a random 0-3
// more: the battle's random generator, as the original's), go back to the start or a few commands back, or end.
// Run on the server because its pauses draw on the shared random numbers; each structure's tile set (`frame`) is
// sent for drawing.

import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { GameClock } from './GameClock.ts'
import type { Structure } from './Structure.ts'
import type { AnimationStep } from './types.ts'

export class StructureAnimator {
  declare catalogue: Catalogue
  declare clock: GameClock

  /**
   * @param options
   * @param options.catalogue
   * @param options.clock
   */
  constructor ({ catalogue, clock }: { catalogue: Catalogue, clock: GameClock }) {
    this.catalogue = catalogue
    this.clock = clock
  }

  static get STANDING () { return 2 }
  // A just-placed structure's: its construction site, tile set 0 (OpenDUNE's g_table_animation_structure[1]; set 1 is
  // the rubble a destroyed structure leaves)
  static get FOUNDATION (): AnimationStep[] { return [[6, 0], [1, 0]] }

  /** A structure's state set (OpenDUNE's Structure_SetState and Structure_UpdateMap): its animation starts again. */
  start (s: Structure): void {
    s.frame = StructureAnimator.STANDING
    const info = this.catalogue.structure(s.type)
    let commands: AnimationStep[] | null = null
    if (s.state >= 0) commands = (info.animations || [])[Math.min(s.state, 2)] || null
    else commands = StructureAnimator.FOUNDATION
    s.animation = commands ? { commands, current: 0, next: this.clock.timer } : null
  }

  /** One game tick of every running animation. */
  tick (battle: Battle, now: number): void {
    for (const s of battle.structures.all()) {
      const a = s.animation
      if (!a || a.next > now) continue
      const [command, parameter]: AnimationStep = a.commands[a.current] || [0, 0]

      a.current++
      switch (command) {
        case 1: s.animation = null; break
        case 3: a.next = now + parameter + (battle.random.next() % 4); break
        case 4: a.current = 0; break
        case 5: battle.emit({ name: 'voice', data: { voice: parameter, tile: s.tile } }); break
        case 6: s.frame = parameter; break
        case 7: a.current += parameter - 1; break
        case 2:
        case 8: break
        default: s.animation = null
      }
    }
  }
}
