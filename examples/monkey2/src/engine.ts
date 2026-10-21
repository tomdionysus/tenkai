/**
 * A SCUMM v5 virtual machine for Monkey Island 2, modelled on ScummVM's: script slots run cooperatively,
 * rooms hold objects and walk boxes, actors walk and talk, verbs make up the interface, and the screen is
 * three virtual screens (text line, room view, verb area) of one 320 by 200 indexed frame.
 *
 * The engine knows nothing of the browser. Its host calls `tick()` once a jiffy (a sixtieth of a second),
 * feeds it the mouse and keys, and shows `frame` (a Tenkai IndexedSurface) through `palette` (a Tenkai
 * Palette).
 */
import Palette from '../../../lib/Palette.ts'
import IndexedSurface from '../../../lib/IndexedSurface.ts'
import { OriginalData } from './data.ts'
import { Boxes, INVALID_BOX } from './boxes.ts'
import { Costume, costumeModel } from './costume.ts'
import { Charset, charsetModel } from './charset.ts'
import { Actor } from './actor.ts'
import * as opcodes from './opcodes.ts'
import { STOP, SKIP } from './signals.ts'
import type { OpcodeHelpers, Opcode } from './opcodes.ts'
import type { Runtime } from './runtime.ts'
import type { DrawnRect } from './costume.ts'
import type { PaletteCycle } from '../../../lib/Palette.ts'
import type { Cycle, GameData, Image, ObjectModel, Point, RoomModel, Scripts } from './types.ts'

const SCREEN_W = 320
const SCREEN_H = 200
const NUM_SLOTS = 80
const NUM_LOCALS = 25
const NUM_ACTORS = 13
const NUM_VERBS = 100
const NUM_STRINGS = 50
const NUM_GLOBAL_SCRIPTS = 200
const OWNER_ROOM = 0x0F

const SS = { dead: 0, paused: 1, running: 2 }
const WIO = { notFound: -1, inventory: 0, room: 1, global: 2, local: 3, flobject: 4 }

// Variable numbers (SCUMM v5)
const VAR = {
  KEYPRESS: 0, EGO: 1, CAMERA_POS_X: 2, HAVE_MSG: 3, ROOM: 4, OVERRIDE: 5, MACHINE_SPEED: 6, ME: 7,
  NUM_ACTOR: 8, CURRENT_LIGHTS: 9, CURRENTDRIVE: 10, TMR_1: 11, TMR_2: 12, TMR_3: 13, MUSIC_TIMER: 14,
  ACTOR_RANGE_MIN: 15, ACTOR_RANGE_MAX: 16, CAMERA_MIN_X: 17, CAMERA_MAX_X: 18, TIMER_NEXT: 19,
  VIRT_MOUSE_X: 20, VIRT_MOUSE_Y: 21, ROOM_RESOURCE: 22, LAST_SOUND: 23, CUTSCENEEXIT_KEY: 24,
  TALK_ACTOR: 25, CAMERA_FAST_X: 26, SCROLL_SCRIPT: 27, ENTRY_SCRIPT: 28, ENTRY_SCRIPT2: 29,
  EXIT_SCRIPT: 30, EXIT_SCRIPT2: 31, VERB_SCRIPT: 32, SENTENCE_SCRIPT: 33, INVENTORY_SCRIPT: 34,
  CUTSCENE_START_SCRIPT: 35, CUTSCENE_END_SCRIPT: 36, CHARINC: 37, WALKTO_OBJ: 38, DEBUGMODE: 39,
  HEAPSPACE: 40, RESTART_KEY: 42, PAUSE_KEY: 43, MOUSE_X: 44, MOUSE_Y: 45, TIMER: 46, TIMER_TOTAL: 47,
  SOUNDCARD: 48, VIDEOMODE: 49, MAINMENU_KEY: 50, FIXEDDISK: 51, CURSORSTATE: 52, USERPUT: 53,
  V5_TALK_STRING_Y: 54, SOUNDRESULT: 56, TALKSTOP_KEY: 57, FADE_DELAY: 59, NOSUBTITLES: 60,
  INPUTMODE: 67, MEMORY_PERFORMANCE: 68, VIDEO_PERFORMANCE: 69, ROOM_FLAG: 70, GAME_LOADED: 71, NEW_ROOM: 72
}

/** The sound system the engine drives; Sound (sound.ts) is the full one, and the engine has a silent default. */
export interface EngineSound {
  start (id: number): void
  stop (id: number): void
  stopAll (): void
  isRunning (id: number): number
  attach? (data: GameData): void
  advance? (jiffies: number): void
  musicTimer? (): number
  kludge? (items: number[], vm: Engine): void
  stopTalk? (): void
  talkRunning? (): boolean
  setSpeechContext? (script: number, offset: number): void
  say? (buffer: Uint8Array, pos: number, room: number, actor: number, numWaits: number): boolean
}

/** Where the game keeps its settings file between sessions. */
export interface EngineStorage {
  /** A saved string's bytes, or null */
  get (key: string): number[] | null
  set (key: string, value: number[]): void
}

/** The options of an {@link Engine}. */
export interface EngineOptions {
  /** The sound system (optional, default silent) */
  sound?: EngineSound
  /** Where the engine's messages go (optional, default nowhere) */
  log?: (message: string) => void
  /** Storage for the settings file (optional) */
  storage?: EngineStorage | null
  /** The random generator's seed (optional, default 1) */
  seed?: number
}

/** A script slot: the script running in it, where its code is, its state, and its locals. */
export interface Slot {
  number: number
  offs: number
  status: number
  where: number
  freezeResistant: boolean
  recursive: boolean
  freezeCount: number
  delay: number
  cycle: number
  didexec: boolean
  cutsceneOverride: number
  locals: Int32Array
  /** The generated script's key, if it has one */
  key?: string | null
  /** The generated script running in the slot */
  gen?: Generator<undefined, void, undefined> | null
  /** A skipped cutscene to throw into the generated script when it next runs */
  pendingSkip?: boolean
}

/** A script that ran another, to return to: its number, where its code is, and its slot. */
interface Nest {
  number: number
  where: number
  slot: number
}

/** A sentence queued for the sentence script: a verb and one or two objects. */
export interface Sentence {
  verb: number
  objectA: number
  objectB: number
  preposition: boolean
  freezeCount: number
}

/** A rectangle by its edges. */
export interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

/** A verb slot: the verb, where and how it is drawn, and its name or image. */
export interface Verb {
  verbid: number
  curRect: Edges
  oldRect: Edges
  color: number
  hicolor: number
  dimcolor: number
  bkcolor: number
  type: number
  charsetNr: number
  curmode: number
  saveid: number
  key: number
  center: boolean
  imgindex: number
  name: Uint8Array | null
  image: Image | null
}

/** An object loaded into the room: its model and the position and state scripts change. */
export interface LocalObject {
  obj_nr: number
  def: ObjectModel
  /** Whether it was loaded from another room ("floating") */
  fl: boolean
  x_pos: number
  y_pos: number
  width: number
  height: number
  parent: number
  parentstate: number
  walk_x: number
  walk_y: number
  actordir: number
  state: number
}

/** The three virtual screens: the text line, the room view and the verb area. */
export type ScreenName = 'text' | 'main' | 'verb'

/** A virtual screen's rows. */
export interface VirtScreen {
  top: number
  height: number
}

/** How a text slot prints: where, how wide, in what colour and charset, centred or over an actor. */
export interface TextStyle {
  xpos: number
  ypos: number
  right: number
  height: number
  color: number
  center: boolean
  charset: number
  overhead: boolean
  noTalkAnim?: boolean
}

/** A text slot: its style now, and the default it is reset to before each print. */
export interface StringSlot extends TextStyle {
  default: TextStyle
}

/** Where text is being drawn, in which charset and colour, and the rectangle drawn so far. */
export interface CharsetState {
  curId: number
  color: number
  left: number
  top: number
  right: number
  startLeft: number
  center: boolean
  firstChar: boolean
  disableOffsX: boolean
  hasMask: boolean
  str: Edges
  textScreen: ScreenName
  font: Charset | null
}

/** The camera: where it is, where it is going, where it was last frame, and how it moves. */
export interface Camera {
  cur: Point
  dest: Point
  last: Point
  /** 1 still, 2 following an actor, 3 panning */
  mode: number
  follows: number
  movingToActor: boolean
  leftTrigger: number
  rightTrigger: number
}

/** The cutscene stack: each level's argument, the script with an override and where the override resumes. */
export interface Cutscene {
  sp: number
  data: number[]
  script: number[]
  ptr: number[]
  index: number
}

/** A palette fade in progress: towards a target, from the colours in between (in 1/256ths). */
export interface PalManip {
  start: number
  end: number
  counter: number
  target: Uint8Array
  between: Float64Array
}

/** The cursor to draw: its 16 rows of bits, hotspot and colour. */
export interface CursorImage {
  bits: number[]
  hotspot: number[]
  color: number
}

const CLICK = { verb: 1, scene: 2, inventory: 3, key: 4 }
const MBS_LEFT = 0x8000
const MBS_RIGHT = 0x4000
const MBS_MAX_KEY = 0x0200

const EGA_PALETTE = [
  0x00, 0x00, 0x00, 0x00, 0x00, 0xAA, 0x00, 0xAA, 0x00, 0x00, 0xAA, 0xAA,
  0xAA, 0x00, 0x00, 0xAA, 0x00, 0xAA, 0xAA, 0x55, 0x00, 0xAA, 0xAA, 0xAA,
  0x55, 0x55, 0x55, 0x55, 0x55, 0xFF, 0x55, 0xFF, 0x55, 0x55, 0xFF, 0xFF,
  0xFF, 0x55, 0x55, 0xFF, 0x55, 0xFF, 0xFF, 0xFF, 0x55, 0xFF, 0xFF, 0xFF
]

const CURSOR_IMAGES = [
  [0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0000, 0x7e3f, 0x0000, 0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0080, 0x0000],
  [0x0000, 0x7ffe, 0x6006, 0x300c, 0x1818, 0x0c30, 0x0660, 0x03c0, 0x0660, 0x0c30, 0x1998, 0x33cc, 0x67e6, 0x7ffe, 0x0000, 0x0000],
  [0x0000, 0x4000, 0x6000, 0x7000, 0x7800, 0x7c00, 0x7e00, 0x7f00, 0x7f80, 0x78c0, 0x7c00, 0x4600, 0x0600, 0x0300, 0x0300, 0x0180],
  [0x1e00, 0x1200, 0x1200, 0x1200, 0x1200, 0x13ff, 0x1249, 0x1249, 0xf249, 0x9001, 0x9001, 0x9001, 0x8001, 0x8001, 0x8001, 0xffff]
]
const CURSOR_HOTSPOTS = [[8, 7], [8, 7], [1, 1], [5, 0]]
const CURSOR_COLORS = [15, 15, 7, 8]

interface Engine extends OpcodeHelpers {}

