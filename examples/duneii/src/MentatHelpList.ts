// The Mentat's help subjects, as the original lists them (OpenDUNE's GUI_Mentat_LoadHelpSubjects, _SelectHelpSubject,
// _List_Click and _ShowHelp; the scroll bar GUI_Widget_Scrollbar_*): the house's MENTAT?.ENG topics from the mission
// each first shows in (its campaign byte at most the campaign number plus one), eleven lines from the top one, the
// selection a line among them. A heading (its second digit 0) only takes the selection; a subject selected and
// clicked again opens. A subject's text is its picture's name, then its details' lines (split at returns) and what
// the Mentat says (after a form feed); a briefing subject (its first digit 0) says the mission's text from TEXT?.ENG
// instead (its first letter less 44, four a mission: 4 the briefing, 7 the advice) over the briefing's picture.

import type { MentatTopic } from '../common/types.ts'

/** A line of the list: its subject, whether it is a heading, whether it is selected. */
export interface HelpLine {
  subject: MentatTopic
  heading: boolean
  selected: boolean
}

/** What a subject shows: its picture, its details' lines (none for a briefing) and what the Mentat says. */
export interface HelpPage {
  picture: string | null
  details: string[] | null
  text: string
}

/** The options of a {@link MentatHelpList}. */
export interface MentatHelpListOptions {
  topics: MentatTopic[]
  campaign: number
}

export class MentatHelpList {
  declare campaign: number
  declare subjects: MentatTopic[]
  declare top: number
  declare selected: number

  /**
   * @param options
   * @param options.topics MENTAT?.ENG's topics: { title, digits, campaign, text }
   * @param options.campaign The original's campaign number (the mission less one)
   */
  constructor ({ topics, campaign }: MentatHelpListOptions) {
    this.campaign = campaign
    this.subjects = topics.filter((t) => t.campaign <= campaign + 1)
    this.top = 0
    this.selected = 0
  }

  static get LINES () { return 11 }
  // The scroll bar's length in pixels, inside its ends
  static get TRACK () { return 70 }

  /** Whether a subject is a heading (not opened). */
  static heading (subject: MentatTopic): boolean {
    return subject.digits[1] === '0'
  }

  /** The lines showing: { subject, heading, selected } (fewer than eleven when the list is short). */
  lines (): HelpLine[] {
    return this.subjects.slice(this.top, this.top + MentatHelpList.LINES).map((subject, i) => ({ subject, heading: MentatHelpList.heading(subject), selected: i === this.selected }))
  }

  /** The list moved by some lines, kept within it. */
  scroll (by: number): void {
    const most = Math.max(0, this.subjects.length - MentatHelpList.LINES)
    this.top = Math.max(0, Math.min(most, this.top + by))
  }

  /** The selection a line up, or the list down a line from the first. */
  up (): void {
    if (this.selected > 0) this.selected--
    else this.scroll(-1)
  }

  /** The selection a line down, or the list up a line from the last. */
  down (): void {
    if (this.selected < MentatHelpList.LINES - 1) this.selected++
    else this.scroll(1)
  }

  /** A line clicked: the subject to open (the selected one clicked again), or null (selected now). */
  click (line: number): MentatTopic | null {
    if (line < 0 || line >= this.lines().length) return null
    if (line !== this.selected) {
      this.selected = line
      return null
    }
    const subject = this.subjects[this.top + line]
    return MentatHelpList.heading(subject) ? null : subject
  }

  /** The selected subject, if one that opens. */
  chosen (): MentatTopic | null {
    const subject = this.subjects[this.top + this.selected]
    return subject && !MentatHelpList.heading(subject) ? subject : null
  }

  /** The scroll bar's thumb: its length and where it starts, in pixels inside the bar's ends. */
  thumb (): { size: number, position: number } {
    const n = this.subjects.length
    const page = Math.min(MentatHelpList.LINES, n)
    const size = n ? Math.floor(page * MentatHelpList.TRACK / n) : MentatHelpList.TRACK
    const room = n - page
    return { size, position: room ? Math.floor(this.top * (MentatHelpList.TRACK - size) / room) : 0 }
  }

  /** The thumb dragged to a position in pixels: the list's top from it. */
  dragTo (position: number): void {
    const n = this.subjects.length
    const t = this.thumb()
    const room = n - Math.min(MentatHelpList.LINES, n)
    const span = MentatHelpList.TRACK - t.size
    const p = Math.max(0, Math.min(span, position))
    this.top = span ? Math.floor(p * room / span) : 0
  }

  /**
   * What a subject shows: { picture, details: [lines] or null, text }.
   * @param subject One of the topics
   * @param texts The house's TEXT?.ENG
   * @param briefing The mission's briefing picture
   */
  page (subject: MentatTopic, texts: string[], briefing: string | null): HelpPage {
    const raw = subject.text
    const stops = [raw.indexOf('*'), raw.indexOf('?')].filter((i) => i >= 0)
    const end = stops.length ? Math.min(...stops) : raw.length
    const name = raw.slice(0, end)
    const rest = raw.slice(end + 1)
    if (subject.digits[0] === '0') return { picture: briefing, details: null, text: texts[name.charCodeAt(0) - 44 + this.campaign * 4] || '' }
    const feed = rest.indexOf('\f')
    const details = feed < 0 ? rest : rest.slice(0, feed)
    return { picture: name, details: details.split('\r'), text: feed < 0 ? '' : rest.slice(feed + 1) }
  }
}
