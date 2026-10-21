/**
 * The runtime generated scripts call: SCUMM's operations with their arguments already evaluated. It follows
 * the interpreter's handlers in opcodes.js exactly; the differential harness holds it to them.
 *
 * Scripts are generator functions. Operations that can start, stop or freeze scripts are generators too, so
 * that after running other scripts they can stop their caller (by throwing STOP) or suspend it until it is
 * unfrozen (by yielding), as the interpreter would.
 */
import { STOP, SKIP } from './signals.js'

const NUM_LOCALS = 25

const i16 = (v) => (v << 16) >> 16

class Runtime {
  constructor (vm) {
    this.vm = vm
    this.V = vm.vars
    this.i16 = i16
    this.STOP = STOP
    this.SKIP = SKIP
  }

  bit (n) {
    return (this.vm.bitVars[n >> 3] & (1 << (n & 7))) ? 1 : 0
  }

  setBit (n, value) {
    if (value) this.vm.bitVars[n >> 3] |= 1 << (n & 7)
    else this.vm.bitVars[n >> 3] &= ~(1 << (n & 7))
  }

  get slot () { return this.vm.slots[this.vm.cur] }

  /**
   * After running other scripts: continue only if this script's slot is still alive and not frozen. A
   * killed script stops; a frozen one waits, resuming where it was once unfrozen.
   */
  * resume (me, number, where) {
    var vm = this.vm
    var s = vm.slots[me]
    if (s.number !== number || s.where !== where || s.status === 0) throw STOP
    if (s.freezeCount !== 0) {
      vm.cur = 0xFF
      yield
    }
    vm.cur = me
  }

  * nested (fn) {
    var vm = this.vm
    var me = vm.cur
    var s = vm.slots[me]
    var number = s.number
    var where = s.where
    fn()
    yield * this.resume(me, number, where)
  }

  // ---- Scripts ----

  * startScript (script, args, freezeResistant, recursive) {
    yield * this.nested(() => this.vm.runScript(script, !!freezeResistant, !!recursive, args))
  }

  * startObject (obj, verb, args) {
    yield * this.nested(() => this.vm.runObjectScript(obj, verb, false, false, args))
  }

  * chainScript (script, args) {
    var vm = this.vm
    var s = this.slot
    s.number = 0
    s.status = 0
    vm.cur = 0xFF
    vm.runScript(script, s.freezeResistant, s.recursive, args)
    throw STOP
  }

  * stopScript (script) {
    if (!script) throw STOP
    yield * this.nested(() => this.vm.stopScript(script))
  }

  * stopObjectScript (obj) {
    yield * this.nested(() => this.vm.stopObjectScript(obj))
  }

  * freezeScripts (flag) {
    yield * this.nested(() => flag !== 0 ? this.vm.freezeScripts(flag) : this.vm.unfreezeScripts())
  }

  * delay (jiffies) {
    var s = this.slot
    s.delay = jiffies
    s.status = 1
    yield
  }

  isScriptRunning (script) { return this.vm.isScriptRunning(script) ? 1 : 0 }

  * cutscene (args) {
    var list = args.slice()
    while (list.length < NUM_LOCALS) list.push(0)
    yield * this.nested(() => this.vm.beginCutscene(list))
  }

  * endCutscene () {
    yield * this.nested(() => this.vm.endCutscene())
  }

  beginOverride () {
    var c = this.vm.cutscene
    // Any non-zero position marks the override as armed; the abort throws into this script instead
    c.ptr[c.sp] = 1
    c.script[c.sp] = this.vm.cur
    this.V[this.vm.VAR.OVERRIDE] = 0
  }

  endOverride () { this.vm.endOverride() }

  skipped (e) {
    if (e !== SKIP) throw e
  }

  // ---- Variables and arithmetic ----

  divide (a, b) { return b === 0 ? 0 : (a / b) | 0 }

  /** Set consecutive variables from a list: kind 'V' for globals, 'L' for locals, 'B' for bits. */
  setVarRange (kind, base, values) {
    values.forEach((v, i) => {
      if (kind === 'V') this.V[base + i] = v
      else if (kind === 'L') this.slot.locals[base + i] = v
      else this.setBit(base + i, v)
    })
  }

