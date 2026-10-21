// The places of the things the logic names, by name, read from data (remake/data/names.json, written from the reverse
// engineering's notes): the game's variables and tables (`at('scrollY')`), the fields of an object record
// (`field('x')`) and of the game's other records (`in('player', 'energy')`). The code says what a thing is; this
// file's data says where the original had it, which is how the scripts and the exported data name it.

export class Names {
  /**
   * @param {object} data `{ places: { name: place }, fields: { name: offset } }`, numbers or "0x.." strings
   */
  constructor (data) {
    const number = (v) => (typeof v === 'string' ? parseInt(v, 16) : v)
    this.places = {}
    this.fields = {}
    this.records = {}
    for (const [k, v] of Object.entries(data.places || {})) this.places[k] = number(v)
    for (const [k, v] of Object.entries(data.fields || {})) this.fields[k] = number(v)
    for (const [r, fields] of Object.entries(data.records || {})) {
      this.records[r] = {}
      for (const [k, v] of Object.entries(fields)) this.records[r][k] = number(v)
    }
  }

  /** The offset of a field in one of the game's other records (the droid's game record, a robot class). */
  in (record, name) {
    const o = (this.records[record] || {})[name]
    if (o === undefined) throw new Error('no field ' + name + ' in ' + record)
    return o
  }

  /** The place of a variable or table. */
  at (name) {
    const a = this.places[name]
    if (a === undefined) throw new Error('no place named ' + name)
    return a
  }

  /** The offset of an object record's field. */
  field (name) {
    const o = this.fields[name]
    if (o === undefined) throw new Error('no field named ' + name)
    return o
  }
}