class Engine {
  declare data: GameData
  declare sound: EngineSound
  declare log: (message: string) => void
  declare storage: EngineStorage | null
  declare VAR: typeof VAR
  declare vars: Int32Array
  declare bitVars: Uint8Array
  declare numGlobalObjects: number
  declare objectOwner: Uint8Array
  declare objectState: Uint8Array
  declare classData: Uint32Array
  declare slots: Slot[]
  declare nest: Nest[]
  /** The slot running, or 0xFF */
  declare cur: number
  /** The bytecode of the script running */
  declare code: Uint8Array | null | undefined
  declare pc: number
  declare stack: number[]
  declare cutscene: Cutscene
  declare sentences: Sentence[]
  declare strings: Array<Uint8Array | null>
  declare verbs: Verb[]
  declare inventory: number[]
  declare inventoryDefs: Array<ObjectModel | null>
  declare newNames: Map<number, Uint8Array>
  declare actorNames: Uint8Array[]
  declare costumes: Record<number, Costume>
  declare charsets: Record<number, Charset>
  declare charsetData: number[][]
  declare actors: Actor[]
  declare currentRoom: number
  declare roomResource: number
  declare room: RoomModel | null
  declare objs: Array<LocalObject | null>
  declare boxes: Boxes | null
  declare numZBuffer: number
  declare roomWidth: number
  declare roomHeight: number
  declare roomLayer: IndexedSurface | null
  declare roomMasks: Uint8Array[]
  declare roomDirty: boolean
  declare roomBackground: Image
  /** Objects drawn since the room was, by local object index, in order */
  declare drawQueue: number[]
  declare imageCache: Map<unknown, unknown>
  declare egoPositioned: boolean
  declare frame: IndexedSurface
  declare screenBuf: IndexedSurface
  declare mainOverlay: IndexedSurface
  declare textOverlay: IndexedSurface
  declare screens: Record<ScreenName, VirtScreen>
  declare camera: Camera
  declare screenStartStrip: number
  declare xstart: number
  declare fullRedraw: boolean
  declare shakeOn: boolean
  declare palette: Palette
  declare shadowPalette: Uint8Array
  declare palManip: PalManip | null
  declare switchRoomEffect: number
  declare switchRoomEffect2: number
  declare newEffect: number
  declare doEffect: boolean
  declare screenEffectFlag?: boolean
  declare blackScreen?: boolean
  declare charset: CharsetState
  declare charsetColorMap: number[]
  declare string: StringSlot[]
  declare haveMsg: number
  declare talkDelay: number
  declare keepText: boolean
  declare nextLeft: number
  declare nextTop: number
  declare charsetBuffer: Uint8Array
  declare charsetBufPos: number
  declare charsetColor: number
  declare lastCharsetCode: number
  declare actorToPrintStrFor: number
  declare useTalkAnims: boolean
  declare mouse: Point
  declare virtualMouse: Point
  declare leftClicked: boolean
  declare rightClicked: boolean
  declare keyPressed: number
  declare mouseAndKeyboardStat: number
  declare cursor: { state: number, animate: number, animateIndex: number, color: number }
  declare currentCursor: number
  declare userPut: number
  declare verbMouseOver: number
  declare jiffies: number
  declare totalJiffies: number
  declare random: () => number
  /** The handlers by opcode */
  declare ops: Array<Opcode | null>
  /** The opcode being run, and its sub-opcodes as they are read */
  declare opcode: number
  /** The variable an instruction's result goes to */
  declare resultVar: number
  /** The generated scripts, when they run in place of the bytecode */
  declare compiled?: Scripts
  /** What the generated scripts call */
  declare runtime?: Runtime

  /**
   * @param data Where the game's data comes from (see data.ts)
   * @param options The sound system, log, storage and random seed
   */
  constructor (data: GameData, options: EngineOptions = {}) {
    this.data = data
    this.sound = options.sound || { start () {}, stop () {}, stopAll () {}, isRunning () { return 0 } }
    this.log = options.log || (() => {})
    this.storage = options.storage || null
    if (this.sound.attach) this.sound.attach(this.data)
    this.VAR = VAR
    var maxs = this.data.maxs
    this.vars = new Int32Array(maxs.variables)
    this.bitVars = new Uint8Array(maxs.bitVariables >> 3)
    var objs = this.data.objects
    this.numGlobalObjects = objs.count
    this.objectOwner = Uint8Array.from(objs.owner)
    this.objectState = Uint8Array.from(objs.state)
    this.classData = Uint32Array.from(objs.classes)

    this.slots = []
    for (var i = 0; i < NUM_SLOTS; i++) this.slots.push(newSlot())
    this.nest = []
    this.cur = 0xFF
    this.code = null
    this.pc = 0
    this.stack = []
    this.cutscene = { sp: 0, data: [0, 0, 0, 0, 0], script: [0, 0, 0, 0, 0], ptr: [0, 0, 0, 0, 0], index: 0xFF }
    this.sentences = []

    this.strings = new Array(NUM_STRINGS).fill(null)
    this.verbs = []
    for (i = 0; i < NUM_VERBS; i++) this.verbs.push(newVerb())
    this.inventory = new Array(maxs.inventory).fill(0)
    // The object models of what is in the inventory, which carry their verbs and names with them
    this.inventoryDefs = new Array(maxs.inventory).fill(null)
    this.newNames = new Map()
    this.actorNames = []
    this.costumes = {}
    this.charsets = {}
    this.charsetData = []
    for (i = 0; i < maxs.charsets; i++) this.charsetData.push(new Array(16).fill(0))

    this.actors = []
    for (i = 0; i < NUM_ACTORS; i++) this.actors.push(new Actor(this, i))

    // Room state
    this.currentRoom = 0
    this.roomResource = 0
    this.room = null
    this.objs = []
    this.boxes = null
    this.numZBuffer = 1
    this.roomWidth = SCREEN_W
    this.roomHeight = SCREEN_H
    this.roomLayer = null
    this.roomMasks = []
    this.roomDirty = true
    this.drawQueue = []
    this.imageCache = new Map()
    this.egoPositioned = false

    // Screen
    // The frame shown, built each jiffy from the text and verb screens, the room view, and two overlays
    // (drawings and text over the room) where -1 is transparent
    this.frame = new IndexedSurface({ width: SCREEN_W, height: SCREEN_H })
    this.screenBuf = new IndexedSurface({ width: SCREEN_W, height: SCREEN_H })
    this.mainOverlay = new IndexedSurface({ width: SCREEN_W, height: SCREEN_H, transparent: true })
    this.textOverlay = new IndexedSurface({ width: SCREEN_W, height: SCREEN_H, transparent: true })
    this.initScreens(16, 144)
    this.camera = { cur: { x: 160, y: 100 }, dest: { x: 160, y: 100 }, last: { x: 160, y: 100 }, mode: 1, follows: 0, movingToActor: false, leftTrigger: 10, rightTrigger: 30 }
    this.screenStartStrip = 0
    this.xstart = 0
    this.fullRedraw = true
    this.shakeOn = false

    // Palette
    this.palette = new Palette({ colors: EGA_PALETTE })
    this.shadowPalette = new Uint8Array(256)
    for (i = 0; i < 256; i++) this.shadowPalette[i] = i
    this.palManip = null
    this.switchRoomEffect = 0
    this.switchRoomEffect2 = 0
    this.newEffect = 129
    this.doEffect = false

    // Text
    this.charset = { curId: 0, color: 0, left: 0, top: 0, right: SCREEN_W - 1, startLeft: 0, center: false, firstChar: true, disableOffsX: false, hasMask: false, str: { left: -1, top: 0, right: 0, bottom: 0 }, textScreen: 'main', font: null }
    this.charsetColorMap = new Array(16).fill(0)
    this.string = []
    for (i = 0; i < 6; i++) {
      var s: TextStyle = { xpos: 2, ypos: 5, right: SCREEN_W - 1, height: 0, color: 0xF, center: false, charset: 0, overhead: false }
      this.string.push(Object.assign(s, { default: Object.assign({}, s) }))
    }
    this.haveMsg = 0
    this.talkDelay = 0
    this.keepText = false
    this.nextLeft = 0
    this.nextTop = 0
    this.charsetBuffer = new Uint8Array(512)
    this.charsetBufPos = 0
    this.charsetColor = 0
    this.actorToPrintStrFor = 0
    this.useTalkAnims = false

    // Input
    this.mouse = { x: 104, y: 56 }
    this.leftClicked = false
    this.rightClicked = false
    this.keyPressed = 0
    this.mouseAndKeyboardStat = 0
    this.cursor = { state: 0, animate: 1, animateIndex: 0, color: 15 }
    this.currentCursor = 0
    this.userPut = 0
    this.verbMouseOver = 0

    this.jiffies = 0
    // Jiffies since boot: the clock input recordings are timed by
    this.totalJiffies = 0
    // The game's random numbers come from a seeded generator, so a recorded game replays exactly
    this.random = seededRandom(options.seed == null ? 1 : options.seed)

    opcodes.install(this)
    this.resetVars()
    this.loadCharset(1)
  }

  resetVars (): void {
    var v = this.vars
    v[VAR.SOUNDCARD] = 3
    v[VAR.VIDEOMODE] = 19
    v[VAR.HEAPSPACE] = 1400
    v[VAR.FIXEDDISK] = 1
    v[VAR.INPUTMODE] = 3
    v[VAR.FADE_DELAY] = 3
    v[VAR.CHARINC] = 4
    v[VAR.V5_TALK_STRING_Y] = -0x50
    v[VAR.CURRENT_LIGHTS] = 11
    v[VAR.TALK_ACTOR] = 0
    v[VAR.TIMER_NEXT] = 4
  }

  /** Start the game: run the boot script. */
  boot (bootParam = 0): void {
    var args = new Array(NUM_LOCALS).fill(0)
    args[0] = bootParam
    this.runScript(1, false, false, args)
  }

  // ---- Variables ----

  readVar (v: number): number {
    if (v & 0x2000) {
      var a = this.fetchWord()
      if (a & 0x2000) v += this.readVar(a & ~0x2000)
      else v += a & 0xFFF
      v &= ~0x2000
    }
    if (!(v & 0xF000)) {
      // Without copy protection, Monkey Island 2 reads the answer from a different variable
      if (v === 490) v = 518
      return this.vars[v]
    }
    if (v & 0x8000) {
      v &= 0x7FFF
      return (this.bitVars[v >> 3] & (1 << (v & 7))) ? 1 : 0
    }
    if (v & 0x4000) {
      return this.slots[this.cur].locals[v & 0xFFF]
    }
    throw new Error('Illegal variable ' + v)
  }

  writeVar (v: number, value: number): void {
    if (!(v & 0xF000)) {
      this.vars[v] = value
      return
    }
    if (v & 0x8000) {
      v &= 0x7FFF
      if (value) this.bitVars[v >> 3] |= 1 << (v & 7)
      else this.bitVars[v >> 3] &= ~(1 << (v & 7))
      return
    }
    if (v & 0x4000) {
      this.slots[this.cur].locals[v & 0xFFF] = value
      return
    }
    throw new Error('Illegal variable ' + v)
  }

  // ---- Script fetching ----

  fetchByte (): number { return this.code![this.pc++] }
  fetchWord (): number { var v = this.code![this.pc] | (this.code![this.pc + 1] << 8); this.pc += 2; return v }
  fetchWordSigned (): number { var v = this.fetchWord(); return v >= 0x8000 ? v - 0x10000 : v }

  /** The length of a script string, which may contain 0xFF escapes with two-byte arguments. */
  resStrLen (bytes: Uint8Array, at: number): number {
    var num = 0
    var c: number
    while ((c = bytes[at++]) !== 0 && c !== undefined) {
      num++
      if (c === 0xFF) {
        c = bytes[at++]
        num++
        if (c !== 1 && c !== 2 && c !== 3 && c !== 8) {
          at += 2
          num += 2
        }
      }
    }
    return num
  }

  /** A string at the script pointer (or in `source`), copied with its terminator. */
  loadString (source?: Uint8Array | null): Uint8Array {
    if (source) return source.slice(0, this.resStrLen(source, 0) + 1)
    var len = this.resStrLen(this.code!, this.pc) + 1
    var s = this.code!.slice(this.pc, this.pc + len)
    this.pc += len
    return s
  }

  // ---- Script slots ----

  slotCode (s: Slot): Uint8Array | null | undefined {
    switch (s.where) {
      case WIO.global: return this.data.script(s.number)
      case WIO.local:
      case WIO.room: return this.room ? this.room.bytes : null
      case WIO.inventory: {
        var i = this.inventory.indexOf(s.number)
        var def = i >= 0 ? this.inventoryDefs[i] : null
        return def ? def.code : null
      }
      case WIO.flobject: {
        var idx = this.getObjectIndex(s.number)
        return idx >= 0 ? this.objs[idx]!.def.code : null
      }
    }
    return null
  }

  getScriptSlot (): number {
    for (var i = 1; i < NUM_SLOTS; i++) if (this.slots[i].status === SS.dead) return i
    throw new Error('Too many scripts running')
  }

