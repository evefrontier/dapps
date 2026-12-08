import {
  createLogger,
  type EntityData,
  type SendSponsoredTransactionFn,
  type SponsoredTransactionInput,
  type SponsoredTransactionOutput,
} from '@evefrontier/dapp-kit'

const log = createLogger()

/** The actions that act on one entity (the manifest ones that don't take an entity id are sent directly). */
type EntityActionInput = Extract<
  SponsoredTransactionInput,
  { entityId: string }
>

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
}: DistributiveOmit<EntityActionInput, 'entityId'> & {
  entity: EntityData
  sendSponsoredTransaction: SendSponsoredTransactionFn
}): Promise<SponsoredTransactionOutput> => {
  return sendSponsoredAction(
    { ...action, entityId: entity.key.id } as SponsoredTransactionInput,
    sendSponsoredTransaction,
  )
}

/**
 * Sends one sponsored action, logging the attempt and its result, and
 * rethrowing a failure for the caller to report. For actions that don't act
 * on an entity (they name a manifest instead).
 */
export const sendSponsoredAction = async (
  payload: SponsoredTransactionInput,
  sendSponsoredTransaction: SendSponsoredTransactionFn,
): Promise<SponsoredTransactionOutput> => {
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
