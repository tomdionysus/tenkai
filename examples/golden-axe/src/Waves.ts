// A stage's scripted events (data/stages.json): when the camera reaches an event's place it stops there until
// every wave of the event is cleared; each wave's enemies, thieves and villagers are spawned after their delays;
// after the last wave GO shows, or for a boss event the round is clear.

import type Camera from '../../../lib/Camera.ts'
import type { Spawner } from './Spawner.ts'
import type { SpawnEntry, SpawnKind, StageEvent, Wave } from './types.ts'

/** A wave's entry waiting for its step. */
export interface PendingSpawn {
  kind: SpawnKind
  def: SpawnEntry
  /** The stage's step it spawns at */
  at: number
}

/** What {@link Waves} is given. */
export interface WavesParts {
  /** Makes what a wave lists */
  spawner: Spawner
  /** `allClear()`: no enemy left and no thief still running */
  allClear: () => boolean
  /** `onBoss()`: a boss event begins (its music) */
  onBoss: () => void
  /** `onBossCleared()`: the boss's waves are cleared (the round is) */
  onBossCleared: () => void
  /** How long GO shows (default 150) */
  goSteps?: number
}

export class Waves {
  declare events: StageEvent[]
  declare spawner: Spawner
  declare allClear: () => boolean
  declare onBoss: () => void
  declare onBossCleared: () => void
  declare goSteps: number
  /** The next event's index */
  declare index: number
  /** The event under way, or null */
  declare event: StageEvent | null
  /** The wave of the event under way */
  declare waveIndex: number
  declare pending: PendingSpawn[]
  /** Steps left of GO */
  declare goTimer: number

  /**
   * @param events The stage's events, each `{ at, boss, waves }`
   * @param parts
   * @param parts.spawner Makes what a wave lists
   * @param parts.allClear `allClear()`: no enemy left and no thief still running
   * @param parts.onBoss `onBoss()`: a boss event begins (its music)
   * @param parts.onBossCleared `onBossCleared()`: the boss's waves are cleared (the round is)
   * @param parts.goSteps How long GO shows (default 150)
   */
  constructor (events: StageEvent[], { spawner, allClear, onBoss, onBossCleared, goSteps = 150 }: WavesParts) {
    this.events = events
    this.spawner = spawner
    this.allClear = allClear
    this.onBoss = onBoss
    this.onBossCleared = onBossCleared
    this.goSteps = goSteps
    this.index = 0
    this.event = null
    this.waveIndex = 0
    this.pending = []
    this.goTimer = 0
  }

  /** How far right the camera may go: the event's place, or the next one's. */
  get limitX (): number {
    if (this.event) return this.event.at
    if (this.index < this.events.length) return this.events[this.index].at
    return Infinity
  }

  /** Whether GO shows. */
  get go (): boolean { return this.goTimer > 0 }

  /** Whether an event's waves are in progress. */
  get active (): boolean { return this.event !== null }

  // A wave's spawns queued, each after its delay
  spawnWave (wave: Wave, timer: number): void {
    const queue = (kind: SpawnKind, list: SpawnEntry[] | undefined): void => {
      for (const def of list || []) this.pending.push({ kind, def, at: timer + (def.delay || 0) })
    }
    queue('enemy', wave.enemies)
    queue('thief', wave.thieves)
    queue('villager', wave.villagers)
  }

  /**
   * One step at `timer` (the stage's step count): an event begun as the camera reaches it (the camera snapped
   * there), the spawns due, the next wave or the event's end.
   */
  update (timer: number, camera: Pick<Camera, 'x' | 'snap'>): void {
    if (this.goTimer > 0) this.goTimer--
    if (!this.event && this.index < this.events.length && camera.x >= this.events[this.index].at) {
      this.event = this.events[this.index++]
      camera.snap(this.event.at)
      this.waveIndex = 0
      this.spawnWave(this.event.waves[0], timer)
      if (this.event.boss) this.onBoss()
    }
    const due = this.pending.filter((p) => p.at <= timer)
    this.pending = this.pending.filter((p) => p.at > timer)
    for (const p of due) this.spawner.spawn(p.kind, p.def, camera.x)
    if (this.event && this.pending.length === 0 && this.allClear()) {
      if (++this.waveIndex < this.event.waves.length) {
        this.spawnWave(this.event.waves[this.waveIndex], timer)
      } else if (this.event.boss) {
        this.event = null
        this.onBossCleared()
      } else {
        this.event = null
        this.goTimer = this.goSteps
      }
    }
  }
}