  runScript (script: number, freezeResistant: boolean, recursive: boolean, args: ArrayLike<number> | null): void {
    if (!script) return
    if (!recursive) this.stopScript(script)
    var where: number, offs: number
    if (script < NUM_GLOBAL_SCRIPTS) {
      if (!this.data.script(script) && !(this.compiled && this.compiled['global' + script])) {
        this.log('missing global script ' + script)
        return
      }
      where = WIO.global
      offs = 0
      var key: string = 'global' + script
    } else {
      key = 'room' + this.roomResource + '.local' + script
      offs = this.room!.localScriptOffsets ? this.room!.localScriptOffsets[script] : 0
      if (!this.room || !this.room.localScripts.includes(script)) {
        this.log('local script ' + script + ' is not in room ' + this.roomResource)
        return
      }
      where = WIO.local
    }
    var slot = this.getScriptSlot()
    this.initSlot(slot, script, where, offs, freezeResistant, recursive, args)
    this.slots[slot].key = key
    this.runScriptNested(slot)
  }

  runObjectScript (object: number, entry: number, freezeResistant: boolean, recursive: boolean, args: ArrayLike<number> | null): void {
    if (!object) return
    if (!recursive) this.stopObjectScript(object)
    var where = this.whereIsObject(object)
    if (where === WIO.notFound) {
      this.log('code for object ' + object + ' not in room ' + this.roomResource)
      return
    }
    var slot = this.getScriptSlot()
    var offs = this.getVerbEntrypoint(object, entry)
    if (!offs) return
    var key = 'object' + object + '.at' + offs
    if (where === WIO.room) offs += this.objs[this.getObjectIndex(object)]!.def.codeOffset || 0
    this.initSlot(slot, object, where, offs, freezeResistant, recursive, args)
    this.slots[slot].key = key
    this.runScriptNested(slot)
  }

  initSlot (slot: number, number: number, where: number, offs: number, freezeResistant: boolean, recursive: boolean, args: ArrayLike<number> | null): void {
    var s = this.slots[slot]
    s.number = number
    s.offs = offs
    s.status = SS.running
    s.where = where
    s.freezeResistant = !!freezeResistant
    s.recursive = !!recursive
    s.freezeCount = 0
    s.delay = 0
    s.cycle = 1
    s.cutsceneOverride = 0
    s.key = null
    s.gen = null
    s.pendingSkip = false
    s.locals.fill(0)
    if (args) for (var i = 0; i < NUM_LOCALS && i < args.length; i++) s.locals[i] = args[i] | 0
  }

  updateScriptPtr (): void {
    if (this.cur !== 0xFF) this.slots[this.cur].offs = this.pc
  }

  runScriptNested (slot: number): void {
    this.updateScriptPtr()
    if (this.nest.length >= 15) throw new Error('Too many nested scripts')
    var nest: Nest = this.cur === 0xFF ? { number: 0, where: 0xFF, slot: 0xFF } : { number: this.slots[this.cur].number, where: this.slots[this.cur].where, slot: this.cur }
    this.nest.push(nest)
    this.cur = slot
    if (this.isGenerated(this.slots[slot])) {
      this.stepGenerated(slot)
    } else {
      this.resumeSlot()
      this.executeScript()
    }
    this.nest.pop()
    if (nest.number) {
      var s = this.slots[nest.slot]
      if (s.number === nest.number && s.where === nest.where && s.status !== SS.dead && s.freezeCount === 0) {
        this.cur = nest.slot
        // An interpreted caller picks up its bytecode again; a generated one carries on in its own generator
        if (!this.isGenerated(s)) this.resumeSlot()
        return
      }
    }
    this.cur = 0xFF
  }

  resumeSlot (): void {
    var s = this.slots[this.cur]
    this.code = this.slotCode(s)
    this.pc = s.offs
    if (!this.code) {
      this.log('no code for script ' + s.number)
      s.status = SS.dead
      this.cur = 0xFF
    }
  }

  executeScript (): void {
    var guard = 0
    while (this.cur !== 0xFF) {
      var op = this.fetchByte()
      this.slots[this.cur].didexec = true
      this.opcode = op
      var fn = this.ops[op]
      if (!fn) throw new Error('Invalid opcode 0x' + op.toString(16) + ' in script ' + this.slots[this.cur].number + ' at ' + (this.pc - 1))
      fn.call(this)
      if (++guard > 1000000) throw new Error('Script ' + this.slots[this.cur].number + ' ran away')
    }
  }

  // ---- Generated scripts ----

  /** Whether a slot runs generated JavaScript rather than bytecode. */
  isGenerated (s: Slot): boolean {
    return !!(this.compiled && s.key && this.compiled[s.key])
  }

  /**
   * Run a generated script until it yields, ends or is stopped. A yield is SCUMM's breakHere; reaching the
   * end is stopObjectCode.
   */
  stepGenerated (slot: number): void {
    var s = this.slots[slot]
    if (!s.gen) s.gen = this.compiled![s.key!](this.runtime!, s.locals)
    var gen = s.gen
    this.cur = slot
    // As the interpreter does for every instruction: a script that has run this frame is not run again
    s.didexec = true
    try {
      var r
      if (s.pendingSkip) {
        s.pendingSkip = false
        r = gen.throw(SKIP)
      } else {
        r = gen.next()
      }
      if (r.done && s.gen === gen) {
        s.gen = null
        if (this.cur === slot || this.cur === 0xFF) this.cur = slot
        this.stopObjectCode()
      }
    } catch (e) {
      if (e !== STOP) throw e
      if (s.gen === gen) s.gen = null
    }
    this.cur = 0xFF
  }

  breakHere (): void {
    this.updateScriptPtr()
    this.cur = 0xFF
  }

  stopScript (script: number): void {
    if (!script) return
    for (var i = 0; i < NUM_SLOTS; i++) {
      var s = this.slots[i]
      if (script === s.number && s.status !== SS.dead && (s.where === WIO.global || s.where === WIO.local)) {
        s.number = 0
        s.status = SS.dead
        s.cutsceneOverride = 0
        if (this.cur === i) this.cur = 0xFF
      }
    }
    for (var n of this.nest) {
      if (n.number === script && (n.where === WIO.global || n.where === WIO.local)) {
        n.number = 0
        n.slot = 0xFF
        n.where = 0xFF
      }
    }
  }

  stopObjectScript (script: number): void {
    if (!script) return
    for (var i = 0; i < NUM_SLOTS; i++) {
      var s = this.slots[i]
      if (script === s.number && s.status !== SS.dead && (s.where === WIO.room || s.where === WIO.inventory || s.where === WIO.flobject)) {
        s.number = 0
        s.status = SS.dead
        s.cutsceneOverride = 0
        if (this.cur === i) this.cur = 0xFF
      }
    }
    for (var n of this.nest) {
      if (n.number === script && (n.where === WIO.room || n.where === WIO.inventory || n.where === WIO.flobject)) {
        n.number = 0
        n.slot = 0xFF
        n.where = 0xFF
      }
    }
  }

  stopObjectCode (): void {
    var s = this.slots[this.cur]
    if (s.where !== WIO.global && s.where !== WIO.local) {
      this.stopObjectScript(s.number)
    } else {
      s.number = 0
      s.status = SS.dead
    }
    this.cur = 0xFF
  }

  isScriptRunning (script: number): boolean {
    return this.slots.some((s) => s.number === script && (s.where === WIO.global || s.where === WIO.local) && s.status !== SS.dead)
  }

  isScriptInUse (script: number): boolean {
    return this.slots.some((s) => s.number === script)
  }

  freezeScripts (flag: number): void {
    for (var i = 0; i < NUM_SLOTS; i++) {
      var s = this.slots[i]
      if (this.cur !== i && s.status !== SS.dead && (!s.freezeResistant || flag >= 0x80)) {
        s.status |= 0x80
        s.freezeCount++
      }
    }
    for (var st of this.sentences) st.freezeCount++
    if (this.cutscene.index !== 0xFF) {
      var c = this.slots[this.cutscene.index]
      c.status &= 0x7F
      c.freezeCount = 0
    }
  }

  unfreezeScripts (): void {
    for (var s of this.slots) {
      if (s.status & 0x80) {
        if (!--s.freezeCount) s.status &= 0x7F
      }
    }
    for (var st of this.sentences) if (st.freezeCount > 0) st.freezeCount--
  }

  runAllScripts (): void {
    for (var s of this.slots) s.didexec = false
    this.cur = 0xFF
    for (var i = 0; i < NUM_SLOTS; i++) {
      s = this.slots[i]
      if (s.cycle === 1 && s.status === SS.running && !s.didexec) {
        this.cur = i
        if (this.isGenerated(s)) {
          s.didexec = true
          this.stepGenerated(i)
        } else {
          this.resumeSlot()
          this.executeScript()
        }
      }
    }
  }

  decreaseScriptDelay (amount: number): void {
    for (var s of this.slots) {
      if (s.status === SS.paused) {
        s.delay -= amount
        if (s.delay < 0) {
          s.status = SS.running
          s.delay = 0
        }
      }
    }
  }

  runRoomScript (exit: boolean): void {
    var slot = this.getScriptSlot()
    var s = this.slots[slot]
    var offs = (exit ? this.room!.exitScript : this.room!.entryScript) || 0
    this.initSlot(slot, exit ? 10002 : 10001, WIO.room, offs, false, false, null)
    s.where = WIO.room
    s.key = 'room' + this.roomResource + (exit ? '.exit' : '.entry')
    this.runScriptNested(slot)
  }

  runExitScript (): void {
    if (this.vars[VAR.EXIT_SCRIPT]) this.runScript(this.vars[VAR.EXIT_SCRIPT], false, false, null)
    if (this.room && this.room.hasExit) this.runRoomScript(true)
    if (this.vars[VAR.EXIT_SCRIPT2]) this.runScript(this.vars[VAR.EXIT_SCRIPT2], false, false, null)
  }

  runEntryScript (): void {
    if (this.vars[VAR.ENTRY_SCRIPT]) this.runScript(this.vars[VAR.ENTRY_SCRIPT], false, false, null)
    if (this.room && this.room.hasEntry) this.runRoomScript(false)
    if (this.vars[VAR.ENTRY_SCRIPT2]) this.runScript(this.vars[VAR.ENTRY_SCRIPT2], false, false, null)
  }

  runInventoryScript (i: number): void {
    if (this.vars[VAR.INVENTORY_SCRIPT]) {
      var args = new Array(NUM_LOCALS).fill(0)
      args[0] = i
      this.runScript(this.vars[VAR.INVENTORY_SCRIPT], false, false, args)
    }
  }

  runInputScript (area: number, val: number, mode: number): void {
    var script = this.vars[VAR.VERB_SCRIPT]
    var args = new Array(NUM_LOCALS).fill(0)
    args[0] = area
    args[1] = val
    args[2] = mode
    if (script) this.runScript(script, false, false, args)
  }

  killScriptsAndResources (): void {
    for (var s of this.slots) {
      if (s.where === WIO.room || s.where === WIO.flobject || s.where === WIO.local) {
        s.cutsceneOverride = 0
        s.status = SS.dead
      }
    }
    for (var [obj] of this.newNames) {
      var owner = this.getOwner(obj)
      if (owner === 0 || owner === OWNER_ROOM) this.newNames.delete(obj)
    }
  }

  // ---- Cutscenes ----

  beginCutscene (args: number[]): void {
    var scr = this.cur
    this.slots[scr].cutsceneOverride++
    var c = this.cutscene
    if (++c.sp >= 5) throw new Error('Cutscene stack overflow')
    c.data[c.sp] = args[0]
    c.script[c.sp] = 0
    c.ptr[c.sp] = 0
    c.index = scr
    if (this.vars[VAR.CUTSCENE_START_SCRIPT]) this.runScript(this.vars[VAR.CUTSCENE_START_SCRIPT], false, false, args)
    c.index = 0xFF
  }

