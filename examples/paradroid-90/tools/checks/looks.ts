// For checking the game's looks: the scripts build (which draws as the original) and the game given a play's
// input, and at each read from `from` to `to` (every `every` reads) both games' screens drawn by the client's own
// painters and compared pixel for pixel. The first read where they differ is reported, its two screens and a diff
// written to build/looks/<play>/ (the game's picture dimmed where they agree, magenta where not). The scripts
// build's deck is drawn in the palette its last palette cue named (its client did not show them: the deck's fade,
// the explosions' flash, the cleared deck), as the game's scene sends them, and its other screens' palettes take
// the ship's shades once a ship has been begun; its cells' overlay pictures (places in the original) are numbered as
// the game's are (overlays.json), and its letters' fonts named (it gives their places). The title is not compared:
// its words are the remake's own (no crack's words; the remake's credit in their place).
//
//   npx tsx tools/checks/looks.ts <play> [from] [to] [every]
import fs from 'fs'
import path from 'path'
import { OriginalGame } from './OriginalGame.ts'
import { ScriptedStick } from './ScriptedStick.ts'
import { ScreenShooter } from './ScreenShooter.ts'
import { Png } from '../export/Png.ts'
import { Names } from '../../common/Names.ts'
import { GameData } from '../../common/GameData.ts'
import { ScriptsBuild } from './ScriptsBuild.ts'
import { ClearedShip } from './ClearedShip.ts'
import { Voyage } from '../../server/game/Voyage.ts'
import { ShipColours } from '../../common/ShipColours.ts'
import type { ShipPaletteName } from '../../common/ShipColours.ts'
import type { FontsData, NamesData, OverlaysData, RecordEntry, StartState, VoyageView } from '../../common/types.ts'
import type { CheckedEvent, CheckedGame, Play } from './types.ts'
import type { ScriptsGame } from './ScriptsBuild.ts'

/** The scripts build's view: its cells' overlay pictures by their places, its letters' fonts by theirs. */
type ScriptsView = VoyageView

/** A palette cue of the scripts build's: the palette's place, its level, the colour it is shown toward. */
interface PaletteCue {
  place: number
  level: number
  other: number
}

const root = OriginalGame.root
const scripts = await ScriptsBuild.load()
const read = (file: string): string => fs.readFileSync(path.join(root, 'data', file), 'utf8')
// The data files, as the exporters wrote them
const names = new Names(JSON.parse(read('names.json')) as NamesData)
const data = GameData.read(read)
const state = JSON.parse(read('start.json')) as StartState
const [name = 'start', fromArg = '250', toArg, everyArg = '1'] = process.argv.slice(2)
const play = JSON.parse(fs.readFileSync(path.join(root, 'tools/checks/plays', name + '.json'), 'utf8')) as Play
await ClearedShip.apply(play, scripts)
const from = Number(fromArg)
const to = toArg !== undefined ? Number(toArg) : Math.max(...play.checkpoints)
const every = Number(everyArg)
const out = path.join(root, 'build/looks', name)
fs.mkdirSync(out, { recursive: true })
const shooter = new ScreenShooter(root)

// The scripts build's overlay pictures by number
const pictureNumbers = new Map((JSON.parse(read('overlays.json')) as OverlaysData).places.map((place, n) => [place, n]))
const numbered = (cells: NonNullable<ScriptsView['cells']>): ScriptsView['cells'] => Object.fromEntries(Object.entries(cells).map(([cell, [tile, overlays]]) => [cell, [tile, overlays.map(([place, flags]) => [pictureNumbers.get(place as number) as number, flags])]]))

// The scripts build's letters' fonts by name
const fontNames = new Map((JSON.parse(read('fonts.json')) as FontsData).fonts.map((f) => [f.place, f.name]))
const lettered = (record: RecordEntry[]): RecordEntry[] => record.map(([kind, what]) => [kind, kind === 'l' ? [what[0], what[1], what[2], fontNames.get(what[3] as string), ...what.slice(4)] : what] as RecordEntry)

