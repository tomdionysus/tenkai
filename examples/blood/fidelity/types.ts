// What the checks write and read: a trace of the original (fidelity/trace.ts writes it; replay.ts, random.ts,
// dudes.ts and montecarlo.ts read it), and the remake's replay of a demo (fidelity/replay.ts).
import type { MemSector, MemWall } from './mem.ts'

/**
 * A sample of the original: its clock ms, the counters (the demo's tick first), the random state, the player's
 * place, angle, sector and tile, and what was asked for beside them
 */
export interface TraceSample {
  t: number
  c: number[]
  r: number
  x: number
  y: number
  z: number
  ang: number
  sect: number
  pic: number
  /** The player's velocity: x, y, z */
  v?: number[]
  /** PEEK: the data object's bytes */
  peek?: number[]
  /** HEAP: Blood's event queue, [time, index, type, cmd, rest] */
  heap?: number[][]
  /** SPRITES: [index, status, type, tile, x, y, z, zvel] */
  sprites?: number[][]
  /** DUDES: by index, [x, y, z, ang, tile, status, type, xvel, yvel, zvel, cstat, AI state] */
  dudes?: Record<string, number[]>
  /** NEAR: [index, x, y, z, tile, cstat, status, type, clipdist] */
  near?: number[][]
  /** WATCH: a sector */
  [sector: `s${number}`]: MemSector
  /** WATCHWALLS: a wall */
  [wall: `w${number}`]: MemWall
  /** WATCHSPRITES: a sprite's row */
  [sprite: `p${number}`]: number[]
  /** XDUMP: a watched sprite's xsprite, its words in hex */
  [xsprite: `x${number}`]: string[]
}

/** A trace of the original playing a demo (fidelity/trace.ts's output) */
export interface Trace {
  /** The demo's file in original/ */
  demo: string
  /** A demo of the checks' own in its place (older traces have none) */
  demoPath?: string | null
  dudesAtStart?: number
  start: { x: number, y: number, z: number, ang: number }
  samples: TraceSample[]
  /** The random state before the level's set-up (a stepped trace's first sample is taken too late to hold it) */
  seed?: number
}

/** A frame of fidelity/probe.ts's output: the demo's tick, each probe passed ([probe, ...values]), the hits lost */
export interface ProbeFrame {
  c: number
  hits: number[][]
  lost?: number
}

/**
 * A sample of fidelity/randlog.ts's output: the demo's tick, the random state, the count of calls so far, and the
 * calls since the last (their return addresses, as the exe's, and their ticks), the calls lost
 */
export interface RandSample {
  c: number
  r: number
  n: number
  lost?: number
  calls?: number[]
  ticks?: number[]
}

/** The remake's player after a tick of a replay */
export interface ReplayStep {
  c: number
  x: number
  y: number
  z: number
  ang: number
  sect: number
  xvel: number
  yvel: number
  zvel: number
  h: number
}

/** A replay: each tick's step, and the player as it starts */
export type Replay = ReplayStep[] & { start?: ReplayStep }
