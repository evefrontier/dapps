import type { EntityData, EntityMetadata } from '@evefrontier/dapp-kit'
import { DetailsFormView } from '@eveworld/ui-components'
import { useEffect, useState } from 'react'
import { useSponsoredAction } from '../../../actions/useSponsoredAction'
import {
  checkDetails,
  DESCRIPTION_MAX,
  type DetailsDraft,
  detailsChanged,
  detailsDraft,
  isStaleRefetch,
  NAME_MAX,
  rebaseDraft,
  withDetails,
} from './details'
import { updateMetadata } from './updateMetadata'

/**
 * How long details our save replaced are treated as a lagging indexer rather
 * than somebody else's edit (see {@link isStaleRefetch}).
 */
const STALE_SAVE_MS = 30_000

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
  // True from Save until the save has been sent and refetched, or has failed
  const [saving, setSaving] = useState(false)
  // Details older than our latest save, which a lagging indexer can still
  // return after it (see isStaleRefetch)
  const [superseded, setSuperseded] = useState<readonly EntityMetadata[]>([])

  // Whatever shows while our save is being sent is older than it, including
  // a save from elsewhere that landed first
  if (saving) {
    const next = withDetails(superseded, metadata)
    if (next !== superseded) setSuperseded(next)
  }

  const stale = isStaleRefetch(superseded, metadata)

  // Saved elsewhere while open: rebase the draft on the new details. Not
  // while a save is landing; once ours has, the form starts over from it. And
  // not on details our saves replaced, which a lagging indexer can still
  // return: those are not somebody else's edit
  if (!pending && !saving) {
    if (superseded.length > 0 && !detailsChanged(base, metadata)) {
      // The indexer has caught up with our latest save
      setSuperseded([])
    } else if (detailsChanged(base, metadata) && !stale) {
      const rebased = rebaseDraft(draft, base, metadata)
      setDraft(rebased.draft)
      setBase(metadata)
      setConflict((last) => last || rebased.conflict)
      setSuperseded([])
    }
  }

  // A save elsewhere that puts back details ours replaced looks just like a
  // lagging indexer. Stop waiting after a while, so such an edit still
  // reaches the form instead of being ignored for good
  useEffect(() => {
    if (saving || superseded.length === 0) return
    const timer = setTimeout(() => setSuperseded([]), STALE_SAVE_MS)
    return () => clearTimeout(timer)
  }, [saving, superseded])

  const locked = pending || entity.inFlight
  // While the refetch still shows details our save replaced, what is saved is
  // `base` (our save), not `metadata`
  const changed = detailsChanged(draft, stale ? base : metadata)

  const save = () => {
    const result = checkDetails(draft)
    if (!result.ok) {
      setUrlError(result.error)
      return
    }
    // What this save replaces is older than it, even if it never showed: a
    // second save sent before the first one was indexed
    setSuperseded((list) => withDetails(list, base))
    setSaving(true)
    void run(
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
      {
        // The form stays open: start over from what was saved, which may
        // differ from what was typed (a URL gains `https://`). Otherwise the
        // refetched details would look like somebody else's edit
        onSent: () => {
          setDraft(result.details)
          setBase(result.details)
          setConflict(false)
          setUrlError(null)
        },
      },
    ).finally(() => setSaving(false))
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
