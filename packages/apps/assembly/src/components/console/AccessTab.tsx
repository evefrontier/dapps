import {
  abbreviateAddress,
  type CharacterSummary,
  canManage as canManageRole,
  ENTITY_MANIFEST_QUERY_KEY,
  fetchManifest,
  isController,
  isFullAddress,
  resolveNewController,
  sameAddress,
  useCharacterSearch,
  useEntityControllers,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import {
  AccessView,
  ManifestBar,
  ManifestSetup,
  type ManifestSetupData,
} from '@eveworld/ui-components'
import { useQueryClient } from '@tanstack/react-query'
import React, { useState } from 'react'

import { useFlagVariant, useViewRole } from '../../flags'
import { addController, removeController } from '../../functions/controllers'
import {
  attachManifest,
  createAndAttachManifest,
  detachManifest,
  validateManifestName,
  waitForCachedRoster,
  waitForRoster,
} from '../../functions/manifests'
import { characterCode } from './format'
import { useControllerRows } from './useControllerRows'
import { useManifests } from './useManifests'
import { useSponsoredAction } from './useSponsoredAction'
import { accessRows, candidates } from './viewProps'

const ADD_ERRORS = {
  invalidAddress: 'Enter a full 0x address: 0x and 64 hex digits.',
  unknownCharacter: 'No character is bound to this wallet.',
  alreadyController: 'Already a controller.',
  severalCharacters: 'This wallet has several characters. Pick one.',
} as const

const MAX_RESULTS = 8

/** How long to wait for the manifest subscription's event after an edit, in ms. */
const SUBSCRIPTION_WAIT_MS = 6_000

/**
 * The Controllers list in Settings: the selected entity's controllers, in
 * on-chain order.
 * The shell and controllers both see the list, but only the shell edits it:
 * it adds a controller by pasting the wallet address bound to its character,
 * and removes any controller (the shell's own entry has no Remove).
 * Controllers get no Add or Remove. Visitors see nothing.
 *
 * A full wallet address typed or pasted shows the character(s) bound to it,
 * with their in-game ids. With `assembly-controller-search` on, the field
 * also finds characters by name; picking a result fills in its wallet and
 * adds exactly that character.
 *
 * @returns React.JSX.Element, or null for visitors
 */
const AccessTab = React.memo((): React.JSX.Element | null => {
  const { entity, updateTransport } = useSmartObject()
  const { role, characterId: viewerId } = useViewRole()
  const { run, pending } = useSponsoredAction()
  const queryClient = useQueryClient()

  // The shell and controllers see the list; only the shell edits it
  const canManage = canManageRole(role)
  const isShell = role === 'shell'
  const {
    rows,
    shellId,
    characters,
    isLoading,
    error: directoryError,
  } = useControllerRows(canManage)

  const [addOpen, setAddOpen] = useState(false)
  const [address, setAddress] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [picked, setPicked] = useState<CharacterSummary | null>(null)

  const { owned, attached } = useManifests()
  const { controllers } = useEntityControllers()
  const [setupStep, setSetupStep] = useState<'empty' | 'pick' | 'create'>(
    'empty',
  )
  const [manifestName, setManifestName] = useState('')
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [confirmingDetach, setConfirmingDetach] = useState(false)

  const searchOn = useFlagVariant('assembly-controller-search') === 'on'
  const query = address.trim()
  const isWallet = isFullAddress(query)
  // A full wallet address is always looked up; a name only with the flag on
  const showResults =
    addOpen &&
    !picked &&
    (isWallet || (searchOn && query.length >= 2 && !query.startsWith('0x')))
  const search = useCharacterSearch(showResults ? query : '', {
    enabled: isShell,
    // Every character on a wallet is shown, so none is hidden behind the cap
    limit: isWallet ? Number.POSITIVE_INFINITY : MAX_RESULTS,
  })

  if (!entity || !canManage) return null

  const locked = pending || entity.inFlight

  /**
   * Waits until the list shows the edit. With the subscription transport the
   * manifest's own event puts it there, so only that is waited for; if it
   * doesn't arrive in time (or the transport is polling), the manifest is
   * read until the chain shows the edit, and as a last resort refetched.
   */
  const settleRoster =
    (manifestId: string, characterId: string, present: boolean) => async () => {
      if (
        updateTransport === 'subscription' &&
        (await waitForCachedRoster({
          queryClient,
          manifestId,
          characterId,
          present,
          timeoutMs: SUBSCRIPTION_WAIT_MS,
        }))
      ) {
        return
      }
      const manifest = await waitForRoster({
        manifestId,
        characterId,
        present,
        read: fetchManifest,
      })
      if (manifest) {
        queryClient.setQueriesData(
          { queryKey: [ENTITY_MANIFEST_QUERY_KEY, manifestId] },
          manifest,
        )
      } else {
        await queryClient.invalidateQueries({
          queryKey: [ENTITY_MANIFEST_QUERY_KEY],
        })
      }
    }

  function closeAdd() {
    setAddOpen(false)
    setAddress('')
    setAddError(null)
    setPicked(null)
  }

  const add = (character: CharacterSummary) => {
    if (!attached) return
    const name = character.name || abbreviateAddress(character.characterId)
    return run(
      {
        sending: `Adding ${name}`,
        done: `${name} added as a controller`,
        failed: `Couldn't add ${name}`,
      },
      (sendSponsoredTransaction) =>
        addController({
          manifestId: attached.id,
          keyId: character.keyId,
          sendSponsoredTransaction,
        }),
      closeAdd,
      settleRoster(attached.id, character.characterId, true),
    )
  }

  const remove = (characterId: string, label: string) => {
    const keyId = characters?.find((c) =>
      sameAddress(c.characterId, characterId),
    )?.keyId
    if (!attached || !keyId) return
    return run(
      {
        sending: `Removing ${label}`,
        done: `${label} removed from controllers`,
        failed: `Couldn't remove ${label}`,
      },
      (sendSponsoredTransaction) =>
        removeController({
          manifestId: attached.id,
          keyId,
          sendSponsoredTransaction,
        }),
      undefined,
      settleRoster(attached.id, characterId, false),
    )
  }

  function backToEmpty() {
    setSetupStep('empty')
    setManifestName('')
    setManifestError(null)
  }

  const attach = (manifestId: string, name: string) =>
    run(
      {
        sending: `Attaching ${name}`,
        done: `${name} attached`,
        failed: `Couldn't attach ${name}`,
      },
      (sendSponsoredTransaction) =>
        attachManifest({ entity, manifestId, sendSponsoredTransaction }),
      backToEmpty,
    )

  const createAndAttach = () => {
    const problem = validateManifestName(manifestName)
    if (problem) {
      setManifestError(problem)
      return
    }
    const name = manifestName.trim()
    return run(
      {
        sending: `Creating ${name}`,
        done: `${name} created and attached`,
        failed: `Couldn't create ${name}`,
      },
      (sendSponsoredTransaction) =>
        createAndAttachManifest({ entity, name, sendSponsoredTransaction }),
      backToEmpty,
    )
  }

  const detach = (name: string) =>
    run(
      {
        sending: `Detaching ${name}`,
        done: `${name} detached`,
        failed: `Couldn't detach ${name}`,
      },
      (sendSponsoredTransaction) =>
        detachManifest({ entity, sendSponsoredTransaction }),
      () => setConfirmingDetach(false),
    )

  const pick = (character: CharacterSummary) => {
    setAddress(character.walletAddress)
    setPicked(character)
    setAddError(null)
  }

  const submit = () => {
    if (!isShell || locked || !characters) return
    // A picked search result is added exactly: one wallet can be bound to
    // several characters, and resolving the wallet again would pick the first
    if (picked && sameAddress(query, picked.walletAddress)) {
      if (isController(picked.characterId, controllers, shellId)) {
        setAddError(ADD_ERRORS.alreadyController)
        return
      }
      add(picked)
      return
    }
    // Skips characters already controlling it, and asks for a pick when the
    // wallet still has more than one to add
    const result = resolveNewController(
      address,
      characters,
      controllers,
      shellId,
    )
    if (!result.ok) {
      setAddError(ADD_ERRORS[result.error])
      return
    }
    add(result.character)
  }

  if (!attached) {
    const setup: ManifestSetupData = !isShell
      ? { step: 'empty' }
      : setupStep === 'pick'
        ? {
            step: 'pick',
            onBack: backToEmpty,
            options: owned.map((manifest) => ({
              id: manifest.id,
              name: manifest.name,
              controllers: manifest.controllers,
              onPick: () => attach(manifest.id, manifest.name),
            })),
          }
        : setupStep === 'create'
          ? {
              step: 'create',
              name: manifestName,
              onName: (value) => {
                setManifestName(value)
                setManifestError(null)
              },
              error: manifestError,
              canSubmit: !!manifestName.trim(),
              onSubmit: createAndAttach,
              onBack: backToEmpty,
            }
          : {
              step: 'empty',
              onAttach: () => setSetupStep('pick'),
              onCreate: () => setSetupStep('create'),
            }
    return <ManifestSetup data={setup} locked={locked} />
  }

  return (
    <AccessView
      header={
        attached ? (
          <ManifestBar
            name={attached.name}
            count={rows?.length ?? attached.controllers}
            assemblyName={entity.metadata?.name || 'this Assembly'}
            locked={locked}
            confirming={confirmingDetach}
            onAskDetach={isShell ? () => setConfirmingDetach(true) : undefined}
            onCancelDetach={() => setConfirmingDetach(false)}
            onDetach={() => detach(attached.name)}
          />
        ) : undefined
      }
      rows={rows && accessRows(rows, { viewerId, role, onRemove: remove })}
      loading={isLoading}
      locked={locked}
      add={
        isShell
          ? {
              open: addOpen,
              onOpen: () => setAddOpen(true),
              onClose: closeAdd,
              searchOn,
              value: address,
              onChange: (value) => {
                setAddress(value)
                setAddError(null)
                setPicked(null)
              },
              error: addError,
              picked: picked
                ? {
                    name: picked.name || 'Unnamed character',
                    code: characterCode(picked),
                  }
                : null,
              search: showResults
                ? {
                    ...(isWallet && { emptyNote: ADD_ERRORS.unknownCharacter }),
                    status: search.isLoading
                      ? 'loading'
                      : search.error
                        ? 'error'
                        : 'ready',
                    candidates: candidates(search.results, {
                      controllers,
                      shellId,
                      onPick: pick,
                    }),
                  }
                : null,
              directoryError: !!directoryError,
              canSubmit: !!query && !locked && !isLoading && !!characters,
              onSubmit: submit,
            }
          : null
      }
    />
  )
})

export default AccessTab
