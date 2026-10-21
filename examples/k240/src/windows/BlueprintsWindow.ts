// BLUEPRINTS: the blueprints the player owns (YOU OWN THE FOLLOWING BLUEPRINTS:), or those the Imperial transporter
// has just brought (from the server's message), nine names a page in the order of Sci-Tek's catalogue; the arrows turn
// the pages (round). As the original counts them, the pages are one more than the whole nines (nine names make two).

import type { IndexedSurface } from '../../../../index.ts'
import type { BlueprintRule, Message } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

const PAGE = 9

export class BlueprintsWindow extends GameWindow {
  declare catalogue: Record<string, BlueprintRule>
  declare message: Message | null
  declare page: number

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'blueprints' })
    this.catalogue = gui.assets.rules.blueprints
    this.message = null
    this.page = 0
  }

  /** The player's blueprints, or a delivery (`message`: { id, blueprints }). */
  openWith ({ message = null }: { message?: Message | null } = {}): void {
    this.message = message
    this.page = 0
    this.show()
  }

  /** The names shown, in the catalogue's order. */
  get names (): string[] {
    const list = this.message ? this.message.blueprints || [] : this.state.corporation.blueprints
    return list.filter((n) => this.catalogue[n]).sort((a, b) => this.catalogue[a].number - this.catalogue[b].number)
  }

  get pages (): number {
    return Math.trunc(this.names.length / PAGE) + 1
  }

  acts (): WindowActs {
    return {
      36: () => { this.page = this.page > 0 ? this.page - 1 : this.pages - 1 },
      35: () => { this.page = this.page < this.pages - 1 ? this.page + 1 : 0 },
      10: () => {
        if (this.message) this.session.act({ type: 'read', id: this.message.id })
        this.message = null
        this.close()
      }
    }
  }

  content (s: IndexedSurface): void {
    this.gui.blocks.draw(s, 'blueprints', { param1: this.message ? 416 : 417, param2: this.page + 1, param3: this.pages })
    this.names.slice(this.page * PAGE, this.page * PAGE + PAGE).forEach((name, i) => {
      this.write(name, 16, 70 + i * 10, { colour: 12 })
    })
  }
}
