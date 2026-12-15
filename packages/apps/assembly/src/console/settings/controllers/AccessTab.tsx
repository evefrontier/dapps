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
  useEntityManifest,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import {
  AccessView,
  ControllerList,
  ManifestBar,
  ManifestSetup,
  type ManifestSetupData,
} from '@eveworld/ui-components'
import { useQueryClient } from '@tanstack/react-query'
import React, { useEffect, useMemo, useState } from 'react'
import { useSponsoredAction } from '../../../actions/useSponsoredAction'
import { useFlagVariant, useViewRole } from '../../../flags'
import { characterCode } from '../../format'
import {
  AttachAfterCreateError,
  attachManifest,
  createAndAttachManifest,
  detachManifest,
  ManifestIdUnreadError,
  validateManifestName,
  waitForCachedRoster,
  waitForRoster,
} from '../manifest/manifests'
import { useManifests } from '../manifest/useManifests'
import { addSearchResults, addSearchSource, isLookupQuery } from './addSearch'
import { addController, removeController } from './controllers'
import { accessRows, candidates } from './controllersView'
import { useControllerRows } from './useControllerRows'

const ADD_ERRORS = {
  invalidAddress: 'Enter a full 0x address: 0x and 64 hex digits.',
  unknownCharacter: 'No character is bound to this wallet.',
  alreadyController: 'Already a controller.',
  unknownKeyId:
    "This character's in-game id isn't known yet. Try again in a few minutes.",
} as const

const MAX_RESULTS = 8
/** How often, and how many times, the owned list is refetched for a created manifest whose id couldn't be read */
const CREATED_REFRESH_MS = 3000
const CREATED_REFRESH_TRIES = 20

/** How long to wait for the manifest subscription's event after an edit, in ms. */
const SUBSCRIPTION_WAIT_MS = 6_000