  endCutscene (): void {
    var s = this.slots[this.cur]
    var c = this.cutscene
    if (s.cutsceneOverride > 0) s.cutsceneOverride--
    var args = new Array(NUM_LOCALS).fill(0)
    args[0] = c.data[c.sp]
    this.vars[VAR.OVERRIDE] = 0
    if (c.ptr[c.sp] && s.cutsceneOverride > 0) s.cutsceneOverride--
    c.script[c.sp] = 0
    c.ptr[c.sp] = 0
    if (c.sp === 0) throw new Error('Cutscene stack underflow')
    c.sp--
    if (this.vars[VAR.CUTSCENE_END_SCRIPT]) this.runScript(this.vars[VAR.CUTSCENE_END_SCRIPT], false, false, args)
  }

  abortCutscene (): void {
    var c = this.cutscene
    var offs = c.ptr[c.sp]
    if (offs) {
      var s = this.slots[c.script[c.sp]]
      if (s.gen) s.pendingSkip = true
      s.offs = offs
      s.status = SS.running
      s.freezeCount = 0
      if (s.cutsceneOverride > 0) s.cutsceneOverride--
      this.vars[VAR.OVERRIDE] = 1
      c.ptr[c.sp] = 0
    }
  }

  beginOverride (): void {
    var c = this.cutscene
    c.ptr[c.sp] = this.pc
    c.script[c.sp] = this.cur
    this.fetchByte()
    this.fetchWord()
    this.vars[VAR.OVERRIDE] = 0
  }

  endOverride (): void {
    var c = this.cutscene
    c.ptr[c.sp] = 0
    c.script[c.sp] = 0
    this.vars[VAR.OVERRIDE] = 0
  }

  // ---- Sentences ----

  doSentence (verb: number, objectA: number, objectB: number): void {
    if (this.sentences.length >= 6) return
    this.sentences.push({ verb, objectA, objectB, preposition: objectB !== 0, freezeCount: 0 })
  }

  checkAndRunSentenceScript (): void {
    var script = this.vars[VAR.SENTENCE_SCRIPT]
    if (this.isScriptInUse(script)) {
      for (var s of this.slots) if (s.number === script && s.status !== SS.dead && s.freezeCount === 0) return
    }
    if (!this.sentences.length || this.sentences[this.sentences.length - 1].freezeCount) return
    var st = this.sentences.pop()!
    if (st.preposition && st.objectB === st.objectA) return
    var args = new Array(NUM_LOCALS).fill(0)
    args[0] = st.verb
    args[1] = st.objectA
    args[2] = st.objectB
    this.cur = 0xFF
    if (script) this.runScript(script, false, false, args)
  }

  // ---- Objects ----

  getOwner (obj: number): number { return this.objectOwner[obj] }
  putOwner (obj: number, owner: number): void { this.objectOwner[obj] = owner }
  getState (obj: number): number { return this.objectState[obj] }

  putState (obj: number, state: number): void {
    if (this.objectState[obj] !== state) this.objectState[obj] = state
  }

  getClass (obj: number, cls: number): boolean {
    cls &= 0x7F
    return (this.classData[obj] & (1 << (cls - 1))) !== 0
  }

  putClass (obj: number, cls: number, set: boolean): void {
    cls &= 0x7F
    if (set) this.classData[obj] |= 1 << (cls - 1)
    else this.classData[obj] &= ~(1 << (cls - 1))
  }

  getObjectIndex (object: number): number {
    if (object < 1) return -1
    for (var i = this.objs.length - 1; i > 0; i--) if (this.objs[i]?.obj_nr === object) return i
    return -1
  }

  whereIsObject (object: number): number {
    if (object >= this.numGlobalObjects || object < 1) return WIO.notFound
    if (this.objectOwner[object] !== OWNER_ROOM) {
      return this.inventory.includes(object) ? WIO.inventory : WIO.notFound
    }
    var idx = this.getObjectIndex(object)
    if (idx < 0) return WIO.notFound
    return this.objs[idx]!.fl ? WIO.flobject : WIO.room
  }

  /** An object's model, from the room or the inventory. */
  getObjectDef (obj: number): ObjectModel | null {
    if (this.objectOwner[obj] !== OWNER_ROOM) {
      var i = this.inventory.indexOf(obj)
      return i >= 0 ? this.inventoryDefs[i] : null
    }
    var idx = this.getObjectIndex(obj)
    return idx >= 0 ? this.objs[idx]!.def : null
  }

  /** Where an object's script for a verb starts, or 0 if it has none; 0xFF in the table is "any verb". */
  getVerbEntrypoint (obj: number, entry: number): number {
    if (this.whereIsObject(obj) === WIO.notFound) return 0
    var def = this.getObjectDef(obj)
    if (!def) return 0
    if (def.verbs[entry] !== undefined) return def.verbs[entry]
    return def.verbs[0xFF] || 0
  }

  getObjectXYPos (object: number): { x: number, y: number, dir: number } {
    var idx = this.getObjectIndex(object)
    if (idx < 0) return { x: 0, y: 0, dir: 0 }
    var od = this.objs[idx]!
    return { x: od.walk_x, y: od.walk_y, dir: [270, 90, 180, 0][od.actordir & 3] }
  }

  /** Where an actor or object is: an actor's feet, or an object's walk-to point. Null if not here. */
  getObjectOrActorXY (object: number): Point | null {
    if (object < NUM_ACTORS) {
      var a = this.actors[object]
      return a && a.isInCurrentRoom() ? { x: a.x, y: a.y } : null
    }
    switch (this.whereIsObject(object)) {
      case WIO.notFound: return null
      case WIO.inventory: {
        var owner = this.objectOwner[object]
        if (owner < NUM_ACTORS && this.actors[owner].isInCurrentRoom()) return { x: this.actors[owner].x, y: this.actors[owner].y }
        return null
      }
    }
    var p = this.getObjectXYPos(object)
    return { x: p.x, y: p.y }
  }

  getObjX (obj: number): number {
    if (obj < 1) return 0
    if (obj < NUM_ACTORS) return this.actors[obj].x
    var p = this.getObjectOrActorXY(obj)
    return p ? p.x : -1
  }

  getObjY (obj: number): number {
    if (obj < 1) return 0
    if (obj < NUM_ACTORS) return this.actors[obj].y
    var p = this.getObjectOrActorXY(obj)
    return p ? p.y : -1
  }

  getObjActToObjActDist (a: number, b: number): number {
    var acta = a < NUM_ACTORS ? this.actors[a] : null
    var actb = b < NUM_ACTORS ? this.actors[b] : null
    if (acta && actb && acta.room === actb.room && acta.room && !acta.isInCurrentRoom()) return 0
    var p1 = this.getObjectOrActorXY(a)
    if (!p1) return 0xFF
    var p2 = this.getObjectOrActorXY(b)
    if (!p2) return 0xFF
    if (acta && !actb) {
      var r = acta.adjustXYToBeInBox(p2.x, p2.y)
      p2 = r
    }
    return Math.max(Math.abs(p1.y - p2.y), Math.abs(p1.x - p2.x))
  }

  /** The topmost touchable object at a room position. */
  findObject (x: number, y: number): number {
    for (var i = 1; i < this.objs.length; i++) {
      var od = this.objs[i]
      if (!od || od.obj_nr < 1 || this.getClass(od.obj_nr, 32)) continue
      var b = i
      for (var guard = 0; guard < 50; guard++) {
        var a = this.objs[b]!.parentstate
        b = this.objs[b]!.parent
        if (b === 0) {
          if (od.x_pos <= x && od.width + od.x_pos > x && od.y_pos <= y && od.height + od.y_pos > y) return od.obj_nr
          break
        }
        var parent = this.objs[b]
        if (!parent || (parent.state & 0xF) !== a) break
      }
    }
    return 0
  }

  getObjOrActorName (obj: number): ArrayLike<number> | null {
    if (obj < NUM_ACTORS) return this.actorNames[obj] || null
    if (this.newNames.has(obj)) return this.newNames.get(obj)!
    var def = this.getObjectDef(obj)
    return def && def.name ? def.name : null
  }

  setOwnerOf (obj: number, owner: number): void {
    if (owner === 0) this.clearOwnerOf(obj)
    this.putOwner(obj, owner)
    this.runInventoryScript(0)
  }

  clearOwnerOf (obj: number): void {
    this.stopObjectScript(obj)
    if (this.getOwner(obj) === OWNER_ROOM) {
      for (var i = 0; i < this.objs.length; i++) {
        var od = this.objs[i]
        if (od && od.obj_nr === obj && od.fl) this.objs[i] = null
      }
    } else {
      var idx = this.inventory.indexOf(obj)
      if (idx >= 0) {
        this.inventory.splice(idx, 1)
        this.inventory.push(0)
        this.inventoryDefs.splice(idx, 1)
        this.inventoryDefs.push(null)
      }
    }
  }

  addObjectToInventory (obj: number, room: number): void {
    var def: ObjectModel | null
    var idx = this.getObjectIndex(obj)
    if (this.whereIsObject(obj) === WIO.flobject || (idx >= 0 && room === this.roomResource)) {
      def = this.objs[idx]!.def
    } else {
      var r = this.data.room(room)
      def = (r && r.objects.find((o) => o.id === obj)) || null
    }
    var slot = this.inventory.indexOf(0)
    if (slot < 0) throw new Error('Inventory full')
    this.inventory[slot] = obj
    this.inventoryDefs[slot] = def
  }

  findInventory (owner: number, idx: number): number {
    var count = 1
    for (var obj of this.inventory) {
      if (obj && this.getOwner(obj) === owner && count++ === idx) return obj
    }
    return 0
  }

  getInventoryCount (owner: number): number {
    return this.inventory.filter((obj) => obj && this.getOwner(obj) === owner).length
  }

  /** Load an object from another room into this one ("floating" object). */
  loadFlObject (object: number, room: number): void {
    if (this.getObjectIndex(object) !== -1) return
    var r = this.data.room(room)
    var def = r && r.objects.find((o) => o.id === object)
    if (!def) return
    var slot = this.findLocalObjectSlot()
    this.objs[slot] = this.makeLocalObject(def, true)
  }

  findLocalObjectSlot (): number {
    for (var i = 1; i < 200; i++) if (!this.objs[i]) return i
    throw new Error('Local object table full')
  }

  makeLocalObject (def: ObjectModel, fl: boolean): LocalObject {
    return {
      obj_nr: def.id,
      def,
      fl: !!fl,
      x_pos: def.x,
      y_pos: def.y,
      width: def.width,
      height: def.height,
      parent: def.parent,
      parentstate: def.parentState,
      walk_x: def.walkX,
      walk_y: def.walkY,
      actordir: def.actorDir,
      state: this.objectState[def.id]
    }
  }

  updateObjectStates (): void {
    for (var od of this.objs) if (od && od.obj_nr > 0) od.state = this.getState(od.obj_nr)
  }

  /**
   * Drawings on the screen itself (boxes, printed text) are lost where SCUMM redraws the room, as it does in
   * whole strips under a changed object: clear them there, so the object shows over them.
   */
  clearOverlayStrips (od: LocalObject): void {
    var main = this.screens.main
    var x0 = Math.max(0, (od.x_pos & ~7) - this.xstart)
    var x1 = Math.min(SCREEN_W, od.x_pos + od.width - this.xstart)
    if (x1 <= x0) return
    this.mainOverlay.fill(x0, main.top, x1 - x0, main.height, -1)
  }

  markObjectRectAsDirty (obj: number): void {
    this.roomDirty = true
    var idx = this.getObjectIndex(obj)
    if (idx < 0) return
    var od = this.objs[idx]!
    this.clearOverlayStrips(od)
    // Redrawing an area puts its objects back in their normal order
    this.drawQueue = this.drawQueue.filter((q) => {
      var o = this.objs[q]
      return o && (o.x_pos + o.width <= od.x_pos || o.x_pos >= od.x_pos + od.width)
    })
  }

  addObjectToDrawQue (idx: number): void {
    this.drawQueue = this.drawQueue.filter((q) => q !== idx)
    this.drawQueue.push(idx)
    this.roomDirty = true
    var od = this.objs[idx]
    if (od) this.clearOverlayStrips(od)
  }

  // ---- Rooms ----

