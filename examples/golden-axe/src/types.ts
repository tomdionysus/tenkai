// The game's own shapes: the data/*.json files it loads (written by tools/build_atlases.py and by hand), the
// fighters' attacks and states, the spawns of a wave, and what a round carries on and the HUD shows.

import type { PackedFrame } from '../../../lib/Sheet.ts'
import type { Point } from '../../../lib/types.ts'
import type { Player } from './Player.ts'

/** A character's frames in data/atlases.json: each animation a list of frame indexes. */
export interface AtlasCharacter {
  /** Whether the sheet is drawn facing left */
  facesLeft?: boolean
  anims: Record<string, number[]>
}

/** data/atlases.json, written by tools/build_atlases.py. */
export interface Atlases {
  /** When it was built, which the page fetches the sheet by */
  version: number
  characters: Record<string, AtlasCharacter>
  /** The screen pieces as `[x, y, width, height]` by name */
  ui: Record<string, [number, number, number, number]>
  /** Every frame of the packed sheet: its rectangle and its offset from the character's feet */
  frames: PackedFrame[]
}

/** A blow as it lands: its reach, how deep and high it reaches, its damage and what it does. */
export interface Blow {
  anim: string
  reach: number
  /** How far in depth it reaches (default 12) */
  depth?: number
  /** How far up it reaches (default 36) */
  height?: number
  damage: number
  knockdown?: boolean
  /** How hard a knockdown throws (default 1) */
  power?: number
  /** Steps a hurt fighter is stunned (default 18) */
  stun?: number
  /** Whether it strikes behind the attacker */
  behind?: boolean
}

/** An attack: the windup, the active steps that hit and the recovery, in steps. */
export interface Attack extends Blow {
  windup: number
  active: number
  recover: number
  /** The forward speed it starts with */
  lunge?: number
  /** The effect at the windup's end (default 'swing'), or none */
  sound?: EffectName | false
}

/** A run attack, which always lunges. */
export interface RunAttack extends Attack {
  lunge: number
}

/** An enemy type in data/enemies.json. */
export interface EnemyType {
  atlas: string
  hp: number
  speed: number
  width: number
  /** How far beside the player it stands to attack */
  range: number
  points: number
  /** The combo, in order */
  attacks: Attack[]
  runAttack?: RunAttack
  jumpAttack?: Blow
  /** Thrown less far by a knockdown */
  heavy?: boolean
  /** Cries as a woman when it dies */
  female?: boolean
}

/** A palette variant: its type's health and speed times these. */
export interface EnemyVariant {
  hp: number
  speed: number
}

/** data/enemies.json. */
export interface Enemies {
  comment: string
  maxAttackers: number
  types: Record<string, EnemyType>
  variants: Record<string, EnemyVariant>
}

/** The heroes by name. */
export type HeroName = 'ax' | 'gilius' | 'tyris'

/** A hero's attacks. */
export interface HeroAttacks {
  attack1: Attack
  attack2: Attack
  attack3: Attack
  runAttack: RunAttack
  backAttack: Attack
  jumpAttack: Blow
}

/** A hero's numbers in data/heroes.json. */
export interface Hero {
  atlas: string
  /** The name on the panel */
  name: string
  walkX: number
  walkY: number
  runX: number
  jumpVz: number
  /** Steps after a blow that lands in which the combo goes on */
  comboWindow: number
  barHp: number
  bars: number
  width: number
  /** The magic's damage a pot */
  magicPower: number
  attacks: HeroAttacks
}

/** data/heroes.json. */
export type Heroes = { comment: string } & Record<HeroName, Hero>

/** Which side of the screen a spawn comes from. */
export type Side = 'left' | 'right'

/** What every entry of a wave has. */
export interface SpawnBase {
  /** The side it enters from (default the right) */
  side?: Side
  /** Where it starts (default just off the screen on its side) */
  x?: number
  y: number
  /** Steps after the wave begins */
  delay?: number
}

/** An enemy of a wave. */
export interface EnemySpawn extends SpawnBase {
  type: string
  /** The variant (default 'darkGreen') */
  variant?: string
  /** Steps after it appears before it joins the fight */
  wait?: number
}

/** A thief of a wave. */
export interface ThiefSpawn extends SpawnBase {
  pots: number
}

/** A villager of a wave: the man's or the woman's animation. */
export interface VillagerSpawn extends SpawnBase {
  kind: 'man' | 'woman'
}

/** What a wave can spawn. */
export type SpawnKind = 'enemy' | 'thief' | 'villager'

/** An entry of a wave, of any kind. */
export type SpawnEntry = EnemySpawn | ThiefSpawn | VillagerSpawn

/** A wave of an event. */
export interface Wave {
  enemies?: EnemySpawn[]
  thieves?: ThiefSpawn[]
  villagers?: VillagerSpawn[]
}

/** Where the camera stops until its waves are cleared. */
export interface StageEvent {
  at: number
  /** The boss fight: its music, and the round clear after it */
  boss?: boolean
  waves: Wave[]
}

/** A level of the floor: its band's edges as `[x, y]` points. */
export interface FloorLevel {
  top: Point[]
  bottom: Point[]
}

/** The far parallax strip: its place on a picture, its scroll fraction, the sky under it. */
export interface FarStrip {
  image: string
  x: number
  y: number
  w: number
  h: number
  parallax: number
  sky: string
}

/** A round's layout in data/stages.json. */
export interface StageDef {
  name: string
  round: number
  music: string
  /** The stage picture's asset */
  image: string
  width: number
  height: number
  far?: FarStrip
  floor: FloorLevel[]
  /** Past this x on level 0, a fighter drops to level 1 */
  dropAt?: number
  start: { x: number, y: number }
  /** The intro before the round: Alex's */
  intro?: 'alex'
  events: StageEvent[]
}

/** data/stages.json. */
export interface Stages {
  comment: string
  stages: StageDef[]
}

/** The effects by name. */
export type EffectName = 'swing' | 'hit' | 'hitHeavy' | 'clang' | 'thud' | 'land' | 'scream' | 'hurt' | 'playerDie' |
  'female' | 'magic' | 'potion' | 'thief' | 'coin'

/** What a fighter is doing. */
export type FighterState = 'idle' | 'walk' | 'run' | 'attack' | 'hurt' | 'knockdown' | 'lying' | 'rising' | 'dead' |
  'jump' | 'magic' | 'victory' | 'cutscene' | 'enemyJump'

/** Which side a fighter fights on. */
export type Team = 'player' | 'enemy'

/** What the player takes from a round into the next. */
export interface Carry {
  lives: number
  pots: number
  score: number
  hp: number
}

/** What the HUD shows of a round. */
export interface HudView {
  player: Player
  /** The name on the panel */
  name: string
  /** Steps left of the magic's flash */
  flash: number
  /** Whether Alex's words show */
  alexWords: boolean
  /** Steps left of the round banner */
  banner: number
  round: number
  stageName: string
  /** Whether GO shows */
  go: boolean
  /** Whether ROUND CLEAR shows */
  clear: boolean
}