/**
 * The Controllers list in Settings: the selected entity's controllers, in
 * on-chain order.
 * The shell and controllers both see the list, but only the shell edits it:
 * it adds a controller by pasting the wallet address bound to its character
 * or by picking it from a name search, and removes any controller (the
 * shell's own entry has no Remove).
 * Controllers get no Add or Remove. Neither does a shell that is only listed
 * on the attached manifest: only its author edits it. Visitors see nothing.
 *
 * A full wallet address typed or pasted shows the most recent character bound
 * to it, with its in-game id. Any other text finds characters by name, in the
 * character directory, or on the Fenris private indexer with
 * `assembly-character-search-indexer` on; picking a result fills in its wallet
 * and adds exactly that character.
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
    retryDirectory,
  } = useControllerRows(canManage)

  const [addOpen, setAddOpen] = useState(false)
  const [address, setAddress] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [picked, setPicked] = useState<CharacterSummary | null>(null)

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
  // Set when a created manifest's id couldn't be read: the owned list is then
  // refetched until it grows past this many manifests, because the indexer
  // may answer with the old, empty list for a while and nothing else polls
  const [awaitingCreatedFrom, setAwaitingCreatedFrom] = useState<number | null>(
    null,
  )
  const ownedCount = owned?.length ?? null
  useEffect(() => {
    if (awaitingCreatedFrom === null) return
    if (ownedCount !== null && ownedCount > awaitingCreatedFrom) {
      setAwaitingCreatedFrom(null)
      return
    }
    let tries = 0
    const timer = setInterval(() => {
      tries += 1
      if (tries > CREATED_REFRESH_TRIES) {
        clearInterval(timer)
        setAwaitingCreatedFrom(null)
        return
      }
      void queryClient.invalidateQueries({
        queryKey: [ENTITY_MANIFEST_QUERY_KEY, 'owned'],
      })
    }, CREATED_REFRESH_MS)
    return () => clearInterval(timer)
  }, [awaitingCreatedFrom, ownedCount, queryClient])
  const { controllers } = useEntityControllers()
  const manifestCharacters = useEntityManifest().data?.characters
  const [setupStep, setSetupStep] = useState<'empty' | 'pick' | 'create'>(
    'empty',
  )
  const [manifestName, setManifestName] = useState('')
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [confirmingDetach, setConfirmingDetach] = useState(false)

  const indexerOn = useFlagVariant('assembly-character-search-indexer') === 'on'
  const query = address.trim()
  const isWallet = isFullAddress(query)
  const showResults = addOpen && !picked && isLookupQuery(query)
  const source = addSearchSource(query, indexerOn)
  const search = useCharacterSearch(showResults ? query : '', {
    enabled: isShell,
    limit: MAX_RESULTS,
    source,
  })
  // Recomputed only when the results or the directory change: the query
  // matters only for the directory fallback after the indexer fails
  const fallbackQuery = source === 'indexer' && search.error ? query : ''
  const addSearch = useMemo(
    () =>
      addSearchResults({
        source,
        query: fallbackQuery,
        search: {
          results: search.results,
          isLoading: search.isLoading,
          error: search.error,
        },
        directory: characters,
        directoryError: directoryError ?? null,
        limit: MAX_RESULTS,
      }),
    [
      source,
      fallbackQuery,
      search.results,
      search.isLoading,
      search.error,
      characters,
      directoryError,
    ],
  )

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
          queryKey: [ENTITY_MANIFEST_QUERY_KEY, manifestId],
        })
      }
    }

  /** Create, attach and detach change which manifests the wallet can pick. */
  const manifestsChanged = { manifestsChanged: true }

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

  const keyIdOf = (characterId: string) =>
    characters?.find((c) => sameAddress(c.characterId, characterId))?.keyId

  // Only characters on the attached manifest can be removed from it; a
  // controller from the legacy access list has nothing to remove
  const canRemove = (characterId: string) =>
    canEdit &&
    !!attached &&
    !!keyIdOf(characterId) &&
    // Also on the access list: removing it here would leave its access
    !entity?.controllers?.some((id) => sameAddress(id, characterId)) &&
    !!manifestCharacters?.some((id) => sameAddress(id, characterId))

  const remove = (characterId: string, label: string) => {
    const keyId = keyIdOf(characterId)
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
      undefined,
      manifestsChanged,
    )

  const createAndAttach = () => {
    const problem = validateManifestName(manifestName)
    if (problem) {
      setManifestError(problem)
      return
    }
    const name = manifestName.trim()
    let created: 'attachFailed' | 'idUnread' | null = null
    return run(
      {
        sending: `Creating ${name}`,
        done: `${name} created and attached`,
        // Once created, a retry must attach it, not create another
        get failed() {
          return created === 'attachFailed'
            ? `Created ${name} but couldn't attach it`
            : created === 'idUnread'
              ? `Created ${name}; pick it from the list to attach it`
              : `Couldn't create ${name}`
        },
      },
      async (sendSponsoredTransaction) => {
        try {
          return await createAndAttachManifest({
            entity,
            name,
            sendSponsoredTransaction,
          })
        } catch (error) {
          if (
            error instanceof AttachAfterCreateError ||
            error instanceof ManifestIdUnreadError
          ) {
            created =
              error instanceof AttachAfterCreateError
                ? 'attachFailed'
                : 'idUnread'
            setSetupStep('pick')
            if (error instanceof ManifestIdUnreadError) {
              setAwaitingCreatedFrom(owned?.length ?? 0)
            }
            // A failed send skips the refresh: list the new manifest anyway
            void queryClient.invalidateQueries({
              queryKey: [ENTITY_MANIFEST_QUERY_KEY, 'owned'],
            })
          }
          throw error
        }
      },
      backToEmpty,
      undefined,
      manifestsChanged,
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
      undefined,
      manifestsChanged,
    )

  const pick = (character: CharacterSummary) => {
    setAddress(character.walletAddress)
    setPicked(character)
    setAddError(null)
  }

  const submit = () => {
    if (!canEdit || locked || !characters) return
    // A picked search result is added exactly: a name search can find an
    // older character of a wallet, and resolving the wallet again would swap
    // it for the wallet's most recent one
    if (picked && sameAddress(query, picked.walletAddress)) {
      if (isController(picked.characterId, controllers, shellId)) {
        setAddError(ADD_ERRORS.alreadyController)
        return
      }
      // Adding needs the in-game id; a character without one would fail on
      // send
      if (!picked.keyId) {
        setAddError(ADD_ERRORS.unknownKeyId)
        return
      }
      add(picked)
      return
    }
    // A pasted wallet is its most recent character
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
            error: ownedError ? { retry: retryOwned } : null,
            options:
              owned?.map((manifest) => ({
                id: manifest.id,
                name: manifest.name,
                controllers: manifest.controllers,
                listedOnly: manifest.listedOnly,
                onPick: () => attach(manifest.id, manifest.name),
              })) ?? null,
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
    // Controllers from the access list keep their access without a manifest:
    // show them, read-only, under the setup
    return (
      <ManifestSetup data={setup} locked={locked}>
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
        attached ? (
          <ManifestBar
            name={attached.name}
            assemblyName={entity.metadata?.name || 'this assembly'}
            locked={locked}
            confirming={confirmingDetach}
            note={
              isShell && attachedEditable === false
                ? 'Edited by its author: you can follow it, not change it.'
                : undefined
            }
            onAskDetach={isShell ? () => setConfirmingDetach(true) : undefined}
            onCancelDetach={() => setConfirmingDetach(false)}
            onDetach={() => detach(attached.name)}
          />
        ) : undefined
      }
      rows={
        rows &&
        accessRows(rows, { viewerId, role, onRemove: remove, canRemove })
      }
      loading={isLoading}
      locked={locked}
      add={
        canEdit
          ? {
              open: addOpen,
              onOpen: () => setAddOpen(true),
              onClose: closeAdd,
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
                    status: addSearch.status,
                    candidates: candidates(addSearch.results, {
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
