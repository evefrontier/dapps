import {
  type SendSponsoredTransactionFn,
  SponsoredTransactionActions,
  type SponsoredTransactionOutput,
} from '@evefrontier/dapp-kit'

import { sendSponsoredAction } from '../../../actions/sendAction'

/**
 * An Assembly's controllers are the characters on its attached manifest, so
 * adding or removing one edits that manifest (`manifest::add_characters` and
 * `remove_characters`, through wallet-core's `MANIFEST_*_CHARACTERS` actions).
 * The gateway answers 403 when the signer's character doesn't hold the
 * manifest's cap, so only its author can edit it.
 */

/** What adding or removing a controller needs. */
export interface ControllerTransaction {
  /** The Assembly's attached manifest */
  manifestId: string
  /** The character's in-game id (`CharacterSummary.keyId`) */
  keyId: string
  sendSponsoredTransaction: SendSponsoredTransactionFn
}

/**
 * The in-game id as the number the wallet signs for. The wallet action takes
 * a JS number, so an id above Number.MAX_SAFE_INTEGER can't be signed for.
 */
function characterNumber(keyId: string): number {
  const id = Number(keyId)
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`Character id must be a positive integer; got "${keyId}"`)
  }
  return id
}

const edit = async (
  txAction:
    | SponsoredTransactionActions.MANIFEST_ADD_CHARACTERS
    | SponsoredTransactionActions.MANIFEST_REMOVE_CHARACTERS,
  { manifestId, keyId, sendSponsoredTransaction }: ControllerTransaction,
): Promise<SponsoredTransactionOutput> =>
  sendSponsoredAction(
    { txAction, manifestId, characterIds: [characterNumber(keyId)] },
    sendSponsoredTransaction,
  )

/** ADD CONTROLLER: puts a character on the Assembly's manifest. */
export const addController = (
  transaction: ControllerTransaction,
): Promise<SponsoredTransactionOutput> =>
  edit(SponsoredTransactionActions.MANIFEST_ADD_CHARACTERS, transaction)

/** REMOVE CONTROLLER: takes a character off the Assembly's manifest. */
export const removeController = (
  transaction: ControllerTransaction,
): Promise<SponsoredTransactionOutput> =>
  edit(SponsoredTransactionActions.MANIFEST_REMOVE_CHARACTERS, transaction)
