import { Fighter } from './Fighter.ts'
import type { FighterOptions } from './Fighter.ts'
import type { Arena } from './Arena.ts'
import type { Sprite } from './Sprite.ts'
import type { Sound } from './Sound.ts'
import type { EnemyType, EnemyVariant } from './types.ts'

/** The options of an {@link Enemy}: a fighter's, and when it joins the fight. */
export interface EnemyOptions extends FighterOptions {
  /** The arena's step to join the fight at (default 0) */
  wait?: number
}

/** What an {@link Enemy} is given. */
export interface EnemyParts {
  arena: Arena
  sprite: Sprite
  sound: Sound
  /** `random()`: 0 to 1 */
  random: () => number
  type: EnemyType
  variant: EnemyVariant
  /** At most this many enemies attack at once */
  maxAttackers: number
  /** x, y, wait (the step to join the fight at), facing */
  options?: EnemyOptions
}

/**
 * An enemy of a type and variant (data/enemies.json), and its AI: waits its turn when the attack slots are
 * full, flanks the player with another attacker on the other side, attacks when lined up and in range, chains
 * its combo while it lands, and now and then charges or leaps in from further away.
 */
export class Enemy extends Fighter {
  declare random: () => number
  declare type: EnemyType
  declare maxAttackers: number
  declare speed: number
  declare points: number
  /** The arena's step it joins the fight at */
  declare waitUntil: number
  /** Steps before it may attack again */
  declare cooldown: number
  /** The blow of its combo it is at, 0 when none */
  declare combo: number
  /** How far off the player's depth it hovers */
  declare offsetY: number
  /** Whom it fights: the player, or whoever hit it last */
  declare target: Fighter | null
  /** The side of the target it attacks from (1 or -1), 0 when none */
  declare side?: number

  /**
   * @param parts
   * @param parts.arena
   * @param parts.sprite
   * @param parts.sound
   * @param parts.random `random()`: 0 to 1
   * @param parts.type The type: hp, speed, width, range, points, attacks, runAttack, jumpAttack, heavy, female
   * @param parts.variant The variant's hp and speed factors
   * @param parts.maxAttackers At most this many enemies attack at once
   * @param parts.options x, y, wait (the step to join the fight at), facing
   */
  constructor ({ arena, sprite, sound, random, type, variant, maxAttackers, options = {} }: EnemyParts) {
    super(arena, sprite, sound, Object.assign({ hp: Math.round(type.hp * variant.hp), width: type.width }, options))
    this.random = random
    this.type = type
    this.maxAttackers = maxAttackers
    this.speed = type.speed * variant.speed
    this.points = type.points
    // Hold back for a moment after entering, like the arcade bosses waiting for their escorts
    this.waitUntil = options.wait || 0
    this.cooldown = 30 + random() * 40
    this.combo = 0
    this.offsetY = (random() - 0.5) * 30
    this.target = arena.player
  }

  think (): void {
    if (this.cooldown > 0) this.cooldown--
    if (this.state === 'enemyJump') return this.stepJump()
    if (!this.canAct) return

    // Finish a combo while it keeps landing
    if (this.combo > 0 && this.combo < this.type.attacks.length && this.lastConnected && this.inReach(this.target!, this.type.attacks[this.combo])) {
      return this.startAttack(this.type.attacks[this.combo++])
    }
    this.combo = 0

    const p = this.target
    if (this.arena.timer < this.waitUntil || !p || p.state === 'dead' || p.state === 'cutscene') return this.idle()

    const dx = p.x - this.x
    const dy = p.y - this.y
    const dist = Math.abs(dx)
    const attackers = this.arena.attackers
    const attacker = attackers.has(this) || attackers.size < this.maxAttackers

    // Wait at a distance while others attack
    if (!attacker) return this.hover(p, 80)

    attackers.add(this)
    this.face(p)

    // Attack when lined up and in range
    const first = this.type.attacks[0]
    if (this.cooldown <= 0 && Math.abs(dy) <= 6 && this.inReach(p, first) && p.hittable) {
      this.combo = 1
      this.cooldown = 50 + this.random() * 60
      return this.startAttack(first)
    }

    // Occasionally charge or leap in from further away
    if (this.cooldown <= 0 && Math.abs(dy) <= 8 && p.hittable) {
      if (this.type.runAttack && dist > 90 && dist < 160 && this.random() < 0.02) return this.charge()
      if (this.type.jumpAttack && dist > 50 && dist < 80 && this.random() < 0.02) return this.leap()
    }

    // Walk to a spot beside the player. A second attacker takes the other side, so they flank rather
    // than stack up on the same spot.
    if (!this.side) {
      const other = [...attackers].find((a) => a !== this && a.side)
      this.side = other ? -other.side! : (this.x < p.x ? -1 : 1)
    }
    let slotX = p.x + this.side * (this.type.range + p.width)
    // No room on that side of a cornered player: come round the other side
    if (this.arena.offscreen(slotX, -16)) {
      this.side = -this.side
      slotX = p.x + this.side * (this.type.range + p.width)
    }
    this.walkTo(slotX, p.y)
  }

  walkTo (tx: number, ty: number): void {
    const dx = tx - this.x
    const dy = ty - this.y
    this.vx = Math.abs(dx) > 2 ? Math.sign(dx) * this.speed : 0
    this.vy = Math.abs(dy) > 1 ? Math.sign(dy) * this.speed * 0.7 : 0
    if (this.vx || this.vy) {
      if (this.state !== 'walk') this.setState('walk')
      this.sprite.play(this.vy < 0 && !this.vx ? 'walkUp' : 'walk', 9)
    } else {
      this.idle()
    }
  }

  hover (p: Fighter, distance: number): void {
    this.face(p)
    const side = this.x < p.x ? -1 : 1
    this.walkTo(p.x + side * distance, p.y + this.offsetY)
  }

  idle (): void {
    this.vx = this.vy = 0
    if (this.state !== 'idle') this.setState('idle', 'idle', 16)
  }

  charge (): void {
    this.setState('run', 'run', 5)
    this.startAttack(this.type.runAttack!)
    this.vx = this.facing * this.type.runAttack!.lunge
  }

  leap (): void {
    this.setState('enemyJump', 'jumpAttack', 0, false)
    this.vz = 4.6
    this.vx = this.facing * 1.6
    this.hitList = new Set()
  }

  stepJump (): void {
    this.vz -= Fighter.GRAVITY
    this.sprite.setFrame(this.vz > 0 ? 0 : 1)
    if (this.vz < 0) this.checkHits(this.type.jumpAttack!)
    if (this.z + this.vz <= 0 && this.vz < 0) {
      this.z = this.vz = this.vx = 0
      this.cooldown = 60
      this.setState('idle', 'idle', 16)
    }
  }

  endAttack (): void {
    this.lastConnected = this.connected
    super.endAttack()
  }

  // Release the attack slot when knocked down so another enemy can step in
  knockdown (direction: number, power: number): void {
    this.arena.attackers.delete(this)
    this.combo = 0
    this.side = 0
    super.knockdown(direction, power * (this.type.heavy ? 0.6 : 1))
  }

  onHit (attacker: Fighter): void {
    this.target = attacker
  }

  onDeath (): void {
    this.sound.play(this.type.female ? 'female' : 'scream')
    this.arena.player!.score += this.points
  }

  remove (): void {
    this.arena.attackers.delete(this)
    super.remove()
  }
}
