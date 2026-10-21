import { Fighter } from './Fighter.ts'
import type { FighterOptions } from './Fighter.ts'
import type Input from '../../../lib/Input.ts'
import type { Arena } from './Arena.ts'
import type { Sprite } from './Sprite.ts'
import type { Sound } from './Sound.ts'
import type { Hero, HeroAttacks } from './types.ts'

/** The options of a {@link Player}: a fighter's, and what it carries in. */
export interface PlayerOptions extends FighterOptions {
  /** Lives (default 3) */
  lives?: number
  /** Magic pots (default 0) */
  pots?: number
  /** Score (default 0) */
  score?: number
}

/** What a {@link Player} is given. */
export interface PlayerParts {
  arena: Arena
  sprite: Sprite
  sound: Sound
  /** The engine's input */
  input: Input
  /** The hero's numbers (data/heroes.json) */
  hero: Hero
  /** x, y, lives, pots, score, hp */
  options?: PlayerOptions
}

/**
 * The hero under the player's control (Ax Battler, Gilius Thunderhead or Tyris Flare): walking in depth, running
 * on a double tap, the three-hit combo, the run attack, the jump and jump attack, the back attack, magic from
 * pots, lives. The hero's numbers are data/heroes.json.
 */
export class Player extends Fighter {
  declare input: Input
  declare hero: Hero
  declare attacks: HeroAttacks
  declare lives: number
  declare pots: number
  declare score: number
  /** The combo's blow last struck, 1 to 3 */
  declare comboStep: number
  /** Steps left in which the combo goes on */
  declare comboTimer: number
  /** Whether the jump attack has been struck in this jump */
  declare jumpAttacking: boolean
  /** The pots the magic under way was cast with */
  declare magicLevel: number

  /**
   * @param parts
   * @param parts.arena
   * @param parts.sprite
   * @param parts.sound
   * @param parts.input The engine's input
   * @param parts.hero The hero's numbers (data/heroes.json)
   * @param parts.options x, y, lives, pots, score, hp
   */
  constructor ({ arena, sprite, sound, input, hero, options = {} }: PlayerParts) {
    super(arena, sprite, sound, Object.assign({ hp: hero.bars * hero.barHp, team: 'player', width: hero.width }, options))
    this.input = input
    this.hero = hero
    this.attacks = hero.attacks
    this.lives = options.lives || 3
    this.pots = options.pots || 0
    this.score = options.score || 0
    this.comboStep = 0
    this.comboTimer = 0
  }

  get bars (): number { return Math.ceil(this.hp / this.hero.barHp) }
  get maxBars (): number { return Math.ceil(this.maxHp / this.hero.barHp) }
  /** The name on the panel. */
  get name (): string { return this.hero.name }

  get hittable (): boolean {
    return super.hittable && this.state !== 'magic' && this.state !== 'victory' && this.state !== 'cutscene'
  }

  think (): void {
    if (this.comboTimer > 0) this.comboTimer--
    switch (this.state) {
      case 'idle':
      case 'walk':
      case 'run':
        this.control(this.input)
        break
      case 'jump':
        this.stepJump(this.input)
        break
      case 'magic':
        this.stepMagic()
        break
    }
  }

  control (input: Input): void {
    const ax = this.hero
    if (input.pressed('magic') && this.pots > 0) return this.startMagic()
    if (input.pressed('attack') && input.down('jump')) return this.startAttack(this.attacks.backAttack)
    if (input.pressed('jump')) return this.startJump(input)
    if (input.pressed('attack')) {
      if (this.state === 'run') return this.startAttack(this.attacks.runAttack)
      return this.comboAttack()
    }

    const dx = input.axis('left', 'right')
    const dy = input.axis('up', 'down')
    if (this.state === 'run' && dx === this.facing) {
      this.vx = ax.runX * dx
      this.vy = dy * ax.walkY
      return
    }
    if (dx && input.doubleTapped(dx > 0 ? 'right' : 'left')) {
      this.facing = dx
      this.setState('run', 'run', 5)
      return
    }
    if (dx) this.facing = dx
    this.vx = dx * ax.walkX
    this.vy = dy * ax.walkY
    if (dx || dy) {
      if (this.state !== 'walk') this.setState('walk')
      this.sprite.play(dy < 0 && !dx ? 'walkUp' : 'walk', 8)
    } else if (this.state !== 'idle') {
      this.setState('idle', 'idle', 16)
    }
  }

