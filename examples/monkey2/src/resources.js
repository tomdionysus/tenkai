/**
 * SCUMM v5 resource files, as Monkey Island 2 ships them: an index (`monkey2.000`) and one resource file
 * (`monkey2.001`), both XOR-encoded with 0x69.
 *
 * Both are trees of blocks: a four-letter tag, a big-endian size that includes the eight header bytes, then
 * either data or more blocks. The index holds directories that say, for each script, sound, costume and
 * charset, which room's LFLF holds it and where within that room. The resource file's LOFF block gives the
 * file offset of each room's ROOM block, which those offsets are relative to.
 */
const XOR = 0x69

class Resources {
  /**
   * @param {ArrayBuffer|Uint8Array} index The .000 file
   * @param {ArrayBuffer|Uint8Array} data The .001 file
   */
  constructor (index, data) {
    this.index = decode(index)
    this.data = decode(data)
    this.roomNames = {}
    this.readIndex()
    this.readRoomOffsets()
    this.cache = { room: {}, script: {}, costume: {}, charset: {}, sound: {} }
  }

  readIndex () {
    var d = this.index
    for (var block of blocks(d, 0, d.length)) {
      var at = block.data
      switch (block.tag) {
        case 'RNAM':
          for (var room; (room = d[at]) !== 0; at += 10) {
            var name = ''
            for (var i = 1; i <= 9; i++) {
              var c = d[at + i] ^ 0xFF
              if (c) name += String.fromCharCode(c)
            }
            this.roomNames[room] = name
          }
          break
        case 'MAXS':
          this.maxs = {
            variables: u16(d, at),
            bitVariables: u16(d, at + 4),
            localObjects: u16(d, at + 6),
            charsets: u16(d, at + 10),
            inventory: u16(d, at + 16)
          }
          break
        case 'DROO': this.rooms = directory(d, at); break
        case 'DSCR': this.scripts = directory(d, at); break
        case 'DSOU': this.sounds = directory(d, at); break
        case 'DCOS': this.costumes = directory(d, at); break
        case 'DCHR': this.charsets = directory(d, at); break
        case 'DOBJ': {
          var n = u16(d, at)
          this.objects = { count: n, owner: new Uint8Array(n), state: new Uint8Array(n), classes: new Uint32Array(n) }
          for (var o = 0; o < n; o++) {
            var b = d[at + 2 + o]
            this.objects.owner[o] = b & 0x0F
            this.objects.state[o] = b >> 4
            this.objects.classes[o] = u32(d, at + 2 + n + o * 4)
          }
          break
        }
      }
    }
  }

  // LECF > LOFF: the file offset of each room's ROOM block
  readRoomOffsets () {
    var d = this.data
    var lecf = blocks(d, 0, d.length).next().value
    var loff = blocks(d, lecf.data, lecf.end).next().value
    if (loff.tag !== 'LOFF') throw new Error('No LOFF block')
    this.roomOffsets = {}
    var count = d[loff.data]
    for (var i = 0; i < count; i++) {
      var at = loff.data + 1 + i * 5
      this.roomOffsets[d[at]] = u32(d, at + 1)
    }
  }

  /** The block at a resource's position: its owning room's offset plus its own. */
  locate (dir, n) {
    var room = dir.room[n]
    if (!room || this.roomOffsets[room] == null) return null
    var at = this.roomOffsets[room] + dir.offset[n]
    return block(this.data, at)
  }

  /** A room: its ROOM block, parsed into the parts the engine uses. */
  room (n) {
    if (!this.cache.room[n]) {
      var at = this.roomOffsets[n]
      if (at == null) return null
      this.cache.room[n] = parseRoom(this.data, block(this.data, at), n)
    }
    return this.cache.room[n]
  }

  /** A global script's bytecode (SCRP), as a view on the data. */
  script (n) {
    if (!this.cache.script[n]) {
      var b = this.locate(this.scripts, n)
      this.cache.script[n] = b ? this.data.subarray(b.data, b.end) : null
    }
    return this.cache.script[n]
  }

  /** A costume's block (COST), as a view starting at its tag. */
  costume (n) {
    if (!this.cache.costume[n]) {
      var b = this.locate(this.costumes, n)
      this.cache.costume[n] = b ? this.data.subarray(b.start, b.end) : null
    }
    return this.cache.costume[n]
  }

  /** A charset's block (CHAR), as a view starting at its tag. */
  charset (n) {
    if (!this.cache.charset[n]) {
      var b = this.locate(this.charsets, n)
      this.cache.charset[n] = b ? this.data.subarray(b.start, b.end) : null
    }
    return this.cache.charset[n]
  }

  /** A sound's block (SOUN), as a view starting at its tag. */
  sound (n) {
    if (!this.cache.sound[n]) {
      var b = this.locate(this.sounds, n)
      this.cache.sound[n] = b ? this.data.subarray(b.start, b.end) : null
    }
    return this.cache.sound[n]
  }
}

/**
 * Pull the parts of a ROOM block the engine needs into an object. Offsets stay relative to the whole data
 * array, and `bytes` is a view of just the room, which room scripts and object code run from.
 */
