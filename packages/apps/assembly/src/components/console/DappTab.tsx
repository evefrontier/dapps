import { DappView } from '@eveworld/ui-components'

import { dappSource } from './dappSource'
import { hostOf } from './format'

/**
 * The Assembly's attached dapp, loaded with its item id and tenant. Only an
 * https address is shown; with no URL (`assembly-show-dapp`), a placeholder.
 * While the grid is not online, "Interface offline" and nothing loads.
 */
const DappTab = ({
  url,
  itemId,
  tenant,
  offline,
}: {
  url: string
  itemId: string
  tenant: string
  /** The grid is not online: the interface is not loaded */
  offline: boolean
}) => (
  <DappView
    host={url ? hostOf(url) : null}
    src={dappSource(url, itemId, tenant)}
    offline={offline}
  />
)

export default DappTab
