import { Fighter } from './Fighter.js'

/**
 * The hero under the player's control (Ax Battler, Gilius Thunderhead or Tyris Flare): walking in depth, running
 * on a double tap, the three-hit combo, the run attack, the jump and jump attack, the back attack, magic from
 * pots, lives. The hero's numbers are data/heroes.json.
 */
export class Player extends Fighter {
  /**
   * @param {object} parts
   * @param {Arena} parts.arena
   * @param {Sprite} parts.sprite
   * @param {Sound} parts.sound
   * @param {Input} parts.input The engine's input
   * @param {object} parts.hero The hero's numbers (data/heroes.json)
   * @param {object} parts.options x, y, lives, pots, score, hp
   */
  constructor ({ arena, sprite, sound, input, hero, options = {} }) {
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

  get bars () { return Math.ceil(this.hp / this.hero.barHp) }
  get maxBars () { return Math.ceil(this.maxHp / this.hero.barHp) }
  /** The name on the panel. */
  get name () { return this.hero.name }

  get hittable () {
    return super.hittable && this.state !== 'magic' && this.state !== 'victory' && this.state !== 'cutscene'
  }

  think () {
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

  control (input) {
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

  comboAttack () {
    // The combo continues only while hits keep landing
    let next = (this.comboTimer > 0 && this.lastConnected) ? this.comboStep + 1 : 1
    if (next > 3) next = 1
    this.comboStep = next
    this.startAttack(this.attacks['attack' + next])
  }

  endAttack () {
    if (this.attack && this.attack.anim.startsWith('attack')) {
      this.lastConnected = this.connected
      this.comboTimer = this.comboStep < 3 ? this.hero.comboWindow : 0
    }
    super.endAttack()
  }

  // Jumping

  startJump (input) {
    const ax = this.hero
    const running = this.state === 'run'
    this.setState('jump', 'jump', 0, false)
    this.vz = ax.jumpVz
    this.vx = running ? ax.runX * this.facing : input.axis('left', 'right') * ax.walkX * 1.2
    this.vy = input.axis('up', 'down') * ax.walkY * 0.6
    this.jumpAttacking = false
    this.hitList = new Set()
  }

  stepJump (input) {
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

  startMagic () {
    this.setState('magic', 'magic', 10, false)
    this.vx = this.vy = 0
    this.magicLevel = this.pots
    this.pots = 0
  }

  stepMagic () {
    if (this.timer === 40) this.arena.castMagic(this, this.magicLevel * this.hero.magicPower)
    if (this.timer >= 100) this.setState('idle', 'idle', 16)
  }

  // Damage and lives

  onHit () {
    this.sound.play('hurt', 0.7)
    this.comboTimer = 0
  }

  rise () {
    if (this.hp <= 0) return this.die()
    super.rise()
  }

  die () {
    this.sound.play('playerDie')
    this.lives--
    this.setState('dead', 'lie', 0, false)
  }

  update () {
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

  heal (amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount)
  }

  victory () {
    this.vx = this.vy = 0
    this.setState('victory', 'victory', 20, false)
  }
}
