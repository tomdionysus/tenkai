// The full screens opened from the game's menus, by name, each made with the Gui.

import { PauseScreen } from './PauseScreen.js'
import { OutroScreen } from './OutroScreen.js'
import { SciTekScreen } from './SciTekScreen.js'
import { IntelligenceScreen } from './IntelligenceScreen.js'
import { SpyMapScreen } from './SpyMapScreen.js'
import { VersionScreen } from './VersionScreen.js'

export const FULL_SCREENS = {
  pause: PauseScreen,
  outro: OutroScreen,
  sciTek: SciTekScreen,
  intelligence: IntelligenceScreen,
  spyMap: SpyMapScreen,
  version: VersionScreen
}
