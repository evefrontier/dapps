import {
  type EntityData,
  type SendSponsoredTransactionFn,
  SponsoredTransactionActions,
  type SponsoredTransactionOutput,
} from '@evefrontier/dapp-kit'

import { sendEntityAction } from '../../actions/sendAction'

/**
 * SET POWER GRID SPONSORED TRANSACTION FUNCTION
 *
 * Switches the main breaker: `power_grid::set_power_grid`, which needs
 * `power_grid::OperateGrid`. Module breakers keep their settings, so switching
 * back on brings back exactly what was on.
 */
export const setGridPower = ({
  entity,
  on,
  sendSponsoredTransaction,
}: {
  entity: EntityData
  on: boolean
  sendSponsoredTransaction: SendSponsoredTransactionFn
}): Promise<SponsoredTransactionOutput> =>
  sendEntityAction({
    txAction: SponsoredTransactionActions.SET_POWER_GRID,
    entity,
    on,
    sendSponsoredTransaction,
  })
