// The original in the kit's A500 emulator, booted to the first deck by original-commands.sh: the emulator process,
// the way in, and seeded joystick play for coverage and traces.
import path from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath } from 'url'
import { A500 } from '../../../../tools/amiga/js/A500.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')

export class OriginalGame {
  declare a500: A500

  constructor ({ log = () => {} }: { log?: (line: string) => void } = {}) {
    this.a500 = new A500({
      binary: path.resolve(root, '../../tools/amiga/native/a500/a500'),
      rom: path.join(process.env.HOME as string, 'Amiga/Kickstart 1.3.rom'),
      disks: [path.join(root, 'original/Paradroid 90 (1990)(Hewson)[cr Angels].adf')],
      log
    })
  }

  static get root (): string { return root }

  async start (): Promise<this> {
    await this.a500.start()
    return this
  }

  /** Boots to play (or runs the given commands before the way in ends). */
  async play (): Promise<void> {
    await this.a500.script(execFileSync('sh', [path.join(root, 'tools/original-commands.sh')], { encoding: 'utf8' }))
  }

  send (command: string): Promise<string> { return this.a500.send(command) }
  lines (command: string): Promise<string[]> { return this.a500.lines(command) }
  peek (address: number, length: number): Promise<Buffer> { return this.a500.peek(address, length) }
  poke (address: number, bytes: Buffer | number[]): Promise<void> { return this.a500.poke(address, bytes) }
  stop (): Promise<void> { return this.a500.stop() }
}
