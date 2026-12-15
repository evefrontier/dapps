import {
  ENTITY_MANIFEST_QUERY_KEY,
  fetchManifest,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import { useQueryClient } from '@tanstack/react-query'

import { waitForCachedRoster, waitForRoster } from './roster'

/** How long to wait for the manifest subscription's event after an edit, in ms. */
const SUBSCRIPTION_WAIT_MS = 6_000

/**
 * Waits until the list shows the edit. With the subscription transport the
 * manifest's own event puts it there, so only that is waited for; if it
 * doesn't arrive in time (or the transport is polling), the manifest is
 * read until the chain shows the edit, and as a last resort refetched.
 *
 * @returns `settleRoster(manifestId, characterId, present)`: the wait, to run
 *   once the edit is sent
 */
export function useSettleRoster(): (
  manifestId: string,
  characterId: string,
  present: boolean,
) => () => Promise<void> {
  const { updateTransport } = useSmartObject()
  const queryClient = useQueryClient()

  return (manifestId, characterId, present) => async () => {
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
}
