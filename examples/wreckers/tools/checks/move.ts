// The movement check (tools/movecheck.ts in a terminal, check.html in a browser): run the commands of a
// tools/movetrace.py trace through the remake's Mover and find the first tick where the officer's place, facing
// or frame differs from the original's.
import IsometricWorld from '../../../../lib/IsometricWorld.ts'
import { Mover } from '../../common/Mover.ts'
import { StationRules } from '../../common/StationRules.ts'
import type { TableLoader } from '../../common/types.ts'

/** The officer at a tick of a movement trace: his place, animation and frame. */
export interface MovePoint {
  x: number
  y: number
  z: number
  anim: number
  frame: number
}

/** A trace from tools/movetrace.py: where the officer started, the commands, and where he was after each. */
export interface MoveTrace {
  start?: MovePoint
  commands: number[]
  trace: MovePoint[]
}

/** The first tick where the remake's officer differs from the original's. */
export interface MoveDifference {
  tick: number
  command: number
  recent: number[]
  original: MovePoint
  remake: MovePoint
}

/** A movement check under way. */
export interface MoveCheck {
  step (): boolean
  first (): MoveDifference | null
  n: number
  tick (): number
  positions (): { remake: { officer: number[] }, original: { officer: number[] } }
  report (): string[]
}

/**
 * @param trace a trace from tools/movetrace.py
 * @param data (name) => the parsed data/<name>.json
 * @returns `step()` runs one tick (false at the end or at the first difference), `first` that
 *   difference, `n` the ticks, `tick()` the ticks run, `positions()` both sides' officer, `report()` the result
 */
export function moveCheck (trace: MoveTrace, data: TableLoader): MoveCheck {
  // The eighth push on a console opens a data terminal: the original clears the joystick and the officer stands
  // from then on (nothing in the trace leaves the terminal)
  let terminal = false
  const world = new StationRules({}, (name) => { if (name === 'console') terminal = true }).build(new IsometricWorld({ firstCollider: true }), data('world'))
  // The officer as the state left him: place and frame
  const st = trace.start || { x: 1020, y: 356, z: 896, anim: 0, frame: 9 }
  const body = world.addBody({ x: st.x, y: st.y, z: st.z, size: [8, 8, 32], player: true })
  const mover = new Mover(data('officer'), world, body)
  mover.anim = st.anim
  mover.frame = st.frame
  body.mover = mover
  const n = trace.trace.length
  let t = 0
  let first: MoveDifference | null = null
  function step () {
    if (t >= n || first) return false
    mover.setCommand(terminal ? 0 : trace.commands[t])
    mover.tick()
    const o = trace.trace[t]
    const mine = { x: body.x, y: body.y, z: body.z, anim: mover.anim, frame: mover.frame }
    if (mine.x !== o.x || mine.y !== o.y || mine.z !== o.z || mine.anim !== o.anim || mine.frame !== o.frame) {
      first = { tick: t, command: trace.commands[t], recent: trace.commands.slice(Math.max(0, t - 5), t + 1), original: o, remake: mine }
    }
    t++
    return !first
  }
  const positions = () => {
    const o = trace.trace[Math.max(0, t - 1)]
    return { remake: { officer: [body.x, body.y, body.z] }, original: { officer: [o.x, o.y, o.z] } }
  }
  const report = () => [n + ' ticks: ' + (first ? 'differs ' + JSON.stringify(first) : 'identical')]
  return { step, first: () => first, n, tick: () => t, positions, report }
}