  getRandomNr (max) { return Math.floor(this.vm.random() * (max + 1)) }

  // ---- Objects ----

  getObjectState (obj) { return this.vm.getState(obj) }
  getObjectOwner (obj) { return this.vm.getOwner(obj) }

  setState (obj, state) {
    this.vm.putState(obj, state)
    this.vm.markObjectRectAsDirty(obj)
  }

  * setOwnerOf (obj, owner) {
    yield * this.nested(() => this.vm.setOwnerOf(obj, owner))
  }

  classOfIs (obj, classes) {
    for (var cls of classes) {
      var b = this.vm.getClass(obj, cls)
      if (((cls & 0x80) && !b) || (!(cls & 0x80) && b)) return false
    }
    return true
  }

  setClass (obj, classes) {
    for (var cls of classes) {
      if (cls === 0) this.vm.classData[obj] = 0
      else this.vm.putClass(obj, cls, (cls & 0x80) !== 0)
    }
  }

  * pickupObject (obj, room) {
    var vm = this
    yield * this.nested(() => {
      var v = vm.vm
      if (room === 0) room = v.roomResource
      v.addObjectToInventory(obj, room)
      v.putOwner(obj, v.vars[v.VAR.EGO])
      v.putClass(obj, 32, true)
      v.putState(obj, 1)
      v.markObjectRectAsDirty(obj)
      v.runInventoryScript(1)
    })
  }

  * setObjectName (obj, name) {
    yield * this.nested(() => {
      this.vm.newNames.set(obj, bytes(name))
      this.vm.runInventoryScript(0)
    })
  }

  drawObject (obj) { this.drawObjectWith(obj, 1, 255, 255) }
  drawObjectAt (obj, x, y) { this.drawObjectWith(obj, 1, x, y) }
  drawObjectState (obj, state) { this.drawObjectWith(obj, state, 255, 255) }

  drawObjectWith (obj, state, xpos, ypos) {
    var vm = this.vm
    var idx = vm.getObjectIndex(obj)
    if (idx === -1) return
    var od = vm.objs[idx]
    if (xpos !== 0xFF) {
      od.walk_x += xpos * 8 - od.x_pos
      od.x_pos = xpos * 8
      od.walk_y += ypos * 8 - od.y_pos
      od.y_pos = ypos * 8
    }
    vm.addObjectToDrawQue(idx)
    for (var i = vm.objs.length - 1; i > 0; i--) {
      var o = vm.objs[i]
      if (o && o.obj_nr && o.x_pos === od.x_pos && o.y_pos === od.y_pos && o.width === od.width && o.height === od.height) vm.putState(o.obj_nr, 0)
    }
    vm.putState(obj, state)
  }

  getVerbEntrypoint (obj, verb) { return this.vm.getVerbEntrypoint(obj, verb) }
  findObject (x, y) { return this.vm.findObject(x, y) }
  findInventory (owner, idx) { return this.vm.findInventory(owner, idx) }
  getInventoryCount (owner) { return this.vm.getInventoryCount(owner) }
  getDist (a, b) { return this.vm.getObjActToObjActDist(a, b) }
  loadFlObject (obj, room) { this.vm.loadFlObject(obj, room) }

  getClosestObjActor (act) {
    var vm = this.vm
    var obj = vm.vars[vm.VAR.ACTOR_RANGE_MAX]
    var closestObj = 0xFF
    var closestDist = 0xFF
    do {
      var dist = vm.getObjActToObjActDist(act, obj)
      if (dist < closestDist) {
        closestDist = dist
        closestObj = obj
      }
    } while (--obj >= vm.vars[vm.VAR.ACTOR_RANGE_MIN])
    return closestObj
  }

  // ---- Actors ----

  actorRef (n) {
    var a = this.vm.actors[n]
    if (!a) throw new Error('Invalid actor ' + n)
    return a
  }

  * putActor (act, x, y) {
    var a = this.actorRef(act)
    yield * this.nested(() => a.putActor(x, y, a.room))
  }

