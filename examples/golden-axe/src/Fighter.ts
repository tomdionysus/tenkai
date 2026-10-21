import type { Arena } from './Arena.ts'
import type { Sprite } from './Sprite.ts'
import type { Sound } from './Sound.ts'
import type { Attack, Blow, FighterState, Team } from './types.ts'

// Physics in pixels per game step (60 per second)
const GRAVITY = 0.32
// Steps a knocked-down fighter lies on the ground before getting up
const LIE_TIME = 40
const RISE_TIME = 24
// Steps a dead fighter blinks before vanishing
const DEATH_TIME = 70

/**
 * A character on the battlefield: the player or an enemy. Position is (x, y) on the ground plane, where
 * y is depth into the screen, plus height z above the ground. Facing is 1 (right) or -1 (left).
 *
 * Attacks are defined as:
 *   { anim, windup, active, recover, reach, depth, damage, knockdown, sound, behind }
 * The first frame of the animation shows during windup, the last during active and recover. Targets in
 * reach while active are hit once each.
 */
export class Fighter {
  declare arena: Arena
  declare sprite: Sprite
  declare sound: Sound
  declare x: number
  declare y: number
  declare z: number
  declare vx: number
  declare vy: number
  declare vz: number
  declare facing: number
  declare maxHp: number
  declare hp: number
  declare width: number
  declare team: Team
  /** Steps left in which it cannot be hit */
  declare invulnerable: number
  declare removed: boolean
  declare state: FighterState
  /** Steps in the state */
  declare timer: number
  /** The attack under way */
  declare attack?: Attack | null
  /** Who the attack under way has hit */
  declare hitList: Set<Target>
  /** Whether the attack under way has landed */
  declare connected: boolean
  /** Whether the last attack landed */
  declare lastConnected?: boolean
  /** Steps a hurt fighter is stunned */
  declare stun: number
  /** The floor's level it stands on (default 0) */
  declare level?: number
  /** Whether it has come on screen (and is kept there) */
  declare entered?: boolean

  /**
   * @param arena The battlefield: opponents, the hit-stop, the floor's clamp
   * @param sprite The fighter on screen
   * @param sound
   * @param options x, y, z, facing, hp, width, team ('player' or 'enemy')
   */
  constructor (arena: Arena, sprite: Sprite, sound: Sound, options: FighterOptions = {}) {
    this.arena = arena
    this.sprite = sprite
    this.sound = sound
    this.x = options.x || 0
    this.y = options.y || 0
    this.z = options.z || 0
    this.vx = 0
    this.vy = 0
    this.vz = 0
    this.facing = options.facing || 1
    this.maxHp = this.hp = options.hp || 10
    this.width = options.width || 12
    this.team = options.team || 'enemy'
    this.invulnerable = 0
    this.removed = false
    this.setState('idle', 'idle', 16)
  }

  static get GRAVITY (): number { return GRAVITY }

  setState (state: FighterState, anim?: string, speed = 8, loop = true): void {
    this.state = state
    this.timer = 0
    if (anim) this.sprite.play(anim, speed, loop, true)
  }

  get canAct (): boolean { return this.state === 'idle' || this.state === 'walk' || this.state === 'run' }
  get isDown (): boolean { return this.state === 'knockdown' || this.state === 'lying' || this.state === 'rising' || this.state === 'dead' }
  get alive (): boolean { return this.hp > 0 && !this.removed }

  /** Whether this fighter can be hit right now. */
  get hittable (): boolean {
    return !this.removed && this.invulnerable <= 0 && !this.isDown
  }

  face (target: { x: number }): void {
    if (target.x !== this.x) this.facing = target.x > this.x ? 1 : -1
  }

  // Attacks

  startAttack (def: Attack): void {
    this.attack = def
    this.hitList = new Set()
    this.connected = false
    this.setState('attack', def.anim, 0, false)
    this.sprite.setFrame(0)
    this.vx = def.lunge ? this.facing * def.lunge : 0
    this.vy = 0
  }

  stepAttack (): void {
    const def = this.attack!
    const t = this.timer
    // Two poses: the first through the windup, the last from the active phase on; an animation of more frames
    // (Gilius's roll) plays them through the active phase
    const frames = this.sprite.frames
    if (t === def.windup) {
      if (frames <= 2) this.sprite.setFrame(frames - 1)
      if (def.sound !== false) this.sound.play(def.sound || 'swing', 0.5)
    }
    if (t >= def.windup && t < def.windup + def.active) {
      if (frames > 2) this.sprite.setFrame(Math.min(frames - 1, Math.floor((t - def.windup) * frames / def.active)))
      this.checkHits(def)
    }
    this.vx *= 0.85
    if (t >= def.windup + def.active + def.recover) this.endAttack()
  }

