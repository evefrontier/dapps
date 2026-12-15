import type {
  EntityData,
  EntityOwner,
  GridSummary,
} from '@evefrontier/dapp-kit'
import { IdentityView } from '@eveworld/ui-components'

import { useControllerRows } from '../settings/controllers/useControllerRows'
import { identityViewProps } from './identityView'

/**
 * The status sidebar, on every tab: the grid's state, the Assembly's details
 * and how it is doing. Editing lives in Settings. Everyone sees the controller
 * count (it needs the character directory, so it is fetched for visitors too).
 */
const IdentityPanel = ({
  entity,
  entityOwner,
  summary,
  nowMs,
}: {
  entity: EntityData
  entityOwner: EntityOwner | null
  summary: GridSummary | null
  nowMs: number
}) => {
  const { rows } = useControllerRows(true)

  return (
    <IdentityView
      {...identityViewProps({
        entity,
        owner: entityOwner,
        summary,
        controllerCount: rows?.length ?? null,
        nowMs,
      })}
    />
  )
}

export default IdentityPanel
