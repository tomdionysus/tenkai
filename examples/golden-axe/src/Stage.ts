// One round of play, the order of a step: the intro (Alex staggers in and collapses before round 1 begins),
// the hit-stop, the arena's clocks, everyone's update, the events and the camera, the round clear, and the
// world placed under the camera with any earthquake. The parts are made by StageFactory.

import type BackgroundScene from '../../../lib/BackgroundScene.ts'
import type Camera from '../../../lib/Camera.ts'
import type Input from '../../../lib/Input.ts'
import type { Arena } from './Arena.ts'
import type { Waves } from './Waves.ts'
import type { Player } from './Player.ts'
import type { Alex } from './Alex.ts'
import type { Carry, HudView, StageDef } from './types.ts'

/** What a {@link Stage} is given. */
export interface StageParts {
  /** The stage's layout (data/stages.json) */
  def: StageDef
  arena: Arena
  waves: Waves
  camera: Camera
  player: Player
  /** The intro's Alex, or null */
  alex: Alex | null
  /** The world scene: the stage's picture (placed under the camera, frozen by the hit-stop) */
  world: BackgroundScene
  /** The far strip (scrolled at its fraction) */
  far: BackgroundScene
  /** Start skips the intro */
  input: Input
  /** `stop()`: the round clear's silence */
  music: { stop: () => void }
  /** `onNextRound(carry)`: the round is over, what the player takes on */
  onNextRound: (carry: Carry) => void
}

const INTRO_STEPS = 240
const BANNER_STEPS = 120
const CLEAR_STEPS = 240

export class Stage {
  declare def: StageDef
  declare arena: Arena
  declare waves: Waves
  declare camera: Camera
  declare player: Player
  declare alex: Alex | null
  declare world: BackgroundScene
  declare far: BackgroundScene
  declare input: Input
  declare music: { stop: () => void }
  declare onNextRound: (carry: Carry) => void
  /** The far strip's scroll, a fraction of the camera's */
  declare farParallax: number
  /** Steps left of the round banner */
  declare banner: number
  /** Steps into the intro, or null when there is none under way */
  declare introTimer: number | null
  declare state: 'play' | 'clear' | 'over'
  /** Steps since the round was cleared */
  declare clearTimer: number

  /**
   * @param parts
   * @param parts.def The stage's layout (data/stages.json)
   * @param parts.arena
   * @param parts.waves
   * @param parts.camera
   * @param parts.player
   * @param parts.alex The intro's Alex, or null
   * @param parts.world The world scene: the stage's picture (placed under the camera, frozen by the hit-stop)
   * @param parts.far The far strip (scrolled at its fraction)
   * @param parts.input Start skips the intro
   * @param parts.music `stop()`: the round clear's silence
   * @param parts.onNextRound `onNextRound(carry)`: the round is over, what the player takes on
   */
  constructor ({ def, arena, waves, camera, player, alex, world, far, input, music, onNextRound }: StageParts) {
    this.def = def
    this.arena = arena
    this.waves = waves
    this.camera = camera
    this.player = player
    this.alex = alex
    this.world = world
    this.far = far
    this.input = input
    this.music = music
    this.onNextRound = onNextRound
    this.farParallax = def.far ? def.far.parallax : 0
    this.banner = 0
    this.introTimer = null
    this.state = 'play'
    this.clearTimer = 0
    if (alex) this.startIntro()
    else this.banner = BANNER_STEPS
  }

  // Alex staggers in and collapses before the round begins
  startIntro (): void {
    this.player.setState('cutscene', 'idle', 16)
    this.arena.others.push(this.alex!)
    this.introTimer = 0
  }

  stepIntro (): void {
    this.introTimer = this.introTimer! + 1
    if (this.introTimer === INTRO_STEPS || (this.introTimer > 60 && this.input.pressed('start'))) {
      this.player.setState('idle', 'idle', 16)
      this.banner = BANNER_STEPS
      this.introTimer = null
    }
  }

  /** Round clear: victory pose, then on to the next round. */
  clear (): void {
    this.state = 'clear'
    this.clearTimer = 0
    this.music.stop()
    this.player.victory()
  }

  /** The player is out of lives: nothing more happens here. */
  gameOver (): void {
    this.state = 'over'
  }

  step (): void {
    if (this.introTimer !== null) this.stepIntro()
    // A hit-stop freezes the battlefield, its animations included
    const arena = this.arena
    this.world.timeScale = arena.stop > 0 ? 0 : 1
    if (arena.stop > 0) {
      arena.stop--
      return
    }
    arena.tick()
    if (this.banner > 0) this.banner--
    arena.updateAll()
    switch (this.state) {
      case 'play':
        this.waves.update(arena.timer, this.camera)
        this.camera.follow(this.player, this.waves.limitX)
        break
      case 'clear':
        if (++this.clearTimer > CLEAR_STEPS) this.onNextRound(this.carry())
        break
    }
    // Place the world under the camera, with any magic earthquake
    this.world.x = -Math.round(this.camera.x) + arena.quake.x
    this.world.y = -Math.round(this.camera.y) + arena.quake.y
    this.far.offsetX = this.camera.x * this.farParallax
  }

  /** What the player takes into the next round. */
  carry (): Carry {
    const p = this.player
    return { lives: p.lives, pots: p.pots, score: p.score, hp: p.hp }
  }

  /** What the HUD shows now. */
  get view (): HudView {
    return {
      player: this.player,
      name: this.player.name,
      flash: this.arena.flash,
      alexWords: this.introTimer !== null && this.introTimer > 120,
      banner: this.banner,
      round: this.def.round,
      stageName: this.def.name,
      go: this.waves.go,
      clear: this.state === 'clear' && this.clearTimer > 60
    }
  }

  /** Everything off the world scene, the world and the far strip hidden. */
  destroy (): void {
    this.arena.removeAll()
    this.world.visible = false
    this.far.visible = false
  }
}
