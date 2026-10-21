// The object scripts' operations, by number (an instruction's bits 2-9) and name: what the engine's operation sets
// define (ObjectEngine.define takes a name) and what a decoded instruction is (see Instruction). One operation can have
// several numbers (the original gives 0x10-0x12 the same operation).

/** What an operation's place operands name, and how it ends a script's run (see OPERANDS). */
export interface OperandRules {
  a?: 'script' | 'list' | 'fields' | 'animation' | 'text'
  b?: 'script'
  /** No operation's third operand is a place. */
  c?: undefined
  ends?: boolean
  count?: number
  skipsTo?: string
  cases?: boolean
}

const NAMES: Record<number, string> = {
  0x00: 'nothing',
  0x01: 'loop',
  0x02: 'loopEnd',
  0x03: 'repeat',
  0x04: 'repeatEnd',
  0x05: 'jump',
  0x06: 'setSpeed',
  0x07: 'turnBy',
  0x08: 'setHeading',
  0x09: 'faster',
  0x0a: 'push',
  0x0b: 'move',
  0x0c: 'randomResult',
  0x0d: 'case',
  0x0e: 'switch',
  0x0f: 'switchEnd',
  0x10: 'animation',
  0x11: 'animation',
  0x12: 'animation',
  0x13: 'holdFrame',
  0x14: 'draw',
  0x15: 'onAnimation',
  0x16: 'handler',
  0x17: 'onTimer',
  0x18: 'follow',
  0x19: 'limitX',
  0x1a: 'limitY',
  0x1b: 'end',
  0x1c: 'viewFrom',
  0x1d: 'toScreen',
  0x1e: 'setDepth',
  0x1f: 'makeChild',
  0x20: 'childAhead',
  0x21: 'linkedChild',
  0x22: 'contactKind',
  0x23: 'watch',
  0x24: 'resume',
  0x25: 'setFlag',
  0x26: 'clearFlag',
  0x27: 'moveAmongWalls',
  0x28: 'which',
  0x29: 'moveOnScreen',
  0x2a: 'testFlag',
  0x2b: 'wantScroll',
  0x2c: 'scroll',
  0x2d: 'mark',
  0x2e: 'score',
  0x2f: 'setFields',
  0x30: 'write',
  0x31: 'unmark',
  0x32: 'reparent',
  0x33: 'clearParentFlag',
  0x34: 'testParentFlag',
  0x35: 'idle',
  0x36: 'limitScreenY',
  0x37: 'setVelocity',
  0x38: 'testGameFlag',
  0x39: 'layOverlay',
  0x3a: 'layOverlays',
  0x3b: 'setGameFlag',
  0x3c: 'clearGameFlag',
  0x3d: 'withParent',
  0x3e: 'parentsVelocity',
  0x3f: 'claimGroup',
  0x40: 'groupPictures',
  0x41: 'releaseGroup',
  0x42: 'liftOverlay',
  0x43: 'liftOverlays',
  0x44: 'hideOverlay',
  0x45: 'hideOverlays',
  0x46: 'fromScreen',
  0x47: 'addVelocity',
  0x48: 'adopt',
  0x49: 'jumpIfResult',
  0x4a: 'pick',
  0x4b: 'palette',
  0x4c: 'setShared',
  0x4d: 'setParentFlag',
  0x4e: 'shift',
  0x4f: 'countDown',
  0x50: 'turnToAim',
  0x51: 'fan',
  0x52: 'sound',
  0x53: 'soundBySide',
  0x54: 'sounds',
  0x55: 'music',
  0x56: 'text',
  0x57: 'globalText',
  0x58: 'letter',
  0x59: 'parentsAnimation',
  0x5a: 'parentsFrameBase',
  0x5b: 'pickAnother',
  0x5c: 'otherBase',
  0x5d: 'put',
  0x5e: 'fadeIn',
  0x5f: 'fadeOut',
  0x60: 'fading',
  0x61: 'alertColour',
  0x62: 'pulse',
  0x63: 'turnFrame',
  0x64: 'steer',
  0x65: 'fire',
  0x66: 'scatter',
  0x67: 'notVisited',
  0x68: 'visitedDone',
  0x69: 'clearCell',
  0x6a: 'turret',
  0x6b: 'turn',
  0x6c: 'climb',
  0x6d: 'takeForm',
  0x6e: 'formFollows',
  0x6f: 'formLooks',
  0x70: 'turretFires',
  0x71: 'onFirePressed',
  0x72: 'atWaypoint',
  0x73: 'toWaypoint',
  0x74: 'speedUp',
  0x75: 'faceDroid',
  0x76: 'aimAtWaypoint',
  0x77: 'harmDroid',
  0x78: 'sightInTurn',
  0x79: 'onLift',
  0x7a: 'shipCleared',
  0x7b: 'arrive',
  0x7c: 'robotFire',
  0x7d: 'contactKindBySide',
  0x7e: 'turnBack',
  0x7f: 'harmRobot',
  0x80: 'inSightsOfLinked',
  0x81: 'inSights',
  0x82: 'inSightsOfParent',
  0x83: 'firedWithLinked',
  0x84: 'fired',
  0x85: 'droidThere',
  0x86: 'aimAtDroid',
  0x87: 'beside',
  0x88: 'notBeside',
  0x89: 'whileParentMoves',
  0x8a: 'sharedBit',
  0x8b: 'onTarget',
  0x8c: 'takeOver',
  0x8d: 'contactsOfForm',
  0x8e: 'contactsOfRobot',
  0x8f: 'drain',
  0x90: 'testHidden',
  0x91: 'toTarget',
  0x92: 'stillTransferring',
  0x93: 'notTarget',
  0x94: 'rammed',
  0x95: 'destroyed',
  0x96: 'raiderDestroyed',
  0x97: 'raiderGone',
  0x98: 'raiderCame',
  0x99: 'deckDone',
  0x9a: 'console',
  0x9b: 'bonus',
  0x9c: 'nextTurnFrame',
  0x9d: 'nearSound',
  0x9e: 'noiseSound',
  0x9f: 'sight'
}
// What an operation's operands that are places name (each relative to the instruction's own place): a script, an
// init list (a mob's fields, then its script, see ObjectMaker), an init list of fields only, an animation, a text.
// `ends`: the script does not go on to the next instruction; `count`: the operands the instruction must have
// for its place operand to be one (the original reads all three, used or not); `skipsTo`: the marker it may skip past
// (a loop of no turns); `cases`: it goes on after one of the case markers that follow it, or its end marker. The
// scripts' export walks by these.
const OPERANDS: Record<string, OperandRules> = {
  loop: { skipsTo: 'loopEnd' },
  repeat: { skipsTo: 'repeatEnd' },
  switch: { cases: true },
  jump: { a: 'script', ends: true },
  jumpIfResult: { a: 'script' },
  countDown: { a: 'script' },
  resume: { ends: true },
  end: { ends: true },
  onAnimation: { b: 'script', count: 2 },
  onTimer: { a: 'script' },
  handler: { b: 'script', count: 1 },
  watch: { b: 'script' },
  contactsOfForm: { a: 'script' },
  contactsOfRobot: { a: 'script' },
  makeChild: { a: 'list' },
  childAhead: { a: 'list' },
  linkedChild: { a: 'list' },
  fan: { a: 'list' },
  letter: { a: 'list' },
  setFields: { a: 'fields' },
  animation: { a: 'animation' },
  parentsAnimation: { a: 'animation' },
  text: { a: 'text' }
}

const NUMBERS: Record<string, number[]> = {}
for (const [n, name] of Object.entries(NAMES)) (NUMBERS[name] = NUMBERS[name] || []).push(Number(n))

export class Operation {
  /** An operation's numbers by its name. */
  static numbers (name: string): number[] {
    const n = NUMBERS[name]
    if (n === undefined) throw new Error('no operation named ' + name)
    return n
  }

  /** An operation's name by its number (undefined for none). */
  static name (number: number): string | undefined { return NAMES[number] }

  /** What an operation's place operands name, and whether it ends a script's run (see OPERANDS). */
  static operands (name: string | undefined): OperandRules { return OPERANDS[name as string] || {} }

  static get COUNT (): number { return 0xa0 }
}
