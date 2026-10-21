// The messages the belt sends the player, each in its window as the original shows it: INFORMATION (an event's text,
// the asteroid it is about, a bonus) or the SECURITY REPORT (a colony's incident). The first waiting message opens
// as soon as nothing else is open over the view; EXIT tells the server it is read (its bonus paid) and the next one
// opens. Its speech plays as it opens.

import type { IndexedSurface, TextValues } from '../../../index.ts'
import type { Message, WindowLayout } from '../common/types.ts'
import { GameWindow } from './GameWindow.ts'
import type { WindowActs } from './GameWindow.ts'
import type { WithGui } from './types.ts'

export class MessageWindow extends GameWindow {
  declare message: Message | null
  /** The last message read here or handed to a window of its own (not shown again before the server has it read). */
  declare routed: number | null
  declare information: WindowLayout
  declare security: WindowLayout

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'information' })
    this.message = null
    /** The last message read here or handed to a window of its own (not shown again before the server has it read). */
    this.routed = null
    this.information = gui.layout.windows.information
    this.security = gui.layout.windows.securityReport
  }

  /** A message to show: its window laid out, its speech played. */
  showMessage (m: Message): void {
    if (this.routed === m.id) return
    const own = MessageWindow.ownWindow(m)
    if (own && this.gui.windows && this.gui.windows.get(own)) {
      this.routed = m.id
      this.gui.windows.open(own, { message: m })
      return
    }
    this.message = m
    this.descriptor = m.report ? this.security : this.information
    this.show()
    if (m.speech !== undefined && m.speech !== null) this.gui.speech(m.speech)
    else if (m.report) this.gui.speech(15)
    else this.gui.effect(1)
  }

  /** The window a message has of its own (it tells the server it is read): a scout's spy report or survey, the
   * Imperial transporter's blueprints; else null. */
  static ownWindow (m: Message): string | null {
    if (m.text === 472) return 'scoutSpyReport'
    if (m.text === 416 && m.blueprints) return 'blueprints'
    if (m.survey !== undefined && m.survey !== null) return 'geologicalSurvey'
    return null
  }

  acts (): WindowActs {
    return { 10: () => this.done() }
  }

  done (): void {
    if (this.message) {
      this.session.act({ type: 'read', id: this.message.id })
      // Not shown again by a state the server sent before it had the message read
      this.routed = this.message.id
    }
    this.message = null
    this.close()
  }

  /** The text, with the counts and names some messages carry put into it. */
  words (m: Message): string {
    let s = this.text(m.text) || ''
    if (m.count !== undefined) s = s.replace(/\bx\b/, String(m.count))
    if (m.blueprints) s += '\n' + m.blueprints.join('\n')
    if (m.other) s += '\n' + m.other
    return s
  }

  /** A security report: the incident's own block, the asteroid's name and what was taken. */
  report (s: IndexedSurface, m: Message): void {
    const values: TextValues = { param1: m.asteroid || '' }
    let block = 'securityIncident'
    switch (m.text) {
      case 349: block = 'securityTheft'; values.param2 = m.amount || 0; break
      case 352: block = 'securityMissiles'; values.param2 = m.missile || ''; break
      case 353: block = 'securityShip'; values.param2 = m.ship || ''; break
      case 419: block = 'securityBlueprint'; values.param2 = m.blueprint || ''; break
      default: values.param2 = m.text
    }
    this.gui.blocks.draw(s, block, values)
  }

  content (s: IndexedSurface): void {
    const m = this.message
    if (!m) return
    if (m.report) {
      this.report(s, m)
      return
    }
    this.gui.blocks.draw(s, 'information', { param1: this.words(m), param2: m.asteroid || '', param3: m.amount || 0, flag: !m.amount })
  }
}