  * putActorAtObject (act, obj) {
    var vm = this.vm
    var a = this.actorRef(act)
    var x = 240
    var y = 120
    if (vm.whereIsObject(obj) !== -1) {
      var p = vm.getObjectXYPos(obj)
      x = p.x
      y = p.y
    }
    yield * this.nested(() => a.putActor(x, y, a.room))
  }

  * putActorInRoom (act, room) {
    var vm = this.vm
    var a = this.actorRef(act)
    yield * this.nested(() => {
      if (a.visible && vm.currentRoom !== room && vm.getTalkingActor() === a.number) vm.stopTalk()
      a.room = room
      if (!room) a.putActor(0, 0, 0)
    })
  }

  getActorRoom (act) { return this.vm.actors[act] ? this.vm.actors[act].room : 0 }
  getActorElevation (act) { return this.actorRef(act).elevation }
  getActorCostume (act) { return this.actorRef(act).costume }
  getActorMoving (act) { return this.actorRef(act).moving }
  getActorScale (act) { return this.actorRef(act).scalex }
  getActorWidth (act) { return this.actorRef(act).width }
  getActorWalkBox (act) { return this.actorRef(act).walkbox }
  getAnimCounter (act) { return this.actorRef(act).cost.animCounter }
  getActorX (obj) { return this.vm.getObjX(obj) }
  getActorY (obj) { return this.vm.getObjY(obj) }
  actorFromPos (x, y) { return this.vm.getActorFromPos(x, y) }

  getActorFacing (act) {
    var f = this.actorRef(act).facing
    return (f >= 71 && f <= 109) ? 1 : (f >= 109 && f <= 251) ? 2 : (f >= 251 && f <= 289) ? 0 : 3
  }

  isActorInBox (act, box) {
    var a = this.actorRef(act)
    return this.vm.boxes ? this.vm.boxes.contains(box, a.x, a.y) : false
  }

  faceActor (act, obj) {
    if (this.vm.actors[act]) this.vm.actors[act].faceToObject(obj)
  }

  * animateActor (act, anim) {
    var a = this.vm.actors[act]
    if (a) yield * this.nested(() => a.animateActor(anim))
  }

  walkActorTo (act, x, y) { this.actorRef(act).startWalkActor(x, y, -1) }

  walkActorToObject (act, obj) {
    var vm = this.vm
    var a = this.actorRef(act)
    if (vm.whereIsObject(obj) !== -1) {
      var p = vm.getObjectXYPos(obj)
      a.startWalkActor(p.x, p.y, p.dir)
    }
  }

  walkActorToActor (nr, nr2, dist) {
    var vm = this.vm
    var a = vm.actors[nr]
    var to = vm.actors[nr2]
    if (!a || !a.isInCurrentRoom() || !to || !to.isInCurrentRoom()) return
    if (dist === 0xFF) {
      dist = Math.trunc(a.scalex * a.width / 0xFF)
      dist += Math.trunc(Math.trunc(to.scalex * to.width / 0xFF) / 2)
    }
    var x = to.x
    if (x < a.x) x += dist
    else x -= dist
    a.startWalkActor(x, to.y, -1)
  }

  waitForActor (act) {
    var a = this.vm.actors[act]
    return !!(a && a.moving)
  }

  /** actorOps as a chain: game.actor(n).costume(1).talkColor(15).done() */
  actor (act) { return new ActorOps(this, act) }

  * actorFollowCamera (act) {
    yield * this.nested(() => this.vm.actorFollowCamera(act))
  }

  // ---- Rooms and camera ----

  * loadRoom (room) {
    yield * this.nested(() => {
      this.vm.startScene(room, null, 0)
      this.vm.fullRedraw = true
    })
  }

  * loadRoomWithEgo (obj, room, x, y) {
    var vm = this.vm
    yield * this.nested(() => {
      var a = vm.actors[vm.vars[vm.VAR.EGO]]
      a.putActor(a.x, a.y, room)
      vm.egoPositioned = false
      vm.vars[vm.VAR.WALKTO_OBJ] = obj
      vm.startScene(a.room, a, obj)
      vm.vars[vm.VAR.WALKTO_OBJ] = 0
      vm.camera.cur.x = vm.camera.dest.x = a.x
      vm.setCameraFollows(a)
      vm.fullRedraw = true
      if (x !== -1) a.startWalkActor(x, y, -1)
    })
  }

