// The officer under the player's control as a character (notes/officers.md, notes/weapons.md): his stats, the
// damage a hit does him and his rate of fire; being hit, dying (and dying outside), his collapse and the corpse
// that rises as his plasmozomb; his shots; and how the original's drawing sees him (waking, falling asleep,
// lying dead). The game decides where his commands come from and what moves him (the lifts, the hatches, the
// outside); the station check (tools/checks/station.ts) runs the same class from a recorded trace.

// The state a character record shows while waking (7), falling asleep ($0D) or lying dead ($0F)
import { Snapshot } from './Snapshot.ts'
import type { Copied } from './Snapshot.ts'
import type { Emit, MoveScript, StationSound } from './types.ts'
import type { Mover } from './Mover.ts'
import type { Shots } from './Shots.ts'

const WAKING = 7
const FALLING_ASLEEP = 0x0d
const LYING = 0x0f

/** His body as he needs it: where it is, and whether it blocks others. */
export interface PlayerOfficerBody {
  x: number
  y: number
  z: number
  solid?: boolean
}

/** The sounds he makes (none, headless). */
export type PlayerOfficerSound = Pick<StationSound, 'effect' | 'playTune'>

/** What he is given (the station check gives only the body, mover, shots, raise and onRisen). */
export interface PlayerOfficerParts {
  body: PlayerOfficerBody
  mover: Mover
  shots: Shots
  sound?: PlayerOfficerSound
  emit?: Emit
  raise?: (x: number, y: number, z: number) => unknown
  onRisen?: () => void
  onDeath?: () => void
}

/** Something a shot can hit: where, how tall, and what a hit does. */
export interface OfficerTarget {
  id: number
  x: number
  y: number
  z: number
  height: number
  hit: (shot: unknown) => void
}

/** His corpse: lying cycles left to the rising (16 to 1), 'risen', 'outside' for a death in space, or null. */
export type Corpse = number | 'risen' | 'outside' | null

/** What he saves of himself. */
export type PlayerOfficerSnapshot = ReturnType<PlayerOfficer['snapshot']>

export class PlayerOfficer {
  declare body: PlayerOfficerBody
  declare mover: Mover
  declare shots: Shots
  declare sound: PlayerOfficerSound
  declare emit: Emit
  declare raise: (x: number, y: number, z: number) => unknown
  declare onRisen: () => void
  declare onDeath: () => void
  declare stats: number[]
  declare damage: number[]
  declare fireRate: number
  declare dead: boolean
  declare collapsing: boolean
  declare corpse: Corpse
  declare frozen: number
  declare sleeping: number

  /**
   * @param parts
   * @param parts.body His body in the world
   * @param parts.mover His movement scripts
   * @param parts.shots The shots
   * @param parts.sound `effect(id, channel)` and `playTune(n)` (nothing, headless)
   * @param parts.emit `emit(name, data)`: his messages
   * @param parts.raise `raise(x, y, z)`: his corpse rises as a plasmozomb if a record is free
   * @param parts.onRisen After it has risen (his body leaves the world)
   * @param parts.onDeath When he dies (the officer's alive flag cleared)
   */
  constructor ({ body, mover, shots, sound = { effect () {}, playTune () {} }, emit = () => {}, raise = () => false, onRisen = () => {}, onDeath = () => {} }: PlayerOfficerParts) {
    this.body = body
    this.mover = mover
    this.shots = shots
    this.sound = sound
    this.emit = emit
    this.raise = raise
    this.onRisen = onRisen
    this.onDeath = onDeath
    // Health, stamina, morale, the damage a hit does him and his fire cooldown
    this.stats = [0, 0, 0]
    this.damage = [0, 0, 0]
    this.fireRate = 4
    this.dead = false
    // Collapsing ($4E) until his collapse ends; then `corpse` counts the lying cycles down to the rising (16 to
    // 1), and is 'risen' after it, or 'outside' for a death in space (no plasmozomb)
    this.collapsing = false
    this.corpse = null
    // Ticks left waking (32) or falling asleep (24) in a cryo pod
    this.frozen = 0
    this.sleeping = 0
  }

