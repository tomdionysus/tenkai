// The screens between battles, shown for the campaign's phase as the server sends it: the herald's house choice, the
// Bene Gesserit's introduction of the house chosen (Yes or No), the house Mentat's briefing before each battle and
// word after it (Proceed or Repeat), the map of Dune between missions (a region chosen). Each choice goes to the server as an order; the screen for the new phase follows
// when the state says so. The battle itself is the PlayScreen's. Which Mentat, picture and text: the house's own
// Mentat (MENTAT?.CPS) and TEXT?.ENG (0 the house's introduction; from 4, four a mission: briefing, win, lose, advice),
// the scenario's pictures (BriefPicture, WinPicture, LosePicture), the house's planet for its introduction.

import type { DuneState } from '../common/types.ts'
import type { HouseScreen } from './HouseScreen.ts'
import type { MapScreen } from './MapScreen.ts'
import type { MentatScreen } from './MentatScreen.ts'
import type { Orders } from './Orders.ts'

/** The options of a {@link CampaignView}. */
export interface CampaignViewOptions {
  texts: Record<string, string[]>
  orders: Orders
  houses: HouseScreen
  mentat: MentatScreen
  map: MapScreen
}

export class CampaignView {
  declare texts: Record<string, string[]>
  declare orders: Orders
  declare houses: HouseScreen
  declare mentat: MentatScreen
  declare map: MapScreen
  /** The phase last shown (phase, house offered, mission, battle), or null */
  declare shownKey: string | null

  /**
   * @param options
   * @param options.texts The houses' texts (TEXT?.ENG by letter)
   * @param options.orders
   * @param options.houses The herald's choice
   * @param options.mentat The Mentats' screen
   * @param options.map The map of Dune
   */
  constructor ({ texts, orders, houses, mentat, map }: CampaignViewOptions) {
    this.texts = texts
    this.orders = orders
    this.houses = houses
    this.mentat = mentat
    this.map = map
    this.shownKey = null
  }

  static get LETTERS (): Record<number, string> { return { 0: 'H', 1: 'A', 2: 'O' } }
  // Each house's introduction picture: its crest and planet (OpenDUNE's houseInfo wsa)
  static get PLANETS (): Record<number, string> { return { 0: 'FHARK.WSA', 1: 'FARTR.WSA', 2: 'FORDOS.WSA' } }
  // TEXT?.ENG: the house's introduction, then from 4 each mission's briefing, win and lose
  static get INTRODUCTION () { return 0 }
  static get BRIEFING () { return 4 }
  static get WIN () { return 5 }
  static get LOSE () { return 6 }

  /** Whether the campaign is in a battle (the PlayScreen's turn). */
  fighting (state: DuneState | null): boolean {
    return !!(state && state.campaign && state.campaign.phase === 'battle')
  }

  /** The screen for the campaign's phase, when it has changed. */
  update (state: DuneState | null): void {
    const c = state && state.campaign
    if (!c) return
    const key = [c.phase, c.offered, c.mission, c.battles].join(':')
    if (key === this.shownKey) return
    this.shownKey = key
    // The colours on screen now, which the next screen fades from (black before the first)
    const from = [this.mentat, this.houses, this.map].find((s) => s.open)?.colours || new Array(32).fill('#000000')
    this.houses.close()
    this.mentat.close()
    this.map.close()
    // A house's screens come once the campaign has its house
    const letter = CampaignView.LETTERS[c.house as number]
    const texts = letter ? this.texts[letter] : null
    const mission = (n: number) => CampaignView.BRIEFING + 4 * (c.mission - 1) + n
    switch (c.phase) {
      case 'house':
        this.houses.ask((house) => this.orders.send({ order: 'house', house }), from)
        break
      case 'intro':
        this.mentat.say({
          mentat: 'M',
          picture: CampaignView.PLANETS[c.offered as number],
          text: this.texts[CampaignView.LETTERS[c.offered as number]][CampaignView.INTRODUCTION],
          buttons: ['yes', 'no'],
          question: c.offered,
          from,
          chosen: (b) => this.orders.send({ order: 'answer', yes: b === 'yes' })
        })
        break
      case 'briefing':
        this.mentat.say({ mentat: letter, picture: c.pictures.briefing, text: texts![mission(0)], buttons: ['proceed', 'repeat'], question: null, from, chosen: () => this.orders.send({ order: 'proceed' }) })
        break
      case 'won':
      case 'lost': {
        const won = c.phase === 'won'
        this.mentat.say({ mentat: letter, picture: won ? c.pictures.win : c.pictures.lose, text: texts![mission(won ? CampaignView.WIN - CampaignView.BRIEFING : CampaignView.LOSE - CampaignView.BRIEFING)], buttons: ['proceed', 'repeat'], question: null, from, chosen: () => this.orders.send({ order: 'proceed' }) })
        break
      }
      case 'map':
        this.map.choose({ house: c.house, mission: c.mission, map: c.map, chosen: (region) => this.orders.send({ order: 'region', region }) })
        break
      default:
    }
  }
}