// The scripts build's deck colours, from the last palette cue: { place, level, other }
const shipColours = new ShipColours(data.deckPalettes)
const paletteNames = new Map(Object.entries(scripts.state.palettes).filter(([k]) => k !== 'shown').map(([k, v]) => [v, k as ShipPaletteName]))
const cued = (game: ScriptsGame): ((view: ScriptsView) => ScriptsView) => {
  let shown: PaletteCue = { place: scripts.state.palettes.deck, level: 255, other: 0 }
  let cues: CheckedEvent[] = []
  Object.defineProperty(game, 'cues', {
    get: () => cues,
    set: (v: CheckedEvent[]) => {
      cues = v
      const push = v.push.bind(v)
      v.push = (...items: CheckedEvent[]): number => {
        for (const c of items) if (c.name === 'palette') shown = c.data as PaletteCue
        return push(...items)
      }
    }
  })
  let begun = false
  return (view) => {
    view = Object.assign({}, view, { record: lettered(view.record || []) })
    const name = paletteNames.get(shown.place) || 'deck'
    if (view.mode === 'play' && view.palette !== undefined) {
      begun = true
      return Object.assign({}, view, { cells: numbered(view.cells || {}), deckColours: ShipColours.shown(shipColours.of(view.palette, name), shown.level, shown.other) })
    }
    if (!begun || !view.colours || !paletteNames.has(shown.place)) return view
    const loaded = data.tables.palettes.of(shown.place).colours
    const index = game.world.ship.palette >> 5
    return Object.assign({}, view, { colours: ShipColours.shown(shipColours.onto(loaded, index, name), shown.level, shown.other) })
  }
}

// A game's screens at the reads asked for, as numbers (0xrrggbb)
const screens = (make: (stick: ScriptedStick) => CheckedGame, reference = false): Map<number, Int32Array> => {
  const looks = new Map<number, Int32Array>()
  // Made below, before its first read
  let game = null as unknown as CheckedGame
  let shown = (view: ScriptsView): ScriptsView => view
  const stick = new ScriptedStick(Object.assign({}, play, { checkpoints: Array.from({ length: to + 1 }, (_, i) => i).filter((r) => r >= from && (r - from) % every === 0) }), (r) => {
    const view = game.viewOf({ number: 1 }, game.snapshot())
    if (view.mode !== 'title') looks.set(r, shooter.pixels(shown(view)))
  })
  game = make(stick)
  if (reference) shown = cued(game as ScriptsGame)
  for (let t = 0; t < 90000 && stick.reads <= to; t++) {
    stick.tick()
    game.tick([{ player: 1, keys: stick.keys }])
  }
  return looks
}
const want = screens((stick) => scripts.make(stick, play.start), true)
const got = screens((stick) => new Voyage({ state: Object.assign({}, state, play.start), data, names, stick }))
for (const [r, w] of want) {
  const g = got.get(r)
  if (!g) continue
  let n = 0
  for (let i = 0; i < w.length; i++) if (w[i] !== g[i]) n++
  if (!n) continue
  const write = (file: string, f: (i: number) => number): void => {
    const rgba = new Uint8Array(320 * 200 * 4)
    for (let i = 0; i < 320 * 200; i++) { const v = f(i); rgba.set([(v >> 16) & 255, (v >> 8) & 255, v & 255, 255], i * 4) }
    Png.write(path.join(out, file), 320, 200, rgba)
  }
  write(`${r}-scripts.png`, (i) => w[i])
  write(`${r}-new.png`, (i) => g[i])
  write(`${r}-diff.png`, (i) => (w[i] === g[i] ? (g[i] >> 2) & 0x3f3f3f : 0xff00ff))
  console.log(`read ${r}: ${n} pixels differ (build/looks/${name}/${r}-*.png)`)
  process.exit(1)
}
console.log(`${name}: the same screens at every read ${from} to ${to}${every > 1 ? ' (every ' + every + ')' : ''}`)
