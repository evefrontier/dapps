import {
  ENTITY_MANIFEST_QUERY_KEY,
  type EntityData,
} from '@evefrontier/dapp-kit'
import type { ManifestSetupData } from '@eveworld/ui-components'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { useSponsoredAction } from '../../../actions/useSponsoredAction'
import type { Manifest } from './manifestsState'
import {
  AttachAfterCreateError,
  attachManifest,
  createAndAttachManifest,
  detachManifest,
  ManifestIdUnreadError,
  validateManifestName,
} from './manifestTx'
import { useRefreshManifests } from './refreshManifests'

/** How often, and how many times, the owned list is refetched for a created manifest whose id couldn't be read */
const CREATED_REFRESH_MS = 3000
const CREATED_REFRESH_TRIES = 20

/**
 * Refetches the wallet's own manifests after a create whose id couldn't be
 * read, until the list shows it.
 *
 * @param ownedCount - How many manifests the owned list holds now; null
 *   while it loads
 * @returns `awaitCreated(count)`: refetch until the list holds more than
 *   `count` manifests
 */
function useAwaitCreatedManifest(
  ownedCount: number | null,
): (count: number) => void {
  const queryClient = useQueryClient()
  // Set when a created manifest's id couldn't be read: the owned list is then
  // refetched until it grows past this many manifests, because the indexer
  // may answer with the old, empty list for a while and nothing else polls
  const [awaitingCreatedFrom, setAwaitingCreatedFrom] = useState<number | null>(
    null,
  )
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
  return setAwaitingCreatedFrom
}

/**
 * Attaching, creating and detaching the selected Assembly's main manifest.
 * Only the shell attaches or creates one; anyone else sees the empty step,
 * read-only.
 *
 * @returns
 *   - `setup` - What ManifestSetup draws while none is attached
 *   - `confirmingDetach`, `askDetach`, `cancelDetach` - The attached
 *     manifest's Detach confirmation
 *   - `detach(name)` - Detaches it
 */
export function useManifestSetup({
  entity,
  isShell,
  owned,
  ownedError,
  retryOwned,
}: {
  entity: EntityData | null
  isShell: boolean
  /** The manifests the wallet can attach, as `useManifests` gives them */
  owned: Manifest[] | null
  ownedError: boolean
  retryOwned: () => void
}): {
  setup: ManifestSetupData
  confirmingDetach: boolean
  askDetach: () => void
  cancelDetach: () => void
  detach: (name: string) => Promise<void> | undefined
} {
  const { run } = useSponsoredAction()
  const queryClient = useQueryClient()
  const refreshAfter = useRefreshManifests()
  const awaitCreated = useAwaitCreatedManifest(owned?.length ?? null)
  const [setupStep, setSetupStep] = useState<'empty' | 'pick' | 'create'>(
    'empty',
  )
  const [manifestName, setManifestName] = useState('')
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [confirmingDetach, setConfirmingDetach] = useState(false)

  /** Create, attach and detach change which manifests the wallet can pick. */
  const manifestsChanged = refreshAfter({ manifestsChanged: true })

  function backToEmpty() {
    setSetupStep('empty')
    setManifestName('')
    setManifestError(null)
  }

  const attach = (manifestId: string, name: string) => {
    if (!entity) return
    return run(
      {
        sending: `Attaching ${name}`,
        done: `${name} attached`,
        failed: `Couldn't attach ${name}`,
      },
      (sendSponsoredTransaction) =>
        attachManifest({ entity, manifestId, sendSponsoredTransaction }),
      { onSent: backToEmpty, refresh: manifestsChanged },
    )
  }

  const createAndAttach = () => {
    if (!entity) return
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
              awaitCreated(owned?.length ?? 0)
            }
            // A failed send skips the refresh: list the new manifest anyway
            void queryClient.invalidateQueries({
              queryKey: [ENTITY_MANIFEST_QUERY_KEY, 'owned'],
            })
          }
          throw error
        }
      },
      { onSent: backToEmpty, refresh: manifestsChanged },
    )
  }

  const detach = (name: string) => {
    if (!entity) return
    return run(
      {
        sending: `Detaching ${name}`,
        done: `${name} detached`,
        failed: `Couldn't detach ${name}`,
      },
      (sendSponsoredTransaction) =>
        detachManifest({ entity, sendSponsoredTransaction }),
      { onSent: () => setConfirmingDetach(false), refresh: manifestsChanged },
    )
  }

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

  return {
    setup,
    confirmingDetach,
    askDetach: () => setConfirmingDetach(true),
    cancelDetach: () => setConfirmingDetach(false),
    detach,
  }
}