  * setCameraAt (x) {
    yield * this.nested(() => this.vm.setCameraAtEx(x))
  }

  panCameraTo (x) { this.vm.panCameraTo(x) }

  waitForCamera () {
    var c = this.vm.camera
    return (c.cur.x >> 3) !== (c.dest.x >> 3)
  }

  roomScroll (a, b) {
    var vm = this.vm
    a = Math.max(160, Math.min(vm.roomWidth - 160, a))
    b = Math.max(160, Math.min(vm.roomWidth - 160, b))
    vm.vars[vm.VAR.CAMERA_MIN_X] = a
    vm.vars[vm.VAR.CAMERA_MAX_X] = b
  }

  setScreen (b, h) { this.vm.initScreens(b, h) }
  setPalColor (idx, r, g, b) { this.vm.setPalColor(idx, r, g, b) }
  shakeOn () { this.vm.shakeOn = true }
  shakeOff () { this.vm.shakeOn = false }
  roomScale (a, b, c, d, e) { if (this.vm.boxes) this.vm.boxes.setScaleSlot(e, 0, b, a, 0, d, c) }
  roomIntensity (scale, start, end) { this.vm.darkenPalette(scale, scale, scale, start, end) }
  rgbRoomIntensity (r, g, b, start, end) { this.vm.darkenPalette(r, g, b, start, end) }
  roomShadow (r, g, b, start, end) { this.vm.setShadowPalette(r, g, b, start, end, 0, 256) }
  saveLoad () {}
  palManipulate (resId, start, end, time) { this.vm.palManipulateInit(resId, start, end, time) }

  screenEffect (a) {
    var vm = this.vm
    if (a) {
      vm.switchRoomEffect = a & 0xFF
      vm.switchRoomEffect2 = a >> 8
    } else {
      vm.fadeIn(vm.newEffect)
    }
  }

  colorCycleDelay (a, b) {
    var c = this.vm.colorCycles[a - 1]
    if (c) c.delay = b ? Math.floor(0x4000 / (b * 0x4C)) : 0
  }

  saveString (a) {
    var vm = this.vm
    if (vm.storage && vm.strings[a]) vm.storage.set('monkey2-string-' + a, Array.from(vm.strings[a]))
    vm.vars[vm.VAR.SOUNDRESULT] = 0
  }

  loadStringFile (a) {
    var vm = this.vm
    if (!vm.storage) return
    var saved = vm.storage.get('monkey2-string-' + a)
    if (saved) vm.strings[a] = Uint8Array.from(saved)
  }

  lights (a, b, c) {
    if (c === 0) this.V[this.vm.VAR.CURRENT_LIGHTS] = a
    this.vm.fullRedraw = true
  }

  setBoxFlags (box, flags) { if (this.vm.boxes) this.vm.boxes.setFlags(box, flags) }
  setBoxScale (box, scale) { if (this.vm.boxes) this.vm.boxes.setScale(box, scale) }
  setBoxScaleSlot (box, slot) { if (this.vm.boxes) this.vm.boxes.setScale(box, (slot - 1) | 0x8000) }
  createBoxMatrix () { if (this.vm.boxes) this.vm.boxes.createMatrix() }
  matrixOps () {}
  pseudoRoom () {}

  drawBox (x, y, x2, y2, color) { this.vm.drawBox(x, y, x2, y2, color) }

  // ---- Sentences, input and interface ----

  doSentence (verb, a, b) { this.vm.doSentence(verb, a, b) }

  * stopSentence () {
    yield * this.nested(() => {
      this.vm.sentences = []
      this.vm.stopScript(this.vm.vars[this.vm.VAR.SENTENCE_SCRIPT])
    })
  }

  waitForSentence () {
    var vm = this.vm
    var script = vm.vars[vm.VAR.SENTENCE_SCRIPT]
    if (vm.sentences.length) return !(vm.sentences[vm.sentences.length - 1].freezeCount && !vm.isScriptInUse(script))
    return vm.isScriptInUse(script)
  }

