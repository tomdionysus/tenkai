// A stage's scripted events (data/stages.json): when the camera reaches an event's place it stops there until
// every wave of the event is cleared; each wave's enemies, thieves and villagers are spawned after their delays;
// after the last wave GO shows, or for a boss event the round is clear.

export class Waves {
  /**
   * @param {object[]} events The stage's events, each `{ at, boss, waves }`
   * @param {object} parts
   * @param {Spawner} parts.spawner Makes what a wave lists
   * @param {function} parts.allClear `allClear()`: no enemy left and no thief still running
   * @param {function} parts.onBoss `onBoss()`: a boss event begins (its music)
   * @param {function} parts.onBossCleared `onBossCleared()`: the boss's waves are cleared (the round is)
   * @param {number} parts.goSteps How long GO shows (default 150)
   */
  constructor (events, { spawner, allClear, onBoss, onBossCleared, goSteps = 150 }) {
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
  get limitX () {
    if (this.event) return this.event.at
    if (this.index < this.events.length) return this.events[this.index].at
    return Infinity
  }

  /** Whether GO shows. */
  get go () { return this.goTimer > 0 }

  /** Whether an event's waves are in progress. */
  get active () { return this.event !== null }

  // A wave's spawns queued, each after its delay
  spawnWave (wave, timer) {
    const queue = (kind, list) => {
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
  update (timer, camera) {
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
