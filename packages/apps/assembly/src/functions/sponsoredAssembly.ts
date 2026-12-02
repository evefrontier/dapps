import {
  createLogger,
  type EntityData,
  type SendSponsoredTransactionFn,
  type SponsoredTransactionActions,
  type SponsoredTransactionArgs,
  type SponsoredTransactionOutput,
} from '@evefrontier/dapp-kit'

const log = createLogger()

/**
 * Sends one sponsored action on an entity, logging the attempt and its
 * result, and rethrowing a failure for the caller to report.
 *
 * @param txAction - The sponsored action
 * @param entity - The entity it acts on
 * @param actionFields - Action-specific fields (e.g. `metadata`, `on`)
 */
export const sendEntityAction = async ({
  txAction,
  entity,
  sendSponsoredTransaction,
  ...actionFields
}: {
  txAction: SponsoredTransactionActions
  entity: EntityData
  sendSponsoredTransaction: SendSponsoredTransactionFn
  [key: string]: unknown
}): Promise<SponsoredTransactionOutput> => {
  const payload = {
    txAction,
    entityId: entity.key.id,
    ...actionFields,
  } as unknown as SponsoredTransactionArgs
  log.info(`${txAction}: sending sponsored transaction`, payload)
  try {
    const result = await sendSponsoredTransaction(payload)
    log.info('sponsored transaction result', result)
    return result
  } catch (error) {
    log.error('sponsored transaction error', error)
    throw error
  }
}
