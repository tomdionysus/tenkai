/**
 * Westwood's EMC2 scripts (Dune II, Lands of Lore, Kyrandia) as text: each instruction word decoded as the games'
 * interpreter decodes it (bit 15 a jump to the low 15 bits; otherwise the operation in bits 8-12 and its argument
 * the sign-extended low byte (bit 14), the next word (bit 13) or 0), with labels where jumps land and the entry
 * points named, and script function calls by name when a table of names is given.
 *
 * @example
const listing = new EmcListing({ code, entries: { 'Trike': 1545 }, functions: ['GetInfo', 'SetAction'] })
console.log(listing.text())
 */
export interface EmcListingOptions {
  /** The instruction words (the DATA chunk) */
  code: number[]
  /** Entry points by name: { name: word index } */
  entries?: Record<string, number>
  /** Script function names by number (optional) */
  functions?: string[]
}

/** One decoded instruction. */
export interface EmcInstruction {
  ip: number
  size: number
  op: number
  arg: number
  text: string
}

export class EmcListing {
  declare code: number[]
  declare entries: Record<string, number>
  declare functions: string[]

  /**
   * @param options
   * @param options.code The instruction words (the DATA chunk)
   * @param options.entries Entry points by name: { name: word index }
   * @param options.functions Script function names by number (optional)
   */
  constructor ({ code, entries = {}, functions = [] }: EmcListingOptions) {
    this.code = code
    this.entries = entries
    this.functions = functions
  }

  static get OPERATIONS (): string[] {
    return ['jump', 'setReturn', 'pushReturnOrFrame', 'push', 'push', 'pushVariable', 'pushLocal', 'pushParameter',
      'popReturnOrFrame', 'popVariable', 'popLocal', 'popParameter', 'rewind', 'forward', 'call', 'jumpIfZero',
      'unary', 'binary', 'return']
  }

  static get BINARY (): string[] {
    return ['and', 'or', 'eq', 'ne', 'lt', 'le', 'gt', 'ge', 'add', 'sub', 'mul', 'div', 'shr', 'shl', 'band', 'bor',
      'mod', 'xor']
  }

  /** One instruction at word index ip: { ip, size, op, arg, text }. */
  decode (ip: number): EmcInstruction {
    const w = this.code[ip]
    let size = 1
    let op = (w >> 8) & 0x1f
    let arg = 0
    if (w & 0x8000) {
      op = 0
      arg = w & 0x7fff
    } else if (w & 0x4000) {
      arg = (w & 0xff) << 24 >> 24
    } else if (w & 0x2000) {
      arg = this.code[ip + 1] << 16 >> 16
      size = 2
    }
    const name = EmcListing.OPERATIONS[op] || ('op' + op)
    let text = name + ' ' + arg
    if (op === 0 || op === 15) text = name + ' L' + (arg & 0x7fff)
    else if (op === 14) text = 'call ' + (this.functions[arg & 0xff] || ('function $' + (arg & 0xff).toString(16)))
    else if (op === 17) text = EmcListing.BINARY[arg & 0x1f] || ('binary ' + arg)
    else if (op === 16) text = ['not', 'negate', 'complement'][arg] || ('unary ' + arg)
    else if (op === 2) text = arg === 0 ? 'pushReturn' : arg === 1 ? 'pushFrame' : 'stop'
    else if (op === 8) text = arg === 0 ? 'popReturn' : arg === 1 ? 'popFrame' : 'stop'
    return { ip, size, op, arg, text }
  }

  /** The whole script as lines: labels where jumps land, entry names, each instruction with its index. */
  text (): string {
    const targets = new Set<number>()
    for (let ip = 0; ip < this.code.length;) {
      const d = this.decode(ip)
      if (d.op === 0 || d.op === 15) targets.add(d.arg & 0x7fff)
      ip += d.size
    }
    const names: Record<number, string[]> = {}
    for (const [name, at] of Object.entries(this.entries)) (names[at] = names[at] || []).push(name)
    const out: string[] = []
    for (let ip = 0; ip < this.code.length;) {
      const d = this.decode(ip)
      if (names[ip]) out.push('', '; ---- ' + names[ip].join(', '))
      if (targets.has(ip)) out.push('L' + ip + ':')
      out.push('  ' + String(ip).padStart(5) + '  ' + d.text)
      ip += d.size
    }
    return out.join('\n') + '\n'
  }
}
