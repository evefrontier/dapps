import {
  abbreviateAddress,
  canManage,
  DappErrorCode,
  liveGrid,
  useConnection,
  useGridSnapshot,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import { type ConsoleTab, ConsoleView } from '@eveworld/ui-components'
import { useMemo, useState } from 'react'
import { isPanelEnabled, useFlagVariant, useViewRole } from '../flags'
import AirlockTab from './airlock/AirlockTab'
import { consoleNote, consoleTabs, roleChip } from './consoleFrame'
import DappTab from './dapp/DappTab'
import IdentityPanel from './identity/IdentityPanel'
import OverviewTab from './overview/OverviewTab'
import SettingsTab from './settings/SettingsTab'
import { useNow } from './useNow'

// By code, not class: the extension's errors have the same shape
const isUserRejection = (error: Error) =>
  'code' in error && error.code === DappErrorCode.USER_REJECTED

/**
 * The Assembly's grid console: one screen per Assembly, in the Creation
 * Builder's language. Tabs: Dapp (first, and open by default, when the
 * Assembly has a dapp URL), Overview, Airlock (when it has an inventory) and
 * Settings (for the shell and controllers only), beside a status sidebar.
 *
 * The shell and controllers switch the main breaker and see the controllers;
 * only the shell edits the details (`edit_metadata` needs the owner cap) and
 * manages controllers. Everything else looks the same for every role.
 */
const Console = () => {
  const { entity, entityOwner, loading, error, tenant } = useSmartObject()
  const {
    role,
    preview,
    isLoading: roleLoading,
    error: roleError,
  } = useViewRole()
  const {
    currentAccount,
    hasEveVault,
    isConnecting,
    connectError,
    handleConnect,
    handleDisconnect,
  } = useConnection()
  const nowMs = useNow()
  const [chosen, setChosen] = useState<ConsoleTab | null>(null)

  const snapshot = useGridSnapshot(entity, tenant)
  const live = useMemo(
    () =>
      entity?.powerGrid ? liveGrid(entity.powerGrid, snapshot, nowMs) : null,
    [entity, snapshot, nowMs],
  )
  const summary = live?.summary ?? null

  const writer = canManage(role)
  const url = entity?.metadata?.url?.trim() ?? ''
  // Only counts in builds that show the flag panel
  const showDapp = useFlagVariant('assembly-show-dapp') === 'on'
  const tabs = consoleTabs({
    hasDapp: url !== '',
    forceDapp: isPanelEnabled() && showDapp,
    hasInventory: !!entity?.inventories.length,
    writer,
  })
  const active = chosen && tabs.includes(chosen) ? chosen : tabs[0]!

  const frame = {
    roleChip: roleChip({
      role,
      preview,
      loading: roleLoading,
      failed: !!roleError,
      connected: !!currentAccount,
    }),
    wallet: currentAccount
      ? {
          label: abbreviateAddress(currentAccount.address),
          onDisconnect: handleDisconnect,
        }
      : null,
    onConnect: handleConnect,
    connecting: isConnecting,
    // Without an EVE wallet, not even EVE Vault on the web, handleConnect
    // opens the EVE Vault download page
    ...(!hasEveVault
      ? {
          connectLabel: 'Install EVE Vault',
          connectTitle: 'EVE Vault is not installed: opens its download page',
        }
      : // Not after the player closed the popup or said no: nothing failed
        connectError && !isUserRejection(connectError)
        ? {
            connectLabel: 'Connect failed: try again',
            connectTitle: connectError.message,
          }
        : {}),
  }

  if (!entity) {
    return <ConsoleView {...frame} note={consoleNote({ loading, error })} />
  }

  return (
    <ConsoleView
      {...frame}
      locked={entity.inFlight}
      identity={
        <IdentityPanel
          entity={entity}
          entityOwner={entityOwner}
          summary={summary}
          nowMs={nowMs}
        />
      }
      tabs={tabs}
      active={active}
      onSelectTab={setChosen}
    >
      {active === 'dapp' && (
        <DappTab url={url} itemId={entity.key.id} tenant={tenant} />
      )}
      {active === 'overview' && (
        <OverviewTab
          entity={entity}
          live={live}
          nowMs={nowMs}
          writable={writer}
        />
      )}
      {active === 'airlock' && <AirlockTab entity={entity} />}
      {active === 'settings' && <SettingsTab entity={entity} role={role} />}
    </ConsoleView>
  )
}

export default Console