function parseRoom (d, roomBlock, number) {
  var room = {
    number,
    start: roomBlock.start,
    bytes: d.subarray(roomBlock.start, roomBlock.end),
    data: d,
    objects: [],
    localScripts: {},
    // Where each room script's block ends, by the script's start
    scriptEnds: {},
    palette: null,
    cycles: null,
    boxes: null,
    boxMatrix: null,
    scales: [],
    transparent: 255
  }
  var obcds = []
  var obims = {}
  for (var b of blocks(d, roomBlock.data, roomBlock.end)) {
    switch (b.tag) {
      case 'RMHD':
        room.width = u16(d, b.data)
        room.height = u16(d, b.data + 2)
        room.numObjects = u16(d, b.data + 4)
        break
      case 'CYCL': room.cycles = d.subarray(b.data, b.end); break
      case 'TRNS': room.transparent = d[b.data]; break
      case 'CLUT': room.palette = d.subarray(b.data, b.data + 768); break
      case 'BOXD': room.boxes = d.subarray(b.data, b.end); break
      case 'BOXM': room.boxMatrix = d.subarray(b.data, b.end); break
      case 'SCAL':
        for (var i = 0; i < 4; i++) {
          var s = b.data + i * 8
          room.scales.push({ s1: u16(d, s), y1: u16(d, s + 2), s2: u16(d, s + 4), y2: u16(d, s + 6) })
        }
        break
      case 'RMIM': {
        for (var r of blocks(d, b.data, b.end)) {
          if (r.tag === 'RMIH') room.numZBuffer = u16(d, r.data) + 1
          if (r.tag === 'IM00') room.image = r
        }
        break
      }
      case 'OBIM': {
        var imhd = findBlock(d, b.data, b.end, 'IMHD')
        obims[u16(d, imhd.data)] = b
        break
      }
      case 'OBCD': obcds.push(b); break
      case 'EXCD':
        room.exitScript = b.data - roomBlock.start
        room.scriptEnds[room.exitScript] = b.end - roomBlock.start
        break
      case 'ENCD':
        room.entryScript = b.data - roomBlock.start
        room.scriptEnds[room.entryScript] = b.end - roomBlock.start
        break
      case 'LSCR':
        room.localScripts[d[b.data]] = b.data + 1 - roomBlock.start
        room.scriptEnds[b.data + 1 - roomBlock.start] = b.end - roomBlock.start
        break
    }
  }
  for (var c of obcds) room.objects.push(parseObject(d, c, obims, roomBlock.start))
  return room
}

/** An object's code block (OBCD) and its image block (OBIM). */
function parseObject (d, obcd, obims, roomStart) {
  var cdhd = findBlock(d, obcd.data, obcd.end, 'CDHD').data
  var id = u16(d, cdhd)
  var flags = d[cdhd + 6]
  var obj = {
    id,
    x: d[cdhd + 2] * 8,
    y: d[cdhd + 3] * 8,
    width: d[cdhd + 4] * 8,
    height: d[cdhd + 5] * 8,
    parentState: flags === 0x80 ? 1 : flags & 0xF,
    parent: d[cdhd + 7],
    walkX: s16(d, cdhd + 8),
    walkY: s16(d, cdhd + 10),
    actorDir: d[cdhd + 12],
    // The object's code block within the room, which its verb scripts run from
    codeOffset: obcd.start - roomStart,
    code: d.subarray(obcd.start, obcd.end),
    name: null,
    images: [],
    numZBuffer: 0
  }
  var obna = findBlock(d, obcd.data, obcd.end, 'OBNA')
  if (obna) obj.name = d.subarray(obna.data, obna.end)
  var obim = obims[id]
  if (obim) {
    obj.imageBlock = obim
    for (var b of blocks(d, obim.data, obim.end)) {
      var m = /^IM([0-9A-F]{2})$/.exec(b.tag)
      if (m && m[1] !== '00') obj.images[parseInt(m[1], 16)] = b
    }
  }
  return obj
}

/**
 * The verb table of an object's code: the offset of the script for an entry (a verb number), relative to
 * the start of the OBCD block, or 0. 0xFF is the default entry.
 */
function verbEntry (code, entry) {
  var verb = findBlock(code, 8, code.length, 'VERB')
  if (!verb) return 0
  var at = verb.data
  while (code[at]) {
    if (code[at] === entry || code[at] === 0xFF) return verb.start + u16(code, at + 1)
    at += 3
  }
  return 0
}

function directory (d, at) {
  var n = u16(d, at)
  var room = new Uint8Array(n)
  var offset = new Uint32Array(n)
  for (var i = 0; i < n; i++) {
    room[i] = d[at + 2 + i]
    offset[i] = u32(d, at + 2 + n + i * 4)
  }
  return { count: n, room, offset }
}

function decode (buffer) {
  var src = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  var out = new Uint8Array(src.length)
  for (var i = 0; i < src.length; i++) out[i] = src[i] ^ XOR
  return out
}

function tag (d, at) {
  return String.fromCharCode(d[at], d[at + 1], d[at + 2], d[at + 3])
}

/** The block starting at `at`: its tag, where it starts and ends, and where its contents start. */
function block (d, at) {
  var size = u32be(d, at + 4)
  return { tag: tag(d, at), start: at, data: at + 8, end: at + size }
}

/** The blocks one after another between two offsets. */
function * blocks (d, start, end) {
  var at = start
  while (at + 8 <= end) {
    var size = u32be(d, at + 4)
    if (size < 8 || at + size > end) return
    yield { tag: tag(d, at), start: at, data: at + 8, end: at + size }
    at += size
  }
}

/** The first block with a tag between two offsets, not looking inside other blocks. */
function findBlock (d, start, end, name) {
  for (var b of blocks(d, start, end)) if (b.tag === name) return b
  return null
}

function u16 (d, at) { return d[at] | (d[at + 1] << 8) }
function s16 (d, at) { var v = u16(d, at); return v >= 0x8000 ? v - 0x10000 : v }
function u32 (d, at) { return (d[at] | (d[at + 1] << 8) | (d[at + 2] << 16) | (d[at + 3] << 24)) >>> 0 }
function u32be (d, at) { return ((d[at] << 24) | (d[at + 1] << 16) | (d[at + 2] << 8) | d[at + 3]) >>> 0 }

export { Resources, blocks, block, findBlock, verbEntry, u16, s16, u32, u32be }
