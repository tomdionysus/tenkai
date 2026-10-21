// The original in the kit's A500 emulator (a stock A500 with the trapdoor expansion, Kickstart 1.3): the three disks
// registered with the disk changer by their volume names, disk 1 in DF0 and disk 2 in DF1, as a player with an
// external drive would have them.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { A500 } from '../../../../tools/amiga/js/A500.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const disk = (n) => path.join(root, `original/K240 (1994)(Gremlin)(M3)[cr PDX](Disk ${n} of 3).adf`)
// The emulator's commands split on spaces, so the changer is told the disks by links with plain names
const linked = (n) => {
  const link = path.join(root, `build/a500/k240-${n}.adf`)
  fs.mkdirSync(path.dirname(link), { recursive: true })
  try { fs.unlinkSync(link) } catch (e) {}
  // Another emulator starting at the same moment may have made it already
  try { fs.symlinkSync(disk(n), link) } catch (e) { if (e.code !== 'EEXIST') throw e }
  return link
}

export class OriginalGame {
  constructor ({ log = () => {} } = {}) {
    this.a500 = new A500({
      binary: path.resolve(root, '../../tools/amiga/native/a500/a500'),
      rom: path.join(process.env.HOME, 'Amiga/Kickstart 1.3.rom'),
      disks: [disk(1), disk(2)],
      log
    })
  }

  static get root () { return root }
  static disk (n) { return disk(n) }
  static linked (n) { return linked(n) }

  /** The emulator started, every disk known to the changer. */
  async start () {
    await this.a500.start()
    for (const n of [1, 2, 3]) await this.a500.send(`volume k240_${n} ${linked(n)}`)
    return this
  }

  send (command) { return this.a500.send(command) }
  lines (command) { return this.a500.lines(command) }
  script (text) { return this.a500.script(text) }
  peek (address, length) { return this.a500.peek(address, length) }
  poke (address, bytes) { return this.a500.poke(address, bytes) }
  stop () { return this.a500.stop() }
}