  waitForMessage () { return this.V[this.vm.VAR.HAVE_MSG] !== 0 }

  cursorOn () { this.vm.cursor.state = 1; this.vm.verbMouseOverTo(0); this.cursorVars() }
  cursorOff () { this.vm.cursor.state = 0; this.vm.verbMouseOverTo(0); this.cursorVars() }
  userputOn () { this.vm.userPut = 1; this.cursorVars() }
  userputOff () { this.vm.userPut = 0; this.cursorVars() }
  cursorSoftOn () { this.vm.cursor.state++; this.vm.verbMouseOverTo(0); this.cursorVars() }
  cursorSoftOff () { this.vm.cursor.state--; this.vm.verbMouseOverTo(0); this.cursorVars() }
  userputSoftOn () { this.vm.userPut++; this.cursorVars() }
  userputSoftOff () { this.vm.userPut--; this.cursorVars() }
  setCursorImage () { this.cursorVars() }
  setCursorHotspot () { this.cursorVars() }

  setCursor (i) {
    if (i >= 0 && i <= 3) this.vm.currentCursor = i
    this.cursorVars()
  }

  initCharset (n) {
    this.vm.initCharset(n)
    this.cursorVars()
  }

  charsetColors (table) {
    var vm = this.vm
    var cs = vm.string[1].default.charset
    for (var k = 0; k < 16; k++) vm.charsetColorMap[k] = vm.charsetData[cs][k] = (table[k] || 0) & 0xFF
    this.cursorVars()
  }

  cursorVars () {
    var vm = this.vm
    vm.vars[vm.VAR.CURSORSTATE] = vm.cursor.state
    vm.vars[vm.VAR.USERPUT] = vm.userPut
  }

  verb (id) { return new VerbOps(this, id) }

  saveVerbs (a, b, c) {
    var vm = this.vm
    for (; a <= b; a++) {
      var slot = vm.getVerbSlot(a, 0)
      if (slot && vm.verbs[slot].saveid === 0) {
        vm.verbs[slot].saveid = c
        vm.drawVerb(slot, 0)
        vm.verbMouseOverTo(0)
      }
    }
  }

  restoreVerbs (a, b, c) {
    var vm = this.vm
    for (; a <= b; a++) {
      var slot = vm.getVerbSlot(a, c)
      if (slot) {
        var slot2 = vm.getVerbSlot(a, 0)
        if (slot2) vm.killVerb(slot2)
        slot = vm.getVerbSlot(a, c)
        vm.verbs[slot].saveid = 0
        vm.drawVerb(slot, 0)
        vm.verbMouseOverTo(0)
      }
    }
  }

  deleteVerbs (a, b, c) {
    var vm = this.vm
    for (; a <= b; a++) {
      var slot = vm.getVerbSlot(a, c)
      if (slot) vm.killVerb(slot)
    }
  }

  // ---- Text ----

  print (act) { return new PrintOps(this, act) }
  printEgo () { return new PrintOps(this, this.V[this.vm.VAR.EGO] & 0xFF) }

  loadString (n, text) { this.vm.strings[n] = bytes(text, true) }

  copyString (a, b) {
    var vm = this.vm
    vm.strings[a] = vm.strings[b] ? vm.loadString(vm.strings[b]) : null
  }

  setStringChar (a, b, c) {
    var s = this.vm.strings[a]
    if (!s) throw new Error('String ' + a + ' does not exist')
    if (b >= 0 && b < s.length) s[b] = c
  }

  getStringChar (a, b) {
    var s = this.vm.strings[a]
    return s && b >= 0 && b < s.length ? s[b] : 0
  }

  createString (a, b) { this.vm.strings[a] = b ? new Uint8Array(b) : null }

  getStringWidth (n) {
    var vm = this.vm
    var s = vm.strings[n]
    vm.setCurID(vm.charset.curId || 1)
    return s ? vm.getStringWidth(0, s) : 0
  }

  // ---- Sound ----

  startSound (n) {
    this.V[this.vm.VAR.MUSIC_TIMER] = 0
    this.vm.sound.start(n)
  }

