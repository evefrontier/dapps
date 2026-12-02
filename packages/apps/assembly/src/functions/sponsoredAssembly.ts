import {
  createLogger,
  type EntityData,
  type SendSponsoredTransactionFn,
  type SponsoredTransactionInput,
  type SponsoredTransactionOutput,
} from '@evefrontier/dapp-kit'

const log = createLogger()

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never

/**
 * Sends one sponsored action on an entity, logging the attempt and its
 * result, and rethrowing a failure for the caller to report.
 *
 * @param txAction - The sponsored action
 * @param entity - The entity it acts on
 * @param action - Remaining action fields (e.g. `metadata`, `on`)
 */
export const sendEntityAction = async ({
  entity,
  sendSponsoredTransaction,
  ...action
}: DistributiveOmit<SponsoredTransactionInput, 'entityId'> & {
  entity: EntityData
  sendSponsoredTransaction: SendSponsoredTransactionFn
}): Promise<SponsoredTransactionOutput> => {
  const payload: SponsoredTransactionInput = {
    ...action,
    entityId: entity.key.id,
  }
  log.info(`${payload.txAction}: sending sponsored transaction`, payload)
  try {
    const result = await sendSponsoredTransaction(payload)
    log.info('sponsored transaction result', result)
    return result
  } catch (error) {
    log.error('sponsored transaction error', error)
    throw error
  }
}
