import type { EntityData, EntityMetadata } from '@evefrontier/dapp-kit'
import { DetailsFormView } from '@eveworld/ui-components'
import { useState } from 'react'

import { updateMetadata } from '../../functions/updateMetadata'
import {
  checkDetails,
  DESCRIPTION_MAX,
  type DetailsDraft,
  detailsChanged,
  detailsDraft,
  isStaleRefetch,
  NAME_MAX,
  rebaseDraft,
} from './details'
import { useSponsoredAction } from './useSponsoredAction'

/**
 * Edit details: the Assembly's name, description and dapp URL, saved
 * together in one transaction (`metadata::edit` always sets all three).
 * Clearing the URL removes the Dapp tab. If the details are saved elsewhere
 * while the form is open, fields not yet edited take the new values, and a
 * notice warns when saving would overwrite one that was (see
 * {@link rebaseDraft}). The form is locked while it saves, so a failed save
 * keeps the draft.
 */
const DetailsForm = ({
  entity,
  metadata,
}: {
  entity: EntityData
  metadata: EntityMetadata
}) => {
  const { run, pending } = useSponsoredAction()
  const [draft, setDraft] = useState<DetailsDraft>(() => detailsDraft(metadata))
  const [base, setBase] = useState(metadata)
  const [conflict, setConflict] = useState(false)
  const [urlError, setUrlError] = useState<string | null>(null)
  // The details our own save replaced, until the refetch shows the save (the
  // indexer can lag behind it)
  const [replaced, setReplaced] = useState<EntityMetadata | null>(null)

  // Saved elsewhere while open: rebase the draft on the new details. Not
  // while our own save is landing; once it has, the form starts over from it.
  // And not on the details our save replaced, which a lagging indexer can
  // still return: those are not somebody else's edit
  if (!pending) {
    if (replaced && !detailsChanged(base, metadata)) {
      setReplaced(null)
    } else if (
      detailsChanged(base, metadata) &&
      !isStaleRefetch(replaced, metadata)
    ) {
      const rebased = rebaseDraft(draft, base, metadata)
      setDraft(rebased.draft)
      setBase(metadata)
      setConflict((last) => last || rebased.conflict)
      setReplaced(null)
    }
  }

  const locked = pending || entity.inFlight
  const changed = detailsChanged(draft, metadata)

  const save = () => {
    const result = checkDetails(draft)
    if (!result.ok) {
      setUrlError(result.error)
      return
    }
    run(
      {
        sending: 'Saving the details',
        done: 'Details saved',
        failed: "Couldn't save the details",
      },
      (sendSponsoredTransaction) =>
        updateMetadata({
          entity,
          details: result.details,
          sendSponsoredTransaction,
        }),
      // The form stays open: start over from what was saved, which may differ
      // from what was typed (a URL gains `https://`). Otherwise the refetched
      // details would look like somebody else's edit
      () => {
        setReplaced(metadata)
        setDraft(result.details)
        setBase(result.details)
        setConflict(false)
        setUrlError(null)
      },
    )
  }

  return (
    <DetailsFormView
      draft={draft}
      nameMax={NAME_MAX}
      descriptionMax={DESCRIPTION_MAX}
      urlError={urlError}
      notice={
        conflict
          ? 'The details were saved elsewhere since you opened this. Saving replaces them with what you see here.'
          : null
      }
      pending={pending}
      canSave={!locked && changed}
      onChange={(field, value) => {
        setDraft((current) => ({ ...current, [field]: value }))
        if (field === 'url') setUrlError(null)
      }}
      onSave={save}
    />
  )
}

export default DetailsForm