  comboAttack (): void {
    // The combo continues only while hits keep landing
    let next = (this.comboTimer > 0 && this.lastConnected) ? this.comboStep + 1 : 1
    if (next > 3) next = 1
    this.comboStep = next
    this.startAttack(this.attacks[('attack' + next) as 'attack1' | 'attack2' | 'attack3'])
  }

  endAttack (): void {
    if (this.attack && this.attack.anim.startsWith('attack')) {
      this.lastConnected = this.connected
      this.comboTimer = this.comboStep < 3 ? this.hero.comboWindow : 0
    }
    super.endAttack()
  }

  // Jumping

  startJump (input: Input): void {
    const ax = this.hero
    const running = this.state === 'run'
    this.setState('jump', 'jump', 0, false)
    this.vz = ax.jumpVz
    this.vx = running ? ax.runX * this.facing : input.axis('left', 'right') * ax.walkX * 1.2
    this.vy = input.axis('up', 'down') * ax.walkY * 0.6
    this.jumpAttacking = false
    this.hitList = new Set()
  }

  stepJump (input: Input): void {
    this.vz -= Fighter.GRAVITY
    this.sprite.setFrame(this.vz > 0 ? 0 : 1)
    if (input.pressed('attack') && !this.jumpAttacking) {
      this.jumpAttacking = true
      this.sprite.play('jumpAttack', 0, false, true)
      this.sound.play('swing', 0.5)
    }
    if (this.jumpAttacking) this.checkHits(this.attacks.jumpAttack)
    if (this.z + this.vz <= 0 && this.vz < 0) {
      this.z = 0
      this.vz = 0
      this.vx = 0
      this.vy = 0
      this.sound.play('land', 0.4)
      this.setState('idle', 'idle', 16)
      this.attack = null
    }
  }

  // Magic: strikes every enemy on screen, stronger with more pots (the hero's power a pot)

  startMagic (): void {
    this.setState('magic', 'magic', 10, false)
    this.vx = this.vy = 0
    this.magicLevel = this.pots
    this.pots = 0
  }

  stepMagic (): void {
    if (this.timer === 40) this.arena.castMagic(this, this.magicLevel * this.hero.magicPower)
    if (this.timer >= 100) this.setState('idle', 'idle', 16)
  }

  // Damage and lives

  onHit (): void {
    this.sound.play('hurt', 0.7)
    this.comboTimer = 0
  }

  rise (): void {
    if (this.hp <= 0) return this.die()
    super.rise()
  }

  die (): void {
    this.sound.play('playerDie')
    this.lives--
    this.setState('dead', 'lie', 0, false)
  }

  update (): void {
    if (this.state === 'dead') {
      // Blink on the ground, then come back with full health if lives remain
      this.timer++
      this.sprite.visible = Math.floor(this.timer / 4) % 2 === 0
      if (this.timer >= 90) {
        this.sprite.visible = true
        if (this.lives > 0) {
          this.hp = this.maxHp
          this.invulnerable = 150
          this.setState('rising', 'rise', 12, false)
        } else {
          this.arena.gameOver()
        }
      }
      this.sprite.place(this.x, this.y, this.z, this.facing)
      return
    }
    // Flicker while invulnerable after respawning
    this.sprite.visible = this.invulnerable <= 60 || Math.floor(this.invulnerable / 3) % 2 === 0
    super.update()
  }

  heal (amount: number): void {
    this.hp = Math.min(this.maxHp, this.hp + amount)
  }

  victory (): void {
    this.vx = this.vy = 0
    this.setState('victory', 'victory', 20, false)
  }
}
