import type React from 'react'

/** The three details the form edits. */
export interface DetailsFields {
  name: string
  description: string
  url: string
}

/**
 * Edit details (in Settings): name, description and dapp URL, controlled by
 * the caller, which validates and saves. While `pending` the fields are
 * locked, so a failed save keeps the draft.
 */
const DetailsFormView = ({
  draft,
  nameMax,
  descriptionMax,
  urlError,
  notice,
  pending,
  canSave,
  onChange,
  onSave,
}: {
  draft: DetailsFields
  nameMax: number
  descriptionMax: number
  urlError: string | null
  /** A warning above the actions, e.g. that the details changed meanwhile. */
  notice?: string | null
  /** True while the save is being sent. */
  pending?: boolean
  /** False while nothing changed or the Assembly is locked. */
  canSave: boolean
  onChange: (field: keyof DetailsFields, value: string) => void
  onSave: () => void
}) => {
  const set =
    (field: keyof DetailsFields) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(field, event.target.value)

  return (
    <form
      className="edit"
      onSubmit={(event) => {
        event.preventDefault()
        if (canSave) onSave()
      }}
      noValidate
    >
      <h3 className="ov-h">Edit details</h3>
      <label htmlFor="ed-name">
        <span className="ed-l">Name</span>
        <input
          id="ed-name"
          value={draft.name}
          maxLength={nameMax}
          autoComplete="off"
          disabled={pending}
          onChange={set('name')}
        />
      </label>
      <label htmlFor="ed-desc">
        <span className="ed-l">Description</span>
        <textarea
          id="ed-desc"
          rows={3}
          value={draft.description}
          maxLength={descriptionMax}
          disabled={pending}
          onChange={set('description')}
        />
      </label>
      <label htmlFor="ed-url">
        <span className="ed-l">Dapp URL</span>
        <input
          id="ed-url"
          type="url"
          value={draft.url}
          placeholder="https://…"
          autoComplete="off"
          spellCheck={false}
          disabled={pending}
          aria-invalid={!!urlError}
          aria-describedby={urlError ? 'ed-url-error' : undefined}
          onChange={set('url')}
        />
      </label>
      {urlError && (
        <p className="err" id="ed-url-error">
          {urlError}
        </p>
      )}
      {notice && (
        <p className="err" role="status">
          {notice}
        </p>
      )}
      <div className="edit-acts">
        <button type="submit" className="bkt" disabled={!canSave}>
          Save
        </button>
      </div>
    </form>
  )
}

export default DetailsFormView
