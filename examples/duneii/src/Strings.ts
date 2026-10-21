// The original's texts (03j's assets by role): DUNE.ENG (the game's strings by number), MESSAGE.ENG (the hints),
// each house's TEXT?.ENG (the Mentats' briefings), MENTAT?.ENG (the Mentat's help subjects) and REGION?.INI (the
// map of Dune's regions). Loaded once by AssetLoader.

import type { IniFile, MentatTopics } from '../common/types.ts'

/** The fields of {@link Strings}. */
export interface StringsFields {
  dune: string[]
  messages: string[]
  texts: Record<string, string[]>
  topics: Record<string, MentatTopics>
  regions: Record<string, IniFile>
}

export class Strings {
  declare dune: string[]
  declare messages: string[]
  declare texts: Record<string, string[]>
  declare topics: Record<string, MentatTopics>
  declare regions: Record<string, IniFile>

  /**
   * @param fields
   * @param fields.dune DUNE.ENG by number
   * @param fields.messages MESSAGE.ENG by number
   * @param fields.texts TEXT?.ENG by house letter
   * @param fields.topics MENTAT?.ENG by house letter
   * @param fields.regions REGION?.INI by house letter
   */
  constructor ({ dune, messages, texts, topics, regions }: StringsFields) {
    this.dune = dune
    this.messages = messages
    this.texts = texts
    this.topics = topics
    this.regions = regions
  }
}
