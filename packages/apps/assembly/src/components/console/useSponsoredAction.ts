import {
  ENTITY_MANIFEST_QUERY_KEY,
  type SendSponsoredTransactionFn,
  type SponsoredTransactionOutput,
  useSmartObject,
  useSponsoredTransaction,
} from '@evefrontier/dapp-kit'
import { useQueryClient } from '@tanstack/react-query'
import { useToast } from './ToastContext'
import { type ActionLabels, performAction } from './toastModel'

/**
 * Runs one sponsored action from the console: marks it pending and reports
 * it in the toast, Sending, then Done (refetching the entity straight away)
 * or Failed. The console's transactions all report the same way. `pending`
 * is shared by every caller and holds, and `onSent` waits, until the refetch
 * lands, so nothing in the console shows or unlocks on the old state.
 *
 * @returns
 *   - `run(labels, send, onSent?, settle?)` - `labels` are the toast's Sending, Done
 *     and Failed titles; `send` gets the wallet's sponsored-transaction
 *     function; `onSent` runs after a successful send, once the entity is
 *     refetched; `settle` replaces the plain manifest refetch, for an edit
 *     that has to be seen in the manifest before the console unlocks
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
  ) => Promise<void>
  pending: boolean
} {
  const { refetch } = useSmartObject()
  const queryClient = useQueryClient()
  const { show, pending, lock, unlock } = useToast()
  const { mutateAsync: sendSponsoredTransaction } = useSponsoredTransaction()

  const run = async (
    labels: ActionLabels,
    send: (
      sendSponsoredTransaction: SendSponsoredTransactionFn,
    ) => Promise<SponsoredTransactionOutput>,
    onSent?: () => void,
    settle?: () => Promise<void>,
  ) => {
    if (!lock()) return
    try {
      const sent = await performAction({
        labels,
        send: () => send(sendSponsoredTransaction),
        show,
        // A manifest is shared, so an edit to its list doesn't change the
        // entity's version: read it again as well, or let `settle` do it
        refetch: async () => {
          await Promise.all([
            refetch(),
            settle?.() ??
              queryClient.invalidateQueries({
                queryKey: [ENTITY_MANIFEST_QUERY_KEY],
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
