import type { IndexedSurface, Input } from '../../../index.ts'

/** What the hero reads of the controls. */
export type Controls = Pick<Input, 'down' | 'axis'>
import { Ground } from './Ground.ts'
import type { HeroToCreatures } from './Creatures.ts'
import type { Clip } from './types.ts'
import { Mace } from './Mace.ts'

/** Which way the hero faces. */
export type Facing = 'left' | 'right'

/** How the hero swings the mace: standing, ducking, in the air, on a ladder. */
export type Swing = 'stand' | 'duck' | 'air' | 'climb'

/** What the hero is doing. */
export type HeroAction = 'stand' | 'run' | 'turn' | 'jump' | 'duck' | 'rise' | 'climb' | 'swim'

/** Water he swims in: the line his feet are held at once he falls to it, and the place where up takes him out. */
export interface Water {
  line: number
  out: number
}

/**
 * Aarbron, the beast-man: where he stands in the world, which way he faces and what he is doing, and his picture:
 * one of the frames of the game's sheet, 32 x 51, the Amiga's two sprites side by side.
 *
 * His place is the point the ground is felt at: x the column under him (FEET_X across his picture), y the line his
 * feet are on (his picture's last line), in pixels from the place's top left. Walking, his feet are kept on the
 * ground's line in that column, however far it is up or down; at the top of a tile with no ground he steps up onto
 * the tile above, at its foot he goes down a line, and elsewhere he falls. Falling, he drops faster each step (FALL)
 * until the ground is within the step's reach, or he is up to 3 lines into it, and he goes on the way he was going.
 *
 * Held the other way, he turns on the spot (its frames shown through, whatever is held meanwhile), stands one step
 * facing the new way, then runs.
 *
 * Fire (pressed again for each) swings the mace: he stops where he is (going on with a jump or a fall, staying down
 * in a duck) until the swing ends, shown in a frame for standing, ducking or being in the air.
 *
 * A ladder or rope in his column, just above his feet, takes him when he is at its place in the tile (8 pixels in
 * facing right, 24 facing left); a few pixels short of it he walks there by himself. On it, up and down climb (not
 * past its top, and off its foot into a fall); left or right with up jumps off, with down lets go.
 *
 * With no energy left (and his feet on something) he dies: he turns grey, to bones, and sinks into the ground.
 *
 * Up jumps (up must be let go before the next): he rises JUMP_RISE lines a step for JUMP_STEPS steps, then by the
 * JUMP_TOP table, then falls, going on the way he was going when he jumped. Down ducks: he crouches, stays down while
 * it is held, and gets up again, not moving meanwhile.
 */