  // Hit by a shot, a droid's or an alien's alike: the officer's stats fall by his damage row,
  // stopping at the first to run out. Health out: he is dead.
  hurt (shot?: unknown): void {
    this.sound.effect(0x19)
    // Hit again once dead: the shot bursts on him and nothing more (the original started his collapse over at
    // every hit, so steady fire, another player's now, kept him from ever lying still)
    if (this.dead) return
    for (let i = 0; i < 3; i++) {
      this.stats[i] -= this.damage[i]
      if (this.stats[i] >= 0) continue
      this.stats[i] = 0
      if (i === 0) this.die()
      break
    }
  }

  // Out of oxygen outside: dead at once, message 43; he struggles, then floats. No plasmozomb.
  dieOutside (): void {
    this.dead = true
    this.corpse = 'outside'
    this.stats[0] = 0
    this.onDeath()
    this.emit('message', { id: 0x2b })
  }

  die (): void {
    this.dead = true
    this.collapsing = true
    // His body no longer blocks anyone: the living walk over him
    this.body.solid = false
    this.onDeath()
    this.mover.force(8, 0x0f)
    this.emit('message', { id: 0x2b })
  }

  /**
   * After his movement script's tick, dead: the collapse ends (event 8) with him lying still (script $19); each
   * time that ends (event 9) the count runs down, and at 0, 16 lyings later, the body rises as his plasmozomb
   *.
   */
  afterMove (): void {
    if (!this.dead || !this.mover.ended) return
    const event = (this.mover.script as MoveScript).flags >> 4
    if (event === 8) {
      // The body falls (sample $80 on channel 3), then the death tune
      this.sound.effect(0x80, 3)
      this.sound.playTune(2)
      this.mover.force(8, 0x10)
      this.corpse = 16
      this.collapsing = false
    } else if (event === 9 && typeof this.corpse === 'number' && --this.corpse === 0) {
      // Not yet (no plasmodian has reached the body, or no record is free): one more lying cycle, and again
      if (!this.raiseCorpse()) this.corpse = 1
    }
  }

  raiseCorpse (): boolean {
    if (!this.raise(this.body.x, this.body.y, this.body.z)) return false
    this.corpse = 'risen'
    this.onRisen()
    return true
  }

  /** Fire, when the button is held, the script allows it and the gun has cooled down (an event of his script). */
  fire (held: boolean): void {
    if (this.dead || !held || !this.mover.canFire || this.mover.cooldown !== 0) return
    if (this.shots.fire(this.body.x, this.body.y, this.body.z, this.mover.facing, 0)) {
      this.mover.cooldown = this.fireRate
      // The officer's shot sounds on channel 0 or 1 by his facing
      this.sound.effect(0x11, this.mover.facing & 1)
    }
  }

  // Shots pass characters in state 5 and $4F (the original's shot hit test): the dead officer only once he lies
  // ($4F), so spit still bursts on him while he collapses ($4E)
  targets (): OfficerTarget[] {
    if (this.dead && !this.collapsing) return []
    return [{ id: 0, x: this.body.x, y: this.body.y, z: this.body.z, height: 34, hit: (shot: unknown) => this.hurt(shot) }]
  }

  /**
   * How the original's drawing sees him for its random draws (common/StationTick.ts): { state, height }, or null
   * when it draws him plainly.
   */
  drawnState (): { state: number, height: number } | null {
    const state = this.frozen ? WAKING : this.sleeping ? FALLING_ASLEEP : this.dead && this.corpse !== null ? LYING : 0
    return state ? { state, height: this.corpse === 'risen' ? 1 : 32 } : null
  }

  snapshot (): Copied<PlayerOfficer, 'body' | 'mover' | 'shots' | 'sound' | 'emit' | 'raise' | 'onRisen' | 'onDeath'> {
    return Snapshot.copy<PlayerOfficer, 'body' | 'mover' | 'shots' | 'sound' | 'emit' | 'raise' | 'onRisen' | 'onDeath'>(this, ['body', 'mover', 'shots', 'sound', 'emit', 'raise', 'onRisen', 'onDeath'])
  }

  restore (s: PlayerOfficerSnapshot): void {
    Object.assign(this, Snapshot.clone(s))
  }
}
