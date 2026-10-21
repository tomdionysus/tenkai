// The movement check (tools/movecheck.mjs in a terminal, remake/check.html in a browser): run the commands of a
// tools/movetrace.py trace through the remake's Mover and find the first tick where the officer's place, facing
// or frame differs from the original's.
import IsometricWorld from '../../../../lib/IsometricWorld.js'
import { Mover } from '../../remake/src/Mover.js'
import { StationRules } from '../../remake/src/StationRules.js'

/**
 * @param {object} trace a trace from tools/movetrace.py
 * @param {function} data (name) => the parsed remake/data/<name>.json
 * @returns {object} `step()` runs one tick (false at the end or at the first difference), `first` that
 *   difference, `n` the ticks, `tick()` the ticks run, `positions()` both sides' officer, `report()` the result
 */
export function moveCheck (trace, data) {
  // The eighth push on a console opens a data terminal: the original clears the joystick and the officer stands
  // from then on (nothing in the trace leaves the terminal)
  let terminal = false
  const world = new StationRules({}, (name) => { if (name === 'console') terminal = true }).build(new IsometricWorld({ firstCollider: true }), data('world'))
  // The officer as the state left him: place).build(new IsometricWorld({ firstCollider: true }), data('world')) and frame
  const st = trace.start || { x: 1020, y: 356, z: 896, anim: 0, frame: 9 }
  const body = world.addBody({ x: st.x, y: st.y, z: st.z, size: [8, 8, 32], player: true })
  const mover = new Mover(data('officer'), world, body)
  mover.anim = st.anim
  mover.frame = st.frame
  body.mover = mover
  const n = trace.trace.length
  let t = 0
  let first = null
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
