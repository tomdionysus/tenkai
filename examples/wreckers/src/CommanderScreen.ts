// The three officers (notes/officers.md): Tweddell, Hambleton and Knight, each with his own stats, damage taken,
// rate of fire, colours and rank. One is under control at a time; the others sleep in the cryo pods of
// Cryogenics (zone 6), where they recover while the room is clean and die if it is overrun. Standing still in an
// open pod for 16 ticks puts the officer to sleep, and the commander screen chooses who wakes. A dead officer is
// replaced only when the player asks; with all three dead the game is over.

// The commander screen (mode 8): the original's screen, a DECEASED label over each dead officer's name (a PLAYER
// label over an officer another player plays, AWAKE over one awake that no one plays), and per officer a select
// button and a '?' button (the dossier, src/Dossier.ts)
import type { BitmapFont, Rectangle } from '../../../index.ts'
import type { CommanderData, PictureRect } from '../common/types.ts'

/** The officers as the commander screen reads them: which are alive. */
export interface CommanderOfficers {
  alive: boolean[]
}

/** Each officer's buttons: the select and the '?' rectangles, `[left, top, right, bottom]`. */
export interface CommanderButtons {
  select: Rectangle[]
  query: Rectangle[]
}

const SELECT: [number, number][] = [[36, 52], [140, 156], [244, 260]]
const QUERY: [number, number][] = [[68, 84], [172, 188], [276, 292]]

export class CommanderScreen {
  declare image: CanvasImageSource
  declare deceased: CanvasImageSource[]
  declare layout: CommanderData

  constructor (image: CanvasImageSource, deceased: CanvasImageSource[], layout: CommanderData) {
    this.image = image
    this.deceased = deceased
    this.layout = layout
  }

  /**
   * Each officer's buttons, in the original's pointer coordinates: `{ select, query }`, three rectangles each
   * ([left, top, right, bottom]).
   */
  buttons (): CommanderButtons {
    const rect = ([x0, x1]: [number, number]): Rectangle => [x0, 176, x1, 192]
    return { select: SELECT.map(rect), query: QUERY.map(rect) }
  }

  /**
   * The screen: DECEASED over the dead; over an officer another player plays, PLAYER and their number (taken[k],
   * or null); over one awake that no one plays (to be taken over where he stands, awake[k]), AWAKE in green; in the
   * large font (a Tenkai BitmapFont) on a black band.
   */
  draw (context: CanvasRenderingContext2D, officers: CommanderOfficers, taken: (number | null)[] = [], label: BitmapFont | null = null, awake: boolean[] = []): void {
    context.drawImage(this.image, 0, 0)
    this.layout.deceased.forEach((p, k) => {
      if (!officers.alive[k]) context.drawImage(this.deceased[k], p.x, p.y)
      else if (taken[k] && label) this.band(context, label, p, 'PLAYER ' + taken[k], '#fff')
      else if (awake[k] && label) this.band(context, label, p, 'AWAKE', '#44dd44')
    })
  }

  // A label over an officer's name: text centred on a black band covering the name
  band (context: CanvasRenderingContext2D, label: BitmapFont, p: PictureRect, text: string, colour: string): void {
    const width = Math.max(label.lineWidth(text), p.width) + 12
    const left = Math.round(p.x + (p.width - width) / 2)
    context.fillStyle = '#000'
    context.fillRect(left, p.y - 2, width, 12)
    label.draw(context, text, Math.round(p.x + p.width / 2), p.y, { colour, align: 'center' })
  }
}
