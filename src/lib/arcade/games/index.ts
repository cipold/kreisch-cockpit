import type { GameDefinition } from '../types'
import { ampel } from './ampel'
import { drache } from './drache'
import { echo } from './echo'
import { flieger } from './flieger'
import { landung } from './landung'
import { monster } from './monster'
import { staffel } from './staffel'
import { vulkan } from './vulkan'

/** From the lowest scream to the highest one, as in the menu. */
export const GAMES: GameDefinition[] = [vulkan, drache, monster, ampel, staffel, flieger, landung, echo]
