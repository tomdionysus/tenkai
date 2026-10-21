// A round's parts, made and wired for each round from the stage's layout and what the player carries in: the
// floor, the camera, the arena, the spawner, the waves, the player, the intro's Alex, and the stage that steps
// them. The shared parts (the scenes, the sheets, the sound, the input, the data) are given once.

import { Floor } from './Floor.ts'
import type BackgroundScene from '../../../lib/BackgroundScene.ts'
import type Asset from '../../../lib/Asset.ts'
import type Input from '../../../lib/Input.ts'
import type { Size } from '../../../lib/types.ts'
import type { CharacterSheets } from './CharacterSheets.ts'
import type { Sound } from './Sound.ts'
import type { Carry, Enemies, FarStrip, HeroName, Heroes, StageDef } from './types.ts'
import { Camera } from '../../../index.ts'
import { Arena } from './Arena.ts'
import { Spawner } from './Spawner.ts'
import { Waves } from './Waves.ts'
import { Player } from './Player.ts'
import { Alex } from './Alex.ts'
import { Stage } from './Stage.ts'

/** What a {@link StageFactory} is given. */
export interface StageFactoryParts {
  /** The screen's size */
  view: Size
  /** The world scene */
  world: BackgroundScene
  /** The far strip */
  far: BackgroundScene
  /** `asset(name)`: the engine's Asset (the stage pictures) */
  asset: (name: string) => Asset
  sheets: CharacterSheets
  sound: Sound
  input: Input
  /** `random()`: 0 to 1 */
  random: () => number
  /** data/heroes.json */
  heroes: Heroes
  /** data/enemies.json */
  enemies: Enemies
}

/** What a round tells when it ends. */
export interface RoundEnds {
  /** `onNextRound(carry)`: the round is won, with what the player takes on */
  onNextRound: (carry: Carry) => void
  /** `onGameOver()`: the player is out of lives */
  onGameOver: () => void
}

export class StageFactory {
  declare view: Size
  declare world: BackgroundScene
  declare far: BackgroundScene
  declare asset: (name: string) => Asset
  declare sheets: CharacterSheets
  declare sound: Sound
  declare input: Input
  declare random: () => number
  declare heroes: Heroes
  declare enemies: Enemies

  /**
   * @param parts
   * @param parts.view The screen's size
   * @param parts.world The world scene
   * @param parts.far The far strip
   * @param parts.asset `asset(name)`: the engine's Asset (the stage pictures)
   * @param parts.sheets
   * @param parts.sound
   * @param parts.input
   * @param parts.random `random()`: 0 to 1
   * @param parts.heroes data/heroes.json
   * @param parts.enemies data/enemies.json
   */
  constructor ({ view, world, far, asset, sheets, sound, input, random, heroes, enemies }: StageFactoryParts) {
    this.view = view
    this.world = world
    this.far = far
    this.asset = asset
    this.sheets = sheets
    this.sound = sound
    this.input = input
    this.random = random
    this.heroes = heroes
    this.enemies = enemies
  }

  /**
   * A round from its layout, the hero's name ('ax', 'gilius' or 'tyris') and what the player carries in (lives,
   * pots, score, hp), telling `onNextRound(carry)` when it is won and `onGameOver()` when the player is out of lives.
   */
  make (def: StageDef, hero: HeroName, carry: Partial<Carry>, { onNextRound, onGameOver }: RoundEnds): Stage {
    const numbers = this.heroes[hero]
    // The stage's picture on the world scene
    const world = this.world
    world.asset = this.asset(def.image)
    world.width = def.width
    world.height = def.height
    world.visible = true
    this.setFar(def.far)
    const floor = new Floor(def, this.view.width)
    // The arcade's camera: the hero 150 ahead of the left edge, two pixels a step, forward only, held at an
    // event; eased down and up after him on a tall stage
    const camera = new Camera({ width: def.width, height: def.height, viewWidth: this.view.width, viewHeight: this.view.height, lead: 150, leadY: 150, speed: 2, forwardOnly: true, ease: 0.1 })
    let stage: Stage | null = null
    const arena = new Arena({ floor, camera, sound: this.sound, random: this.random, onGameOver: () => { stage!.gameOver(); onGameOver() } })
    const spawner = new Spawner({ arena, sheets: this.sheets, world, sound: this.sound, random: this.random, enemies: this.enemies, lowerLevel: !!def.dropAt, viewWidth: this.view.width })
    const waves = new Waves(def.events, {
      spawner,
      allClear: () => arena.clear,
      onBoss: () => this.sound.playTrack('battlefield'),
      onBossCleared: () => stage!.clear()
    })
    const player = new Player({
      arena,
      sprite: this.sheets.sprite(world, numbers.atlas),
      sound: this.sound,
      input: this.input,
      hero: numbers,
      options: { x: def.start.x, y: def.start.y, lives: carry.lives, pots: carry.pots, score: carry.score }
    })
    player.level = 0
    if (carry.hp) player.hp = carry.hp
    arena.player = player
    const alex = def.intro === 'alex' ? new Alex(this.sheets.sprite(world, 'alex'), this.sound, 250, 190) : null
    stage = new Stage({
      def,
      arena,
      waves,
      camera,
      player,
      alex,
      world,
      far: this.far,
      input: this.input,
      music: { stop: () => this.sound.stopMusic() },
      onNextRound
    })
    return stage
  }

  // The far strip: the stage's, at its place on its picture over its sky, or none
  setFar (def: FarStrip | undefined): void {
    const far = this.far
    if (def) {
      far.asset = this.asset(def.image)
      far.sourceX = def.x
      far.sourceY = def.y
      far.width = def.w
      far.height = def.h
      far.fill = def.sky
    }
    far.visible = !!def
  }
}
