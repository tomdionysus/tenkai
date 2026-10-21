// Every script in the game, with its code and bounds: global scripts, room entry, exit and local scripts, and
// object verb scripts.
import { findBlock, u16 } from '../../src/resources.js'

function * allScripts (res) {
  for (var i = 1; i < res.scripts.count; i++) {
    var s = res.script(i)
    if (s) yield { kind: 'global', id: i, name: 'global' + i, code: s, start: 0, end: s.length }
  }
  for (var n of Object.keys(res.roomOffsets).map(Number)) {
    var room = res.room(n)
    var bytes = room.bytes
    if (room.entryScript) yield { kind: 'entry', room: n, name: 'room' + n + '.entry', code: bytes, start: room.entryScript, end: room.scriptEnds[room.entryScript] }
    if (room.exitScript) yield { kind: 'exit', room: n, name: 'room' + n + '.exit', code: bytes, start: room.exitScript, end: room.scriptEnds[room.exitScript] }
    for (var id of Object.keys(room.localScripts).map(Number)) {
      var o = room.localScripts[id]
      yield { kind: 'local', room: n, id, name: 'room' + n + '.local' + id, code: bytes, start: o, end: room.scriptEnds[o] }
    }
    for (var def of room.objects) yield * objectVerbs(n, def)
  }
}

/** An object's verb scripts. Several verbs can share one script; each runs to the next one's start. */
function * objectVerbs (room, def) {
  var code = def.code
  var verb = findBlock(code, 8, code.length, 'VERB')
  if (!verb) return
  var entries = []
  for (var at = verb.data; code[at]; at += 3) entries.push({ verb: code[at], offs: verb.start + u16(code, at + 1) })
  var starts = [...new Set(entries.map((e) => e.offs))].sort((a, b) => a - b)
  for (var start of starts) {
    var verbs = entries.filter((e) => e.offs === start).map((e) => e.verb)
    var end = starts.find((o) => o > start) || verb.end
    yield { kind: 'verb', room, object: def.id, verbs, name: 'room' + room + '.object' + def.id + '.verb' + verbs.join('_'), code, start, end }
  }
}

export { allScripts, objectVerbs }