  startScene (room: number, actor: Actor | null, objectNr: number): void {
    this.stopTalk()
    this.fadeOut(this.switchRoomEffect2)
    this.newEffect = this.switchRoomEffect
    if (this.cur !== 0xFF) {
      var ss = this.slots[this.cur]
      if (ss.where === WIO.room || ss.where === WIO.flobject || ss.where === WIO.local) this.cur = 0xFF
    }
    this.vars[VAR.NEW_ROOM] = room
    this.runExitScript()
    this.killScriptsAndResources()
    this.palette.clearCycles()
    this.drawQueue = []
    for (var i = 1; i < NUM_ACTORS; i++) this.actors[i].hideActor()
    for (i = 0; i < 256; i++) this.shadowPalette[i] = i

    this.vars[VAR.ROOM] = room
    this.fullRedraw = true
    this.currentRoom = room
    this.roomResource = room
    this.vars[VAR.ROOM_RESOURCE] = room

    // Keep floating objects whose room is locked; this port drops them all, as rooms reload cheaply
    this.objs = []
    this.imageCache.clear()
    if (room === 0) {
      this.room = null
      this.boxes = null
      return
    }
    this.room = this.data.room(room)!
    this.log('room ' + room + ' (' + (this.data.roomNames[room] || '') + ')')
    this.roomWidth = this.room.width
    this.roomHeight = this.room.height
    this.numZBuffer = this.room.numZBuffer || 1
    this.boxes = new Boxes(this.room.boxes, this.room.boxMatrix)
    this.room.scales.forEach((s, i) => {
      if (s.s1 || s.y1 || s.s2 || s.y2) this.boxes!.setScaleSlot(i + 1, 0, s.y1, s.s1, 0, s.y2, s.s2)
    })
    if (this.room.palette) this.setPaletteFromPtr(this.room.palette)
    this.initCycl(this.room.cycles)
    for (var def of this.room.objects) this.objs[this.findLocalObjectSlot()] = this.makeLocalObject(def, false)
    this.roomBackground = this.room.background
    this.roomDirty = true

    this.vars[VAR.CAMERA_MIN_X] = SCREEN_W / 2
    this.vars[VAR.CAMERA_MAX_X] = this.roomWidth - SCREEN_W / 2
    this.camera.mode = 1
    this.camera.cur.x = this.camera.dest.x = SCREEN_W / 2
    this.camera.cur.y = this.camera.dest.y = SCREEN_H / 2

    if (actor) {
      var p = this.getObjectXYPos(objectNr)
      actor.putActor(p.x, p.y, this.currentRoom)
      actor.setDirection(p.dir + 180)
      actor.stopActorMoving()
    }
    this.showActors()
    this.egoPositioned = false
    this.runEntryScript()
    if (actor && !this.egoPositioned) {
      p = this.getObjectXYPos(objectNr)
      actor.putActor(p.x, p.y, this.currentRoom)
      actor.moving = 0
    }
    this.doEffect = true
  }

  showActors (): void {
    for (var i = 1; i < NUM_ACTORS; i++) if (this.actors[i].isInCurrentRoom()) this.actors[i].showActor()
  }

  /** An object's image for a state (1 upwards), or null. */
  objectImage (od: LocalObject, state: number): Image | null {
    return (od.width && od.height && od.def.images[state]) || null
  }

  /**
   * Rebuild the room as it stands: the background, then each visible object in SCUMM's drawing order, then
   * objects drawn since on top; with the z-plane masks they change.
   */
  composeRoom (): void {
    var bg = this.roomBackground
    var w = this.roomWidth
    var h = this.roomHeight
    if (!this.roomLayer || this.roomLayer.width !== w || this.roomLayer.height !== h) this.roomLayer = new IndexedSurface({ width: w, height: h })
    this.roomLayer.pixels.set(bg.pixels)
    var strips = w >> 3
    this.roomMasks = []
    for (var p = 1; p < this.numZBuffer; p++) {
      var plane = new Uint8Array(strips * h)
      var bm = bg.masks[p]
      for (var s = 0; s < strips; s++) {
        if (!bm || !bm[s]) continue
        for (var y = 0; y < h; y++) plane[y * strips + s] = bm[s]![y]
      }
      this.roomMasks[p] = plane
    }
    for (var i = this.objs.length - 1; i > 0; i--) {
      var od = this.objs[i]
      if (od && od.obj_nr > 0 && (od.state & 0xF) && !this.drawQueue.includes(i)) this.drawRoomObject(i)
    }
    for (var q of this.drawQueue) this.drawRoomObject(q)
    this.roomDirty = false
  }

  drawRoomObject (i: number): void {
    var od = this.objs[i]
    if (!od || od.obj_nr < 1 || !od.state) return
    for (var guard = 0; guard < 50; guard++) {
      var a = od.parentstate
      if (!od.parent) {
        this.drawObject(this.objs[i]!)
        return
      }
      od = this.objs[od.parent]
      if (!od || (od.state & 0xF) !== a) return
    }
  }

  drawObject (od: LocalObject): void {
    var state = this.getState(od.obj_nr)
    if (!state) return
    var img = this.objectImage(od, state)
    if (!img) return
    var w = this.roomWidth
    var h = this.roomHeight
    var strips = w >> 3
    var x0 = od.x_pos
    var y0 = od.y_pos
    this.roomLayer!.blit(imageSurface(img), { dx: x0, dy: y0, mask: img.opaque })
    for (var p = 1; p < this.numZBuffer; p++) {
      var masks = img.masks[p]
      if (masks === null || masks === undefined) continue
      var plane = this.roomMasks[p]
      for (var s = 0; s < (img.width >> 3); s++) {
        var strip = (x0 >> 3) + s
        if (strip < 0 || strip >= strips) continue
        var m = masks[s]
        var or = img.transparentStrips[s]
        for (var y = 0; y < img.height; y++) {
          var ty = y0 + y
          if (ty < 0 || ty >= h) continue
          var at = ty * strips + strip
          if (m) plane[at] = or ? (plane[at] | m[y]) : m[y]
          else if (!or) plane[at] = 0
        }
      }
    }
  }

  // ---- Screens ----

  initScreens (b: number, h: number): void {
    this.screens = {
      text: { top: 0, height: b },
      main: { top: b, height: h - b },
      verb: { top: h, height: SCREEN_H - h }
    }
  }

  findVirtScreen (y: number): ScreenName | null {
    for (var name of ['text', 'main', 'verb'] as const) {
      var vs = this.screens[name]
      if (y >= vs.top && y < vs.top + vs.height) return name
    }
    return null
  }

  /** Fill a rectangle of a non-room screen, or clear front-buffer drawings in the room view. */
  restoreBackground (rect: Edges, color: number): void {
    if (rect.top < 0) rect.top = 0
    if (rect.left >= rect.right || rect.top >= rect.bottom) return
    var name = this.findVirtScreen(rect.top)
    if (!name) return
    var vs = this.screens[name]
    var x = Math.max(0, rect.left)
    var w = Math.min(SCREEN_W, rect.right) - x
    var h = Math.min(rect.bottom, vs.top + vs.height) - rect.top
    if (name === 'main' && this.currentRoom !== 0) {
      this.mainOverlay.fill(x, rect.top, w, h, -1)
      if (this.charset.hasMask) this.textOverlay.fill(x, rect.top, w, h, -1)
    } else {
      this.screenBuf.fill(x, rect.top, w, h, color)
    }
  }

  drawBox (x: number, y: number, x2: number, y2: number, color: number): void {
    var name = this.findVirtScreen(y)
    if (!name) return
    var vs = this.screens[name]
    if (x > x2) [x, x2] = [x2, x]
    if (y > y2) [y, y2] = [y2, y]
    x2++
    y2++
    x = Math.max(0, x)
    x2 = Math.min(SCREEN_W, x2)
    y = Math.max(vs.top, y)
    y2 = Math.min(vs.top + vs.height, y2)
    ;(name === 'main' ? this.mainOverlay : this.screenBuf).fill(x, y, x2 - x, y2 - y, color)
  }

  // ---- Camera ----

  setCameraAtEx (at: number): void {
    this.camera.mode = 1
    this.camera.cur.x = at
    this.setCameraAt(at)
    this.camera.movingToActor = false
  }

  setCameraAt (x: number): void {
    var c = this.camera
    if (c.mode !== 2 || Math.abs(x - c.cur.x) > SCREEN_W / 2) c.cur.x = x
    c.dest.x = x
    if (c.cur.x < this.vars[VAR.CAMERA_MIN_X]) c.cur.x = this.vars[VAR.CAMERA_MIN_X]
    if (c.cur.x > this.vars[VAR.CAMERA_MAX_X]) c.cur.x = this.vars[VAR.CAMERA_MAX_X]
    if (this.vars[VAR.SCROLL_SCRIPT]) {
      this.vars[VAR.CAMERA_POS_X] = c.cur.x
      this.runScript(this.vars[VAR.SCROLL_SCRIPT], false, false, null)
    }
    if (c.cur.x !== c.last.x && this.charset.hasMask) this.stopTalk()
  }

  setCameraFollows (a: Actor): void {
    var c = this.camera
    c.mode = 2
    c.follows = a.number
    if (!a.isInCurrentRoom()) {
      this.startScene(a.room, null, 0)
      c.mode = 2
      c.cur.x = a.x
      this.setCameraAt(c.cur.x)
    }
    var t = (a.x >> 3) - this.screenStartStrip
    if (t < c.leftTrigger || t > c.rightTrigger) this.setCameraAt(a.x)
    this.runInventoryScript(0)
  }

  actorFollowCamera (act: number): void {
    var old = this.camera.follows
    this.setCameraFollows(this.actors[act])
    if (this.camera.follows !== old) this.runInventoryScript(0)
    this.camera.movingToActor = false
  }

  panCameraTo (x: number): void {
    this.camera.dest.x = x
    this.camera.mode = 3
    this.camera.movingToActor = false
  }

  moveCamera (): void {
    var c = this.camera
    var pos = c.cur.x
    var snap = !!this.vars[VAR.CAMERA_FAST_X]
    c.cur.x &= 0xFFF8
    if (c.cur.x < this.vars[VAR.CAMERA_MIN_X]) {
      if (snap) c.cur.x = this.vars[VAR.CAMERA_MIN_X]
      else c.cur.x += 8
      this.cameraMoved()
      return
    }
    if (c.cur.x > this.vars[VAR.CAMERA_MAX_X]) {
      if (snap) c.cur.x = this.vars[VAR.CAMERA_MAX_X]
      else c.cur.x -= 8
      this.cameraMoved()
      return
    }
    var a: Actor | null = null
    if (c.mode === 2) {
      a = this.actors[c.follows]
      var t = (a.x >> 3) - this.screenStartStrip
      if (t < c.leftTrigger || t > c.rightTrigger) {
        if (snap) {
          if (t > 35) c.dest.x = a.x + 80
          if (t < 5) c.dest.x = a.x - 80
        } else {
          c.movingToActor = true
        }
      }
    }
    if (c.movingToActor) {
      a = this.actors[c.follows]
      c.dest.x = a.x
    }
    if (c.dest.x < this.vars[VAR.CAMERA_MIN_X]) c.dest.x = this.vars[VAR.CAMERA_MIN_X]
    if (c.dest.x > this.vars[VAR.CAMERA_MAX_X]) c.dest.x = this.vars[VAR.CAMERA_MAX_X]
    if (snap) {
      c.cur.x = c.dest.x
    } else {
      if (c.cur.x < c.dest.x) c.cur.x += 8
      if (c.cur.x > c.dest.x) c.cur.x -= 8
    }
    if (c.movingToActor && (c.cur.x >> 3) === (a!.x >> 3)) c.movingToActor = false
    this.cameraMoved()
    if (this.vars[VAR.SCROLL_SCRIPT] && pos !== c.cur.x) {
      this.vars[VAR.CAMERA_POS_X] = c.cur.x
      this.runScript(this.vars[VAR.SCROLL_SCRIPT], false, false, null)
    }
  }

  cameraMoved (): void {
    var c = this.camera
    if (c.cur.x < SCREEN_W / 2) c.cur.x = SCREEN_W / 2
    else if (c.cur.x > this.roomWidth - SCREEN_W / 2) c.cur.x = this.roomWidth - SCREEN_W / 2
    this.screenStartStrip = (c.cur.x >> 3) - 20
    this.xstart = this.screenStartStrip * 8
  }

