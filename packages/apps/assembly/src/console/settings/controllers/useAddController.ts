import {
  abbreviateAddress,
  type CharacterSummary,
  isController,
  isFullAddress,
  resolveNewController,
  sameAddress,
  useCharacterSearch,
  useEntityControllers,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import type { AddControllerForm } from '@eveworld/ui-components'
import { useMemo, useState } from 'react'

import { useSponsoredAction } from '../../../actions/useSponsoredAction'
import { useFlagVariant } from '../../../flags'
import { characterCode } from '../../format'
import type { Manifest } from '../manifest/manifestsState'
import { useRefreshManifests } from '../manifest/refreshManifests'
import { useSettleRoster } from '../manifest/useSettleRoster'
import { addSearchResults, addSearchSource, isLookupQuery } from './addSearch'
import { addController } from './controllers'
import { candidates } from './controllersView'

const ADD_ERRORS = {
  invalidAddress: 'Enter a full 0x address: 0x and 64 hex digits.',
  unknownCharacter: 'No character is bound to this wallet.',
  alreadyController: 'Already a controller.',
  unknownKeyId:
    "This character's in-game id isn't known yet. Try again in a few minutes.",
} as const

const MAX_RESULTS = 8

/**
 * The Controllers list's Add field. The shell adds a controller by pasting
 * the wallet address bound to its character or by picking it from a name
 * search.
 *
 * A full wallet address typed or pasted shows the most recent character bound
 * to it, with its in-game id. Any other text finds characters by name, in the
 * character directory, or on the Fenris private indexer with
 * `assembly-character-search-indexer` on; picking a result fills in its wallet
 * and adds exactly that character.
 *
 * @param input.attached - The Assembly's attached manifest, which the
 *   controller is added to
 * @param input.canEdit - The viewer edits the attached manifest's list
 * @param input.isShell - The viewer is the shell, the only one who searches
 * @param input.characters - The character directory; undefined until it loads
 * @param input.directoryError - The directory's load error, if any
 * @param input.isLoading - The controllers list is still loading
 * @param input.shellId - The Assembly's shell character, when known
 * @returns The form's props for AccessView
 */
export function useAddController({
  attached,
  canEdit,
  isShell,
  characters,
  directoryError,
  isLoading,
  shellId,
}: {
  attached: Manifest | null
  canEdit: boolean
  isShell: boolean
  characters: CharacterSummary[] | undefined
  directoryError: Error | null
  isLoading: boolean
  shellId: string | null
}): AddControllerForm {
  const { entity } = useSmartObject()
  const { run, pending } = useSponsoredAction()
  const refreshAfter = useRefreshManifests()
  const settleRoster = useSettleRoster()
  const { controllers } = useEntityControllers()

  const [addOpen, setAddOpen] = useState(false)
  const [address, setAddress] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [picked, setPicked] = useState<CharacterSummary | null>(null)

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

  const locked = pending || !!entity?.inFlight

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
      {
        onSent: closeAdd,
        refresh: refreshAfter({
          settle: settleRoster(attached.id, character.characterId, true),
        }),
      },
    )
  }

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

  return {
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
}
