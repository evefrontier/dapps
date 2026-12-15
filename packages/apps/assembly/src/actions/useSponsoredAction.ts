import {
  type SendSponsoredTransactionFn,
  type SponsoredTransactionOutput,
  useSmartObject,
  useSponsoredTransaction,
} from '@evefrontier/dapp-kit'

import { useActionLock } from './ActionLock'
import { useToast } from './toast/ToastContext'
import { type ActionLabels, performAction } from './toast/toastModel'

/** What else `run` does after a successful send. */
export interface ActionOptions {
  /** Runs once the entity (and `refresh`) has been refetched */
  onSent?: () => void
  /**
   * More to refetch alongside the entity, e.g. a manifest, which an edit to
   * its list doesn't touch the entity for; the console stays locked until it
   * settles
   */
  refresh?: () => Promise<unknown>
}

/**
 * Runs one sponsored action from the console: marks it pending and reports
 * it in the toast, Sending, then Done (refetching the entity straight away)
 * or Failed. The console's transactions all report the same way. `pending`
 * is shared by every caller and holds, and `onSent` waits, until the refetch
 * lands, so nothing in the console shows or unlocks on the old state.
 *
 * @returns
 *   - `run(labels, send, options?)` - `labels` are the toast's Sending, Done
 *     and Failed titles; `send` gets the wallet's sponsored-transaction
 *     function; `options` are {@link ActionOptions}
 *   - `pending` - True while any console action is being sent or refetched
 */
export function useSponsoredAction(): {
  run: (
    labels: ActionLabels,
    send: (
      sendSponsoredTransaction: SendSponsoredTransactionFn,
    ) => Promise<SponsoredTransactionOutput>,
    options?: ActionOptions,
  ) => Promise<void>
  pending: boolean
} {
  const { refetch } = useSmartObject()
  const { show } = useToast()
  const { pending, lock, unlock } = useActionLock()
  const { mutateAsync: sendSponsoredTransaction } = useSponsoredTransaction()

  const run = async (
    labels: ActionLabels,
    send: (
      sendSponsoredTransaction: SendSponsoredTransactionFn,
    ) => Promise<SponsoredTransactionOutput>,
    { onSent, refresh }: ActionOptions = {},
  ) => {
    if (!lock()) return
    try {
      const sent = await performAction({
        labels,
        send: () => send(sendSponsoredTransaction),
        show,
        refetch: async () => {
          await Promise.all([refetch(), refresh?.()])
        },
      })
      if (sent) onSent?.()
    } finally {
      unlock()
    }
  }

  return { run, pending }
}