  // ---- Palette ----

  setPaletteFromPtr (pal: ArrayLike<number>): void {
    for (var i = 0; i < 256; i++) {
      var r = pal[i * 3]
      var g = pal[i * 3 + 1]
      var b = pal[i * 3 + 2]
      if (i <= 15 || r < 252 || g < 252 || b < 252) this.palette.set(i, r, g, b)
    }
  }

  setPalColor (idx: number, r: number, g: number, b: number): void {
    this.palette.set(idx, r, g, b)
  }

  /** The room's sixteen colour cycle slots, in order; scripts change their delays by slot number. */
  get colorCycles (): PaletteCycle[] { return this.palette.cycles }

  initCycl (cycl: Cycle[] | null): void {
    this.palette.clearCycles()
    var slots = []
    for (var i = 0; i < 16; i++) {
      // The slot keeps SCUMM's flags beside the palette's own fields
      var empty = { delay: 0, start: 0, end: 0, flags: 0 }
      slots.push(this.palette.addCycle(empty))
    }
    for (var cycle of cycl || []) {
      Object.assign(slots[cycle.slot - 1], { counter: 0, delay: cycle.delay, flags: cycle.flags, start: cycle.start, end: cycle.end, reverse: !!(cycle.flags & 2) })
    }
  }

  cyclePalette (): void {
    var add = Math.max(this.vars[VAR.TIMER], this.vars[VAR.TIMER_NEXT])
    // A palette fade in progress and the shadow table rotate with the palette
    this.palette.advanceCycles(add, (c, forward) => {
      if (this.palManip) {
        Palette.rotateRange(this.palManip.target, c.start, c.end, forward, 3)
        // The colours in between are fractional; rotating them moves values as it does for whole ones
        Palette.rotateRange(this.palManip.between as unknown as number[], c.start, c.end, forward, 3)
      }
      Palette.rotateRemap(this.shadowPalette, c.start, c.end, forward)
    })
  }

  /** The room palette scaled per channel, for fades and lighting (scale 255 is the room's own colours). */
  darkenPalette (redScale: number, greenScale: number, blueScale: number, startColor: number, endColor: number): void {
    if (startColor > endColor || !this.room || !this.room.palette) return
    this.palette.scale(this.room.palette, startColor, endColor, redScale, greenScale, blueScale, 252)
  }

  setShadowPalette (redScale: number, greenScale: number, blueScale: number, startColor: number, endColor: number, start: number, end: number): void {
    // Each colour scaled, then the nearest room colour to it, compared as the VGA's 6-bit values
    var base = new Palette({ colors: this.room && this.room.palette ? this.room.palette : this.palette.colors })
    var c = base.colors
    for (var i = start; i < end; i++) {
      var r = ((c[i * 3] >> 2) * redScale) >> 8
      var g = ((c[i * 3 + 1] >> 2) * greenScale) >> 8
      var b = ((c[i * 3 + 2] >> 2) * blueScale) >> 8
      this.shadowPalette[i] = startColor <= endColor ? base.nearest(r, g, b, startColor, endColor, 6) : 0
    }
  }

  palManipulateInit (resID: number, start: number, end: number, time: number): void {
    var s1 = this.strings[resID]
    var s2 = this.strings[resID + 1]
    var s3 = this.strings[resID + 2]
    if (!s1 || !s2 || !s3) return
    var target = new Uint8Array(768)
    var between = new Float64Array(768)
    for (var i = start; i < end; i++) {
      target[i * 3] = s1[i]
      target[i * 3 + 1] = s2[i]
      target[i * 3 + 2] = s3[i]
      between[i * 3] = this.palette.colors[i * 3] << 8
      between[i * 3 + 1] = this.palette.colors[i * 3 + 1] << 8
      between[i * 3 + 2] = this.palette.colors[i * 3 + 2] << 8
    }
    this.palManip = { start, end, counter: time, target, between }
  }

  palManipulate (): void {
    var m = this.palManip
    if (!m || !m.counter) return
    for (var i = m.start * 3; i < m.end * 3; i++) {
      m.between[i] += Math.trunc(((m.target[i] << 8) - m.between[i]) / m.counter)
      this.palette.colors[i] = (m.between[i] >> 8) & 0xFF
    }
    if (--m.counter === 0) this.palManip = null
  }

  fadeOut (effect: number): void {
    this.camera.last.x = this.camera.cur.x
    if (this.screenEffectFlag && effect !== 0) this.blackScreen = true
    this.screenEffectFlag = false
  }

  fadeIn (effect: number): void {
    this.blackScreen = false
    this.screenEffectFlag = true
  }

  // ---- Actors ----

  getCostume (id: number): Costume | null {
    if (!id) return null
    if (!this.costumes[id]) {
      var model = this.data.costume(id)
      if (!model) return null
      this.costumes[id] = new Costume(model, id)
    }
    return this.costumes[id]
  }

  getTalkingActor (): number { return this.vars[VAR.TALK_ACTOR] }
  setTalkingActor (i: number): void { this.vars[VAR.TALK_ACTOR] = i }

  walkActors (): void {
    for (var i = 1; i < NUM_ACTORS; i++) if (this.actors[i].isInCurrentRoom()) this.actors[i].walkActor()
  }

  getActorFromPos (x: number, y: number): number {
    for (var i = 1; i < NUM_ACTORS; i++) {
      var a = this.actors[i]
      if (!a.isInCurrentRoom() || !a.drawn || this.getClass(i, 32)) continue
      var sx = x - this.xstart
      if (sx >= a.drawn.left && sx <= a.drawn.right && y >= a.top && y <= a.bottom) return i
    }
    return 0
  }

  // ---- Charsets and text ----

  loadCharset (no: number): void {
    if (!this.charsets[no]) {
      var model = this.data.charset(no)
      if (!model) return
      this.charsets[no] = new Charset(model, no)
    }
    var cs = this.charsets[no]
    for (var i = 0; i < 15; i++) this.charsetData[no][i + 1] = cs.colorMap[i + 1]
  }

  initCharset (no: number): void {
    this.loadCharset(no)
    this.string[0].default.charset = no
    this.string[1].default.charset = no
    for (var i = 0; i < 16; i++) this.charsetColorMap[i] = this.charsetData[no][i]
  }

  setCurID (id: number): void {
    if (id === -1) return
    if (!this.charsets[id]) this.loadCharset(id)
    this.charset.curId = id
    this.charset.font = this.charsets[id] || null
  }

  fontHeight (): number { return this.charset.font ? this.charset.font.height : 8 }

  getStringWidth (arg: number, text: Uint8Array, pos = 0): number {
    var width = 1
    var oldId = this.charset.curId
    var chr: number
    while ((chr = text[pos++]) !== 0 && chr !== undefined) {
      if (chr === 13 || chr === 10) break
      if (chr === 64) continue
      if (chr === 255 || chr === 254) {
        chr = text[pos++]
        if (chr === 3) break
        if (chr === 8) {
          if (arg === 1) break
          while (text[pos++] === 32) {}
          continue
        }
        if (chr === 10 || chr === 21 || chr === 12 || chr === 13) { pos += 2; continue }
        if (chr === 9 || chr === 1 || chr === 2) break
        if (chr === 14) {
          this.setCurID(text[pos] | (text[pos + 1] << 8))
          pos += 2
          continue
        }
      }
      width += this.charset.font ? this.charset.font.charWidth(chr) : 8
    }
    this.setCurID(oldId)
    return width
  }

  addLinebreaks (a: number, str: Uint8Array, pos: number, maxwidth: number): void {
    var lastspace = -1
    var curw = 1
    var oldId = this.charset.curId
    var chr: number
    while ((chr = str[pos++]) !== 0 && chr !== undefined) {
      if (chr === 64) continue
      if (chr === 255 || chr === 254) {
        chr = str[pos++]
        if (chr === 3) break
        if (chr === 8) {
          if (a === 1) curw = 1
          else while (str[pos] === 32) str[pos++] = 64
          continue
        }
        if (chr === 10 || chr === 21 || chr === 12 || chr === 13) { pos += 2; continue }
        if (chr === 1) { curw = 1; continue }
        if (chr === 2) break
        if (chr === 14) {
          this.setCurID(str[pos] | (str[pos + 1] << 8))
          pos += 2
          continue
        }
      }
      if (chr === 32) lastspace = pos - 1
      curw += this.charset.font ? this.charset.font.charWidth(chr) : 8
      if (lastspace === -1) continue
      if (curw > maxwidth) {
        str[lastspace] = 13
        curw = 1
        pos = lastspace + 1
        lastspace = -1
      }
    }
    this.setCurID(oldId)
  }

  /** Draw a character at the charset's position and advance it. */
  printChar (chr: number, ignoreCharsetMask: boolean): void {
    var cs = this.charset
    var font = cs.font
    if (!font) return
    var name = this.findVirtScreen(cs.top) || this.findVirtScreen(cs.top + font.height)
    if (!name) return
    if (chr === 64) return
    this.charsetColorMap[1] = cs.color
    var m = font.metrics(chr)
    if (!m) return
    var offsX = cs.disableOffsX ? 0 : m.offsX
    var offsY = m.offsY
    if (cs.firstChar) cs.str = { left: 0, top: 0, right: 0, bottom: 0 }
    cs.top += offsY
    cs.left += offsX
    if (cs.left + m.width > cs.right + 1 || cs.left < 0) {
      cs.left += m.width
      cs.top -= offsY
      return
    }
    cs.disableOffsX = false
    if (cs.firstChar) {
      cs.str = { left: cs.left, top: cs.top, right: cs.left, bottom: cs.top }
      cs.firstChar = false
    }
    if (cs.left < cs.str.left) cs.str.left = cs.left
    if (cs.top < cs.str.top) cs.str.top = cs.top
    if (!ignoreCharsetMask) {
      cs.hasMask = true
      cs.textScreen = name
    }
    var target: IndexedSurface
    if (name === 'main') target = ignoreCharsetMask ? this.mainOverlay : this.textOverlay
    else target = this.screenBuf
    font.drawGlyph(chr, target, cs.left, cs.top, this.charsetColorMap)
    cs.left += m.width
    if (cs.str.right < cs.left) cs.str.right = cs.left
    if (cs.str.bottom < cs.top + m.height) cs.str.bottom = cs.top + m.height
    cs.top -= offsY
  }

  /** Expand a message's codes: numbers, verb and object names, and strings. */
  convertMessageToString (msg: ArrayLike<number> | null): Uint8Array {
    var out: number[] = []
    var num = 0
    if (!msg) return new Uint8Array(1)
    for (;;) {
      var chr = msg[num++]
      if (chr === 0 || chr === undefined) break
      if (chr === 0xFF) {
        chr = msg[num++]
        if (chr === 1 || chr === 2 || chr === 3 || chr === 8) {
          out.push(0xFF, chr)
        } else {
          var val = msg[num] | (msg[num + 1] << 8)
          switch (chr) {
            case 4: for (var c of String(this.readVar(val))) out.push(c.charCodeAt(0)); break
            case 5: out.push(...this.convertVerbMessage(val)); break
            case 6: out.push(...this.convertNameMessage(val)); break
            case 7: out.push(...this.convertStringMessage(val)); break
            case 9: case 10: case 12: case 13: case 14:
              out.push(0xFF, chr, msg[num], msg[num + 1])
              break
            default: num -= 2
          }
          num += 2
        }
      } else if (chr !== 64) {
        out.push(chr)
      }
    }
    out.push(0)
    return Uint8Array.from(out)
  }

  convertVerbMessage (v: number): number[] {
    var num = this.readVar(v)
    if (num) {
      for (var k = 1; k < NUM_VERBS; k++) {
        var vs = this.verbs[k]
        if (num === vs.verbid && !vs.type && !vs.saveid) return Array.from(this.convertMessageToString(vs.name)).slice(0, -1)
      }
    }
    return []
  }

