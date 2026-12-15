import {
  canManage as canManageRole,
  useEntityControllers,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import {
  AccessView,
  ControllerList,
  ManifestBar,
  ManifestSetup,
} from '@eveworld/ui-components'
import React from 'react'

import { useSponsoredAction } from '../../../actions/useSponsoredAction'
import { useViewRole } from '../../../flags'
import { useManifestSetup } from '../manifest/useManifestSetup'
import { useManifests } from '../manifest/useManifests'
import { accessRows } from './controllersView'
import { useAddController } from './useAddController'
import { useControllerRows } from './useControllerRows'
import { useRemoveController } from './useRemoveController'

/**
 * The Controllers list in Settings: the selected entity's controllers, in
 * on-chain order.
 * The shell and controllers both see the list, but only the shell edits it:
 * it adds a controller (see {@link useAddController}) and removes any
 * controller (the shell's own entry has no Remove).
 * Controllers get no Add or Remove. Neither does a shell that is only listed
 * on the attached manifest: only its author edits it. Visitors see nothing.
 * With no manifest attached, the shell attaches or creates one first (see
 * {@link useManifestSetup}).
 *
 * @returns React.JSX.Element, or null for visitors
 */
const ControllersSection = React.memo((): React.JSX.Element | null => {
  const { entity } = useSmartObject()
  const { role, characterId: viewerId } = useViewRole()
  const { pending } = useSponsoredAction()

  // The shell and controllers see the list; only the shell edits it
  const canManage = canManageRole(role)
  const isShell = role === 'shell'
  const {
    rows,
    shellId,
    characters,
    isLoading,
    error: directoryError,
    retryDirectory,
  } = useControllerRows(canManage)

  const { owned, ownedError, retryOwned, attached, attachedEditable } =
    useManifests(
      isShell,
      characters,
      { failed: !!directoryError, retry: retryDirectory },
      shellId,
    )
  // Only the manifest's author (its cap holder) edits the list; a shell only
  // listed on it can follow it, not change it (world-contracts `manifest.move`)
  // Read-only only once the cap list has loaded without the cap (`false`);
  // while unknown (`null`: loading or failed) stay optimistic, since the chain
  // rejects an edit from a wallet without the cap.
  const canEdit = isShell && attachedEditable !== false
  const { controllers } = useEntityControllers()
  const manifest = useManifestSetup({
    entity,
    isShell,
    owned,
    ownedError,
    retryOwned,
  })
  const { canRemove, remove } = useRemoveController({
    attached,
    canEdit,
    characters,
  })
  const add = useAddController({
    attached,
    canEdit,
    isShell,
    characters,
    directoryError,
    isLoading,
    shellId,
  })

  if (!entity || !canManage) return null

  const locked = pending || entity.inFlight

  if (!attached) {
    // Controllers from the access list keep their access without a manifest:
    // show them, read-only, under the setup
    return (
      <ManifestSetup data={manifest.setup} locked={locked}>
        {!!controllers?.length && (
          <ControllerList
            rows={
              rows &&
              accessRows(rows, {
                viewerId,
                role,
                onRemove: remove,
                canRemove: () => false,
              })
            }
            loading={isLoading}
            locked={locked}
          />
        )}
      </ManifestSetup>
    )
  }

  return (
    <AccessView
      header={
        <ManifestBar
          name={attached.name}
          assemblyName={entity.metadata?.name || 'this assembly'}
          locked={locked}
          confirming={manifest.confirmingDetach}
          note={
            isShell && attachedEditable === false
              ? 'Edited by its author: you can follow it, not change it.'
              : undefined
          }
          onAskDetach={isShell ? manifest.askDetach : undefined}
          onCancelDetach={manifest.cancelDetach}
          onDetach={() => manifest.detach(attached.name)}
        />
      }
      rows={
        rows &&
        accessRows(rows, { viewerId, role, onRemove: remove, canRemove })
      }
      loading={isLoading}
      locked={locked}
      add={canEdit ? add : null}
    />
  )
})

export default ControllersSection