  startMusic (n) { this.vm.sound.start(n) }
  stopSound (n) { this.vm.sound.stop(n) }
  stopMusic () { this.vm.sound.stopAll() }

  isSoundRunning (n) { return n ? (this.vm.sound.isRunning(n) ? 1 : 0) : 0 }

  soundKludge (items) {
    var list = items.slice()
    while (list.length < NUM_LOCALS) list.push(0)
    if (this.vm.sound.kludge) this.vm.sound.kludge(list, this.vm)
  }

  // ---- Resources and system ----

  resource () {}
  resource35 () {}
  resource36 () {}
  resource37 () {}
  clearHeap () {}
  loadCharset (n) { this.vm.loadCharset(n) }
  debug () {}
  dummy () {}
  systemOps (sub) { if (sub === 1) this.vm.log('restart requested') }
}

/** A string literal from generated code as SCUMM bytes, with its terminator if asked for. */
function bytes (text, terminated) {
  var out = new Uint8Array(text.length + (terminated ? 1 : 0))
  for (var i = 0; i < text.length; i++) out[i] = text.charCodeAt(i)
  return out
}

class ActorOps {
  constructor (rt, act) {
    this.rt = rt
    this.ops = []
    this.act = act
  }

  * done () {
    var rt = this.rt
    var vm = rt.vm
    var a = rt.actorRef(this.act)
    yield * rt.nested(() => {
      for (var [name, args] of this.ops) {
        switch (name) {
          case 'dummy': break
          case 'costume': a.setActorCostume(args[0]); break
          case 'walkSpeed': a.setActorWalkSpeed(args[0], args[1]); break
          case 'sound': a.sound = args[0]; break
          case 'walkAnimation': a.walkFrame = args[0]; break
          case 'talkAnimation': a.talkStartFrame = args[0]; a.talkStopFrame = args[1]; break
          case 'standAnimation': a.standFrame = args[0]; break
          case 'animation': break
          case 'init': a.initActor(0); break
          case 'elevation': a.elevation = args[0]; break
          case 'defaultAnimations':
            a.initFrame = 1
            a.walkFrame = 2
            a.standFrame = 3
            a.talkStartFrame = 4
            a.talkStopFrame = 5
            break
          case 'palette': a.palette[args[0]] = args[1]; break
          case 'talkColor': a.talkColor = args[0]; break
          case 'name': vm.actorNames[this.act] = bytes(args[0], true); break
          case 'initAnimation': a.initFrame = args[0]; break
          case 'width': a.width = args[0]; break
          case 'scale':
            a.boxscale = args[0]
            a.scalex = args[0]
            a.scaley = args[1]
            break
          case 'neverZClip': a.forceClip = 0; break
          case 'alwaysZClip': a.forceClip = args[0]; break
          case 'ignoreBoxes':
          case 'followBoxes':
            a.ignoreBoxes = name === 'ignoreBoxes'
            a.forceClip = 0
            if (a.isInCurrentRoom()) a.putActor()
            break
          case 'animationSpeed':
            a.animSpeed = args[0]
            a.animProgress = 0
            break
          case 'shadow': a.shadowMode = args[0]; break
        }
      }
    })
  }
}

const ACTOR_OPS = ['dummy', 'costume', 'walkSpeed', 'sound', 'walkAnimation', 'talkAnimation', 'standAnimation', 'animation', 'init', 'elevation', 'defaultAnimations', 'palette', 'talkColor', 'name', 'initAnimation', 'width', 'scale', 'neverZClip', 'alwaysZClip', 'ignoreBoxes', 'followBoxes', 'animationSpeed', 'shadow']
for (const name of ACTOR_OPS) {
  ActorOps.prototype[name] = function (...args) {
    this.ops.push([name, args])
    return this
  }
}

class VerbOps {
  constructor (rt, id) {
    this.rt = rt
    this.ops = []
    this.id = id
  }