  convertNameMessage (v: number): number[] {
    var num = this.readVar(v)
    if (num) {
      var name = this.getObjOrActorName(num)
      if (name) return Array.from(this.convertMessageToString(name)).slice(0, -1)
    }
    return []
  }

  convertStringMessage (v: number): number[] {
    var s = v ? this.strings[v] : null
    return s ? Array.from(this.convertMessageToString(s)).slice(0, -1) : []
  }

  /** Print a string in one of the text slots: 0 is speech, 1 to 4 draw straight onto the screen. */
  printString (m: number, msg: ArrayLike<number>): void {
    if (m === 0) this.actorTalk(msg)
    else if (m === 1) this.drawString(1, msg)
  }

  drawString (a: number, msg: ArrayLike<number>): void {
    var buf = this.convertMessageToString(msg)
    var cs = this.charset
    var st = this.string[a]
    cs.top = st.ypos
    cs.startLeft = cs.left = st.xpos
    cs.right = st.right
    cs.center = st.center
    cs.color = st.color
    cs.disableOffsX = cs.firstChar = true
    this.setCurID(st.charset)
    for (var i = 0; i < 4; i++) this.charsetColorMap[i] = this.charsetData[cs.curId] ? this.charsetData[cs.curId][i] : 0
    var fontHeight = this.fontHeight()

    // Trailing spaces are not drawn
    var len = buf.indexOf(0)
    var space = -1
    for (i = 0; i < len; i++) {
      if (buf[i] === 32) { if (space < 0) space = i } else space = -1
    }
    if (space >= 0) buf[space] = 0
    if (cs.center) cs.left -= this.getStringWidth(a, buf) >> 1
    if (!buf[0]) buf = Uint8Array.from([32, 0])

    for (i = 0; buf[i];) {
      var c = buf[i++]
      if (c === 0xFF || c === 0xFE) {
        c = buf[i++]
        switch (c) {
          case 9: case 10: case 13: case 14: i += 2; break
          case 1: case 8:
            cs.left = cs.center ? cs.startLeft - this.getStringWidth(a, buf, i) : cs.startLeft
            cs.top += fontHeight
            break
          case 12: {
            var color = buf[i] + (buf[i + 1] << 8)
            i += 2
            cs.color = color === 0xFF ? st.color : color
            break
          }
        }
      } else {
        this.printChar(c, true)
      }
    }
    if (a === 0) {
      this.nextLeft = cs.left
      this.nextTop = cs.top
    }
    st.xpos = cs.str.right
  }

  actorTalk (msg: ArrayLike<number>): void {
    var buf = this.convertMessageToString(msg)
    this.charsetBuffer = new Uint8Array(buf.length + 16)
    this.charsetBuffer.set(buf)
    if (this.actorToPrintStrFor === 0xFF) {
      if (!this.keepText) this.stopTalk()
      this.setTalkingActor(0xFF)
    } else {
      var a = this.actors[this.actorToPrintStrFor]
      var oldact: number
      if (!a.isInCurrentRoom()) {
        oldact = 0xFF
      } else {
        if (!this.keepText) this.stopTalk()
        this.setTalkingActor(a.number)
        if (!this.string[0].noTalkAnim) {
          a.runActorTalkScript(a.talkStartFrame)
          this.useTalkAnims = true
        }
        oldact = this.getTalkingActor()
      }
      if (oldact >= 0x80) return
    }
    if (this.getTalkingActor() > 0x7F) this.charsetColor = this.string[0].color
    else this.charsetColor = this.actors[this.getTalkingActor()].talkColor
    this.charsetBufPos = 0
    this.talkDelay = 0
    this.haveMsg = 0xFF
    this.vars[VAR.HAVE_MSG] = 0xFF
    this.displayDialog()
  }

  stopTalk (): void {
    this.sound.stopTalk && this.sound.stopTalk()
    this.haveMsg = 0
    this.talkDelay = 0
    var act = this.getTalkingActor()
    if (act && act < 0x80) {
      var a = this.actors[act]
      if (a.isInCurrentRoom() && this.useTalkAnims) {
        a.runActorTalkScript(a.talkStopFrame)
        this.useTalkAnims = false
      }
      this.setTalkingActor(0xFF)
    }
    this.keepText = false
    this.restoreCharsetBg()
  }

  restoreCharsetBg (): void {
    this.nextLeft = this.string[0].xpos
    this.nextTop = this.string[0].ypos
    var cs = this.charset
    if (cs.hasMask) {
      cs.hasMask = false
      cs.str.left = -1
      cs.left = -1
      if (cs.textScreen === 'main') {
        this.textOverlay.clear()
      } else {
        var vs = this.screens[cs.textScreen]
        this.screenBuf.fill(0, vs.top, SCREEN_W, vs.height, 0)
      }
    }
  }

  /** Read the next control code in the message being shown; returns false at a wait or the end. */
  handleNextCharsetCode (a: Actor | null): boolean {
    var buf = this.charsetBuffer
    var pos = this.charsetBufPos
    var c: number
    for (;;) {
      c = buf[pos++]
      if (c !== 0xFF && c !== 0xFE) break
      c = buf[pos++]
      var end = false
      switch (c) {
        case 1: c = 13; end = true; break
        case 2:
          this.haveMsg = 0
          this.keepText = true
          end = true
          break
        case 3:
          this.haveMsg = 0xFF
          this.keepText = false
          end = true
          break
        case 8: break
        case 9: {
          var frme = buf[pos] | (buf[pos + 1] << 8)
          pos += 2
          if (a) a.startAnimActor(frme)
          break
        }
        case 10: pos += 14; break
        case 12: {
          var color = buf[pos] | (buf[pos + 1] << 8)
          pos += 2
          this.charset.color = color === 0xFF ? this.charsetColor : color
          break
        }
        case 13: pos += 2; break
        case 14: {
          var oldy = this.fontHeight()
          this.setCurID(buf[pos++])
          pos += 2
          for (var i = 0; i < 4; i++) this.charsetColorMap[i] = this.charsetData[this.charset.curId][i]
          this.nextTop -= this.fontHeight() - oldy
          break
        }
        default:
          this.log('bad charset code ' + c)
      }
      if (end) break
    }
    this.charsetBufPos = pos
    this.lastCharsetCode = c
    return c !== 2 && c !== 3
  }

  countNumberOfWaits (): number {
    var n = 0
    for (var i = 0; i < this.charsetBufPos; i++) {
      var c = this.charsetBuffer[i]
      if (c === 0xFF || c === 0xFE) {
        if (this.charsetBuffer[i + 1] === 3) n++
        i++
      }
    }
    return n
  }

  /** Tell the sound system which script is printing, and where, as the SE's speech matching expects. */
  setSpeechContext (): void {
    if (!this.sound.setSpeechContext || this.cur === 0xFF) return
    var s = this.slots[this.cur]
    var base = 0
    if (s.number >= 200 && s.number - 200 <= 56) base = (this.room && this.room.localScriptOffsets && this.room.localScriptOffsets[s.number]) || 0
    this.sound.setSpeechContext(s.number, s.offs - base)
  }

  newLine (): boolean {
    var cs = this.charset
    this.nextLeft = this.string[0].xpos
    if (cs.center) {
      this.nextLeft -= this.getStringWidth(0, this.charsetBuffer, this.charsetBufPos) >> 1
      if (this.nextLeft < 0) this.nextLeft = 0
    }
    if (this.string[0].height) this.nextTop += this.string[0].height
    else this.nextTop += this.fontHeight()
    cs.disableOffsX = true
    return true
  }

  /** Show the current message, a page at a time, timing each page by its length. */
  displayDialog (): void {
    if (!this.haveMsg) return
    var c = this.camera
    if ((c.dest.x >> 3) !== (c.cur.x >> 3) || c.cur.x !== c.last.x) return
    var a: Actor | null = null
    if (this.getTalkingActor() !== 0xFF) a = this.actors[this.getTalkingActor()] || null
    var st = this.string[0]
    if (a && st.overhead) {
      st.xpos = a.x - this.xstart
      st.ypos = a.y - a.elevation
      var ty = this.vars[VAR.V5_TALK_STRING_Y]
      if (ty < 0) {
        var s = Math.trunc((a.scaley * ty) / 0xFF)
        st.ypos += Math.trunc((ty - s) / 2) + s
      } else {
        st.ypos = ty
      }
      if (st.ypos < 1) st.ypos = 1
      if (st.xpos < 80) st.xpos = 80
      if (st.xpos > SCREEN_W - 80) st.xpos = SCREEN_W - 80
    }
    var cs = this.charset
    cs.top = st.ypos
    cs.startLeft = cs.left = st.xpos
    cs.right = st.right
    cs.center = st.center
    cs.color = this.charsetColor
    if (a && a.charset) this.setCurID(a.charset)
    else this.setCurID(st.charset)
    for (var i = 0; i < 4; i++) this.charsetColorMap[i] = this.charsetData[cs.curId] ? this.charsetData[cs.curId][i] : 0

    // A page of text stays up for its time, and, as in the Special Edition, until its recording has been spoken
    if (this.talkDelay || (this.sound.talkRunning && this.sound.talkRunning())) return
    if (this.haveMsg === 1) {
      if (!this.sound.talkRunning || !this.sound.talkRunning()) this.stopTalk()
      return
    }
    if (a && !st.noTalkAnim) {
      a.runActorTalkScript(a.talkStartFrame)
      this.useTalkAnims = true
    }
    this.talkDelay = 60
    if (!this.keepText) this.restoreCharsetBg()

    var maxWidth = cs.right - st.xpos
    if (cs.center) {
      if (maxWidth > this.nextLeft) maxWidth = this.nextLeft
      maxWidth *= 2
    }
    this.addLinebreaks(0, this.charsetBuffer, this.charsetBufPos, maxWidth)
    if (cs.center) {
      this.nextLeft -= this.getStringWidth(0, this.charsetBuffer, this.charsetBufPos) >> 1
      if (this.nextLeft < 0) this.nextLeft = 0
    }
    cs.disableOffsX = cs.firstChar = !this.keepText
    if (this.sound.say) this.sound.say(this.charsetBuffer, this.charsetBufPos, this.currentRoom, this.getTalkingActor(), this.countNumberOfWaits())

    for (;;) {
      if (!this.handleNextCharsetCode(a)) break
      var code = this.lastCharsetCode
      if (code === 0) {
        this.haveMsg = 1
        this.keepText = false
        break
      }
      if (code === 13) {
        this.newLine()
        continue
      }
      cs.left = this.nextLeft
      cs.top = this.nextTop
      this.printChar(code, false)
      this.nextLeft = cs.left
      this.nextTop = cs.top
      this.talkDelay += this.vars[VAR.CHARINC]
    }
  }

  // ---- Verbs ----

  getVerbSlot (id: number, mode: number): number {
    for (var i = 1; i < NUM_VERBS; i++) if (this.verbs[i].verbid === id && this.verbs[i].saveid === mode) return i
    return 0
  }

  killVerb (slot: number): void {
    if (!slot) return
    var vs = this.verbs[slot]
    vs.verbid = 0
    vs.curmode = 0
    vs.name = null
    vs.image = null
    if (vs.saveid === 0) {
      this.drawVerb(slot, 0)
      this.verbMouseOverTo(0)
    }
    vs.saveid = 0
  }

  setVerbObject (room: number, object: number, slot: number): void {
    var r = this.data.room(room)
    var def = r && r.objects.find((o) => o.id === object)
    if (!def || !def.hasImage) return
    this.verbs[slot].image = def.icon
  }

  drawVerb (slot: number, mode: number): void {
    if (!slot) return
    var vs = this.verbs[slot]
    if (!vs.saveid && vs.curmode && vs.verbid) {
      if (vs.type === 1) {
        this.drawVerbBitmap(slot, vs.curRect.left, vs.curRect.top)
        return
      }
      this.restoreVerbBG(slot)
      var st = this.string[4]
      st.charset = vs.charsetNr
      st.xpos = vs.curRect.left
      st.ypos = vs.curRect.top
      st.right = SCREEN_W - 1
      st.center = vs.center
      if (vs.curmode === 2) st.color = vs.dimcolor
      else if (mode && vs.hicolor) st.color = vs.hicolor
      else st.color = vs.color
      if (!vs.name) return
      var tmp = this.charset.center
      this.drawString(4, vs.name)
      this.charset.center = tmp
      vs.curRect.right = this.charset.str.right
      vs.curRect.bottom = this.charset.str.bottom
      vs.oldRect = Object.assign({}, this.charset.str)
      this.charset.str.left = this.charset.str.right
    } else {
      this.restoreVerbBG(slot)
    }
  }

