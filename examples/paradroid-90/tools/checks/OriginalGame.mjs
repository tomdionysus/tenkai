// The original in the kit's A500 emulator, booted to the first deck by original-commands.sh: the emulator process,
// the way in, and seeded joystick play for coverage and traces.
import path from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath } from 'url'
import { A500 } from '../../../../tools/amiga/js/A500.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')

export class OriginalGame {
  constructor ({ log = () => {} } = {}) {
    this.a500 = new A500({
      binary: path.resolve(root, '../../tools/amiga/native/a500/a500'),
      rom: path.join(process.env.HOME, 'Amiga/Kickstart 1.3.rom'),
      disks: [path.join(root, 'original/Paradroid 90 (1990)(Hewson)[cr Angels].adf')],
      log
    })
  }

  static get root () { return root }

  async start () {
    await this.a500.start()
    return this
  }

  /** Boots to play (or runs the given commands before the way in ends). */
  async play () {
    await this.a500.script(execFileSync('sh', [path.join(root, 'tools/original-commands.sh')], { encoding: 'utf8' }))
  }

  send (command) { return this.a500.send(command) }
  lines (command) { return this.a500.lines(command) }
  peek (address, length) { return this.a500.peek(address, length) }
  poke (address, bytes) { return this.a500.poke(address, bytes) }
  stop () { return this.a500.stop() }
}