  done () {
    var vm = this.rt.vm
    var verb = this.id
    var slot = vm.getVerbSlot(verb, 0)
    var vs = vm.verbs[slot]
    vs.verbid = verb
    for (var [name, args] of this.ops) {
      switch (name) {
        case 'image':
          if (slot) {
            vm.setVerbObject(vm.roomResource, args[0], slot)
            vs.type = 1
          }
          break
        case 'name':
          vs.name = slot === 0 ? null : bytes(args[0], true)
          vs.type = 0
          vs.imgindex = 0
          break
        case 'color': vs.color = args[0]; break
        case 'hicolor': vs.hicolor = args[0]; break
        case 'at':
          vs.curRect.left = args[0]
          vs.curRect.top = args[1]
          break
        case 'on': vs.curmode = 1; break
        case 'off': vs.curmode = 0; break
        case 'delete': vm.killVerb(slot); break
        case 'new':
          slot = vm.getVerbSlot(verb, 0)
          if (slot === 0) {
            for (slot = 1; slot < vm.verbs.length; slot++) if (vm.verbs[slot].verbid === 0) break
            if (slot === vm.verbs.length) throw new Error('Too many verbs')
          }
          vs = vm.verbs[slot]
          vs.verbid = verb
          vs.color = 2
          vs.hicolor = 0
          vs.dimcolor = 8
          vs.type = 0
          vs.charsetNr = vm.string[0].default.charset
          vs.curmode = 0
          vs.saveid = 0
          vs.key = 0
          vs.center = false
          vs.imgindex = 0
          break
        case 'dimColor': vs.dimcolor = args[0]; break
        case 'dim': vs.curmode = 2; break
        case 'key': vs.key = args[0]; break
        case 'center': vs.center = true; break
        case 'nameString': {
          var s = vm.strings[args[0]]
          vs.name = s && slot !== 0 ? vm.loadString(s) : null
          vs.type = 0
          vs.imgindex = 0
          break
        }
        case 'assignObject':
          if (slot && vs.imgindex !== args[0]) {
            vm.setVerbObject(args[1], args[0], slot)
            vs.type = 1
            vs.imgindex = args[0]
          }
          break
        case 'backColor': vs.bkcolor = args[0]; break
      }
    }
    vm.drawVerb(slot, 0)
    vm.verbMouseOverTo(0)
  }
}

for (const name of ['image', 'name', 'color', 'hicolor', 'at', 'on', 'off', 'delete', 'new', 'dimColor', 'dim', 'key', 'center', 'nameString', 'assignObject', 'backColor']) {
  VerbOps.prototype[name] = function (...args) {
    this.ops.push([name, args])
    return this
  }
}

/** print and printEgo as a chain: game.print(255).at(10, 20).color(15).text('...').done() */
class PrintOps {
  constructor (rt, act) {
    this.rt = rt
    this.act = act
    this.ops = []
  }

  * done () {
    var rt = this.rt
    var vm = rt.vm
    yield * rt.nested(() => {
      vm.setSpeechContext()
      vm.actorToPrintStrFor = this.act
      var slotNo = this.act === 252 ? 3 : this.act === 253 ? 2 : this.act === 254 ? 1 : 0
      var st = vm.string[slotNo]
      Object.assign(st, st.default)
      for (var [name, args] of this.ops) {
        switch (name) {
          case 'at':
            st.xpos = args[0]
            st.ypos = args[1]
            st.overhead = false
            break
          case 'color': st.color = args[0]; break
          case 'clipped': st.right = args[0]; break
          case 'erase': break
          case 'center':
            st.center = true
            st.overhead = false
            break
          case 'left':
            st.center = false
            st.overhead = false
            break
          case 'overhead': st.overhead = true; break
          case 'voice': break
          case 'text':
            vm.printString(slotNo, bytes(args[0], true))
            return
        }
      }
      Object.assign(st.default, { xpos: st.xpos, ypos: st.ypos, right: st.right, height: st.height, color: st.color, center: st.center, charset: st.charset, overhead: st.overhead })
    })
  }
}

for (const name of ['at', 'color', 'clipped', 'erase', 'center', 'left', 'overhead', 'voice', 'text']) {
  PrintOps.prototype[name] = function (...args) {
    this.ops.push([name, args])
    return this
  }
}

export { Runtime, STOP, SKIP, bytes }
