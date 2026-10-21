// A data terminal's STATUS line (notes/terminals.md): the text chosen every tick for the officer's zone through
// the table of zone statuses (data/terminals.json) and nine routines, some of which patch the text. Worked out on
// the server, which sends each player whose terminal is open the line to show (the page only draws it).

import type { MessagesData } from './types.ts'

const NUMBERS = 37

/** What the STATUS line reads of the station. */
export interface TerminalStation {
  levels: number[]
  counts: number[]
  bulbs: { unstable: boolean, level: number }[]
  pods: number[]
  building: number
}

/** A STATUS line: its text number (null for none, undefined for a routine the table does not have) and its text. */
export interface TerminalLine {
  number: number | null | undefined
  text: string
}

/** The options of a {@link TerminalStatus}. */
export interface TerminalStatusOptions {
  zones: number[][]
  messages: Pick<MessagesData, 'text' | 'words'>
}

export class TerminalStatus {
  declare zones: number[][]
  declare texts: string[]
  declare words: string[]

  /** A byte as the 68000's signed compares read it. */
  static signed (v: number): number {
    return (v << 24) >> 24
  }

  /**
   * @param parts
   * @param parts.zones The table of zone statuses (terminals.json terminal.zones): [param, routine] each
   * @param parts.messages data/messages.json (text, words)
   */
  constructor ({ zones, messages }: TerminalStatusOptions) {
    this.zones = zones
    this.texts = messages.text
    this.words = messages.words
  }

  // Text n of the screens' table, its words expanded
  text (n: number | undefined): string {
    return ((n === undefined ? '' : this.texts[n]) || '').replace(/\{(\d+)\}/g, (m, w: string) => this.words[Number(w)] || '')
  }

  /**
   * The status text for the officer's zone (the table of zone statuses: a parameter and a routine for each zone
   * 0-33, the routine returning a text number) with the run-time patches the routines make. Returns { number, text }.
   *
   * @param zone the officer's current zone
   * @param openZone the zone the terminal was opened in (the officer entity's zone then: what '*' prints, and
   *   routine 0's zone)
   * @param s the station: { levels, counts, bulbs, pods, building }
   */
  of (zone: number, openZone: number, s: TerminalStation): TerminalLine {
    const zones = this.zones
    const words = this.words
    const text = (n: number | undefined): string => this.text(n)
    const entry = zones[zone]
    // Zone 34 (the elevator) would run off the table: no console there
    if (!entry) return { number: null, text: '' }
    const [param, routine] = entry
    const [generator, atmosphere, gravity] = s.levels
    let number: number | undefined
    let t: string | null = null
    switch (routine) {
      case 0:
        // Corridors and stores rooms: the infestation (the zone count) of the zone the terminal was opened in
        number = s.counts[openZone] ? 85 : 84
        break
      case 1: {
        // The bulb rooms, parameter the bulb (two bytes a bulb: unstable, then heat, 8 cold)
        const b = s.bulbs[param]
        number = b.unstable ? 64 : b.level === 8 ? 62 : 63
        break
      }
      case 2:
        // The battlepods, generator above $18
        number = generator > 0x18 ? 65 : 66
        break
      case 3:
        // Atmosphere control
        number = atmosphere > 0x60 ? 67 : 68
        break
      case 4: {
        // Cryogenics. n = pods not $FF (a dead sleeper's too); its number word patched into the text, the S of
        // LIFEFORMS a '$' (drawn as a space) for one, and the text's end byte a 0 while the chamber is
        // infested (zone 6's count above 16), drawn as a space, so the text runs on into text 71
        const n = s.pods.filter((p) => p !== 0xff).length
        if (!n) {
          number = 69
          break
        }
        number = 70
        t = text(70).replace(words[NUMBERS + 1], words[NUMBERS + n]).replace(/S#$/, (n === 1 ? '$' : 'S') + '#')
        if (s.counts[6] > 0x10) t += ' ' + text(71)
        break
      }
      case 5: {
        // Gravity. Failing, "0.<d>0 G" with d = (gravity - 24) / 8 (the text's '0' and digit patched)
        if (gravity > 0x60) {
          number = 72
          break
        }
        number = 73
        const d = Math.max(0, gravity - 0x18) >> 3
        t = text(73).replace(/\d\.\d(\d G)$/, '0.' + String.fromCharCode(48 + d) + '$1')
        break
      }
      case 6: {
        // The factory. Malfunctioning with 8 or more aliens in it (signed compare), closed with the
        // generator at $30 or below, else the droids building (model byte $80-$FE: ordered, not yet built), one
        // digit patched into the text (10 would be ':', drawn as a space) and the S of DROIDS a space for one
        if (TerminalStatus.signed(s.counts[21]) >= 0x10) number = 78
        else if (generator <= 0x30) number = 77
        else {
          number = 75
          const n = s.building
          t = text(75).replace(/#\d DROIDS/, '#' + String.fromCharCode(48 + n) + ' DROID' + (n === 1 ? ' ' : 'S'))
        }
        break
      }
      case 7:
        // The generator, compared signed (bgt): levels from $80 read as negative, so a full generator
        // ($80-$D0) is "UNDER STRESS" and only $61-$7F shows the optimum
        number = TerminalStatus.signed(generator) > 0x60 ? 79 : 80
        break
      case 8:
        // The recharge unit
        number = generator > 0x60 ? 82 : 83
        break
    }
    return { number, text: (t === null ? text(number) : t).replace(/\*/g, words[openZone] || '') }
  }
}