  endAttack (): void {
    this.attack = null
    this.setState('idle', 'idle', 16)
  }

  inReach (target: Placed, def: Blow): boolean {
    const dir = def.behind ? -this.facing : this.facing
    const dx = (target.x - this.x) * dir
    return Math.abs(target.y - this.y) <= (def.depth || 12) &&
      Math.abs(target.z - this.z) <= (def.height || 36) &&
      dx >= -6 && dx <= def.reach + target.width
  }

  checkHits (def: Blow): void {
    for (const target of this.arena.opponentsOf(this)) {
      if (this.hitList.has(target) || !target.hittable || !this.inReach(target, def)) continue
      this.hitList.add(target)
      this.connected = true
      target.takeHit(this, def)
    }
  }

  takeHit (attacker: Fighter, def: Blow): void {
    this.hp = Math.max(0, this.hp - def.damage)
    this.facing = (attacker.x > this.x) ? 1 : -1
    if (this.hp <= 0 || def.knockdown || this.z > 0) {
      this.sound.play(def.knockdown ? 'hitHeavy' : 'hit')
      this.knockdown(attacker.x > this.x ? -1 : 1, def.power || 1)
    } else {
      this.sound.play('hit')
      this.attack = null
      this.setState('hurt', 'hurt', 8, false)
      this.stun = def.stun || 18
      this.vx = (attacker.x > this.x ? -1 : 1) * 0.8
    }
    this.arena.hitStop(def.knockdown ? 6 : 3)
    this.onHit(attacker, def)
  }

  // Hook for subclasses
  onHit (attacker: Fighter, def: Blow): void {}

  knockdown (direction: number, power = 1): void {
    this.attack = null
    this.setState('knockdown', 'knockdown', 6, false)
    this.vz = 3.4 * power
    this.vx = direction * 1.7 * power
    this.vy = 0
    this.z = Math.max(this.z, 1)
  }

  // Per-step update

  update (): void {
    this.timer++
    if (this.invulnerable > 0) this.invulnerable--

    switch (this.state) {
      case 'attack':
        this.stepAttack()
        break
      case 'hurt':
        this.vx *= 0.8
        if (this.timer >= this.stun) this.setState('idle', 'idle', 16)
        break
      case 'knockdown':
        this.vz -= GRAVITY
        if (this.z + this.vz <= 0) {
          this.z = 0
          this.vz = 0
          this.vx = 0
          this.sound.play('thud', 0.7)
          this.setState('lying', 'lie', 0, false)
        }
        break
      case 'lying':
        if (this.timer >= LIE_TIME) {
          if (this.hp <= 0) this.die()
          else this.rise()
        }
        break
      case 'rising':
        if (this.timer >= RISE_TIME) {
          this.invulnerable = 30
          this.setState('idle', 'idle', 16)
        }
        break
      case 'dead':
        this.sprite.visible = Math.floor(this.timer / 4) % 2 === 0
        if (this.timer >= DEATH_TIME) this.remove()
        break
    }

    this.think()
    this.move()
    this.sprite.place(this.x, this.y, this.z, this.facing)
  }

  // Hook for subclasses: input or AI
  think (): void {}

  rise (): void {
    this.setState('rising', 'rise', RISE_TIME / 2, false)
    this.invulnerable = RISE_TIME + 30
  }

  die (): void {
    this.setState('dead', this.sprite.has('dead') ? 'dead' : 'lie', 0, false)
    this.onDeath()
  }

  onDeath (): void {}

  move (): void {
    this.x += this.vx
    this.y += this.vy
    if (this.state !== 'knockdown' || this.z > 0) this.z = Math.max(0, this.z + this.vz)
    if (this.z <= 0 && this.state !== 'knockdown') this.vz = 0
    this.arena.clamp(this)
  }

  remove (): void {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}

/** Where something stands, and how wide it is: what a blow reaches. */
export interface Placed {
  x: number
  y: number
  z: number
  width: number
}

/** What a fighter's blows can land on: the player, an enemy, a thief. */
export interface Target extends Placed {
  readonly hittable: boolean
  takeHit (attacker: Fighter, def: Blow): void
}

/** The options of a {@link Fighter}. */
export interface FighterOptions {
  x?: number
  y?: number
  z?: number
  /** 1 right or -1 left (default 1) */
  facing?: number
  /** Its health (default 10) */
  hp?: number
  /** How wide it is (default 12) */
  width?: number
  /** Its side (default 'enemy') */
  team?: Team
}