  restoreVerbBG (slot: number): void {
    var vs = this.verbs[slot]
    if (vs.oldRect.left !== -1) {
      this.restoreBackground(Object.assign({}, vs.oldRect), vs.bkcolor)
      vs.oldRect.left = -1
    }
  }

  drawVerbBitmap (slot: number, x: number, y: number): void {
    var vs = this.verbs[slot]
    var img = vs.image
    if (!img) return
    var name = this.findVirtScreen(y)
    if (!name) return
    var target = name === 'main' ? this.mainOverlay : this.screenBuf
    target.blit(imageSurface(img), { dx: x & ~7, dy: y, mask: img.opaque })
    vs.curRect.right = vs.curRect.left + img.width
    vs.curRect.bottom = vs.curRect.top + img.height
    vs.oldRect = Object.assign({}, vs.curRect)
  }

  findVerbAtPos (x: number, y: number): number {
    for (var i = NUM_VERBS - 1; i > 0; i--) {
      var vs = this.verbs[i]
      if (vs.curmode !== 1 || !vs.verbid || vs.saveid || y < vs.curRect.top || y >= vs.curRect.bottom) continue
      if (vs.center) {
        if (x < -(vs.curRect.right - 2 * vs.curRect.left) || x >= vs.curRect.right) continue
      } else if (x < vs.curRect.left || x >= vs.curRect.right) {
        continue
      }
      return i
    }
    return 0
  }

  verbMouseOverTo (verb: number): void {
    if (this.verbMouseOver !== verb) {
      if (this.verbs[this.verbMouseOver].type !== 1) {
        this.drawVerb(this.verbMouseOver, 0)
        this.verbMouseOver = verb
      }
      if (this.verbs[verb].type !== 1 && this.verbs[verb].hicolor) {
        this.drawVerb(verb, 1)
        this.verbMouseOver = verb
      }
    }
  }

  handleMouseOver (): void {
    if (this.cursor.state > 0) this.verbMouseOverTo(this.findVerbAtPos(this.mouse.x, this.mouse.y))
  }

  checkExecVerbs (): void {
    if (this.userPut <= 0 || this.mouseAndKeyboardStat === 0) return
    var stat = this.mouseAndKeyboardStat
    if (stat < MBS_MAX_KEY) {
      for (var i = 1; i < NUM_VERBS; i++) {
        var vs = this.verbs[i]
        if (vs.verbid && vs.saveid === 0 && vs.curmode === 1 && stat === vs.key) {
          this.runInputScript(CLICK.verb, vs.verbid, 1)
          return
        }
      }
      this.runInputScript(CLICK.key, stat, 1)
    } else if (stat & (MBS_LEFT | MBS_RIGHT)) {
      var code = stat & MBS_LEFT ? 1 : 2
      var zone = this.findVirtScreen(this.mouse.y)
      if (!zone) return
      var over = this.findVerbAtPos(this.mouse.x, this.mouse.y)
      if (over) this.runInputScript(CLICK.verb, this.verbs[over].verbid, code)
      else this.runInputScript(zone === 'main' ? CLICK.scene : CLICK.verb, 0, code)
    }
  }

  // ---- Input ----

  /** A mouse position in screen pixels. */
  setMouse (x: number, y: number): void {
    this.mouse.x = Math.max(0, Math.min(SCREEN_W - 1, Math.round(x)))
    this.mouse.y = Math.max(0, Math.min(SCREEN_H - 1, Math.round(y)))
  }

  click (button: number): void {
    if (button === 0) this.leftClicked = true
    else this.rightClicked = true
  }

  /** A key press, as SCUMM's key code (ASCII, or 315 to 324 for F1 to F10). */
  key (code: number): void { this.keyPressed = code }

  processInput (): void {
    var main = this.screens.main
    this.virtualMouse = { x: this.mouse.x + this.xstart, y: this.mouse.y - main.top }
    if (this.virtualMouse.y < 0 || this.virtualMouse.y >= main.height) this.virtualMouse.y = -1
    this.mouseAndKeyboardStat = 0
    var key = this.keyPressed
    this.keyPressed = 0
    if (this.leftClicked && this.rightClicked) key = 27
    else if (this.leftClicked) this.mouseAndKeyboardStat = MBS_LEFT
    else if (this.rightClicked) this.mouseAndKeyboardStat = MBS_RIGHT
    this.leftClicked = this.rightClicked = false
    if (!key) return
    if (key === 27) {
      this.abortCutscene()
      this.mouseAndKeyboardStat = this.vars[VAR.CUTSCENEEXIT_KEY]
    } else if (key === 46) {
      this.talkDelay = 0
    } else {
      this.mouseAndKeyboardStat = key
    }
    if (this.mouseAndKeyboardStat === 13 && this.cursor.state > 0) this.mouseAndKeyboardStat = MBS_LEFT
    else if (this.mouseAndKeyboardStat === 9 && this.cursor.state > 0) this.mouseAndKeyboardStat = MBS_RIGHT
  }

  // ---- The loop ----

  /** Advance one jiffy; runs a SCUMM frame every VAR_TIMER_NEXT jiffies. Returns whether one ran. */
  tick (): boolean {
    this.totalJiffies++
    this.jiffies++
    var delta = Math.max(1, this.vars[VAR.TIMER_NEXT])
    if (this.jiffies < delta) return false
    this.jiffies = 0
    this.loop(delta)
    return true
  }

  loop (delta: number): void {
    var v = this.vars
    v[VAR.TIMER] = delta
    v[VAR.TIMER_TOTAL] += delta
    v[VAR.TMR_1] += delta
    v[VAR.TMR_2] += delta
    v[VAR.TMR_3] += delta
    if (delta > 15) delta = 15
    this.decreaseScriptDelay(delta)
    this.talkDelay -= delta
    if (this.talkDelay < 0) this.talkDelay = 0
    this.processInput()
    v[VAR.CAMERA_POS_X] = this.camera.cur.x
    v[VAR.HAVE_MSG] = this.haveMsg
    v[VAR.VIRT_MOUSE_X] = this.virtualMouse.x
    v[VAR.VIRT_MOUSE_Y] = this.virtualMouse.y
    v[VAR.MOUSE_X] = this.mouse.x
    v[VAR.MOUSE_Y] = this.mouse.y
    if (this.sound.advance) this.sound.advance(delta)
    if (this.sound.musicTimer) v[VAR.MUSIC_TIMER] = this.sound.musicTimer()

    this.runAllScripts()
    this.checkExecVerbs()
    this.checkAndRunSentenceScript()

    if (this.currentRoom === 0) {
      this.displayDialog()
    } else {
      this.walkActors()
      this.moveCamera()
      this.updateObjectStates()
      this.displayDialog()
      if (this.camera.cur.x !== this.camera.last.x || this.fullRedraw) this.mainOverlay.clear()
      this.cyclePalette()
      this.palManipulate()
      if (this.doEffect) {
        this.doEffect = false
        this.fadeIn(this.newEffect)
      }
      this.handleMouseOver()
    }
    this.compose()
    this.fullRedraw = false
    this.camera.last.x = this.camera.cur.x
    if (this.cursor.animate) {
      if (!(this.cursor.animateIndex & 1)) this.cursor.color = CURSOR_COLORS[(this.cursor.animateIndex >> 1) & 3]
      this.cursor.animateIndex++
    }
    v[VAR.CURSORSTATE] = this.cursor.state
    v[VAR.USERPUT] = this.userPut
  }

  /** Build `frame`: the persistent text and verb screens around the room view with its actors and text. */
  compose (): void {
    var f = this.frame
    f.blit(this.screenBuf)
    var main = this.screens.main
    if (this.currentRoom !== 0 && this.room && !this.blackScreen) {
      if (this.roomDirty) this.composeRoom()
      // The room view through the camera; below a short room, black
      var shown = Math.min(main.height, this.roomHeight)
      f.blit(this.roomLayer!, { sx: this.xstart, w: SCREEN_W, h: shown, dy: main.top })
      f.fill(0, main.top + shown, SCREEN_W, main.height - shown, 0)
      this.drawActors()
    } else if (this.currentRoom !== 0) {
      f.fill(0, main.top, SCREEN_W, main.height, 0)
    }
    f.blit(this.mainOverlay)
    f.blit(this.textOverlay)
  }

  drawActors (): void {
    var main = this.screens.main
    var list: Actor[] = []
    for (var i = 1; i < NUM_ACTORS; i++) {
      var a = this.actors[i]
      if (a.isInCurrentRoom() && a.costume) list.push(a)
    }
    list.sort((p, q) => p.y - q.y || 0)
    var view = this.frame.rows(main.top, main.height)
    for (a of list) {
      var costume = this.getCostume(a.costume)
      if (!costume) continue
      a.setupActorScale()
      var z = a.zPlane()
      const plane = z > 0 ? this.roomMasks[z] : null
      var strips = this.roomWidth >> 3
      var xstart = this.xstart
      var target = {
        pixels: view,
        width: SCREEN_W,
        height: main.height,
        masked: plane ? (x: number, y: number) => {
          var rx = x + xstart
          return (plane[y * strips + (rx >> 3)] & (0x80 >> (rx & 7))) !== 0
        } : () => false,
        shadow: (c: number) => this.shadowPalette[c]
      }
      var rect = costume.draw(a.cost, target, {
        x: a.x - this.xstart,
        y: a.y - a.elevation,
        facing: a.facing,
        scaleX: a.scalex,
        scaleY: a.scaley,
        palette: a.palette,
        shadowMode: a.shadowMode
      })
      if (rect.left <= rect.right) {
        a.drawn = rect
        a.top = rect.top
        a.bottom = rect.bottom
      } else {
        a.drawn = null
      }
      a.animateCostume()
    }
  }

  /** The cursor to draw, if it is showing: its 16 by 16 bits, hotspot and colour. */
  cursorImage (): CursorImage | null {
    if (this.cursor.state <= 0) return null
    return { bits: CURSOR_IMAGES[this.currentCursor], hotspot: CURSOR_HOTSPOTS[this.currentCursor], color: this.cursor.color }
  }
}

/** A small, fast seeded generator (mulberry32), returning numbers in [0, 1). */
function seededRandom (seed: number): () => number {
  var a = seed >>> 0
  return function () {
    a = (a + 0x6D2B79F5) >>> 0
    var t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function newSlot (): Slot {
  return { number: 0, offs: 0, status: SS.dead, where: 0, freezeResistant: false, recursive: false, freezeCount: 0, delay: 0, cycle: 1, didexec: false, cutsceneOverride: 0, locals: new Int32Array(NUM_LOCALS) }
}

function newVerb (): Verb {
  return {
    verbid: 0,
    curRect: { left: 0, top: 0, right: SCREEN_W - 1, bottom: 0 },
    oldRect: { left: -1, top: 0, right: 0, bottom: 0 },
    color: 2,
    hicolor: 0,
    dimcolor: 8,
    bkcolor: 0,
    type: 0,
    charsetNr: 1,
    curmode: 0,
    saveid: 0,
    key: 0,
    center: false,
    imgindex: 0,
    name: null,
    image: null
  }
}

/** A decoded image (pixels with a separate opaque mask) as a surface, sharing its pixels. */
function imageSurface (img: Image): IndexedSurface {
  if (!img.surface) img.surface = new IndexedSurface({ width: img.width, height: img.height, pixels: img.pixels })
  return img.surface
}

export { Engine, VAR, WIO, SS, SCREEN_W, SCREEN_H, NUM_ACTORS, NUM_LOCALS, OWNER_ROOM, INVALID_BOX }
