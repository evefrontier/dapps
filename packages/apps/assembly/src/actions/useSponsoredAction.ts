import {
  ENTITY_MANIFEST_QUERY_KEY,
  type SendSponsoredTransactionFn,
  type SponsoredTransactionOutput,
  useSmartObject,
  useSponsoredTransaction,
} from '@evefrontier/dapp-kit'
import { type QueryClient, useQueryClient } from '@tanstack/react-query'
import { useToast } from './toast/ToastContext'
import { type ActionLabels, performAction } from './toast/toastModel'

/**
 * The manifest reads to refresh after a console action. A manifest is
 * shared, so an edit to its list doesn't change the entity's version: the
 * attached one is read again (or `settle` waits for the edit to show), and
 * the returned promise waits for that. The wallet's own manifests are slow
 * to read (the listed ones page every `CharactersAdded` event) and nothing
 * in the console waits on them, so with `manifestsChanged` they refresh in
 * the background; without it they are left alone.
 */
export function refreshManifests({
  queryClient,
  manifestId,
  settle,
  manifestsChanged = false,
}: {
  queryClient: QueryClient
  manifestId: string | null
  settle?: () => Promise<void>
  manifestsChanged?: boolean
}): Promise<unknown> {
  if (manifestsChanged) {
    for (const kind of ['owned', 'member']) {
      void queryClient.invalidateQueries({
        queryKey: [ENTITY_MANIFEST_QUERY_KEY, kind],
      })
    }
  }
  if (settle) return settle()
  if (!manifestId) return Promise.resolve()
  return queryClient.invalidateQueries({
    queryKey: [ENTITY_MANIFEST_QUERY_KEY, manifestId],
  })
}

/**
 * Runs one sponsored action from the console: marks it pending and reports
 * it in the toast, Sending, then Done (refetching the entity straight away)
 * or Failed. The console's transactions all report the same way. `pending`
 * is shared by every caller and holds, and `onSent` waits, until the refetch
 * lands, so nothing in the console shows or unlocks on the old state.
 *
 * @returns
 *   - `run(labels, send, onSent?, settle?, options?)` - `labels` are the toast's
 *     Sending, Done and Failed titles; `send` gets the wallet's
 *     sponsored-transaction function; `onSent` runs after a successful send,
 *     once the entity is refetched; `settle` replaces the plain refetch of the
 *     attached manifest, for an edit that has to be seen in the manifest
 *     before the console unlocks; `options.manifestsChanged` also refreshes
 *     the wallet's manifests (after a create, attach or detach), without
 *     waiting for them
 *   - `pending` - True while any console action is being sent or refetched
 */
export function useSponsoredAction(): {
  run: (
    labels: ActionLabels,
    send: (
      sendSponsoredTransaction: SendSponsoredTransactionFn,
    ) => Promise<SponsoredTransactionOutput>,
    onSent?: () => void,
    settle?: () => Promise<void>,
    options?: { manifestsChanged?: boolean },
  ) => Promise<void>
  pending: boolean
} {
  const { entity, refetch } = useSmartObject()
  const queryClient = useQueryClient()
  const { show, pending, lock, unlock } = useToast()
  const { mutateAsync: sendSponsoredTransaction } = useSponsoredTransaction()
  const manifestId = entity?.manifestId ?? null

  const run = async (
    labels: ActionLabels,
    send: (
      sendSponsoredTransaction: SendSponsoredTransactionFn,
    ) => Promise<SponsoredTransactionOutput>,
    onSent?: () => void,
    settle?: () => Promise<void>,
    options: { manifestsChanged?: boolean } = {},
  ) => {
    if (!lock()) return
    try {
      const sent = await performAction({
        labels,
        send: () => send(sendSponsoredTransaction),
        show,
        refetch: async () => {
          await Promise.all([
            refetch(),
            refreshManifests({
              queryClient,
              manifestId,
              settle,
              manifestsChanged: options.manifestsChanged,
            }),
          ])
        },
      })
      if (sent) onSent?.()
    } finally {
      unlock()
    }
  }

  return { run, pending }
}
