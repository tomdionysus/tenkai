/**
 * The kit's A500 emulator (native/a500) as a Node child process, driven a command at a time: each command is
 * answered by one line on its stdout (`ok ...` or `error ...`), so a script can read memory between frames and
 * decide what to do next (where Wreckers' traces came from a trapped trackloader, OS games are traced this way).
 *
 * @example
const a500 = new A500({ binary: 'native/a500/a500', rom: 'Kickstart 1.3.rom', disks: ['d1.adf', 'd2.adf'] })
await a500.start()
await a500.send('run 600')
const bytes = await a500.peek(0x400, 16)      // a Buffer
await a500.stop()
 */
import { spawn } from 'child_process'
import type { ChildProcessWithoutNullStreams } from 'child_process'
import readline from 'readline'

export interface A500Options {
  /** The built native/a500/a500 */
  binary: string
  /** The Kickstart ROM */
  rom: string
  /** One per drive fitted (DF0 first; '-' an empty drive) */
  disks?: string[]
  /** Called with each line the emulator writes to stderr (optional) */
  log?: (line: string) => void
}

/** Called with a command's answer line and the indented lines that came before it. */
export type A500Answer = (line: string, body: string[]) => void

export class A500 {
  declare binary: string
  declare rom: string
  declare disks: string[]
  declare log: (line: string) => void
  declare waiting: A500Answer[]
  declare child: ChildProcessWithoutNullStreams
  declare body: string[]

  /**
   * @param options
   * @param options.binary The built native/a500/a500
   * @param options.rom The Kickstart ROM
   * @param options.disks One per drive fitted (DF0 first; '-' an empty drive)
   * @param options.log Called with each line the emulator writes to stderr (optional)
   */
  constructor ({ binary, rom, disks = [], log = () => {} }: A500Options) {
    this.binary = binary
    this.rom = rom
    this.disks = disks
    this.log = log
    this.waiting = []
  }

  start (): Promise<this> {
    this.child = spawn(this.binary, [this.rom, ...this.disks], { stdio: ['pipe', 'pipe', 'pipe'] })
    this.body = []
    readline.createInterface({ input: this.child.stdout }).on('line', (line) => {
      // Commands such as history and accesses answer with indented lines before their ok
      if (line.startsWith('  ')) { this.body.push(line.slice(2)); return }
      const next = this.waiting.shift()
      const body = this.body
      this.body = []
      if (next) next(line, body)
    })
    readline.createInterface({ input: this.child.stderr }).on('line', (line) => this.log(line))
    return Promise.resolve(this)
  }

  /** Sends a command; resolves with its answer line (rejects on `error`). */
  send (command: string): Promise<string> {
    return new Promise((resolve, reject) => {
      this.waiting.push((line) => (line.startsWith('error') ? reject(new Error(command + ': ' + line)) : resolve(line)))
      this.child.stdin.write(command + '\n')
    })
  }

  /** Sends a command that answers with lines (history, accesses); resolves with those lines. */
  lines (command: string): Promise<string[]> {
    return new Promise((resolve, reject) => {
      this.waiting.push((line, body) => (line.startsWith('error') ? reject(new Error(command + ': ' + line)) : resolve(body)))
      this.child.stdin.write(command + '\n')
    })
  }

  /** Sends many commands (lines of text), resolving when the last is answered. */
  async script (text: string): Promise<string | null> {
    let last: string | null = null
    for (const line of text.split('\n')) if (line.trim()) last = await this.send(line)
    return last
  }

  /** Bytes of memory, read 4096 at a time. */
  async peek (address: number, length: number): Promise<Buffer> {
    const parts: Buffer[] = []
    for (let at = 0; at < length; at += 4096) {
      const n = Math.min(4096, length - at)
      const line = await this.send('peek ' + (address + at).toString(16) + ' ' + n.toString(16))
      parts.push(Buffer.from(line.slice(3), 'hex'))
    }
    return Buffer.concat(parts)
  }

  /** Writes bytes (a Buffer or an array of numbers) to memory, 256 a command. */
  async poke (address: number, bytes: Buffer | number[]): Promise<void> {
    for (let at = 0; at < bytes.length; at += 256) {
      const part = Array.from(bytes.slice(at, at + 256), (b) => (b & 0xff).toString(16))
      await this.send('poke ' + (address + at).toString(16) + ' ' + part.join(' '))
    }
  }

  async long (address: number): Promise<number> {
    return (await this.peek(address, 4)).readUInt32BE(0)
  }

  /** Ends the emulator (quit is not answered). */
  stop (): Promise<void> {
    return new Promise((resolve) => {
      this.child.on('exit', () => resolve())
      this.child.stdin.end('quit\n')
    })
  }
}
