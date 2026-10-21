// Monte Carlo runs of the original, scenario 1, the player doing nothing: run after run the scripted boot with the
// language click moved by a few frames (the click frame seeds the generator, so each is another game; but the states
// it gives lie close together in the generator's one cycle, so the runs' later draws are alike: SEEDED=1 puts a
// scrambled state in where the belt is laid out instead, for independent runs), then the
// days let run (the messages closed, the manual's word typed) and the aliens read from memory (OriginalAliens): the
// decision counter every day, everything every few days. The generator's state where the belt is laid out is logged
// too, so monte-remake.ts can start the remake's runs from the same states. Each run is
// <out-dir>/original-<k>.jsonl: a header { delay, state }, then { day, counter, facts? } lines.
//
// PLAY=<play.json> does a play's actions on their days (the remake's runs take the play named in the header).
//
//   npx tsx tools/checks/monte-original.ts <out-dir> [runs 8] [days 260] [first 0] [every 5]
import fs from 'fs'
import path from 'path'
import { OriginalRun } from './OriginalRun.ts'
import { OriginalAliens } from './OriginalAliens.ts'
import { OriginalPlayer } from './OriginalPlayer.ts'
import { PlayActions } from './PlayActions.ts'
import { GameData } from '../../common/GameData.ts'
import { K240Game } from '../../server/game/K240Game.ts'
import type { Play } from './PlayActions.ts'
import type { AlienFacts } from './OriginalAliens.ts'
import type { RulesData } from '../../common/types.ts'

const [out, runs = '8', days = '260', first = '0', every = '5'] = process.argv.slice(2)
if (!out) {
  console.log('usage: monte-original.ts <out-dir> [runs] [days] [first] [every]')
  process.exit(2)
}
fs.mkdirSync(out, { recursive: true })
// Where the belt's layout draws its first number (the player's region): the state then is the run's seed
const LAYOUT_DRAW = 0xc0aa52
const play: Play | null = process.env.PLAY ? JSON.parse(fs.readFileSync(process.env.PLAY, 'utf8')) : null
const data = GameData.read((f) => fs.readFileSync(new URL('../../data/' + f, import.meta.url), 'utf8'))

/**
 * The play for a run: its buildings but those whose cell is on the C.P.U. or just above it (a click there would open
 * the C.P.U.'s window, its picture standing over the cells above). The start is the original's exactly, so the
 * remake laid out from the run's state says where the C.P.U. stands.
 */
const playFor = (state: string): Play | null => {
  if (!play) return null
  const game = new K240Game({ data, seed: parseInt(state, 16) })
  const one = game.join('one')
  if (!one) throw new Error('no seat')
  game.act(one, { type: 'scenario', scenario: play.scenario })
  game.act(one, { type: 'start' })
  const world = game.world
  const home = world && world.asteroid(world.current)
  if (!home || !home.colony) throw new Error('no first colony')
  const cpu = home.colony.buildings[0].cells
  const clear = ([r, c]: [number, number]): boolean => !cpu.some(([br, bc]) => br >= r && br <= r + 4 && Math.abs(bc - c) <= 1)
  return Object.assign({}, play, { actions: play.actions.filter((a) => !('build' in a) || !a.build || clear(a.cell)) })
}
const STATE = 0xc09604

for (let k = Number(first); k < Number(first) + Number(runs); k++) {
  const started = Date.now()
  // SEEDED=1: the state put in at the layout, scrambled from k (independent runs); else the language click delayed
  const seeded = !!process.env.SEEDED
  const delay = seeded ? 0 : k * 13
  const seed = seeded ? (((k + 1) * 2654435761) >>> 8) & 0xffffff || 1 : null
  const log = path.join(out, 'layout-' + k + '.txt')
  const run = new OriginalRun({ delay, seed, stalled: path.join(out, 'stalled-' + k + '.png') })
  try {
    await run.boot([`calls ${LAYOUT_DRAW.toString(16)} ${log} 0 ${STATE.toString(16)}`])
    await run.send('calls')
    // (The log is written as the draw is reached, before a seed is put in)
    const state = seeded && seed !== null ? seed.toString(16).padStart(6, '0') : fs.readFileSync(log, 'utf8').trim().split('\n')[0].split(' m ')[1].slice(2)
    const aliens = new OriginalAliens(run)
    const player = new OriginalPlayer(run, (JSON.parse(fs.readFileSync(new URL('../../data/rules.json', import.meta.url), 'utf8')) as RulesData).quickKeys)
    const runPlay = playFor(state)
    const actions = new PlayActions(runPlay)
    const lines = [JSON.stringify({ delay, state, play: runPlay })]
    const result = await run.play(Number(days), async () => {
      const year = (await run.peek(OriginalRun.YEAR, 2)).readUInt16BE(0)
      const day = (year - 380) * 99 + (await run.byte(OriginalRun.DAY)) - 1
      for (const a of actions.due(day)) await player.act(a)
      const line: { day: number, counter: number, facts?: AlienFacts } = { day, counter: await aliens.counter() }
      const ended = !(await aliens.homeStands())
      if (day % Number(every) === 0 || ended) line.facts = await aliens.facts()
      lines.push(JSON.stringify(line))
      if (ended) return 'stop'
    })
    fs.writeFileSync(path.join(out, 'original-' + k + '.jsonl'), lines.join('\n') + '\n')
    console.log('run ' + k + ' delay ' + delay + ' state ' + state + ': ' + result.days + ' days' + (result.stalled ? ' (stopped: ' + result.stalled + ')' : '') + ' in ' + Math.round((Date.now() - started) / 1000) + ' s')
  } finally {
    await run.stop()
  }
}
