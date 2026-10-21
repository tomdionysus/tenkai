// The exported tables the game runs on, read by name from remake/data: the belt, the rules, the military, the
// scenarios, the aliens and the texts. `read(file => text)` takes the reader (fs on the server, a fetch's text in a
// check), so the same code loads them anywhere.

export class GameData {
  static get FILES () {
    return { belt: 'belt.json', rules: 'rules.json', military: 'military.json', scenarios: 'scenarios.json', aliens: 'aliens.json', texts: 'texts.json' }
  }

  /** The tables, each parsed: { belt, rules, military, scenarios, aliens, texts }. */
  static read (read) {
    const out = {}
    for (const [name, file] of Object.entries(GameData.FILES)) out[name] = JSON.parse(read(file))
    return out
  }
}
