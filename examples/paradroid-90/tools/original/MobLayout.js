// The scripts' record layout: where each of a mob's fields sits in the record, kept for what still names a field by its
// place: the makers' lists and a few script operations give a field's offset (some a part of one: a position's whole
// or fraction, a 16-bit field's high or low 8 bits), and the checks compare a mob with the original's record. Each field is a number of its size (two or
// four places), held whole by the mob; a part is read or written through the field it falls in.

const RECORD = 0x9e
// The record's fields the names leave unnamed: the four event handlers' scripts
const HANDLERS = { 64: 'handler0', 68: 'handler1', 72: 'handler2', 76: 'handler3' }
// The fields that hold another mob (or a list's head) rather than a number
const REFERENCES = { 0: 'next', 4: 'bandNext', 12: 'parent', 152: 'linked' }
const PLACE_BITS = 8
const PLACE_MASK = 0xff

export class MobLayout {
  /** @param {object} fields the field names and their offsets (names.json's fields) */
  constructor (fields) {
    const named = Object.entries(fields).filter(([name]) => name !== 'size').map(([name, offset]) => [offset, name])
    for (const [offset, name] of Object.entries(HANDLERS)) named.push([Number(offset), name])
    named.sort((a, b) => a[0] - b[0])
    this.fields = new Map()
    this.byPlace = new Array(RECORD)
    named.forEach(([offset, name], i) => {
      const end = i + 1 < named.length ? named[i + 1][0] : RECORD
      const field = { name, offset, size: end - offset, reference: REFERENCES[offset] === name }
      this.fields.set(name, field)
      for (let k = offset; k < end; k++) this.byPlace[k] = field
    })
  }

  /** The layout for a set of field names, made once. */
  static of (fields) {
    let layout = MobLayout.made.get(fields)
    if (!layout) {
      layout = new MobLayout(fields)
      MobLayout.made.set(fields, layout)
    }
    return layout
  }

  static get RECORD () { return RECORD }
  /** The references' offsets and names. */
  static get REFERENCES () { return REFERENCES }

  field (name) {
    const f = this.fields.get(name)
    if (!f) throw new Error('no field named ' + name)
    return f
  }

  /** Every number field at nought. */
  blank () {
    const out = {}
    for (const f of this.fields.values()) if (!f.reference) out[f.name] = 0
    return out
  }

  // The field at a place, which must be a number's
  numberAt (place) {
    const f = this.byPlace[place]
    if (!f) throw new Error('no field at ' + place)
    if (f.reference) throw new Error(`the ${f.name} reference used as a number`)
    return f
  }

  /** The number of `size` places from `place` (high first), from the fields it falls in. */
  read (values, place, size) {
    let v = 0
    for (let k = 0; k < size; k++) {
      const f = this.numberAt(place + k)
      const shift = (f.offset + f.size - 1 - (place + k)) * PLACE_BITS
      v = v * 256 + ((values[f.name] >>> shift) & PLACE_MASK)
    }
    return v
  }

  /** Writes a number of `size` places from `place` into the fields it falls in. */
  write (values, place, size, v) {
    for (let k = size - 1; k >= 0; k--) {
      const f = this.numberAt(place + k)
      const shift = (f.offset + f.size - 1 - (place + k)) * PLACE_BITS
      const field = values[f.name] >>> 0
      values[f.name] = ((field & ~(PLACE_MASK << shift)) | ((v & PLACE_MASK) << shift)) >>> 0
      v = Math.floor(v / 256)
    }
  }

  /** A mob's fields as the original's record, two hex digits a place (a reference's as noughts). */
  record (values) {
    let out = ''
    for (let place = 0; place < RECORD; place++) {
      const f = this.byPlace[place]
      if (f.reference) out += '00'
      else out += this.read(values, place, 1).toString(16).padStart(2, '0')
    }
    return out
  }

  static {
    MobLayout.made = new Map()
  }
}
