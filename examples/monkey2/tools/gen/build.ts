// Generate JavaScript for every SCUMM script in the game into build/game/scripts.js, with its types in
// build/game/scripts.d.ts beside it.
//
// Scripts become ordinary generator functions with structured control flow; the few whose jumps do not
// structure become resumable state machines.
//
//   npx tsx tools/gen/build.ts [--only <script name prefix>]
import fs from 'fs'
import path from 'path'
import { Resources } from '../../src/resources.ts'
import { decodeScript } from './decode.ts'
import { allScripts } from './scripts.ts'
import type { ScriptInfo } from './scripts.ts'
import { structure, Unstructured } from './structure.ts'
import { emitFunction, emitStateMachine, VAR_NAMES } from './emit.ts'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const base = path.join(__dirname, '..', '..', 'build')

/** The key the engine looks a script up by. */
function keyOf (s: ScriptInfo): string {
  switch (s.kind) {
    case 'global': return 'global' + s.id
    case 'entry': return 'room' + s.room + '.entry'
    case 'exit': return 'room' + s.room + '.exit'
    case 'local': return 'room' + s.room + '.local' + s.id
    case 'verb': return 'object' + s.object + '.at' + s.start
  }
}

function main () {
  var only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null
  var res = new Resources(fs.readFileSync(path.join(base, 'classic/monkey2.000')), fs.readFileSync(path.join(base, 'classic/monkey2.001')))
  var out: string[] = []
  var seen = new Set<string>()
  var skipped: string[] = []
  for (var s of allScripts(res)) {
    var key = keyOf(s)
    if (only && !key.startsWith(only)) continue
    // Object scripts are keyed by object, and an object appears once
    if (seen.has(key)) continue
    seen.add(key)
    var list = decodeScript(s.code, s.start, s.end)
    var fn = key.replace(/\./g, '_')
    var comment = s.kind === 'verb' ? '  // object ' + s.object + ' in room ' + s.room + ', verbs ' + s.verbs.join(', ') + '\n' : ''
    var src: string
    try {
      src = emitFunction(fn, structure(list, s.end))
    } catch (e) {
      if (!(e instanceof Unstructured)) throw e
      // The few scripts whose jumps do not structure become state machines
      skipped.push(key + ': ' + e.message)
      comment += '  // State machine: ' + e.message + '\n'
      src = emitStateMachine(fn, list, s.end)
    }
    out.push(comment + "  '" + key + "': " + src.replace(/\n/g, '\n  '))
  }
  var names = Object.entries(VAR_NAMES).map(([n, name]) => name + ' = ' + n).join(',\n    ')
  var src = [
    '// Generated from Monkey Island 2\'s SCUMM scripts by tools/gen. Do not edit.',
    'export default function (game) {',
    '  const { V, i16 } = game',
    '  const bit = (n) => game.bit(n)',
    '  const setBit = (n, v) => game.setBit(n, v)',
    '  const ' + names,
    '  return {',
    out.join(',\n'),
    '  }',
    '}',
    ''
  ].join('\n')
  var dir = path.join(base, 'game')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'scripts.js'), src)
  var types = [
    '// Generated from Monkey Island 2\'s SCUMM scripts by tools/gen. Do not edit.',
    "import type { ScriptsModule } from '../../src/types.ts'",
    '',
    'declare const scripts: ScriptsModule',
    'export default scripts',
    ''
  ].join('\n')
  fs.writeFileSync(path.join(dir, 'scripts.d.ts'), types)
  fs.writeFileSync(path.join(dir, 'skipped.txt'), skipped.join('\n') + '\n')
  console.log(out.length + ' scripts generated, ' + skipped.length + ' of them as state machines; ' + Math.round(src.length / 1024) + ' KB')
}

main()