export class Hero {
  static readonly WIDTH = 32
  static readonly HEIGHT = 51
  /** Frames to a row of the sheet */
  static readonly SHEET_COLUMNS = 8
  /** Pixels a step running */
  static readonly RUN_SPEED = 2
  /** Steps each running frame is shown */
  static readonly RUN_FRAME_STEPS = 3
  /** A turn on a ladder: its frames and the steps it takes, the last turning him; each frame shows 2 steps, from the
   * second */
  static readonly LADDER_TURN: Record<Facing, number[]> = { right: [31, 3, 32, 50], left: [32, 3, 31, 1] }
  static readonly LADDER_TURN_STEPS = 10
  /** The column of his picture the ground is felt under */
  static readonly FEET_X = 17
  /** Lines dropped on each step of a fall, the last held */
  static readonly FALL = [1, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 8]
  /** Energy when full */
  static readonly ENERGY = 80
  /** Dying: its frames (cells of the death sheet), steps each is shown, and his colours meanwhile */
  static readonly DEATH_FRAMES = 10
  static readonly DEATH_FRAME_STEPS = 5
  static readonly DEATH_COLOURS = [0x666, 0x444, 0x222]
  /** Hurt: the frames he is not hurt again, and his colours the first of them (from this many left) */
  static readonly HURT_FRAMES = 4
  static readonly HURT_WHITE = 3
  static readonly HURT_COLOURS = [0xbbb, 0xbbb, 0xbbb]
  /** Lines into the ground a fall can end at, stepping back up onto it */
  static readonly LANDING_DEPTH = 3
  /** Steps each turning frame is shown */
  static readonly TURN_FRAME_STEPS = 2
  /** A jump: lines risen a step and its steps, then the lines risen at its top, a step each */
  static readonly JUMP_RISE = 4
  static readonly JUMP_STEPS = 14
  static readonly JUMP_TOP = [3, 3, 2, 2, 1, 1, 0, 1, 0]
  /** Steps of a jump shown in its first frame */
  static readonly JUMP_FIRST_STEPS = 4
  /** Steps of crouching and of getting up */
  static readonly DUCK_STEPS = 3
  /** The frame shown swinging the mace, standing, ducking or in the air */
  static readonly SWING_FRAMES: Record<Swing, Record<Facing, number>> = {
    stand: { left: 7, right: 4 },
    duck: { left: 8, right: 5 },
    air: { left: 9, right: 6 },
    climb: { left: 11, right: 10 }
  }
  /** The item that is the mace */
  static readonly MACE = 1
  /** How much lower the mace is swung ducking and climbing */
  static readonly SWING_DROP: Record<Swing, number> = { stand: 0, duck: 13, air: 0, climb: 2 }
  /** Where in a ladder's tile he takes hold of it for each facing, and how far short of it he walks there */
  static readonly LADDER_AT: Record<Facing, number> = { right: 8, left: 24 }
  static readonly LADDER_REACH: Record<Facing, [number, number]> = { right: [2, 16], left: [16, 30] }
  /** The column the original looks in for a ladder is the map pointer's fifth facing right ($3A36), its fourth
   * facing left ($3ABC): the pointer moves on a column at 18 pixels into one, so facing right from there on it is the
   * next column, facing left before there the one before */
  static readonly LADDER_COLUMN_MOVES = 18
  /** Lines climbed a step; steps each climbing frame is shown; the top piece's line he climbs no higher than */
  static readonly CLIMB_SPEED = 2
  static readonly CLIMB_FRAME_STEPS = 7
  static readonly CLIMB_TOP = 0x1c
  /** The top pieces take him only with his feet this far down their tile */
  static readonly LADDER_TOP_FEET = 15
  /** BPLCON2 for the rows he is in while on a ladder (the foreground behind his sprites, $3B0C), and off it again
   * ($391A) */
  static readonly PRIORITY_ON_LADDER = 0x21
  static readonly PRIORITY_OFF_LADDER = 0x20
  /** The sheet's frames for each action and facing (for a turn, the facing it turns to) */
  static readonly FRAMES: Record<HeroAction, Record<Facing, number[]>> = {
    stand: { left: [33], right: [13] },
    run: {
      left: [34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45],
      right: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]
    },
    turn: { left: [29, 30], right: [30, 29] },
    jump: { left: [53, 46], right: [52, 26] },
    duck: { left: [47, 48], right: [27, 28] },
    rise: { left: [47], right: [27] },
    swim: { left: [12], right: [12] },
    climb: { left: [51, 50, 49, 50], right: [2, 1, 0, 1] }
  }

  declare sheet: IndexedSurface
  /** His dying frames, facing right */
  declare deathSheet: IndexedSurface
  /** Steps since he began to die, or -1 while he lives; whether he has finished dying */
  declare dying: number
  /** Frames left of being hurt, and whether he shows white for it (hurt, not given energy) */
  declare hurting: number
  declare white: boolean
  declare dead: boolean
  declare ground: Ground
  declare mace: Mace
  /** How he swings the mace now, or null when he does not */
  declare swinging: Swing | null
  /** How he throws what he holds now, or null when he does not */
  declare throwing: Swing | null
  /** The item in his hand (the original's $356: 1 the mace, 0 nothing) */
  declare item: number
  /** Whether jumping is not allowed here (set by the game, from the place's triggers) */
  declare noJump: boolean
  /** Not losing energy when hurt (TEN PINTS) */
  declare invincible: boolean
  /** Using an item other than the mace: whether he throws it (set by the game) */
  declare use: ((item: number, pose: Swing) => boolean) | null
  /** Whether fire is still held from the last swing */
  declare fireHeld: boolean
  declare x: number
  declare y: number
  declare facing: Facing
  declare action: HeroAction
  /** Steps since the action's animation began */
  declare steps: number
  /** Whether he is falling, the way he goes as he falls (-1 left, 1 right, 0 straight down), and its steps so far:
   * as its drops are counted (the last one again once reached), and all of them */
  declare falling: boolean
  declare fallDirection: number
  declare fallSteps: number
  declare fallCount: number
  /** His energy, full at 80 */
  declare energy: number
  /** The way he goes while he jumps (-1 left, 1 right, 0 straight up) */
  declare jumpDirection: number
  /** Whether up is still held from the last jump */
  declare upHeld: boolean
  /** The frame shown as he falls (the one he was in when the fall began) */
  declare fallFrame: number
  /** Whether he let go of a ladder and has not landed since (no ladder takes him meanwhile) */
  declare letGo: boolean
  /** The way he walks by himself to a ladder's place next step (0 none) */
  declare nudge: number
  /** Steps into turning round on a ladder, or -1 */
  declare ladderTurn: number
  /** The water under him (the original's $408 set), or none */
  declare water: Water | null
  /** Carried on through the water as he swims (the original's $34C at -1) */
  declare drifting: boolean
  /** Where the hero's priority against the foreground goes (BPLCON2 for the rows he is in, $DB8): in front on a
   * ladder, behind again off it */
  declare priority: ((value: number) => void) | null

  constructor ({ sheet, deathSheet, ground, mace, x, y }: { sheet: IndexedSurface, deathSheet: IndexedSurface, ground: Ground, mace: Mace, x: number, y: number }) {
    this.sheet = sheet
    this.deathSheet = deathSheet
    this.dying = -1
    this.hurting = 0
    this.white = false
    this.dead = false
    this.ground = ground
    this.mace = mace
    this.swinging = null
    this.throwing = null
    this.item = Hero.MACE
    this.use = null
    this.noJump = false
    this.invincible = false
    this.fireHeld = false
    this.x = x
    this.y = y
    this.facing = 'right'
    this.action = 'stand'
    this.steps = 0
    this.falling = false
    this.fallDirection = 0
    this.fallSteps = 0
    this.fallCount = 0
    this.energy = Hero.ENERGY
    this.jumpDirection = 0
    this.upHeld = false
    this.fallFrame = Hero.FRAMES.stand.right[0]
    this.letGo = false
    this.nudge = 0
    this.ladderTurn = -1
    this.water = null
    this.drifting = false
    this.priority = null
  }

  /** One step: turn, run or stand by what is held (while he falls, go on the way he was going); then keep to the
   * ground, or fall. */
  update (input: Controls): void {
    if (this.hurting > 0) this.hurting--
    if (this.dying >= 0 || (this.energy <= 0 && !this.falling && this.action !== 'jump')) {
      this.die()
      return
    }
    const held = input.axis('left', 'right')
    const up = input.down('up')
    const fire = input.down('fire')
    if (!up) this.upHeld = false
    if (!fire) this.fireHeld = false
    if (this.action === 'swim') {
      this.swim(up)
    } else if (this.swinging || this.throwing) {
      this.swingStep(fire)
      this.wet()
    } else {
      this.move(input, held, up)
      this.wet()
      if (fire && !this.fireHeld && this.action !== 'turn' && !this.swimming) {
        this.fireHeld = true
        const pose: Swing = this.falling || this.action === 'jump' ? 'air' : this.action === 'duck' || this.action === 'rise' ? 'duck' : this.action === 'climb' ? 'climb' : 'stand'
        if (this.item === Hero.MACE) {
          this.swinging = pose
          this.mace.swing(this.facing)
        } else if (this.item && this.use?.(this.item, pose)) {
          this.throwing = pose
        }
      }
    }
  }

  /** Down into the water ($3B40, as the camera goes down with $408 set): his feet at its line or below, he is held
   * there and swims, facing right, carried right, his mace's swing ended, no longer falling, jumping or climbing. */
  wet (): void {
    const water = this.water
    if (!water || this.action === 'swim' || this.y < water.line) return
    this.y = water.line
    this.falling = false
    this.fallDirection = 0
    this.jumpDirection = 0
    this.swinging = null
    this.throwing = null
    this.ladderTurn = -1
    this.nudge = 0
    this.facing = 'right'
    this.drifting = true
    this.begin('swim')
  }

  /** One step swimming ($32C0 with $409 set): carried right while he drifts, unless a wall stops him; with up held at
   * the water's way out ($35B2), he jumps straight up out of it. Nothing else: no walking, falling, ducking, ladders
   * (none reaches the line he swims at) or arms. */
  swim (up: boolean): void {
    if (this.drifting && !this.walled(1)) this.x += Hero.RUN_SPEED
    if (up && !this.noJump && this.water && this.x === this.water.out) {
      this.drifting = false
      this.upHeld = true
      this.jumpDirection = 0
      this.begin('jump')
      this.jump()
    }
  }

  /** The water's drain on him ($9050, every 13th frame he swims): one energy less (none with the cheat on), the hurt
   * timer at a frame, without the white. */
  soak (): void {
    if (!this.invincible) this.energy -= 1
    this.hurting = 1
    this.white = false
  }

  /** Put him somewhere new, standing. */
  place (x: number, y: number): void {
    this.x = x
    this.y = y
    this.falling = false
    this.fallDirection = 0
    this.jumpDirection = 0
    this.swinging = null
    this.throwing = null
    this.nudge = 0
    this.drifting = false
    this.begin('stand')
  }

  /** One step of dying; dead after its last frame. */
  die (): void {
    this.swinging = null
    this.throwing = null
    this.dying++
    if (this.dying >= Hero.DEATH_FRAMES * Hero.DEATH_FRAME_STEPS) this.dead = true
  }

  /** His colours (17 to 19) now, when not his own: grey dying, white the first frames of being hurt. */
  get colours (): number[] | null {
    if (this.dying >= 0) return Hero.DEATH_COLOURS
    return this.white && this.hurting >= Hero.HURT_WHITE ? Hero.HURT_COLOURS : null
  }

  /** Lose energy to a creature's touch: the hurt timer starts, and he is not hurt again while it runs (whether he was
   * hurt). */
  hurt (damage: number): boolean {
    if (this.hurting || this.dying >= 0) return false
    // With the cheat on, hurt without losing energy ($6E78)
    if (!this.invincible) this.energy -= damage
    this.hurting = Hero.HURT_FRAMES
    this.white = true
    return true
  }

  /** Energy given back ($6EE0): none above full, at most up to full; the hurt timer starts, without the white. */
  heal (amount: number): void {
    if (this.energy >= Hero.ENERGY) return
    this.energy = Math.min(Hero.ENERGY, this.energy + amount)
    this.hurting = Hero.HURT_FRAMES
    this.white = false
  }

  /** His jump's rising steps left, as the original counts them (-1 when not rising) */
  get jumpLeft (): number {
    return this.action === 'jump' && this.steps <= Hero.JUMP_STEPS ? Hero.JUMP_STEPS - this.steps : -1
  }

  /** The way he is carried in a jump or a fall, as the original keeps it: 1 left, -1 right, 0 none */
  get carried (): number {
    const way = this.falling ? this.fallDirection : this.action === 'jump' ? this.jumpDirection : this.action === 'swim' && this.drifting ? 1 : 0
    return way ? -way : 0
  }

  /** What the creatures see of him: ducking, in the air or on a ladder, his mace's ball (the original's units) and
   * how much lower he swings it. */
  get toCreatures (): HeroToCreatures {
    const swing = this.swinging
    const way = this.mace.facing === 'right' ? 1 : -1
    return {
      ducking: this.action === 'duck' || this.action === 'rise',
      aloft: this.falling || this.action === 'jump' || this.action === 'climb',
      ball: swing && this.mace.steps > 0 ? Mace.START[this.mace.facing][0] + way * this.mace.out[0] : null,
      drop: swing ? Hero.SWING_DROP[swing] : 0,
      heavy: false,
      hurt: (damage: number) => this.hurt(damage)
    }
  }

  /** One step swinging the mace: a jump or a fall goes on, a duck stays down; at its end he stands. */
  swingStep (fire: boolean): void {
    if (this.falling) {
      this.carry(this.fallDirection)
      this.fall()
    } else if (this.action === 'jump') {
      this.jump()
    } else if (this.action !== 'climb') {
      this.walk(0)
    }
    if (this.throwing) {
      // Held in the throw while fire is held
      if (fire) return
      this.throwing = null
      if (this.falling) this.fallFrame = Hero.FRAMES.jump[this.facing][1]
      else if (this.action !== 'jump' && this.action !== 'duck' && this.action !== 'climb') this.begin('stand')
      return
    }
    if (!this.mace.update(fire)) {
      this.swinging = null
      if (this.falling) this.fallFrame = Hero.FRAMES.jump[this.facing][1]
      else if (this.action !== 'jump' && this.action !== 'duck' && this.action !== 'climb') this.begin('stand')
    }
  }

  /** Move by what is held: run, turn, jump, duck, stand, or go on falling. */
  move (input: Controls, held: number, up: boolean): void {
    if (this.ladderTurn >= 0) {
      this.turnOnLadder()
      return
    }
    if (this.action === 'climb') {
      this.climb(held, up, input.down('down'))
      return
    }
    // The walk to a ladder's place ($3C5) goes before the rest, in the air or ducking too
    const nudge = this.nudge
    this.nudge = 0
    // The original's order in a frame: moving (or being carried), a ladder taking him, a jump's rise, keeping to the
    // ground, falling
    if (this.falling) {
      this.carry(this.fallDirection || nudge)
      this.ladder()
      if (!this.climbing) this.fall()
    } else if (this.action === 'jump') {
      this.jump(nudge)
    } else if (this.action === 'duck' || this.action === 'rise') {
      this.carry(nudge)
      this.duck(input.down('down'))
      this.ladder()
      if (!this.climbing) this.walk(0)
    } else if (up && !this.upHeld && !this.noJump && this.action !== 'turn') {
      this.upHeld = true
      this.jumpDirection = held
      if (held) this.facing = held < 0 ? 'left' : 'right'
      this.begin('jump')
      this.jump(nudge)
    } else if (input.down('down') && this.action !== 'turn') {
      this.carry(nudge)
      this.begin('duck')
      this.walk(0)
    } else if (!held && nudge && this.action !== 'turn') {
      // Walking to the ladder's place runs without turning ($316A, $337E)
      if (!this.walled(nudge)) {
        if (this.action === 'run') this.steps++
        else this.begin('run')
        this.x += nudge * Hero.RUN_SPEED
      }
      this.ladder()
      if (!this.climbing) this.walk(nudge)
    } else {
      this.act(held)
      if (this.action !== 'turn') this.ladder()
      if (!this.climbing) this.walk(held)
    }
  }

  /** Whether he swims (after a step that may have put him in the water). */
  get swimming (): boolean { return this.action === 'swim' }

  /** Whether he is on a ladder (after a step that may have put him on one). */
  get climbing (): boolean { return this.action === 'climb' }

  /** One frame of turning round on a ladder ($4C52): carried his way 2 pixels a frame while the turn's frames show,
   * a frame every 2, and then facing the other way. */
  turnOnLadder (): void {
    const k = ++this.ladderTurn
    if (k === Hero.LADDER_TURN_STEPS) {
      this.facing = this.facing === 'right' ? 'left' : 'right'
      this.ladderTurn = -1
      this.steps = Hero.CLIMB_FRAME_STEPS
      return
    }
    this.x += (this.facing === 'right' ? 1 : -1) * Hero.RUN_SPEED
  }

  /** The tile just above his feet, in his column. */
  get body (): number {
    return this.ground.tile(this.x, (this.y >> 5) - 1)
  }

  /** Take hold of a ladder at his place ($3A22), or walk to it when a few pixels short, unless carried in a jump or a
   * fall (the walk taken on the next step, in the air too). */
  ladder (): void {
    if (this.letGo) return
    const into = this.x & 31
    const next = this.facing === 'right' ? (into >= Hero.LADDER_COLUMN_MOVES ? 32 : 0) : (into < Hero.LADDER_COLUMN_MOVES ? -32 : 0)
    const tile = this.ground.tile(this.x + next, (this.y >> 5) - 1)
    if (!this.ground.isLadder(tile)) return
    if (this.ground.isLadderTop(tile) && (this.y & 31) < Hero.LADDER_TOP_FEET) return
    const short = Hero.LADDER_AT[this.facing] - into
    const [near, far] = Hero.LADDER_REACH[this.facing]
    if (short === 0) {
      this.falling = false
      this.fallDirection = 0
      this.jumpDirection = 0
      this.begin('climb')
      this.priority?.(Hero.PRIORITY_ON_LADDER)
      // Taking hold shows the cycle's second frame
      this.steps = Hero.CLIMB_FRAME_STEPS
    } else if (into >= near && into <= far && !this.fallDirection && !this.jumpDirection) {
      this.nudge = Math.sign(short)
    }
  }

  /** One step on a ladder: up, down, off. */
  climb (held: number, up: boolean, down: boolean): void {
    const g = this.ground
    const way: Facing | null = held < 0 ? 'left' : held > 0 ? 'right' : null
    // His own way held: he turns round to the ladder's other side
    if (way === this.facing) {
      this.ladderTurn = 0
      return
    }
    // The other way, with up he jumps off, with down he lets go; behind the foreground again either way
    if (way && (up || down)) {
      this.facing = way
      this.priority?.(Hero.PRIORITY_OFF_LADDER)
      if (up) {
        this.upHeld = true
        this.jumpDirection = held
        this.begin('jump')
        this.jump()
      } else {
        this.letGo = true
        this.startFall(0)
      }
      return
    }
    if (up) {
      const tile = this.body
      if (g.isLadderTop(tile) && (this.y & 31) < Hero.CLIMB_TOP) return
      this.y -= Hero.CLIMB_SPEED
      this.steps++
    } else if (down) {
      // Off its foot he falls ($3908), behind the foreground again; another ladder can still take him
      if (!g.isLadder(this.body)) {
        this.priority?.(Hero.PRIORITY_OFF_LADDER)
        this.startFall(0)
        return
      }
      this.y += Hero.CLIMB_SPEED
      this.steps++
    }
  }

  /** Go on the way he is going, unless a wall stops him. */
  carry (direction: number): void {
    if (direction && !this.walled(direction)) this.x += direction * Hero.RUN_SPEED
  }

  /** One step of a jump: up, then over its top, then into a fall; carried its way, or walked to a ladder's place. */
  jump (nudge = 0): void {
    this.carry(this.jumpDirection || nudge)
    this.ladder()
    if (this.climbing) return
    const s = this.steps++
    if (s < Hero.JUMP_STEPS) {
      this.y -= Hero.JUMP_RISE
    } else {
      this.y -= Hero.JUMP_TOP[s - Hero.JUMP_STEPS]
      if (s - Hero.JUMP_STEPS === Hero.JUMP_TOP.length - 1) {
        this.startFall(this.jumpDirection)
      }
    }
  }

  /** One step of ducking: crouch, stay down while down is held, get up. */
  duck (down: boolean): void {
    this.steps++
    if (this.action === 'duck' && !down && this.steps > Hero.DUCK_STEPS) this.begin('rise')
    else if (this.action === 'rise' && this.steps >= Hero.DUCK_STEPS) this.begin('stand')
  }

  /** Turn, run or stand: a new action starts its animation from its first frame, the same action goes on with it. */
  act (held: number): void {
    if (this.action === 'turn') {
      this.steps++
      if (this.steps === Hero.FRAMES.turn[this.facing].length * Hero.TURN_FRAME_STEPS) this.begin('stand')
      return
    }
    const way: Facing = held < 0 ? 'left' : 'right'
    if (held && way !== this.facing) {
      this.facing = way
      this.begin('turn')
    } else if (held && !this.walled(held)) {
      if (this.action === 'run') this.steps++
      else this.begin('run')
      this.x += held * Hero.RUN_SPEED
    } else if (this.action !== 'stand') {
      this.begin('stand')
    }
  }

  begin (action: HeroAction): void {
    this.action = action
    this.steps = 0
  }

  /** Whether a wall stops him going on to the next tile that way: at a tile's edge, the next tile along on the row
   * his body is in (the row above his feet when they are at a tile's top). */
  walled (direction: number): boolean {
    if (this.ground.isLimit(this.x, this.y, direction > 0 ? 'right' : 'left')) return true
    const edge = direction > 0 ? 30 : 0
    if ((this.x & 31) !== edge) return false
    const row = (this.y >> 5) - ((this.y & 31) ? 0 : 1)
    return this.ground.isWall(this.ground.tile(this.x + direction * 32, row), direction > 0 ? 'right' : 'left')
  }

  /** Keep his feet on the ground's line, step up or down onto the tile above or below, or begin to fall. */
  walk (held: number): void {
    const g = this.ground
    const row = this.y >> 5
    const into = this.y & 31
    const tile = g.tile(this.x, row)
    if (g.isGround(tile)) {
      const h = g.height(tile, this.x)
      if (h === Ground.NONE) this.startFall(held)
      else this.y += h - into
    } else if (into === 0) {
      const above = g.tile(this.x, row - 1)
      if (g.isGround(above)) this.y -= Ground.NONE - g.height(above, this.x)
    } else if (into >= 31) {
      this.y += 1
    } else {
      this.startFall(held)
    }
  }

  /** Begin to fall, taking the fall's first step at once (the original's falling routine runs after the walking and
   * climbing ones in the same frame). */
  startFall (held: number): void {
    this.fallFrame = this.frame
    this.falling = true
    this.fallDirection = held
    this.fallSteps = 0
    this.fallCount = 0
    this.fall()
  }

  /** Made to fall by the world (a creature's routine, as the original's set $34F): from the next step, off a ladder
   * letting go of it, a jump going on its way. */
  drop (): void {
    if (this.falling) return
    this.fallFrame = this.frame
    this.fallDirection = this.action === 'jump' ? this.jumpDirection : 0
    if (this.climbing) {
      this.letGo = true
      this.ladderTurn = -1
      this.begin('stand')
    }
    this.falling = true
    this.fallSteps = 0
    this.fallCount = 0
  }

  /** Whether he is turning round, on the ground or on a ladder */
  get turning (): boolean { return this.action === 'turn' || this.ladderTurn >= 0 }

  land (): void {
    this.falling = false
    this.fallDirection = 0
    this.letGo = false
    this.begin('stand')
  }

  /** One step of a fall: down by the step's distance, or onto the ground when it is that close. */
  fall (): void {
    const g = this.ground
    const row = this.y >> 5
    const into = this.y & 31
    const tile = g.tile(this.x, row)
    let drop = Hero.FALL[this.fallSteps]
    const h = g.isGround(tile) ? g.height(tile, this.x) : Ground.NONE
    if (h !== Ground.NONE) {
      const depth = into - h
      if (depth > 0 && depth <= Hero.LANDING_DEPTH) {
        this.y -= depth
        this.land()
        return
      }
      if (depth <= 0 && drop >= -depth) {
        drop = -depth
        this.land()
      }
    } else {
      const below = g.tile(this.x, row + 1)
      if (g.isGround(below)) {
        const distance = g.height(below, this.x) + 32 - into
        if (drop >= distance) {
          drop = distance
          this.land()
        }
      }
    }
    this.y += drop
    this.fallSteps = Math.min(this.fallSteps + 1, Hero.FALL.length - 1)
    this.fallCount++
  }

  /** The sheet's frame showing now. */
  get frame (): number {
    const pose = this.swinging ?? this.throwing
    if (pose) return Hero.SWING_FRAMES[pose][this.facing]
    if (this.falling) return this.fallFrame
    const frames = Hero.FRAMES[this.action][this.facing]
    if (this.action === 'jump') return frames[this.steps <= Hero.JUMP_FIRST_STEPS ? 0 : 1]
    if (this.action === 'duck') return frames[this.steps < Hero.DUCK_STEPS ? 0 : 1]
    if (this.ladderTurn >= 2) return Hero.LADDER_TURN[this.facing][(this.ladderTurn >> 1) - 1]
    if (this.action === 'climb') return frames[Math.floor(this.steps / Hero.CLIMB_FRAME_STEPS) % frames.length]
    const each = this.action === 'turn' ? Hero.TURN_FRAME_STEPS : Hero.RUN_FRAME_STEPS
    return frames[Math.floor(this.steps / each) % frames.length]
  }

  /** Draw the hero into the frame, his place less the camera's, and his mace when he swings it (in `maceColours`),
   * only inside `clip` when given. */
  draw (frame: IndexedSurface, cameraX: number, cameraY: number, maceColours: number[][], clip?: Clip, parts: 'mace' | 'body' | 'both' = 'both'): void {
    const f = this.frame
    const left = this.x - cameraX - Hero.FEET_X
    const top = this.y - cameraY - (Hero.HEIGHT - 1)
    if (this.dying >= 0) {
      if (parts === 'mace') return
      const d = Math.min(Hero.DEATH_FRAMES - 1, Math.floor(this.dying / Hero.DEATH_FRAME_STEPS))
      frame.blit(this.deathSheet, { sx: d * Hero.WIDTH, w: Hero.WIDTH, h: Hero.HEIGHT, dx: left, dy: top, key: 0, flip: this.facing === 'left', clip })
      return
    }
    if (this.swinging && parts !== 'body') this.mace.draw(frame, left, top + Hero.SWING_DROP[this.swinging], maceColours, clip)
    if (parts === 'mace') return
    frame.blit(this.sheet, {
      sx: (f % Hero.SHEET_COLUMNS) * Hero.WIDTH,
      sy: Math.floor(f / Hero.SHEET_COLUMNS) * Hero.HEIGHT,
      w: Hero.WIDTH,
      h: Hero.HEIGHT,
      dx: left,
      dy: top,
      key: 0,
      clip
    })
  }
}
